jest.mock('../config/redis', () => ({
  getRedisClient: jest.fn(),
  getRedisStatus: jest.fn(() => 'not_configured'),
}));

const { getRedisClient } = require('../config/redis');
const {
  DASHBOARD_CACHE_KEY,
  getCategoryCacheKey,
  getCache,
  setCache,
  delCache,
  invalidateAdminAnalyticsCache,
} = require('../services/cacheService');

describe('cacheService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('fails open gracefully when Redis client is unavailable', async () => {
    getRedisClient.mockReturnValue(null);

    expect(await getCache(DASHBOARD_CACHE_KEY)).toBeNull();
    expect(await setCache(DASHBOARD_CACHE_KEY, { total: 1 })).toBe(false);
    expect(await delCache(DASHBOARD_CACHE_KEY)).toBe(false);
    expect(await invalidateAdminAnalyticsCache()).toBe(false);
  });

  test('reads, writes, and invalidates dashboard and category cache entries', async () => {
    const mockClient = {
      get: jest.fn().mockResolvedValue(JSON.stringify({ totalFeedback: 4 })),
      set: jest.fn().mockResolvedValue('OK'),
      del: jest.fn().mockResolvedValue(2),
      scanIterator: jest.fn().mockImplementation(async function* () {
        yield getCategoryCacheKey('Library');
      }),
    };
    getRedisClient.mockReturnValue(mockClient);

    const cached = await getCache(DASHBOARD_CACHE_KEY);
    expect(cached).toEqual({ totalFeedback: 4 });

    const written = await setCache(DASHBOARD_CACHE_KEY, { totalFeedback: 5 }, 120);
    expect(written).toBe(true);
    expect(mockClient.set).toHaveBeenCalledWith(
      DASHBOARD_CACHE_KEY,
      JSON.stringify({ totalFeedback: 5 }),
      { EX: 120 }
    );

    const invalidated = await invalidateAdminAnalyticsCache();
    expect(invalidated).toBe(true);
    expect(mockClient.del).toHaveBeenCalledWith([
      DASHBOARD_CACHE_KEY,
      'admin:category:Library',
    ]);
  });
});
