const Feedback = require('../models/Feedback');
const { analyzeFeedback } = require('../services/sentimentService');
const { invalidateAdminAnalyticsCache } = require('../services/cacheService');

/**
 * Escape special regex characters in user-supplied search strings.
 */
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// POST /api/feedback
const submitFeedback = async (req, res, next) => {
  try {
    const { category, rating, description } = req.body || {};

    if (!category || !Feedback.CATEGORIES.includes(category)) {
      return res.status(400).json({
        success: false,
        message: `Category must be one of: ${Feedback.CATEGORIES.join(', ')}.`,
      });
    }

    const numericRating = Number(rating);
    if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({
        success: false,
        message: 'Rating must be a whole number between 1 and 5.',
      });
    }

    if (typeof description !== 'string' || description.trim().length < 5) {
      return res.status(400).json({
        success: false,
        message: 'Feedback description must be at least 5 characters long.',
      });
    }

    const trimmedDescription = description.trim();
    const analysis = await analyzeFeedback({
      category,
      rating: numericRating,
      description: trimmedDescription,
    });

    const feedback = await Feedback.create({
      userId: req.user._id,
      category,
      rating: numericRating,
      description: trimmedDescription,
      sentiment: analysis.sentiment,
      summary: analysis.summary,
      keywords: analysis.keywords,
      identifiedIssue: analysis.identifiedIssue,
      recommendations: analysis.recommendations,
      satisfactionLevel: analysis.satisfactionLevel,
      aiAnalyzed: analysis.source === 'gemini',
    });

    await invalidateAdminAnalyticsCache();

    return res.status(201).json({
      success: true,
      message: 'Feedback submitted and analyzed successfully.',
      analysisSource: analysis.source,
      feedback,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/feedback/:id/analyze (Admin only - avoids redundant AI calls)
const analyzeExistingFeedback = async (req, res, next) => {
  try {
    const feedback = await Feedback.findById(req.params.id);

    if (!feedback) {
      return res.status(404).json({
        success: false,
        message: 'Feedback not found.',
      });
    }

    const forceReanalyze = req.query.force === 'true';
    if (feedback.aiAnalyzed && !forceReanalyze) {
      return res.status(200).json({
        success: true,
        skipped: true,
        message: 'Feedback has already been analyzed by AI. Returning stored analysis.',
        feedback,
      });
    }

    const analysis = await analyzeFeedback({
      category: feedback.category,
      rating: feedback.rating,
      description: feedback.description,
    });

    feedback.sentiment = analysis.sentiment;
    feedback.summary = analysis.summary;
    feedback.keywords = analysis.keywords;
    feedback.identifiedIssue = analysis.identifiedIssue;
    feedback.recommendations = analysis.recommendations;
    feedback.satisfactionLevel = analysis.satisfactionLevel;
    feedback.aiAnalyzed = analysis.source === 'gemini';

    await feedback.save();
    await invalidateAdminAnalyticsCache();

    return res.status(200).json({
      success: true,
      skipped: false,
      analysisSource: analysis.source,
      feedback,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/feedback/my
const getMyFeedback = async (req, res, next) => {
  try {
    const feedback = await Feedback.find({ userId: req.user._id }).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: feedback.length,
      feedback,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/feedback (Admin only)
const getAllFeedback = async (req, res, next) => {
  try {
    const { category, sentiment, search } = req.query || {};
    const filter = {};

    if (category && category !== 'All') {
      if (!Feedback.CATEGORIES.includes(category)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid category filter.',
        });
      }
      filter.category = category;
    }

    if (sentiment && sentiment !== 'All') {
      if (!['Positive', 'Negative', 'Neutral'].includes(sentiment)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid sentiment filter.',
        });
      }
      filter.sentiment = sentiment;
    }

    if (search && search.trim()) {
      const safePattern = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [
        { description: safePattern },
        { summary: safePattern },
        { identifiedIssue: safePattern },
      ];
    }

    const feedback = await Feedback.find(filter)
      .populate('userId', 'name email role')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: feedback.length,
      feedback,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/feedback/:id
const getFeedbackById = async (req, res, next) => {
  try {
    const feedback = await Feedback.findById(req.params.id).populate('userId', 'name email role');

    if (!feedback) {
      return res.status(404).json({
        success: false,
        message: 'Feedback not found.',
      });
    }

    const ownerId = feedback.userId?._id ? feedback.userId._id.toString() : feedback.userId.toString();
    if (req.user.role !== 'admin' && ownerId !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to view this feedback.',
      });
    }

    return res.status(200).json({
      success: true,
      feedback,
    });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/feedback/:id
const deleteFeedback = async (req, res, next) => {
  try {
    const feedback = await Feedback.findById(req.params.id);

    if (!feedback) {
      return res.status(404).json({
        success: false,
        message: 'Feedback not found.',
      });
    }

    if (req.user.role !== 'admin' && feedback.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to delete this feedback.',
      });
    }

    await feedback.deleteOne();
    await invalidateAdminAnalyticsCache();

    return res.status(200).json({
      success: true,
      message: 'Feedback deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  submitFeedback,
  analyzeExistingFeedback,
  getMyFeedback,
  getAllFeedback,
  getFeedbackById,
  deleteFeedback,
};
