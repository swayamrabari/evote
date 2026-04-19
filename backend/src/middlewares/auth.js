const { verifyToken } = require('../utils/jwt');

function parseBearerToken(headerValue) {
  if (!headerValue) {
    return null;
  }

  const [scheme, token] = headerValue.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return null;
  }

  return token;
}

function authenticateToken(req, res, next) {
  const token = parseBearerToken(req.headers.authorization);
  if (!token) {
    return res
      .status(401)
      .json({ message: 'Missing or invalid Authorization header.' });
  }

  try {
    const decoded = verifyToken(token);
    req.user = decoded;
    return next();
  } catch (error) {
    return res.status(401).json({ message: 'Invalid or expired token.' });
  }
}

function optionalAuth(req, res, next) {
  const token = parseBearerToken(req.headers.authorization);
  if (!token) {
    return next();
  }

  try {
    const decoded = verifyToken(token);
    req.user = decoded;
  } catch (error) {
    req.user = null;
  }

  return next();
}

function authorizeRoles(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication is required.' });
    }

    if (!roles.includes(req.user.role)) {
      return res
        .status(403)
        .json({ message: 'You are not authorized for this action.' });
    }

    return next();
  };
}

module.exports = {
  authenticateToken,
  optionalAuth,
  authorizeRoles,
};
