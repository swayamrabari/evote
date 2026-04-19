const express = require('express');

const asyncHandler = require('../middlewares/asyncHandler');
const { authenticateToken } = require('../middlewares/auth');
const {
  createUser,
  loginUser,
  getUserByEmail,
} = require('../services/userService');
const { signToken } = require('../utils/jwt');
const httpError = require('../utils/httpError');

const router = express.Router();

router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      throw httpError(400, 'name, email and password are required.');
    }

    if (String(password).length < 6) {
      throw httpError(400, 'Password must be at least 6 characters.');
    }

    const user = await createUser({ name, email, password });
    const token = signToken({
      userId: user.userId,
      email: user.email,
      role: user.role,
      name: user.name,
    });

    res.status(201).json({
      message: 'User registered successfully.',
      token,
      user,
    });
  }),
);

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
      throw httpError(400, 'email and password are required.');
    }

    const user = await loginUser({ email, password });
    const token = signToken({
      userId: user.userId,
      email: user.email,
      role: user.role,
      name: user.name,
    });

    res.json({
      message: 'Login successful.',
      token,
      user,
    });
  }),
);

router.get(
  '/me',
  authenticateToken,
  asyncHandler(async (req, res) => {
    const user = await getUserByEmail(req.user.email);
    if (!user) {
      throw httpError(404, 'User not found.');
    }

    res.json({
      user: {
        userId: user.userId,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  }),
);

module.exports = router;
