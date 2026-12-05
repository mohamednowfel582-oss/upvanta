require('dotenv').config();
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

// Middlewares
app.use(cors());
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));

const path = require('path');
const fs = require('fs');
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
app.use('/uploads', express.static(uploadsDir));

// Health check
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok', service: 'UPVANTA Backend API' });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/public-space', publicSpaceRoutes);
app.use('/api/subscriptions', subscriptionRoutes);
app.use('/api/resumes', resumeRoutes);
app.use('/api/languages', languageRoutes);
app.use('/api/security', securityRoutes);

// Serve Frontend in Production / Bundled mode
const frontendDist = path.join(__dirname, '../frontend/dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

// Error Handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Server Error'
  });
});

// MongoDB Connection & Graceful Startup
const PORT = process.env.PORT || 5000;
const { connectDB } = require('./config/db');

async function startServer() {
  if (process.env.NODE_ENV === 'test') {
    return;
  }

  await connectDB();

  // Seed default test user if needed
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

  app.listen(PORT, () => {
    console.log(`VYLO Server running on port ${PORT}`);
  });
}

startServer();

module.exports = app;
