const express = require('express');
const {
  submitFeedback,
  analyzeExistingFeedback,
  getMyFeedback,
  getAllFeedback,
  getFeedbackById,
  deleteFeedback,
} = require('../controllers/feedbackController');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

// All feedback endpoints require authentication
router.use(protect);

router.post('/', submitFeedback);
router.get('/my', getMyFeedback);
router.get('/', authorize('admin'), getAllFeedback);
router.post('/:id/analyze', authorize('admin'), analyzeExistingFeedback);
router.get('/:id', getFeedbackById);
router.delete('/:id', deleteFeedback);

module.exports = router;
