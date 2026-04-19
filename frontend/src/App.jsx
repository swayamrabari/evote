import { useEffect, useMemo, useState } from 'react';
import './App.css';
import { API_BASE_URL, apiRequest, uploadCandidateImage } from './api';

const SESSION_STORAGE_KEY = 'evote:session';

function createCandidateDraft() {
  return {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    name: '',
    file: null,
    imageUrl: '',
  };
}

function formatDate(isoString) {
  if (!isoString) return 'N/A';
  const date = new Date(isoString);
  return date.toLocaleString();
}

function getInitialSession() {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function App() {
  const [session, setSession] = useState(getInitialSession);
  const [elections, setElections] = useState([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isAuthLoading, setIsAuthLoading] = useState(false);
  const [isCreateLoading, setIsCreateLoading] = useState(false);
  const [closingElectionId, setClosingElectionId] = useState('');
  const [isVoteLoading, setIsVoteLoading] = useState(false);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState({
    name: '',
    email: '',
    password: '',
  });

  const [createForm, setCreateForm] = useState({
    name: '',
    description: '',
    candidates: [createCandidateDraft(), createCandidateDraft()],
  });

  const [voteModal, setVoteModal] = useState(null);

  const ongoingElections = useMemo(() => {
    return elections.filter((item) => item.status === 'ongoing');
  }, [elections]);

  const closedElections = useMemo(() => {
    return elections.filter((item) => item.status === 'closed');
  }, [elections]);

  const isAdmin = session?.user?.role === 'admin';
  const isVoter = session?.user?.role === 'voter';

  useEffect(() => {
    void refreshElections();
  }, [session?.token]);

  async function refreshElections() {
    setIsRefreshing(true);
    setError('');

    try {
      const data = await apiRequest('/api/elections', {
        token: session?.token,
      });
      setElections(data.elections || []);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsRefreshing(false);
    }
  }

  function persistSession(nextSession) {
    setSession(nextSession);
    if (nextSession) {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(nextSession));
      return;
    }
    localStorage.removeItem(SESSION_STORAGE_KEY);
  }

  function setNotice(message) {
    setToast(message);
    window.clearTimeout(window.__evoteToastTimer);
    window.__evoteToastTimer = window.setTimeout(() => setToast(''), 2800);
  }

  function handleLogout() {
    persistSession(null);
    setNotice('Logged out successfully.');
    setVoteModal(null);
  }

  async function handleAuthSubmit(event) {
    event.preventDefault();
    setIsAuthLoading(true);
    setError('');

    try {
      const endpoint =
        authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload = {
        email: authForm.email.trim(),
        password: authForm.password,
      };

      if (authMode === 'register') {
        payload.name = authForm.name.trim();
      }

      const data = await apiRequest(endpoint, {
        method: 'POST',
        body: payload,
      });

      persistSession({
        token: data.token,
        user: data.user,
      });

      setAuthForm({ name: '', email: '', password: '' });
      setNotice(
        authMode === 'login'
          ? 'Welcome back.'
          : 'Account created successfully.',
      );
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsAuthLoading(false);
    }
  }

  function updateCandidate(candidateId, key, value) {
    setCreateForm((prev) => ({
      ...prev,
      candidates: prev.candidates.map((candidate) => {
        if (candidate.id !== candidateId) return candidate;
        return {
          ...candidate,
          [key]: value,
          ...(key === 'file' ? { imageUrl: '' } : {}),
        };
      }),
    }));
  }

  function addCandidate() {
    setCreateForm((prev) => ({
      ...prev,
      candidates: [...prev.candidates, createCandidateDraft()],
    }));
  }

  function removeCandidate(candidateId) {
    setCreateForm((prev) => {
      if (prev.candidates.length <= 2) return prev;
      return {
        ...prev,
        candidates: prev.candidates.filter(
          (candidate) => candidate.id !== candidateId,
        ),
      };
    });
  }

  async function handleCreateElection(event) {
    event.preventDefault();

    if (!session?.token) {
      setError('Please login first.');
      return;
    }

    setIsCreateLoading(true);
    setError('');

    try {
      const electionName = createForm.name.trim();
      const electionDescription = createForm.description.trim();

      if (!electionName || !electionDescription) {
        throw new Error('Election name and description are required.');
      }

      if (createForm.candidates.length < 2) {
        throw new Error('At least two candidates are required.');
      }

      const candidatesPayload = [];
      for (const candidate of createForm.candidates) {
        const candidateName = candidate.name.trim();
        if (!candidateName) {
          throw new Error('Every candidate must have a name.');
        }

        let imageUrl = candidate.imageUrl;
        if (!imageUrl) {
          if (!candidate.file) {
            throw new Error('Please attach an image file for every candidate.');
          }
          const uploaded = await uploadCandidateImage(
            candidate.file,
            session.token,
          );
          imageUrl = uploaded.imageUrl;
        }

        candidatesPayload.push({
          name: candidateName,
          imageUrl,
        });
      }

      await apiRequest('/api/elections', {
        method: 'POST',
        token: session.token,
        body: {
          name: electionName,
          description: electionDescription,
          candidates: candidatesPayload,
        },
      });

      setCreateForm({
        name: '',
        description: '',
        candidates: [createCandidateDraft(), createCandidateDraft()],
      });
      setNotice('Election created successfully.');
      await refreshElections();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsCreateLoading(false);
    }
  }

  function openVoteModal(election, candidate) {
    setVoteModal({
      electionId: election.electionId,
      electionName: election.name,
      candidateId: candidate.candidateId,
      candidateName: candidate.name,
    });
  }

  async function submitVote() {
    if (!voteModal || !session?.token) return;

    setIsVoteLoading(true);
    setError('');

    try {
      await apiRequest(`/api/elections/${voteModal.electionId}/vote`, {
        method: 'POST',
        token: session.token,
        body: {
          candidateId: voteModal.candidateId,
        },
      });

      setVoteModal(null);
      setNotice('Your vote has been recorded.');
      await refreshElections();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsVoteLoading(false);
    }
  }

  async function handleCloseElection(electionId) {
    if (!session?.token) return;

    setClosingElectionId(electionId);
    setError('');

    try {
      await apiRequest(`/api/elections/${electionId}/close`, {
        method: 'POST',
        token: session.token,
      });
      setNotice('Election closed. Results are now visible.');
      await refreshElections();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setClosingElectionId('');
    }
  }

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <p className="eyebrow">AWS-powered online voting</p>
          <h1>eVote Control Room</h1>
          <p className="subtitle">
            Launch elections, collect one vote per voter, and reveal results
            only after closure.
          </p>
        </div>
        <div className="session-block">
          <p className="api-pill">API: {API_BASE_URL}</p>
          {session ? (
            <>
              <p className="session-meta">
                Signed in as <strong>{session.user.name}</strong> (
                {session.user.role})
              </p>
              <button className="btn ghost" onClick={handleLogout}>
                Logout
              </button>
            </>
          ) : (
            <p className="session-meta">
              Guest mode. Sign in to vote or manage elections.
            </p>
          )}
        </div>
      </header>

      {toast && <div className="notice success">{toast}</div>}
      {error && <div className="notice error">{error}</div>}

      <section className="surface hero-stats">
        <article>
          <p className="stat-number">{elections.length}</p>
          <p>Total elections</p>
        </article>
        <article>
          <p className="stat-number">{ongoingElections.length}</p>
          <p>Ongoing now</p>
        </article>
        <article>
          <p className="stat-number">{closedElections.length}</p>
          <p>Closed with results</p>
        </article>
      </section>

      <section className="panel-grid">
        {!session && (
          <article className="surface auth-card">
            <div className="panel-header-row">
              <h2>
                {authMode === 'login'
                  ? 'Login to continue'
                  : 'Create voter account'}
              </h2>
              <button
                className="btn ghost"
                onClick={() =>
                  setAuthMode((prev) =>
                    prev === 'login' ? 'register' : 'login',
                  )
                }
              >
                Switch to {authMode === 'login' ? 'register' : 'login'}
              </button>
            </div>

            <form className="stack" onSubmit={handleAuthSubmit}>
              {authMode === 'register' && (
                <label>
                  Full name
                  <input
                    type="text"
                    value={authForm.name}
                    onChange={(event) =>
                      setAuthForm((prev) => ({
                        ...prev,
                        name: event.target.value,
                      }))
                    }
                    required
                  />
                </label>
              )}

              <label>
                Email
                <input
                  type="email"
                  value={authForm.email}
                  onChange={(event) =>
                    setAuthForm((prev) => ({
                      ...prev,
                      email: event.target.value,
                    }))
                  }
                  required
                />
              </label>

              <label>
                Password
                <input
                  type="password"
                  value={authForm.password}
                  onChange={(event) =>
                    setAuthForm((prev) => ({
                      ...prev,
                      password: event.target.value,
                    }))
                  }
                  required
                  minLength={6}
                />
              </label>

              <button
                className="btn primary"
                type="submit"
                disabled={isAuthLoading}
              >
                {isAuthLoading
                  ? 'Please wait...'
                  : authMode === 'login'
                    ? 'Login'
                    : 'Register'}
              </button>
            </form>
          </article>
        )}

        {isAdmin && (
          <article className="surface">
            <div className="panel-header-row">
              <h2>Create election</h2>
              <p className="muted">Candidate images are uploaded to S3.</p>
            </div>

            <form className="stack" onSubmit={handleCreateElection}>
              <label>
                Election name
                <input
                  type="text"
                  value={createForm.name}
                  onChange={(event) =>
                    setCreateForm((prev) => ({
                      ...prev,
                      name: event.target.value,
                    }))
                  }
                  required
                />
              </label>

              <label>
                Description
                <textarea
                  value={createForm.description}
                  onChange={(event) =>
                    setCreateForm((prev) => ({
                      ...prev,
                      description: event.target.value,
                    }))
                  }
                  required
                />
              </label>

              <div className="candidate-list">
                {createForm.candidates.map((candidate, index) => (
                  <article key={candidate.id} className="candidate-draft">
                    <div className="panel-header-row">
                      <h3>Candidate {index + 1}</h3>
                      <button
                        type="button"
                        className="btn danger-text"
                        onClick={() => removeCandidate(candidate.id)}
                        disabled={createForm.candidates.length <= 2}
                      >
                        Remove
                      </button>
                    </div>

                    <label>
                      Candidate name
                      <input
                        type="text"
                        value={candidate.name}
                        onChange={(event) =>
                          updateCandidate(
                            candidate.id,
                            'name',
                            event.target.value,
                          )
                        }
                        required
                      />
                    </label>

                    <label>
                      Candidate image
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(event) =>
                          updateCandidate(
                            candidate.id,
                            'file',
                            event.target.files?.[0] || null,
                          )
                        }
                        required={!candidate.imageUrl}
                      />
                    </label>

                    {candidate.file && (
                      <p className="muted">
                        Selected file: {candidate.file.name}
                      </p>
                    )}
                  </article>
                ))}
              </div>

              <div className="inline-actions">
                <button
                  type="button"
                  className="btn ghost"
                  onClick={addCandidate}
                >
                  + Add candidate
                </button>

                <button
                  className="btn primary"
                  type="submit"
                  disabled={isCreateLoading}
                >
                  {isCreateLoading ? 'Creating election...' : 'Create election'}
                </button>
              </div>
            </form>
          </article>
        )}
      </section>

      <section className="board">
        <article className="surface board-column">
          <div className="panel-header-row">
            <h2>Ongoing elections</h2>
            <button
              className="btn ghost"
              onClick={() => void refreshElections()}
              disabled={isRefreshing}
            >
              {isRefreshing ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>

          {ongoingElections.length === 0 ? (
            <p className="empty">No ongoing elections.</p>
          ) : (
            ongoingElections.map((election) => (
              <article key={election.electionId} className="election-card">
                <div className="panel-header-row">
                  <div>
                    <h3>{election.name}</h3>
                    <p className="muted">{election.description}</p>
                  </div>

                  {isAdmin && (
                    <button
                      className="btn danger"
                      onClick={() =>
                        void handleCloseElection(election.electionId)
                      }
                      disabled={closingElectionId === election.electionId}
                    >
                      {closingElectionId === election.electionId
                        ? 'Closing...'
                        : 'Close election'}
                    </button>
                  )}
                </div>

                <p className="muted">
                  Started: {formatDate(election.createdAt)}
                </p>

                <div className="candidate-grid">
                  {election.candidates.map((candidate) => (
                    <article
                      key={candidate.candidateId}
                      className="candidate-card"
                    >
                      <img src={candidate.imageUrl} alt={candidate.name} />
                      <h4>{candidate.name}</h4>

                      {isVoter && !election.hasVoted && (
                        <button
                          className="btn primary"
                          onClick={() => openVoteModal(election, candidate)}
                        >
                          Vote now
                        </button>
                      )}
                    </article>
                  ))}
                </div>

                {!session && (
                  <p className="muted emphasis">
                    Login as voter to cast your vote.
                  </p>
                )}
                {isAdmin && (
                  <p className="muted emphasis">Admin cannot vote.</p>
                )}
                {isVoter && election.hasVoted && (
                  <p className="muted emphasis success-text">
                    You already voted in this election.
                  </p>
                )}
              </article>
            ))
          )}
        </article>

        <article className="surface board-column">
          <h2>Closed elections and results</h2>

          {closedElections.length === 0 ? (
            <p className="empty">No closed elections yet.</p>
          ) : (
            closedElections.map((election) => {
              const totalVotes = election.candidates.reduce(
                (sum, candidate) => sum + (candidate.voteCount || 0),
                0,
              );

              return (
                <article key={election.electionId} className="election-card">
                  <h3>{election.name}</h3>
                  <p className="muted">{election.description}</p>
                  <p className="muted">
                    Closed: {formatDate(election.closedAt)}
                  </p>
                  <p className="muted emphasis">Total votes: {totalVotes}</p>

                  <div className="results-list">
                    {election.candidates
                      .slice()
                      .sort((a, b) => (b.voteCount || 0) - (a.voteCount || 0))
                      .map((candidate) => {
                        const votes = candidate.voteCount || 0;
                        const width =
                          totalVotes > 0 ? (votes / totalVotes) * 100 : 0;

                        return (
                          <div
                            key={candidate.candidateId}
                            className="result-row"
                          >
                            <div className="result-meta">
                              <span>{candidate.name}</span>
                              <strong>{votes} votes</strong>
                            </div>
                            <div className="meter">
                              <span style={{ width: `${width}%` }} />
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </article>
              );
            })
          )}
        </article>
      </section>

      {voteModal && (
        <div className="modal-overlay" role="dialog" aria-modal="true">
          <article className="modal">
            <h3>Confirm vote</h3>
            <p>
              You are voting for <strong>{voteModal.candidateName}</strong> in{' '}
              <strong>{voteModal.electionName}</strong>.
            </p>
            <p className="muted">You can vote only once in this election.</p>

            <div className="inline-actions">
              <button
                className="btn ghost"
                onClick={() => setVoteModal(null)}
                disabled={isVoteLoading}
              >
                Cancel
              </button>
              <button
                className="btn primary"
                onClick={() => void submitVote()}
                disabled={isVoteLoading}
              >
                {isVoteLoading ? 'Submitting...' : 'Confirm vote'}
              </button>
            </div>
          </article>
        </div>
      )}
    </div>
  );
}

export default App;
