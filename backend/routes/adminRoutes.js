const express = require('express');
const {
  getDashboardStats,
  getCategoryReport,
  askFeedbackQuestion,
} = require('../controllers/adminController');
const { protect, authorize } = require('../middleware/authMiddleware');
const { createRateLimiter } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

const ragLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 30,
  message: 'Too many AI assistant queries. Please wait before asking more questions.',
});

// All admin endpoints require authentication and admin role
router.use(protect, authorize('admin'));

router.get('/dashboard', getDashboardStats);
router.get('/category-report', getCategoryReport);
router.post('/ask', ragLimiter, askFeedbackQuestion);

module.exports = router;


















