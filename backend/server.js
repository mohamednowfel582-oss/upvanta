require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');

const authRoutes = require('./routes/authRoutes');
const publicSpaceRoutes = require('./routes/publicSpaceRoutes');

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok', service: 'VYLO Backend API' });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/public-space', publicSpaceRoutes);

// Serve Frontend in Production / Bundled mode
const path = require('path');
const fs = require('fs');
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
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/vylo';

async function startServer() {
  if (process.env.NODE_ENV === 'test') {
    return;
  }

  try {
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 2500 });
    console.log('MongoDB connected successfully');
  } catch (err) {
    console.warn(`[VYLO] MongoDB connection failed (${err.message}). Activating in-memory mock database store for seamless local execution.`);
    const { setupMockMongoose } = require('./tests/mockDb');
    setupMockMongoose();
  }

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
