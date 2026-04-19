const express = require('express');

const asyncHandler = require('../middlewares/asyncHandler');
const { authenticateToken, authorizeRoles } = require('../middlewares/auth');
const upload = require('../middlewares/upload');
const { ADMIN } = require('../constants/roles');
const { uploadCandidateImage } = require('../services/uploadService');

const router = express.Router();

router.post(
  '/candidate-image',
  authenticateToken,
  authorizeRoles(ADMIN),
  upload.single('image'),
  asyncHandler(async (req, res) => {
    const result = await uploadCandidateImage(req.file);
    res.status(201).json({
      message: 'Image uploaded successfully.',
      ...result,
    });
  }),
);

module.exports = router;
