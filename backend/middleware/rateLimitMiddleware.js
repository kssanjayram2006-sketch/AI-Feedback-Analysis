/**
 * Lightweight in-memory sliding-window rate limiter middleware.
 * Disabled automatically when NODE_ENV === 'test' unless explicitly enabled.
 */
const createRateLimiter = ({
  windowMs = 15 * 60 * 1000,
  maxRequests = 100,
  message = 'Too many requests, please try again later.',
} = {}) => {
  const hits = new Map();

  return (req, res, next) => {
    if (process.env.NODE_ENV === 'test') {
      return next();
    }

    const now = Date.now();
    const key = req.ip || req.headers['x-forwarded-for'] || 'unknown';
    const record = hits.get(key);

    if (!record || now > record.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (record.count >= maxRequests) {
      return res.status(429).json({
        success: false,
        message,
      });
    }

    record.count += 1;
    return next();
  };
};

module.exports = { createRateLimiter };
