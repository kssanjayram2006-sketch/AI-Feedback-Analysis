process.env.JWT_SECRET = 'test-jwt-secret-for-jest';

jest.mock('../models/User', () => ({
  findById: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
}));

jest.mock('../models/Feedback', () => ({
  CATEGORIES: [
    'Teaching and Faculty',
    'Infrastructure',
    'Hostel Facilities',
    'Food and Canteen',
    'Transportation',
    'Library',
    'General Feedback',
  ],
  create: jest.fn(),
  find: jest.fn(),
  findById: jest.fn(),
}));

jest.mock('../services/geminiService', () => ({
  generateText: jest.fn(),
  parseJsonResponse: jest.fn(),
}));

jest.mock('../services/cacheService', () => {
  const actual = jest.requireActual('../services/cacheService');
  return {
    ...actual,
    getCache: jest.fn(),
    setCache: jest.fn(),
    invalidateAdminAnalyticsCache: jest.fn(),
  };
});

const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../app');
const User = require('../models/User');
const Feedback = require('../models/Feedback');
const geminiService = require('../services/geminiService');
const cacheService = require('../services/cacheService');
const { createRateLimiter } = require('../middleware/rateLimitMiddleware');

const adminToken = jwt.sign({ id: 'admin-1', role: 'admin' }, process.env.JWT_SECRET);
const studentToken = jwt.sign({ id: 'student-1', role: 'student' }, process.env.JWT_SECRET);

describe('Auth & Feedback endpoints', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    cacheService.invalidateAdminAnalyticsCache.mockResolvedValue(true);
  });

  test('POST /api/auth/register creates student and rejects duplicate email', async () => {
    User.findOne.mockResolvedValueOnce(null);
    User.create.mockResolvedValueOnce({
      _id: 'u-1',
      name: 'Riya',
      email: 'riya@college.edu',
      role: 'student',
      createdAt: new Date().toISOString(),
    });

    const created = await request(app).post('/api/auth/register').send({
      name: 'Riya',
      email: 'riya@college.edu',
      password: 'password123',
    });

    expect(created.status).toBe(201);
    expect(created.body.token).toBeTruthy();
    expect(created.body.user.role).toBe('student');

    User.findOne.mockResolvedValueOnce({ _id: 'u-1' });
    const duplicate = await request(app).post('/api/auth/register').send({
      name: 'Riya',
      email: 'riya@college.edu',
      password: 'password123',
    });

    expect(duplicate.status).toBe(409);
  });

  test('POST /api/auth/login validates credentials and GET /api/auth/me returns profile', async () => {
    const comparePassword = jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const mockUser = {
      _id: 'u-2',
      name: 'Admin User',
      email: 'admin@college.edu',
      role: 'admin',
      comparePassword,
    };

    User.findOne.mockReturnValue({
      select: jest.fn().mockResolvedValue(mockUser),
    });

    const badLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@college.edu',
      password: 'wrong',
    });
    expect(badLogin.status).toBe(401);

    const goodLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@college.edu',
      password: 'correct',
    });
    expect(goodLogin.status).toBe(200);
    expect(goodLogin.body.token).toBeTruthy();

    User.findById.mockResolvedValueOnce(mockUser);
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('admin@college.edu');
  });

  test('GET /api/feedback/my and GET /api/feedback filter properly', async () => {
    User.findById.mockResolvedValue({ _id: 'student-1', role: 'student', name: 'Student' });
    Feedback.find.mockReturnValueOnce({
      sort: jest.fn().mockResolvedValue([{ _id: 'fb-1', category: 'Library' }]),
    });

    const myRes = await request(app)
      .get('/api/feedback/my')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(myRes.status).toBe(200);
    expect(myRes.body.count).toBe(1);

    User.findById.mockResolvedValue({ _id: 'admin-1', role: 'admin', name: 'Admin' });
    Feedback.find.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        sort: jest.fn().mockResolvedValue([{ _id: 'fb-2', category: 'Library', sentiment: 'Negative' }]),
      }),
    });

    const adminList = await request(app)
      .get('/api/feedback?category=Library&sentiment=Negative&search=wifi')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.count).toBe(1);
  });

  test('POST /api/feedback/:id/analyze skips if already analyzed unless force=true', async () => {
    User.findById.mockResolvedValue({ _id: 'admin-1', role: 'admin', name: 'Admin' });
    const mockFeedbackDoc = {
      _id: 'fb-10',
      category: 'Library',
      rating: 2,
      description: 'AC is broken.',
      aiAnalyzed: true,
      save: jest.fn().mockResolvedValue(true),
    };
    Feedback.findById.mockResolvedValue(mockFeedbackDoc);

    const skippedRes = await request(app)
      .post('/api/feedback/fb-10/analyze')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(skippedRes.status).toBe(200);
    expect(skippedRes.body.skipped).toBe(true);

    geminiService.generateText.mockResolvedValue({ success: false, text: null });
    const forcedRes = await request(app)
      .post('/api/feedback/fb-10/analyze?force=true')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(forcedRes.status).toBe(200);
    expect(forcedRes.body.skipped).toBe(false);
    expect(cacheService.invalidateAdminAnalyticsCache).toHaveBeenCalledTimes(1);
  });

  test('DELETE /api/feedback/:id enforces ownership and invalidates cache', async () => {
    User.findById.mockResolvedValue({ _id: 'student-1', role: 'student', name: 'Student' });
    Feedback.findById.mockResolvedValueOnce({
      _id: 'fb-other',
      userId: 'someone-else',
      deleteOne: jest.fn(),
    });

    const forbiddenRes = await request(app)
      .delete('/api/feedback/fb-other')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(forbiddenRes.status).toBe(403);

    const deleteOne = jest.fn().mockResolvedValue(true);
    Feedback.findById.mockResolvedValueOnce({
      _id: 'fb-mine',
      userId: 'student-1',
      deleteOne,
    });

    const okRes = await request(app)
      .delete('/api/feedback/fb-mine')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(okRes.status).toBe(200);
    expect(deleteOne).toHaveBeenCalledTimes(1);
    expect(cacheService.invalidateAdminAnalyticsCache).toHaveBeenCalledTimes(1);
  });

  test('rateLimitMiddleware enforces maxRequests outside test mode', () => {
    const originalEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const limiter = createRateLimiter({ windowMs: 60000, maxRequests: 2 });
      const req = { ip: '10.0.0.1', headers: {} };
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn(),
      };
      const next = jest.fn();

      limiter(req, res, next);
      limiter(req, res, next);
      limiter(req, res, next);

      expect(next).toHaveBeenCalledTimes(2);
      expect(res.status).toHaveBeenCalledWith(429);
    } finally {
      process.env.NODE_ENV = originalEnv;
    }
  });
});
