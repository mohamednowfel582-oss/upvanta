const path = require('path');
if (process.env.NODE_ENV !== 'test') {
  require('dotenv').config({ path: path.join(__dirname, '.env') });
}
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');

const authRoutes = require('./routes/authRoutes');
const publicSpaceRoutes = require('./routes/publicSpaceRoutes');
const subscriptionRoutes = require('./routes/subscriptionRoutes');
const resumeRoutes = require('./routes/resumeRoutes');
const languageRoutes = require('./routes/languageRoutes');
const securityRoutes = require('./routes/securityRoutes');

const app = express();

// Trusted reverse proxy configuration (default false so untrusted clients cannot spoof X-Forwarded-For)
if (process.env.TRUST_PROXY !== undefined && process.env.TRUST_PROXY !== '') {
  const rawTrust = String(process.env.TRUST_PROXY).trim();
  if (rawTrust === 'true') {
    app.set('trust proxy', true);
  } else if (rawTrust === 'false') {
    app.set('trust proxy', false);
  } else if (/^\d+$/.test(rawTrust)) {
    app.set('trust proxy', parseInt(rawTrust, 10));
  } else {
    app.set('trust proxy', rawTrust);
  }
} else {
  app.set('trust proxy', false);
}

// Security headers (minimal, zero external runtime dependencies)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Environment-aware CORS configuration
const allowedOrigins = String(process.env.CORS_ORIGIN || process.env.FRONTEND_URL || '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Allow same-origin browser assets, health checks, curl, and test runners with no Origin header
      if (!origin) return callback(null, true);
      const normalized = String(origin).trim().replace(/\/+$/, '');
      if (allowedOrigins.includes(normalized)) {
        return callback(null, true);
      }
      if (process.env.NODE_ENV !== 'production') {
        return callback(null, true);
      }
      return callback(Object.assign(new Error('CORS origin not allowed.'), { status: 403 }));
    },
    credentials: true
  })
);
// Razorpay webhook requires unparsed raw body for HMAC-SHA256 verification (must precede express.json)
const { handleRazorpayWebhook } = require('./controllers/webhookController');
app.post('/api/payments/razorpay/webhook', express.raw({ type: 'application/json' }), handleRazorpayWebhook);

app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));

const fs = require('fs');
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
app.use('/uploads', express.static(uploadsDir));

function buildServiceStatus(statusLabel = 'ok') {
  return {
    success: true,
    status: statusLabel,
    service: 'UPVANTA Backend API',
    environment: process.env.NODE_ENV || 'development',
    database: mongoose.connection.readyState === 1 ? 'mongodb' : 'fallback_store'
  };
}

// Health check
app.get('/api/health', (req, res) => {
  res.status(200).json(buildServiceStatus('ok'));
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/public-space', publicSpaceRoutes);
app.use('/api/subscriptions', subscriptionRoutes);
app.use('/api/resumes', resumeRoutes);
app.use('/api/languages', languageRoutes);
app.use('/api/security', securityRoutes);

// Serve Frontend in monolithic deployments, or return API status at root for split API hosting (e.g., Render)
const frontendDist = path.join(__dirname, '../frontend/dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
} else {
  app.get('/', (req, res) => {
    res.status(200).json({
      ...buildServiceStatus('running'),
      healthEndpoint: '/api/health'
    });
  });
}

// Error Handler (sanitized in production)
app.use((err, req, res, next) => {
  const status = err.status || 500;
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    console.error(err.stack);
  } else {
    console.error(`[UPVANTA ERROR] ${req.method} ${req.path} -> ${status}: ${err.message}`);
  }
  res.status(status).json({
    success: false,
    message: isProd && status >= 500 ? 'Internal Server Error' : (err.message || 'Internal Server Error')
  });
});

function validateProductionEnvironment({ exitOnError = true } = {}) {
  if (process.env.NODE_ENV !== 'production') {
    return { valid: true, missingOrPlaceholder: [], warnings: [] };
  }

  const isPlaceholder = (val, extraDefaults = []) => {
    const clean = String(val || '').trim();
    if (!clean) return true;
    if (/^(your_|replace_|<.*>$)/i.test(clean)) return true;
    if (/your_(jwt_secret|razorpay|google|resend|cloud|api)/i.test(clean)) return true;
    return extraDefaults.includes(clean);
  };

  const missingOrPlaceholder = [];

  const mongoUri = String(process.env.MONGODB_URI || '').trim();
  if (
    !mongoUri ||
    mongoUri.includes('<username>') ||
    mongoUri.includes('<password>') ||
    (!mongoUri.startsWith('mongodb://') && !mongoUri.startsWith('mongodb+srv://'))
  ) {
    missingOrPlaceholder.push('MONGODB_URI');
  }

  const jwtSecret = String(process.env.JWT_SECRET || '').trim();
  if (
    isPlaceholder(jwtSecret, ['vylo_development_jwt_secret_secure_key_2026']) ||
    jwtSecret.length < 16
  ) {
    missingOrPlaceholder.push('JWT_SECRET (>= 16 chars)');
  }

  const rzpKeyId = String(process.env.RAZORPAY_KEY_ID || '').trim();
  if (
    isPlaceholder(rzpKeyId, ['rzp_test_vylo_key_2026', 'rzp_test_your_key_id']) ||
    (!rzpKeyId.startsWith('rzp_test_') && !rzpKeyId.startsWith('rzp_live_'))
  ) {
    missingOrPlaceholder.push('RAZORPAY_KEY_ID');
  }

  const rzpSecret = String(process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (isPlaceholder(rzpSecret, ['vylo_rzp_mock_secret_key_2026', 'your_razorpay_key_secret'])) {
    missingOrPlaceholder.push('RAZORPAY_KEY_SECRET');
  }

  const rzpWebhookSecret = String(process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  if (isPlaceholder(rzpWebhookSecret, ['your_razorpay_webhook_secret'])) {
    missingOrPlaceholder.push('RAZORPAY_WEBHOOK_SECRET');
  }

  if (missingOrPlaceholder.length > 0) {
    const errMsg = `[UPVANTA STARTUP FATAL] Missing or placeholder production environment variables: ${missingOrPlaceholder.join(', ')}`;
    console.error(errMsg);
    if (exitOnError) {
      process.exit(1);
    }
    return { valid: false, missingOrPlaceholder, warnings: [] };
  }

  const warnings = [];
  const { isEmailProviderConfigured } = require('./services/deliveryService');
  if (!isEmailProviderConfigured()) {
    const warn = '[UPVANTA STARTUP ADVISORY] No email provider (RESEND_API_KEY, SMTP credentials, or EMAIL_WEBHOOK_URL) is configured; real OTP/invoice emails will not be delivered.';
    console.warn(warn);
    warnings.push(warn);
  }
  const cloudinaryService = require('./services/cloudinaryService');
  if (!cloudinaryService.isConfigured()) {
    const warn = '[UPVANTA STARTUP ADVISORY] Cloudinary credentials (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET) are incomplete; persistent media uploads will reject in production.';
    console.warn(warn);
    warnings.push(warn);
  }
  if (!process.env.CORS_ORIGIN && !process.env.FRONTEND_URL) {
    const warn = '[UPVANTA STARTUP ADVISORY] CORS_ORIGIN/FRONTEND_URL is unset; only same-origin frontend deployments will pass browser CORS checks.';
    console.warn(warn);
    warnings.push(warn);
  }

  return { valid: true, missingOrPlaceholder: [], warnings };
}

// MongoDB Connection & Graceful Startup
const PORT = process.env.PORT || 5000;
const { connectDB } = require('./config/db');

async function startServer() {
  if (process.env.NODE_ENV === 'test') {
    return;
  }

  validateProductionEnvironment();
  await connectDB();

  // Seed default test users strictly outside production
  if (process.env.NODE_ENV !== 'production') {
    try {
      const User = require('./models/User');
      const Friendship = require('./models/Friendship');

      let alex = await User.findOne({ email: 'alex@vylo.com' });
      if (!alex) {
        alex = await User.create({
          name: 'Alex Johnson',
          email: 'alex@vylo.com',
          mobile: '+1234567890',
          password: 'Password123',
          channelName: '@alexjohnson'
        });
        console.log('[VYLO] Seeded test user: alex@vylo.com (Password: Password123)');
      }

      let mohamed = await User.findOne({ email: 'mohamednowfel582@vylo.com' });
      if (!mohamed) {
        mohamed = await User.create({
          name: 'Mohamed Nowfel',
          email: 'mohamednowfel582@vylo.com',
          mobile: '+1987654321',
          password: 'Password123',
          channelName: '@mohamednowfel'
        });
        console.log('[VYLO] Seeded test user: mohamednowfel582@vylo.com (Password: Password123)');
      }

      // Seed pending friend request from Alex to Mohamed if no relationship exists
      if (alex && mohamed && Friendship.findOne) {
        const existingRel = await Friendship.findOne({
          $or: [
            { requester: alex._id, recipient: mohamed._id },
            { requester: mohamed._id, recipient: alex._id }
          ]
        });
        if (!existingRel) {
          await Friendship.create({
            requester: alex._id,
            recipient: mohamed._id,
            status: 'PENDING'
          });
          console.log('[VYLO] Seeded pending friend request: Alex -> Mohamed');
        }
      }
    } catch (seedErr) {
      console.error('Error seeding test user:', seedErr.message);
    }
  }

  app.listen(PORT, () => {
    console.log(`VYLO Server running on port ${PORT}`);
  });
}

startServer();

app.validateProductionEnvironment = validateProductionEnvironment;

module.exports = app;
