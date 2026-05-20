/**
 * Thin Redis cache helpers.
 * All keys are namespaced (e.g. "igdb:search:halo") to avoid collisions.
 *
 * Default TTLs:
 *   - Game search results   1 h  (results don't change often)
 *   - IGDB game detail      6 h  (metadata is very stable)
 *   - RAWG game detail      6 h
 */
import { redisClient } from './redis.ts';

export async function cacheGet<T>(key: string): Promise<T | null> {
  try {
    const raw = await redisClient.get(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null; // cache miss on error
  }
}

export async function cacheSet(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  try {
    await redisClient.set(key, JSON.stringify(value), { EX: ttlSeconds });
  } catch {
    // Don't throw anything on cache failure
  }
}

export async function cacheDel(key: string): Promise<void> {
  try {
    await redisClient.del(key);
  } catch {
    // Nothing to delete
  }
}

// Convenience: get from cache or compute + store
export async function cacheWrap<T>(
  key: string,
  ttlSeconds: number,
  fn: () => Promise<T>,
): Promise<T> {
  const cached = await cacheGet<T>(key);
  if (cached !== null) return cached;
  const value = await fn();
  await cacheSet(key, value, ttlSeconds);
  return value;
}
