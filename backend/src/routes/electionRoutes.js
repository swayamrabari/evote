const express = require('express');

const asyncHandler = require('../middlewares/asyncHandler');
const {
  authenticateToken,
  optionalAuth,
  authorizeRoles,
} = require('../middlewares/auth');
const { ADMIN, VOTER } = require('../constants/roles');
const {
  createElection,
  listElections,
  getElectionDetails,
  castVote,
  closeElection,
  getElectionResults,
} = require('../services/electionService');
const httpError = require('../utils/httpError');

const router = express.Router();

router.get(
  '/',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const elections = await listElections(req.user || null);
    res.json({ elections });
  }),
);

router.post(
  '/',
  authenticateToken,
  authorizeRoles(ADMIN),
  asyncHandler(async (req, res) => {
    const { name, description, candidates } = req.body;

    if (!Array.isArray(candidates)) {
      throw httpError(400, 'candidates must be an array of {name, imageUrl}.');
    }

    const election = await createElection({
      user: req.user,
      name,
      description,
      candidates,
    });

    res.status(201).json({
      message: 'Election created successfully.',
      election,
    });
  }),
);

router.get(
  '/:electionId',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const election = await getElectionDetails(
      req.params.electionId,
      req.user || null,
    );
    res.json({ election });
  }),
);

router.post(
  '/:electionId/vote',
  authenticateToken,
  authorizeRoles(VOTER),
  asyncHandler(async (req, res) => {
    const { candidateId } = req.body;

    if (!candidateId) {
      throw httpError(400, 'candidateId is required.');
    }

    const result = await castVote({
      user: req.user,
      electionId: req.params.electionId,
      candidateId,
    });

    res.json(result);
  }),
);

router.post(
  '/:electionId/close',
  authenticateToken,
  authorizeRoles(ADMIN),
  asyncHandler(async (req, res) => {
    const result = await closeElection({
      user: req.user,
      electionId: req.params.electionId,
    });

    res.json(result);
  }),
);

router.get(
  '/:electionId/results',
  asyncHandler(async (req, res) => {
    const results = await getElectionResults(req.params.electionId);
    res.json(results);
  }),
);

module.exports = router;
