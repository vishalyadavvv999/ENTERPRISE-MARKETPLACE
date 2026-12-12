import crypto from 'crypto';

const ephemeralJwtSecret = crypto.randomBytes(32).toString('hex');

export const ENV = {
  port: Number(process.env.PORT) || 3000,
  isProd: process.env.NODE_ENV === 'production',
  mongodbUri: (process.env.MONGODB_URI || '').trim(),
  jwtSecret: (process.env.JWT_SECRET || '').trim() || ephemeralJwtSecret,
  freeMarketplaceLaunch: process.env.FREE_MARKETPLACE_LAUNCH !== 'false',
  allowDemoAuth: process.env.ALLOW_DEMO_AUTH !== 'false',
  corsOrigins: (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  razorpayKeyId: (process.env.RAZORPAY_KEY_ID || '').trim(),
  razorpayKeySecret: (process.env.RAZORPAY_KEY_SECRET || '').trim(),
};

