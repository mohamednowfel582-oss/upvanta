const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const User = require('../models/User');

const generateToken = (id) => {
  return jwt.sign(
    { id },
    process.env.JWT_SECRET || 'vylo_development_jwt_secret_secure_key_2026',
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
};

// @desc    Register a new user
// @route   POST /api/auth/register
exports.register = async (req, res) => {
  try {
    const { name, email, mobile, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Name, email and password are required.'
      });
    }

    const existingEmail = await User.findOne({ email: email.toLowerCase() });
    if (existingEmail) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email already exists.'
      });
    }

    if (mobile) {
      const existingMobile = await User.findOne({ mobile });
      if (existingMobile) {
        return res.status(409).json({
          success: false,
          message: 'An account with this mobile number already exists.'
        });
      }
    }

    const user = await User.create({
      name,
      email: email.toLowerCase(),
      mobile,
      password
    });

    const token = generateToken(user._id);

    return res.status(201).json({
      success: true,
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        mobile: user.mobile,
        avatar: user.avatar,
        preferredLanguage: user.preferredLanguage || 'en',
        mustChangePassword: user.mustChangePassword
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Registration failed.',
      error: error.message
    });
  }
};

// @desc    Login user (email or mobile)
// @route   POST /api/auth/login
exports.login = async (req, res) => {
  try {
    const identifier = req.body && (req.body.identifier || req.body.email || req.body.mobile);
    const password = req.body && req.body.password;

    if (!identifier || !password) {
      return res.status(400).json({
        success: false,
        message: 'Identifier (email/mobile) and password are required.'
      });
    }

    const cleanIdentifier = identifier.trim();
    let query;

    if (cleanIdentifier.includes('@') && cleanIdentifier.includes('.')) {
      const lower = cleanIdentifier.toLowerCase();
      const vyloVariant = lower.replace(/@gmail\.com$/, '@vylo.com');
      query = {
        $or: [
          { email: lower },
          { email: vyloVariant }
        ]
      };
    } else if (/^\+?[0-9\s-]{7,15}$/.test(cleanIdentifier)) {
      query = { mobile: cleanIdentifier };
    } else {
      const lower = cleanIdentifier.toLowerCase();
      const withAt = lower.startsWith('@') ? lower : `@${lower}`;
      const withoutAt = lower.startsWith('@') ? lower.slice(1) : lower;
      query = {
        $or: [
          { email: lower },
          { email: `${withoutAt}@vylo.com` },
          { channelName: withAt },
          { channelName: withoutAt },
          { mobile: cleanIdentifier }
        ]
      };
    }

    const user = await User.findOne(query).select('+password');
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials.'
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials.'
      });
    }

    const token = generateToken(user._id);

    return res.status(200).json({
      success: true,
      token,
      mustChangePassword: user.mustChangePassword,
      message: user.mustChangePassword
        ? 'Login successful. Password change required before proceeding.'
        : 'Login successful.',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        mobile: user.mobile,
        avatar: user.avatar,
        preferredLanguage: user.preferredLanguage || 'en',
        mustChangePassword: user.mustChangePassword
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Login failed.',
      error: error.message
    });
  }
};

// @desc    Get current user profile
// @route   GET /api/auth/me
exports.getMe = async (req, res) => {
  return res.status(200).json({
    success: true,
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      mobile: req.user.mobile,
      avatar: req.user.avatar,
      channelName: req.user.channelName,
      preferredLanguage: req.user.preferredLanguage || 'en',
      mustChangePassword: req.user.mustChangePassword
    }
  });
};

// @desc    Change password (used for voluntary change or post-reset forced change)
// @route   POST /api/auth/change-password
exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Current password and new password are required.'
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 6 characters.'
      });
    }

    const user = await User.findById(req.user._id).select('+password');
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Current password is incorrect.'
      });
    }

    user.password = newPassword;
    user.mustChangePassword = false;
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Password changed successfully. Your account is fully secured.'
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Password change failed.',
      error: error.message
    });
  }
};

// @desc    Secure Dev-Only helper to reset test account passwords
// @route   POST /api/auth/dev-reset-password
exports.devResetPassword = async (req, res) => {
  try {
    if (process.env.NODE_ENV === 'production') {
      return res.status(403).json({ success: false, message: 'Forbidden in production.' });
    }

    const identifier = req.body && (req.body.identifier || req.body.email || req.body.userId);
    const newPassword = (req.body && req.body.newPassword) || 'Password123';

    if (!identifier) {
      return res.status(400).json({
        success: false,
        message: 'Identifier (email, mobile, or userId) is required.'
      });
    }

    const cleanIdentifier = String(identifier).trim();
    let query;
    if (cleanIdentifier.includes('@')) {
      const lower = cleanIdentifier.toLowerCase();
      query = { $or: [{ email: lower }, { email: lower.replace(/@gmail\.com$/, '@vylo.com') }] };
    } else if (cleanIdentifier.startsWith('507f1f77bcf86cd7')) {
      query = { _id: cleanIdentifier };
    } else {
      query = { $or: [{ mobile: cleanIdentifier }, { channelName: cleanIdentifier }, { channelName: `@${cleanIdentifier}` }] };
    }

    const user = await User.findOne(query);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User account not found.'
      });
    }

    // Hash development password securely with bcrypt
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);

    if (User.findByIdAndUpdate) {
      await User.findByIdAndUpdate(user._id, {
        password: hashedPassword,
        mustChangePassword: false
      });
    } else {
      user.password = hashedPassword;
      user.mustChangePassword = false;
      await user.save?.();
    }

    return res.status(200).json({
      success: true,
      message: 'Development password reset successfully. You can now log in with the development password.',
      user: {
        id: user._id,
        name: user.name,
        email: user.email
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to reset development password.'
    });
  }
};
