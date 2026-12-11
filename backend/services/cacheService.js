const { getRedisClient } = require('../config/redis');

const DEFAULT_TTL_SECONDS = 300;
const DASHBOARD_CACHE_KEY = 'admin:dashboard';
const CATEGORY_REPORT_PREFIX = 'admin:category:';

/**
 * Build cache key for a category report.
 */
const getCategoryCacheKey = (category) => `${CATEGORY_REPORT_PREFIX}${category}`;

/**
 * Read and parse a JSON value from Redis cache.
 * Returns null on cache miss, unconfigured Redis, or read errors.
 */
const getCache = async (key) => {
  const client = getRedisClient();
  if (!client) return null;

  try {
    const raw = await client.get(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (error) {
    console.warn(`Redis getCache error for "${key}": ${error.message}`);
    return null;
  }
};

/**
 * Store a JSON-serializable value in Redis cache with a TTL in seconds.
 * Returns true on success, false otherwise.
 */
const setCache = async (key, value, ttlSeconds = DEFAULT_TTL_SECONDS) => {
  const client = getRedisClient();
  if (!client) return false;

  try {
    await client.set(key, JSON.stringify(value), { EX: ttlSeconds });
    return true;
  } catch (error) {
    console.warn(`Redis setCache error for "${key}": ${error.message}`);
    return false;
  }
};

/**
 * Delete one or more keys from Redis cache.
 */
const delCache = async (...keys) => {
  const client = getRedisClient();
  const validKeys = keys.filter(Boolean);
  if (!client || validKeys.length === 0) return false;

  try {
    await client.del(validKeys);
    return true;
  } catch (error) {
    console.warn(`Redis delCache error: ${error.message}`);
    return false;
  }
};

/**
 * Invalidate cached admin dashboard and category report entries
 * whenever feedback data changes.
 */
const invalidateAdminAnalyticsCache = async () => {
  const client = getRedisClient();
  if (!client) return false;

  try {
    const keysToDelete = [DASHBOARD_CACHE_KEY];
    for await (const entry of client.scanIterator({ MATCH: `${CATEGORY_REPORT_PREFIX}*`, COUNT: 50 })) {
      if (Array.isArray(entry)) {
        keysToDelete.push(...entry);
      } else if (entry) {
        keysToDelete.push(entry);
      }
    }
    await client.del(keysToDelete);
    return true;
  } catch (error) {
    console.warn(`Redis cache invalidation error: ${error.message}`);
    return false;
  }
};

module.exports = {
  DEFAULT_TTL_SECONDS,
  DASHBOARD_CACHE_KEY,
  CATEGORY_REPORT_PREFIX,
  getCategoryCacheKey,
  getCache,
  setCache,
  delCache,
  invalidateAdminAnalyticsCache,
};
