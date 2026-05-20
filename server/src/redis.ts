import { createClient } from 'redis';

const url = process.env.REDIS_URL || 'redis://localhost:6379';

export const redisClient = createClient({ url });

redisClient.on('error', err => console.error('Redis error:', err));

export async function connectRedis() {
  await redisClient.connect();
  console.log('Redis connected:', url.replace(/:\/\/.*@/, '://***@')); // mask credentials if present
}
