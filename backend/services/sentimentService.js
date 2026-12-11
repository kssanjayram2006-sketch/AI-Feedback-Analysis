const geminiService = require('./geminiService');

const ALLOWED_SENTIMENTS = ['Positive', 'Negative', 'Neutral'];
const ALLOWED_SATISFACTION = ['Satisfied', 'Neutral', 'Dissatisfied'];

const STOP_WORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'and', 'a', 'an', 'in', 'to', 'for', 'of',
  'with', 'very', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has',
  'had', 'do', 'does', 'did', 'but', 'if', 'or', 'because', 'as', 'until',
  'while', 'this', 'that', 'these', 'those', 'it', 'its', 'they', 'their',
  'we', 'our', 'students', 'student', 'college', 'there', 'here', 'from',
  'about', 'not', 'no', 'so', 'too', 'also', 'can', 'could', 'would', 'should',
]);

/**
 * Extract up to 5 meaningful keywords from feedback text without external NLP libraries.
 */
const extractSimpleKeywords = (text) => {
  const words = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));

  const counts = new Map();
  for (const word of words) {
    counts.set(word, (counts.get(word) || 0) + 1);
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([word]) => word);
};

/**
 * Normalize sentiment value to one of Positive | Negative | Neutral.
 */
const normalizeSentiment = (value, rating) => {
  if (typeof value === 'string') {
    const match = ALLOWED_SENTIMENTS.find(
      (item) => item.toLowerCase() === value.trim().toLowerCase()
    );
    if (match) return match;
  }
  if (rating >= 4) return 'Positive';
  if (rating <= 2) return 'Negative';
  return 'Neutral';
};

/**
 * Normalize satisfaction level to Satisfied | Neutral | Dissatisfied.
 */
const normalizeSatisfaction = (value, sentiment) => {
  if (typeof value === 'string') {
    const match = ALLOWED_SATISFACTION.find(
      (item) => item.toLowerCase() === value.trim().toLowerCase()
    );
    if (match) return match;
  }
  if (sentiment === 'Positive') return 'Satisfied';
  if (sentiment === 'Negative') return 'Dissatisfied';
  return 'Neutral';
};

/**
 * Deterministic fallback analysis used when Gemini API is unavailable or rate-limited.
 */
const buildFallbackAnalysis = ({ category, rating, description }) => {
  const sentiment = normalizeSentiment(null, Number(rating));
  const satisfactionLevel = normalizeSatisfaction(null, sentiment);
  const keywords = extractSimpleKeywords(description);
  const trimmed = String(description || '').trim();
  const shortSummary =
    trimmed.length > 140 ? `${trimmed.slice(0, 137)}...` : trimmed;

  const identifiedIssue =
    sentiment === 'Positive'
      ? 'No major issue reported'
      : `Reported concern in ${category}: ${shortSummary}`;

  const recommendations =
    sentiment === 'Positive'
      ? [`Maintain current standards in ${category}.`]
      : [
          `Review student feedback regarding ${category} and inspect the reported issue.`,
          `Share an action timeline with students for ${category} improvements.`,
        ];

  return {
    sentiment,
    summary: `[${category} | ${rating}/5] ${shortSummary}`,
    keywords,
    identifiedIssue,
    recommendations,
    satisfactionLevel,
    source: 'fallback',
  };
};

/**
 * Analyze a single student feedback entry using Google Gemini API.
 * Falls back gracefully on API failure or rate limit.
 */
const analyzeFeedback = async ({ category, rating, description }) => {
  const prompt = `You are analyzing college student feedback.
Return ONLY valid JSON (no markdown, no extra text) with these exact keys:
{
  "sentiment": "Positive" | "Negative" | "Neutral",
  "summary": "1-2 sentence concise summary",
  "keywords": ["keyword1", "keyword2", "keyword3"],
  "identifiedIssue": "Main issue identified, or 'No major issue reported' if positive",
  "recommendations": ["Actionable improvement 1", "Actionable improvement 2"],
  "satisfactionLevel": "Satisfied" | "Neutral" | "Dissatisfied"
}

Feedback Details:
- Category: ${category}
- Rating: ${rating}/5
- Description: ${description}`;

  const result = await geminiService.generateText(prompt);

  if (!result.success) {
    return buildFallbackAnalysis({ category, rating, description });
  }

  const parsed = geminiService.parseJsonResponse(result.text);
  if (!parsed || typeof parsed !== 'object') {
    return buildFallbackAnalysis({ category, rating, description });
  }

  const sentiment = normalizeSentiment(parsed.sentiment, Number(rating));
  const satisfactionLevel = normalizeSatisfaction(parsed.satisfactionLevel, sentiment);

  const keywords = Array.isArray(parsed.keywords)
    ? parsed.keywords.map((k) => String(k).trim()).filter(Boolean).slice(0, 6)
    : extractSimpleKeywords(description);

  const recommendations = Array.isArray(parsed.recommendations)
    ? parsed.recommendations.map((r) => String(r).trim()).filter(Boolean).slice(0, 4)
    : typeof parsed.recommendations === 'string' && parsed.recommendations.trim()
      ? [parsed.recommendations.trim()]
      : [];

  return {
    sentiment,
    summary:
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim()
        : buildFallbackAnalysis({ category, rating, description }).summary,
    keywords,
    identifiedIssue:
      typeof parsed.identifiedIssue === 'string' && parsed.identifiedIssue.trim()
        ? parsed.identifiedIssue.trim()
        : sentiment === 'Positive'
          ? 'No major issue reported'
          : 'General concern noted',
    recommendations:
      recommendations.length > 0
        ? recommendations
        : buildFallbackAnalysis({ category, rating, description }).recommendations,
    satisfactionLevel,
    source: 'gemini',
  };
};

/**
 * Generate an AI-powered overall summary and recommendations across recent feedback.
 */
const generateOverallSummary = async (feedbackList = []) => {
  if (!Array.isArray(feedbackList) || feedbackList.length === 0) {
    return {
      overallSummary: 'No feedback has been submitted yet.',
      recommendations: [],
      source: 'fallback',
    };
  }

  const sample = feedbackList.slice(0, 20).map((f, idx) => (
    `${idx + 1}. [${f.category} | Rating: ${f.rating}/5 | Sentiment: ${f.sentiment}] ${f.summary || f.description}`
  ));

  const prompt = `Summarize the overall college feedback below for administrators.
Return ONLY valid JSON with:
{
  "overallSummary": "2-3 sentence overview of overall sentiment, strengths, and key concerns",
  "recommendations": ["Top recommendation 1", "Top recommendation 2", "Top recommendation 3"]
}

Feedback Entries:
${sample.join('\n')}`;

  const result = await geminiService.generateText(prompt);

  if (result.success) {
    const parsed = geminiService.parseJsonResponse(result.text);
    if (parsed && typeof parsed.overallSummary === 'string' && parsed.overallSummary.trim()) {
      const recommendations = Array.isArray(parsed.recommendations)
        ? parsed.recommendations.map((r) => String(r).trim()).filter(Boolean).slice(0, 5)
        : [];
      return {
        overallSummary: parsed.overallSummary.trim(),
        recommendations,
        source: 'gemini',
      };
    }
  }

  // Deterministic fallback summary
  const total = feedbackList.length;
  const avg = (
    feedbackList.reduce((acc, item) => acc + (Number(item.rating) || 0), 0) / total
  ).toFixed(2);
  const pos = feedbackList.filter((f) => f.sentiment === 'Positive').length;
  const neg = feedbackList.filter((f) => f.sentiment === 'Negative').length;
  const neu = total - pos - neg;

  return {
    overallSummary: `Collected ${total} feedback submissions with an average rating of ${avg}/5 (${pos} Positive, ${neu} Neutral, ${neg} Negative).`,
    recommendations: [],
    source: 'fallback',
  };
};

module.exports = {
  analyzeFeedback,
  generateOverallSummary,
  buildFallbackAnalysis,
  extractSimpleKeywords,
};
