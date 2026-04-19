const {
  BatchWriteCommand,
  GetCommand,
  PutCommand,
  ScanCommand,
  UpdateCommand,
} = require('@aws-sdk/lib-dynamodb');
const { v4: uuidv4 } = require('uuid');

const { ddb } = require('../config/aws');
const env = require('../config/env');
const { ADMIN } = require('../constants/roles');
const httpError = require('../utils/httpError');

const ELECTION_STATUS = {
  ONGOING: 'ongoing',
  CLOSED: 'closed',
};

function normalizeCandidate(input) {
  return {
    name: (input?.name || '').trim(),
    imageUrl: (input?.imageUrl || '').trim(),
  };
}

function sanitizeElectionForResponse(election, candidates, includeResults) {
  return {
    electionId: election.electionId,
    name: election.name,
    description: election.description,
    status: election.status,
    createdAt: election.createdAt,
    closedAt: election.closedAt || null,
    candidates: (candidates || []).map((candidate) => ({
      candidateId: candidate.candidateId,
      name: candidate.name,
      imageUrl: candidate.imageUrl,
      ...(includeResults ? { voteCount: candidate.voteCount || 0 } : {}),
    })),
  };
}

async function scanAll(params) {
  const items = [];
  let lastEvaluatedKey;

  do {
    const response = await ddb.send(
      new ScanCommand({
        ...params,
        ExclusiveStartKey: lastEvaluatedKey,
      }),
    );

    if (response.Items && response.Items.length > 0) {
      items.push(...response.Items);
    }

    lastEvaluatedKey = response.LastEvaluatedKey;
  } while (lastEvaluatedKey);

  return items;
}

async function getElectionById(electionId) {
  const response = await ddb.send(
    new GetCommand({
      TableName: env.ELECTIONS_TABLE,
      Key: { electionId },
    }),
  );

  return response.Item || null;
}

async function getCandidatesByElection(electionId) {
  return scanAll({
    TableName: env.CANDIDATES_TABLE,
    FilterExpression: '#electionId = :electionId',
    ExpressionAttributeNames: {
      '#electionId': 'electionId',
    },
    ExpressionAttributeValues: {
      ':electionId': electionId,
    },
  });
}

async function getVoteForUser(electionId, userEmail) {
  const votes = await scanAll({
    TableName: env.VOTES_TABLE,
    FilterExpression: '#electionId = :electionId AND #voterId = :voterId',
    ExpressionAttributeNames: {
      '#electionId': 'electionId',
      '#voterId': 'voterId',
    },
    ExpressionAttributeValues: {
      ':electionId': electionId,
      ':voterId': userEmail,
    },
  });

  return votes[0] || null;
}

async function getVotesByElection(electionId) {
  return scanAll({
    TableName: env.VOTES_TABLE,
    FilterExpression: '#electionId = :electionId',
    ExpressionAttributeNames: {
      '#electionId': 'electionId',
    },
    ExpressionAttributeValues: {
      ':electionId': electionId,
    },
  });
}

function validateElectionInput({ name, description, candidates }) {
  const normalizedName = (name || '').trim();
  const normalizedDescription = (description || '').trim();

  if (!normalizedName) {
    throw httpError(400, 'Election name is required.');
  }

  if (!normalizedDescription) {
    throw httpError(400, 'Election description is required.');
  }

  if (!Array.isArray(candidates) || candidates.length < 2) {
    throw httpError(400, 'At least two candidates are required.');
  }

  const normalizedCandidates = candidates.map(normalizeCandidate);

  for (const candidate of normalizedCandidates) {
    if (!candidate.name) {
      throw httpError(400, 'Candidate name is required.');
    }

    if (!candidate.imageUrl) {
      throw httpError(400, 'Candidate imageUrl is required.');
    }
  }

  return {
    name: normalizedName,
    description: normalizedDescription,
    candidates: normalizedCandidates,
  };
}

async function createElection({ user, name, description, candidates }) {
  if (user.role !== ADMIN) {
    throw httpError(403, 'Only admin can create elections.');
  }

  const payload = validateElectionInput({ name, description, candidates });
  const electionId = uuidv4();
  const now = new Date().toISOString();

  const electionItem = {
    electionId,
    name: payload.name,
    description: payload.description,
    status: ELECTION_STATUS.ONGOING,
    createdAt: now,
    createdBy: user.email,
    updatedAt: now,
  };

  await ddb.send(
    new PutCommand({
      TableName: env.ELECTIONS_TABLE,
      Item: electionItem,
      ConditionExpression: 'attribute_not_exists(electionId)',
    }),
  );

  const candidateItems = payload.candidates.map((candidate) => ({
    electionId,
    candidateId: uuidv4(),
    name: candidate.name,
    imageUrl: candidate.imageUrl,
    voteCount: 0,
    createdAt: now,
    updatedAt: now,
  }));

  const writeRequests = candidateItems.map((item) => ({
    PutRequest: {
      Item: item,
    },
  }));

  for (let i = 0; i < writeRequests.length; i += 25) {
    const chunk = writeRequests.slice(i, i + 25);
    await ddb.send(
      new BatchWriteCommand({
        RequestItems: {
          [env.CANDIDATES_TABLE]: chunk,
        },
      }),
    );
  }

  return sanitizeElectionForResponse(electionItem, candidateItems, false);
}

async function listElections(user) {
  const response = await ddb.send(
    new ScanCommand({
      TableName: env.ELECTIONS_TABLE,
    }),
  );

  const elections = (response.Items || []).sort((a, b) => {
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  const results = [];
  for (const election of elections) {
    const candidates = await getCandidatesByElection(election.electionId);
    const includeResults = election.status === ELECTION_STATUS.CLOSED;

    let hasVoted = false;
    if (user && user.role !== ADMIN) {
      const vote = await getVoteForUser(election.electionId, user.email);
      hasVoted = Boolean(vote);
    }

    results.push({
      ...sanitizeElectionForResponse(election, candidates, includeResults),
      hasVoted,
    });
  }

  return results;
}

async function getElectionDetails(electionId, user) {
  const election = await getElectionById(electionId);
  if (!election) {
    throw httpError(404, 'Election not found.');
  }

  const candidates = await getCandidatesByElection(electionId);
  const includeResults = election.status === ELECTION_STATUS.CLOSED;

  let hasVoted = false;
  if (user && user.role !== ADMIN) {
    const vote = await getVoteForUser(electionId, user.email);
    hasVoted = Boolean(vote);
  }

  return {
    ...sanitizeElectionForResponse(election, candidates, includeResults),
    hasVoted,
  };
}

async function castVote({ user, electionId, candidateId }) {
  if (user.role === ADMIN) {
    throw httpError(403, 'Admin is not allowed to vote.');
  }

  const election = await getElectionById(electionId);
  if (!election) {
    throw httpError(404, 'Election not found.');
  }

  if (election.status !== ELECTION_STATUS.ONGOING) {
    throw httpError(400, 'Voting is closed for this election.');
  }

  const candidate = await ddb.send(
    new GetCommand({
      TableName: env.CANDIDATES_TABLE,
      Key: {
        candidateId,
      },
    }),
  );

  if (!candidate.Item || candidate.Item.electionId !== electionId) {
    throw httpError(404, 'Candidate not found in this election.');
  }

  const existingVote = await getVoteForUser(electionId, user.email);
  if (existingVote) {
    throw httpError(409, 'You have already voted in this election.');
  }

  try {
    await ddb.send(
      new PutCommand({
        TableName: env.VOTES_TABLE,
        Item: {
          voteId: uuidv4(),
          electionId,
          voterId: user.email,
          candidateId,
          createdAt: new Date().toISOString(),
        },
        ConditionExpression: 'attribute_not_exists(voteId)',
      }),
    );
  } catch (error) {
    if (error.name === 'ConditionalCheckFailedException') {
      throw httpError(409, 'You have already voted in this election.');
    }

    throw error;
  }

  await ddb.send(
    new UpdateCommand({
      TableName: env.CANDIDATES_TABLE,
      Key: {
        candidateId,
      },
      UpdateExpression:
        'SET voteCount = if_not_exists(voteCount, :zero) + :inc, updatedAt = :updatedAt',
      ExpressionAttributeValues: {
        ':zero': 0,
        ':inc': 1,
        ':updatedAt': new Date().toISOString(),
      },
    }),
  );

  return {
    message: 'Vote recorded successfully.',
  };
}

async function closeElection({ user, electionId }) {
  if (user.role !== ADMIN) {
    throw httpError(403, 'Only admin can close elections.');
  }

  const election = await getElectionById(electionId);
  if (!election) {
    throw httpError(404, 'Election not found.');
  }

  if (election.status === ELECTION_STATUS.CLOSED) {
    throw httpError(400, 'Election is already closed.');
  }

  const now = new Date().toISOString();

  await ddb.send(
    new UpdateCommand({
      TableName: env.ELECTIONS_TABLE,
      Key: { electionId },
      UpdateExpression:
        'SET #status = :closedStatus, closedAt = :closedAt, updatedAt = :updatedAt',
      ExpressionAttributeNames: {
        '#status': 'status',
      },
      ExpressionAttributeValues: {
        ':ongoingStatus': ELECTION_STATUS.ONGOING,
        ':closedStatus': ELECTION_STATUS.CLOSED,
        ':closedAt': now,
        ':updatedAt': now,
      },
      ConditionExpression: '#status = :ongoingStatus',
    }),
  );

  return {
    message: 'Election closed successfully.',
  };
}

async function getElectionResults(electionId) {
  const election = await getElectionById(electionId);
  if (!election) {
    throw httpError(404, 'Election not found.');
  }

  if (election.status !== ELECTION_STATUS.CLOSED) {
    throw httpError(
      403,
      'Results are available only after the election is closed.',
    );
  }

  const candidates = await getCandidatesByElection(electionId);

  const ranked = candidates
    .map((candidate) => ({
      candidateId: candidate.candidateId,
      name: candidate.name,
      imageUrl: candidate.imageUrl,
      voteCount: candidate.voteCount || 0,
    }))
    .sort((a, b) => b.voteCount - a.voteCount);

  const totalVotes = (await getVotesByElection(electionId)).length;

  return {
    electionId: election.electionId,
    name: election.name,
    description: election.description,
    status: election.status,
    closedAt: election.closedAt || null,
    totalVotes,
    results: ranked,
  };
}

module.exports = {
  ELECTION_STATUS,
  createElection,
  listElections,
  getElectionDetails,
  castVote,
  closeElection,
  getElectionResults,
};
