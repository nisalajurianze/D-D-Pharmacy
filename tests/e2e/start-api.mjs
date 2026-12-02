import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

const mongo = await MongoMemoryServer.create();

try {
  const mongoUri = mongo.getUri('pharmacy-e2e');
  Object.assign(process.env, {
    NODE_ENV: 'test',
    MONGODB_URI: mongoUri,
    JWT_SECRET: randomBytes(48).toString('hex'),
    STORE_CLIENT_URL: 'http://localhost:5173',
    ADMIN_CLIENT_URL: 'http://localhost:5174',
    CLOUDINARY_CLOUD_NAME: 'test',
    CLOUDINARY_API_KEY: 'test',
    CLOUDINARY_API_SECRET: 'test',
    RESEND_API_KEY: 'test',
    REDIS_URL: '',
    TURNSTILE_SITE_KEY: '',
    TURNSTILE_SECRET_KEY: '',
    LOG_LEVEL: 'error',
  });

  await mongoose.connect(mongoUri);
  const { autoSeedDevData } = await import('../../api/src/scripts/autoSeed.js');
  const { Product } = await import('../../api/src/models/Product.js');
  await autoSeedDevData();
  await Product.updateMany(
    { 'images.0': { $exists: true } },
    { $set: { 'images.$[].url': '/placeholder.svg' } }
  );

  const { app } = await import('../../api/src/app.js');
  const { initializeRealtime, closeRealtime } = await import('../../api/src/services/realtimeService.js');
  const server = app.listen(5000, 'localhost');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  initializeRealtime(server);

  async function shutdown() {
    try {
      await closeRealtime();
    } finally {
      await mongoose.disconnect();
      await mongo.stop();
    }
  }

  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
} catch (error) {
  await mongoose.disconnect();
  await mongo.stop();
  throw error;
}
