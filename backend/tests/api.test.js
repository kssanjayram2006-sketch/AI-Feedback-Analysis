process.env.JWT_SECRET = 'test-jwt-secret-for-jest';

jest.mock('../models/User', () => ({
  findById: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
}));

jest.mock('../models/Feedback', () => {
  const categories = [
    'Teaching and Faculty',
    'Infrastructure',
    'Hostel Facilities',
    'Food and Canteen',
    'Transportation',
    'Library',
    'General Feedback',
  ];
  return {
    CATEGORIES: categories,
    create: jest.fn(),
    find: jest.fn(),
    findById: jest.fn(),
  };
});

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

const adminToken = jwt.sign({ id: 'admin-1', role: 'admin' }, process.env.JWT_SECRET);
const studentToken = jwt.sign({ id: 'student-1', role: 'student' }, process.env.JWT_SECRET);

const mockQueryChain = (items) => ({
  populate: jest.fn().mockReturnValue({
    sort: jest.fn().mockResolvedValue(items),
  }),
  sort: jest.fn().mockReturnValue({
    lean: jest.fn().mockResolvedValue(items),
  }),
});

describe('Backend API endpoints', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    cacheService.getCache.mockResolvedValue(null);
    cacheService.setCache.mockResolvedValue(true);
    cacheService.invalidateAdminAnalyticsCache.mockResolvedValue(true);
  });

  test('GET /api/health returns service and cache status', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.services).toHaveProperty('database');
    expect(res.body.services).toHaveProperty('cache');
  });

  test('GET /api/categories returns supported feedback categories', async () => {
    const res = await request(app).get('/api/categories');

    expect(res.status).toBe(200);
    expect(res.body.categories).toContain('Teaching and Faculty');
    expect(res.body.categories).toContain('Library');
  });

  test('Admin routes reject unauthenticated and non-admin users', async () => {
    const unauth = await request(app).get('/api/admin/dashboard');
    expect(unauth.status).toBe(401);

    User.findById.mockResolvedValue({ _id: 'student-1', role: 'student', name: 'Student' });
    const forbidden = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(forbidden.status).toBe(403);
  });

  test('POST /api/feedback creates analyzed feedback and invalidates admin cache', async () => {
    User.findById.mockResolvedValue({ _id: 'student-1', role: 'student', name: 'Student' });
    geminiService.generateText.mockResolvedValue({ success: false, text: null });
    Feedback.create.mockResolvedValue({
      _id: 'fb-100',
      category: 'Library',
      rating: 4,
      description: 'Extended library hours help during exams.',
      sentiment: 'Positive',
    });

    const res = await request(app)
      .post('/api/feedback')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        category: 'Library',
        rating: 4,
        description: 'Extended library hours help during exams.',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(cacheService.invalidateAdminAnalyticsCache).toHaveBeenCalledTimes(1);
  });

  test('GET /api/admin/dashboard serves cached payload on hit and caches on miss', async () => {
    User.findById.mockResolvedValue({ _id: 'admin-1', role: 'admin', name: 'Admin' });

    const feedbackItems = [
      {
        _id: 'fb-1',
        category: 'Hostel Facilities',
        rating: 2,
        sentiment: 'Negative',
        description: 'Slow wifi in hostel rooms.',
        summary: 'Slow hostel wifi.',
        identifiedIssue: 'Slow hostel wifi',
        recommendations: ['Upgrade access points'],
      },
    ];
    Feedback.find.mockReturnValue(mockQueryChain(feedbackItems));
    geminiService.generateText.mockResolvedValue({ success: false, text: null });

    const missRes = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(missRes.status).toBe(200);
    expect(missRes.body.cached).toBe(false);
    expect(missRes.body.stats.totalFeedback).toBe(1);
    expect(cacheService.setCache).toHaveBeenCalledTimes(1);

    cacheService.getCache.mockResolvedValueOnce({
      aiSummarySource: 'gemini',
      stats: missRes.body.stats,
    });

    const hitRes = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(hitRes.status).toBe(200);
    expect(hitRes.body.cached).toBe(true);
    expect(hitRes.body.aiSummarySource).toBe('gemini');
    expect(Feedback.find).toHaveBeenCalledTimes(1);
  });

  test('POST /api/admin/ask validates input and returns RAG answer with sources', async () => {
    User.findById.mockResolvedValue({ _id: 'admin-1', role: 'admin', name: 'Admin' });

    const invalidRes = await request(app)
      .post('/api/admin/ask')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ question: 'hi' });
    expect(invalidRes.status).toBe(400);

    const feedbackItems = [
      {
        _id: 'fb-9',
        category: 'Hostel Facilities',
        rating: 2,
        sentiment: 'Negative',
        description: 'Hostel wifi disconnects frequently at night.',
        summary: 'Nightly wifi drops in hostel.',
        identifiedIssue: 'Frequent wifi disconnects',
        keywords: ['wifi', 'hostel'],
      },
    ];
    Feedback.find.mockReturnValue(mockQueryChain(feedbackItems));
    geminiService.generateText.mockResolvedValue({
      success: true,
      text: 'Students reported frequent hostel Wi-Fi disconnections at night.',
    });

    const validRes = await request(app)
      .post('/api/admin/ask')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ question: 'Why are students complaining about hostel wifi?' });

    expect(validRes.status).toBe(200);
    expect(validRes.body.success).toBe(true);
    expect(validRes.body.answerSource).toBe('gemini');
    expect(validRes.body.sources).toHaveLength(1);
    expect(validRes.body.sources[0].id).toBe('fb-9');
  });

  test('GET /api/admin/category-report validates category and caches report', async () => {
    User.findById.mockResolvedValue({ _id: 'admin-1', role: 'admin', name: 'Admin' });

    const badRes = await request(app)
      .get('/api/admin/category-report?category=Unknown')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(badRes.status).toBe(400);

    Feedback.find.mockReturnValue(
      mockQueryChain([
        {
          _id: 'fb-2',
          category: 'Library',
          rating: 5,
          sentiment: 'Positive',
          description: 'Quiet study zone and helpful librarians.',
          identifiedIssue: 'No major issue reported',
          recommendations: ['Keep extended hours'],
        },
      ])
    );

    const missRes = await request(app)
      .get('/api/admin/category-report?category=Library')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(missRes.status).toBe(200);
    expect(missRes.body.cached).toBe(false);
    expect(missRes.body.report.totalFeedback).toBe(1);
    expect(cacheService.setCache).toHaveBeenCalledWith(
      'admin:category:Library',
      expect.objectContaining({ totalFeedback: 1 })
    );

    cacheService.getCache.mockResolvedValueOnce(missRes.body.report);
    const hitRes = await request(app)
      .get('/api/admin/category-report?category=Library')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(hitRes.status).toBe(200);
    expect(hitRes.body.cached).toBe(true);
    expect(Feedback.find).toHaveBeenCalledTimes(1);
  });
});
