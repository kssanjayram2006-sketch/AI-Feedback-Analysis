const Feedback = require('../models/Feedback');
const { generateOverallSummary } = require('../services/sentimentService');
const { answerQuestionWithRag } = require('../services/ragService');
const {
  DASHBOARD_CACHE_KEY,
  getCategoryCacheKey,
  getCache,
  setCache,
} = require('../services/cacheService');

/**
 * Compute aggregate statistics from an array of feedback documents.
 */
const buildDashboardStats = (feedbackList) => {
  const totalFeedback = feedbackList.length;

  const sentimentCounts = {
    Positive: 0,
    Negative: 0,
    Neutral: 0,
  };

  const categoryCounts = {};
  for (const cat of Feedback.CATEGORIES) {
    categoryCounts[cat] = { count: 0, totalRating: 0, averageRating: 0 };
  }

  let ratingSum = 0;
  const issueMap = new Map();
  const recommendationSet = new Set();

  for (const item of feedbackList) {
    ratingSum += Number(item.rating) || 0;

    if (sentimentCounts[item.sentiment] !== undefined) {
      sentimentCounts[item.sentiment] += 1;
    }

    if (categoryCounts[item.category]) {
      categoryCounts[item.category].count += 1;
      categoryCounts[item.category].totalRating += Number(item.rating) || 0;
    }

    if (item.identifiedIssue && item.identifiedIssue.trim()) {
      const key = item.identifiedIssue.trim();
      issueMap.set(key, (issueMap.get(key) || 0) + 1);
    }

    if (Array.isArray(item.recommendations)) {
      for (const rec of item.recommendations) {
        if (rec && rec.trim()) {
          recommendationSet.add(rec.trim());
        }
      }
    }
  }

  const categoryBreakdown = Object.entries(categoryCounts).map(([category, data]) => ({
    category,
    count: data.count,
    averageRating: data.count > 0 ? Number((data.totalRating / data.count).toFixed(2)) : 0,
  }));

  const frequentlyReportedIssues = Array.from(issueMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([issue, count]) => ({ issue, count }));

  const averageRating = totalFeedback > 0 ? Number((ratingSum / totalFeedback).toFixed(2)) : 0;

  return {
    totalFeedback,
    positiveCount: sentimentCounts.Positive,
    negativeCount: sentimentCounts.Negative,
    neutralCount: sentimentCounts.Neutral,
    averageRating,
    sentimentDistribution: sentimentCounts,
    categoryBreakdown,
    recentFeedback: feedbackList.slice(0, 5),
    frequentlyReportedIssues,
    recommendations: Array.from(recommendationSet).slice(0, 6),
    overallSummary:
      totalFeedback === 0
        ? 'No feedback has been submitted yet.'
        : `Collected ${totalFeedback} feedback submissions with an average rating of ${averageRating}/5 (${sentimentCounts.Positive} Positive, ${sentimentCounts.Neutral} Neutral, ${sentimentCounts.Negative} Negative).`,
  };
};

// GET /api/admin/dashboard
const getDashboardStats = async (req, res, next) => {
  try {
    const bypassCache = req.query?.refresh === 'true';

    if (!bypassCache) {
      const cachedPayload = await getCache(DASHBOARD_CACHE_KEY);
      if (cachedPayload && cachedPayload.stats) {
        return res.status(200).json({
          success: true,
          cached: true,
          aiSummarySource: cachedPayload.aiSummarySource || 'fallback',
          stats: cachedPayload.stats,
        });
      }
    }

    const feedbackList = await Feedback.find()
      .populate('userId', 'name email')
      .sort({ createdAt: -1 });

    const stats = buildDashboardStats(feedbackList);
    const aiOverview = await generateOverallSummary(feedbackList);

    stats.overallSummary = aiOverview.overallSummary;
    if (aiOverview.recommendations.length > 0) {
      stats.recommendations = aiOverview.recommendations;
    }

    await setCache(DASHBOARD_CACHE_KEY, {
      aiSummarySource: aiOverview.source,
      stats,
    });

    return res.status(200).json({
      success: true,
      cached: false,
      aiSummarySource: aiOverview.source,
      stats,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/admin/category-report?category=...
const getCategoryReport = async (req, res, next) => {
  try {
    const { category, refresh } = req.query || {};

    if (!category || !Feedback.CATEGORIES.includes(category)) {
      return res.status(400).json({
        success: false,
        message: `Please provide a valid category: ${Feedback.CATEGORIES.join(', ')}.`,
      });
    }

    const cacheKey = getCategoryCacheKey(category);
    if (refresh !== 'true') {
      const cachedReport = await getCache(cacheKey);
      if (cachedReport) {
        return res.status(200).json({
          success: true,
          cached: true,
          category,
          report: cachedReport,
        });
      }
    }

    const feedbackList = await Feedback.find({ category })
      .populate('userId', 'name email')
      .sort({ createdAt: -1 });

    const stats = buildDashboardStats(feedbackList);
    const report = {
      totalFeedback: stats.totalFeedback,
      averageRating: stats.averageRating,
      sentimentDistribution: stats.sentimentDistribution,
      frequentlyReportedIssues: stats.frequentlyReportedIssues,
      recommendations: stats.recommendations,
      recentFeedback: feedbackList.slice(0, 10),
    };

    await setCache(cacheKey, report);

    return res.status(200).json({
      success: true,
      cached: false,
      category,
      report,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/admin/ask
const askFeedbackQuestion = async (req, res, next) => {
  try {
    const { question, category, topK } = req.body || {};

    if (typeof question !== 'string' || question.trim().length < 3) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a question with at least 3 characters.',
      });
    }

    const trimmedQuestion = question.trim();
    if (trimmedQuestion.length > 500) {
      return res.status(400).json({
        success: false,
        message: 'Question cannot exceed 500 characters.',
      });
    }

    const filter = {};
    if (category && category !== 'All') {
      if (!Feedback.CATEGORIES.includes(category)) {
        return res.status(400).json({
          success: false,
          message: `Invalid category filter. Allowed values: ${Feedback.CATEGORIES.join(', ')}.`,
        });
      }
      filter.category = category;
    }

    const parsedTopK = topK !== undefined ? Number(topK) : 5;
    const feedbackList = await Feedback.find(filter)
      .sort({ createdAt: -1 })
      .lean();

    const ragResult = await answerQuestionWithRag(trimmedQuestion, feedbackList, {
      topK: Number.isInteger(parsedTopK) ? parsedTopK : 5,
    });

    return res.status(200).json({
      success: true,
      question: trimmedQuestion,
      ...ragResult,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getDashboardStats,
  getCategoryReport,
  askFeedbackQuestion,
  buildDashboardStats,
};
