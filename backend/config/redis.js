const { createClient } = require('redis');

let redisClient = null;
let isConnecting = false;

/**
 * Initialize and connect a Redis client if REDIS_URL is configured.
 * Fails open (returns null) when Redis is unconfigured or unavailable so
 * the application continues working without cache.
 */
const connectRedis = async () => {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl || !redisUrl.trim()) {
    return null;
  }

  if (redisClient && redisClient.isOpen) {
    return redisClient;
  }

  if (isConnecting) {
    return redisClient;
  }

  isConnecting = true;
  try {
    const client = createClient({
      url: redisUrl.trim(),
      socket: {
        reconnectStrategy: (retries) => {
          if (retries > 3) {
            return new Error('Redis max reconnection attempts reached');
          }
          return Math.min(retries * 200, 1000);
        },
      },
    });

    client.on('error', (err) => {
      console.error(`Redis client error: ${err.message}`);
    });

    await client.connect();
    redisClient = client;
    console.log('Redis connected');
    return redisClient;
  } catch (error) {
    console.warn(`Redis unavailable, continuing without cache: ${error.message}`);
    redisClient = null;
    return null;
  } finally {
    isConnecting = false;
  }
};

/**
 * Return the active Redis client if connected, otherwise null.
 */
const getRedisClient = () => {
  if (redisClient && redisClient.isOpen) {
    return redisClient;
  }
  return null;
};

/**
 * Report current Redis cache status for health checks.
 */
const getRedisStatus = () => {
  if (!process.env.REDIS_URL || !process.env.REDIS_URL.trim()) {
    return 'not_configured';
  }
  return getRedisClient() ? 'connected' : 'disconnected';
};

/**
 * Gracefully close the active Redis connection if open.
 */
const disconnectRedis = async () => {
  if (redisClient && redisClient.isOpen) {
    await redisClient.quit();
  }
  redisClient = null;
};

module.exports = {
  connectRedis,
  getRedisClient,
  getRedisStatus,
  disconnectRedis,
};
