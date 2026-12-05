const jwt = require('jsonwebtoken');
const User = require('../models/User');
const UserSession = require('../models/UserSession');

const getJwtSecret = () => {
  if (process.env.JWT_SECRET) {
    return process.env.JWT_SECRET;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('FATAL: JWT_SECRET environment variable must be configured in production.');
  }
  return 'vylo_development_jwt_secret_secure_key_2026';
};

async function validateTokenSession(decoded, user) {
  if (decoded.sid) {
    const session = await UserSession.findById(decoded.sid);
    if (!session) {
      return { valid: false, reason: 'Session not found or revoked.' };
    }
    if (session.userId.toString() !== user._id.toString()) {
      return { valid: false, reason: 'Session does not belong to user.' };
    }
    if (!session.isActive || session.revokedAt) {
      return { valid: false, reason: 'Your session has been revoked. Please sign in again.' };
    }
    if (session.expiresAt && new Date(session.expiresAt) <= new Date()) {
      return { valid: false, reason: 'Your session has expired. Please sign in again.' };
    }
    return { valid: true, session };
  }

  // Fallback for stateless / legacy test tokens without `sid`: honor logout-all cutoff
  if (user.tokensValidAfter && decoded.iat) {
    const cutoffSeconds = Math.floor(new Date(user.tokensValidAfter).getTime() / 1000);
    if (decoded.iat <= cutoffSeconds) {
      return { valid: false, reason: 'All sessions have been logged out. Please sign in again.' };
    }
  }

  return { valid: true, session: null };
}

const protect = async (req, res, next) => {
  try {
    let token;
    const authHeader = req.headers.authorization || req.headers.Authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. No token provided.'
      });
    }

    const decoded = jwt.verify(token, getJwtSecret());

    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User belonging to this token no longer exists.'
      });
    }

    const sessionCheck = await validateTokenSession(decoded, user);
    if (!sessionCheck.valid) {
      return res.status(401).json({
        success: false,
        code: 'SESSION_REVOKED',
        message: sessionCheck.reason
      });
    }

    req.user = user;
    req.session = sessionCheck.session;

    // Module 2 Requirement: Enforce forced password change after temporary password login
    if (user.mustChangePassword) {
      const reqPath = (req.originalUrl || req.url || '').split('?')[0];
      const allowedWhenForced = [
        '/api/auth/change-password',
        '/api/auth/me',
        '/api/auth/logout',
        '/api/languages/supported',
        '/api/languages/preference'
      ];
      const isAllowed = allowedWhenForced.some((p) => reqPath === p || reqPath.startsWith(`${p}/`));
      if (!isAllowed) {
        return res.status(403).json({
          success: false,
          code: 'PASSWORD_CHANGE_REQUIRED',
          message: 'Password change required before accessing other platform features.'
        });
      }
    }

    // Keep session lastActiveAt updated (throttled to avoid excessive DB writes)
    if (req.session && UserSession.findByIdAndUpdate) {
      const lastActive = req.session.lastActiveAt ? new Date(req.session.lastActiveAt).getTime() : 0;
      if (Date.now() - lastActive > 60 * 1000) {
        const now = new Date();
        req.session.lastActiveAt = now;
        UserSession.findByIdAndUpdate(req.session._id, { lastActiveAt: now }).catch(() => {});
      }
    }

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired token.'
    });
  }
};

const optionalProtect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || req.headers.Authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      const decoded = jwt.verify(token, getJwtSecret());
      const user = await User.findById(decoded.id);
      if (user) {
        const sessionCheck = await validateTokenSession(decoded, user);
        if (sessionCheck.valid) {
          req.user = user;
          req.session = sessionCheck.session;
        }
      }
    }
  } catch (err) {
    // For optional auth, continue without setting req.user
  }
  next();
};

module.exports = { protect, optionalProtect };
