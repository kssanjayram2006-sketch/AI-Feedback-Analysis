const { GoogleGenAI } = require('@google/genai');

const DEFAULT_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

/**
 * Lazily create a GoogleGenAI client using GEMINI_API_KEY.
 * Returns null if no API key is configured.
 */
const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    return null;
  }
  return new GoogleGenAI({ apiKey: apiKey.trim() });
};

/**
 * Check whether an error looks like an API rate limit / quota error.
 */
const isRateLimitError = (error) => {
  if (!error) return false;
  const status = error.status || error.statusCode;
  const msg = String(error.message || '').toLowerCase();
  return status === 429 || msg.includes('rate limit') || msg.includes('quota') || msg.includes('429');
};

/**
 * Generate text from Google Gemini API with graceful error & rate-limit handling.
 */
const generateText = async (prompt, options = {}) => {
  const client = getGeminiClient();

  if (!client) {
    return {
      success: false,
      text: null,
      isRateLimited: false,
      error: 'GEMINI_API_KEY is not configured.',
    };
  }

  try {
    const response = await client.models.generateContent({
      model: options.model || DEFAULT_MODEL,
      contents: prompt,
    });

    const text = response && typeof response.text === 'string' ? response.text.trim() : '';

    if (!text) {
      return {
        success: false,
        text: null,
        isRateLimited: false,
        error: 'Gemini returned an empty response.',
      };
    }

    return {
      success: true,
      text,
      isRateLimited: false,
      error: null,
    };
  } catch (error) {
    const rateLimited = isRateLimitError(error);
    console.error(
      rateLimited
        ? 'Gemini API rate limit reached; using fallback.'
        : `Gemini API error: ${error.message}`
    );

    return {
      success: false,
      text: null,
      isRateLimited: rateLimited,
      error: error.message || 'Gemini API request failed.',
    };
  }
};

/**
 * Safely extract and parse JSON from a Gemini response (strips markdown fences if present).
 */
const parseJsonResponse = (rawText) => {
  if (!rawText || typeof rawText !== 'string') {
    return null;
  }

  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
};

module.exports = {
  DEFAULT_MODEL,
  getGeminiClient,
  generateText,
  parseJsonResponse,
};
