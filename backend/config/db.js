const mongoose = require('mongoose');

/**
 * Connect to MongoDB with environment-aware error handling and persistence guarantee.
 * - In PRODUCTION: Strictly connects to persistent MongoDB (Atlas or local mongod).
 *   Throws a fatal error and terminates process if connection fails. In-memory mock is forbidden.
 * - In DEVELOPMENT / TEST: Connects to MongoDB if available.
 *   If MongoDB service is unavailable, activates disk-backed database store to guarantee durability.
 */
async function connectDB() {
  if (process.env.NODE_ENV === 'test') {
    // Tests manage their own database lifecycle via mockDb or MongoMemoryServer
    return;
  }

  const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/vylo';
  const isProduction = process.env.NODE_ENV === 'production';

  try {
    console.log(`[VYLO DB] Attempting connection to MongoDB (${MONGODB_URI.replace(/:([^:@]+)@/, ':****@')})...`);
    await mongoose.connect(MONGODB_URI, {
      serverSelectionTimeoutMS: 3000
    });
    console.log('[VYLO DB] MongoDB connected successfully. Persistent database storage active.');
  } catch (err) {
    if (isProduction) {
      console.error('[VYLO DB FATAL] Production MongoDB connection failed:', err.message);
      console.error('[VYLO DB FATAL] In-memory mock database store is strictly prohibited in production.');
      console.error('[VYLO DB FATAL] Please configure a valid MONGODB_URI (e.g. MongoDB Atlas connection string).');
      process.exit(1);
    }

    console.warn(`[VYLO DB WARNING] Local MongoDB connection failed (${err.message}).`);
    console.warn('[VYLO DB ADVISORY] Activating disk-backed database store (data/mock-db-store.json) for development durability.');

    const { setupMockMongoose } = require('../tests/mockDb');
    setupMockMongoose();
  }
}

module.exports = { connectDB };
