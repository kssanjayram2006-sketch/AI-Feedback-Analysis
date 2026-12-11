const geminiService = require('./geminiService');

const RAG_STOP_WORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'and', 'a', 'an', 'in', 'to', 'for', 'of',
  'with', 'very', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has',
  'had', 'do', 'does', 'did', 'but', 'if', 'or', 'because', 'as', 'until',
  'while', 'this', 'that', 'these', 'those', 'it', 'its', 'they', 'their',
  'we', 'our', 'there', 'here', 'from', 'about', 'not', 'no', 'so', 'too',
  'also', 'can', 'could', 'would', 'should', 'what', 'how', 'why', 'when',
  'where', 'who', 'whom', 'tell', 'show', 'give', 'many', 'much', 'any',
  'some', 'all', 'most', 'more', 'students', 'student', 'feedback',
]);

/**
 * Tokenize text into normalized lowercase terms, removing punctuation and stop words.
 */
const tokenize = (text) => {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !RAG_STOP_WORDS.has(token));
};

/**
 * Combine key feedback fields into a single searchable text document.
 */
const buildFeedbackDocumentText = (item) => {
  const parts = [
    item.category,
    item.sentiment,
    item.description,
    item.summary,
    item.identifiedIssue,
    Array.isArray(item.keywords) ? item.keywords.join(' ') : '',
    Array.isArray(item.recommendations) ? item.recommendations.join(' ') : '',
  ];
  return parts.filter(Boolean).join(' ');
};

/**
 * Compute term frequencies (normalized by document length) for a token array.
 */
const computeTermFrequency = (tokens) => {
  const counts = new Map();
  if (!tokens || tokens.length === 0) return counts;

  for (const token of tokens) {
    counts.set(token, (counts.get(token) || 0) + 1);
  }

  const total = tokens.length;
  for (const [term, count] of counts.entries()) {
    counts.set(term, count / total);
  }
  return counts;
};

/**
 * Compute smoothed Inverse Document Frequency (IDF) across a corpus of token arrays.
 */
const computeIdf = (docsTokens) => {
  const docCount = docsTokens.length;
  const docFreq = new Map();

  for (const tokens of docsTokens) {
    const uniqueTerms = new Set(tokens);
    for (const term of uniqueTerms) {
      docFreq.set(term, (docFreq.get(term) || 0) + 1);
    }
  }

  const idf = new Map();
  for (const [term, df] of docFreq.entries()) {
    idf.set(term, Math.log((docCount + 1) / (df + 1)) + 1);
  }
  return idf;
};

/**
 * Convert a token list into a sparse TF-IDF vector using the corpus IDF map.
 */
const vectorizeTokens = (tokens, idfMap) => {
  const tf = computeTermFrequency(tokens);
  const vector = new Map();

  for (const [term, tfVal] of tf.entries()) {
    const idfVal = idfMap.get(term);
    if (idfVal) {
      vector.set(term, tfVal * idfVal);
    }
  }
  return vector;
};

/**
 * Compute cosine similarity between two sparse Map vectors.
 */
const cosineSimilarity = (vecA, vecB) => {
  if (!vecA || !vecB || vecA.size === 0 || vecB.size === 0) {
    return 0;
  }

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (const valA of vecA.values()) {
    normA += valA * valA;
  }
  for (const valB of vecB.values()) {
    normB += valB * valB;
  }

  const [smaller, larger] = vecA.size <= vecB.size ? [vecA, vecB] : [vecB, vecA];
  for (const [term, val] of smaller.entries()) {
    const otherVal = larger.get(term);
    if (otherVal) {
      dotProduct += val * otherVal;
    }
  }

  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  return denominator === 0 ? 0 : dotProduct / denominator;
};

/**
 * Retrieve the top-K feedback entries most relevant to a question
 * using TF-IDF weighting and Cosine Similarity.
 */
const retrieveRelevantFeedback = (question, feedbackList = [], topK = 5) => {
  const queryTokens = tokenize(question);
  if (queryTokens.length === 0 || !Array.isArray(feedbackList) || feedbackList.length === 0) {
    return [];
  }

  const docsTokens = feedbackList.map((item) => tokenize(buildFeedbackDocumentText(item)));
  const idfMap = computeIdf(docsTokens);
  const queryVector = vectorizeTokens(queryTokens, idfMap);

  if (queryVector.size === 0) {
    return [];
  }

  const scored = [];
  for (let i = 0; i < feedbackList.length; i += 1) {
    const docVector = vectorizeTokens(docsTokens[i], idfMap);
    const score = cosineSimilarity(queryVector, docVector);
    if (score > 0) {
      scored.push({
        item: feedbackList[i],
        similarityScore: Number(score.toFixed(4)),
      });
    }
  }

  scored.sort((a, b) => b.similarityScore - a.similarityScore);
  return scored.slice(0, Math.max(1, topK));
};

/**
 * Format a deterministic fallback answer from retrieved feedback sources
 * when Gemini API is unavailable or rate-limited.
 */
const buildFallbackRagAnswer = (question, matches) => {
  const count = matches.length;
  const sentiments = { Positive: 0, Negative: 0, Neutral: 0 };
  const categories = new Set();

  const highlights = matches.map(({ item, similarityScore }, idx) => {
    if (sentiments[item.sentiment] !== undefined) {
      sentiments[item.sentiment] += 1;
    }
    if (item.category) {
      categories.add(item.category);
    }
    const detail = item.identifiedIssue && item.identifiedIssue !== 'No major issue reported'
      ? item.identifiedIssue
      : item.summary || item.description;
    return `${idx + 1}. [${item.category} | ${item.rating}/5 | ${item.sentiment} | relevance ${similarityScore}] ${detail}`;
  });

  const categoryList = Array.from(categories).join(', ');
  return [
    `Found ${count} relevant feedback ${count === 1 ? 'entry' : 'entries'} across ${categoryList || 'feedback'} for "${question}" (${sentiments.Positive} Positive, ${sentiments.Neutral} Neutral, ${sentiments.Negative} Negative):`,
    ...highlights,
  ].join('\n');
};

/**
 * Answer an administrator's natural-language question using a TF-IDF + Cosine Similarity
 * retrieval pipeline grounded with Google Gemini (and deterministic fallback).
 */
const answerQuestionWithRag = async (question, feedbackList = [], options = {}) => {
  const topK = Number.isInteger(options.topK) ? Math.min(Math.max(options.topK, 1), 10) : 5;
  const totalDocumentsSearched = Array.isArray(feedbackList) ? feedbackList.length : 0;

  if (totalDocumentsSearched === 0) {
    return {
      answer: 'No feedback entries are available yet to answer this question.',
      sources: [],
      totalDocumentsSearched: 0,
      answerSource: 'fallback',
    };
  }

  const matches = retrieveRelevantFeedback(question, feedbackList, topK);

  if (matches.length === 0) {
    return {
      answer:
        'No feedback entries closely matched your question. Try referencing specific topics or categories such as teaching, hostel, library, canteen, transportation, or infrastructure.',
      sources: [],
      totalDocumentsSearched,
      answerSource: 'fallback',
    };
  }

  const sources = matches.map(({ item, similarityScore }) => ({
    id: item._id ? String(item._id) : undefined,
    category: item.category,
    rating: item.rating,
    sentiment: item.sentiment,
    summary: item.summary || '',
    identifiedIssue: item.identifiedIssue || '',
    description: item.description,
    similarityScore,
    createdAt: item.createdAt,
  }));

  const contextBlocks = sources.map(
    (src, idx) =>
      `[Excerpt ${idx + 1}] Category: ${src.category} | Rating: ${src.rating}/5 | Sentiment: ${src.sentiment} | Similarity: ${src.similarityScore}\n` +
      `Description: ${src.description}\n` +
      (src.identifiedIssue ? `Identified Issue: ${src.identifiedIssue}\n` : '') +
      (src.summary ? `Summary: ${src.summary}` : '')
  );

  const prompt = `You are an AI assistant helping college administrators analyze student feedback.
Answer the administrator's question using ONLY the retrieved student feedback excerpts below.
Be concise, factual, and cite specific issues or sentiment trends present in the excerpts. If the excerpts do not fully answer the question, state what is missing.

Administrator Question:
${question}

Retrieved Feedback Excerpts:
${contextBlocks.join('\n\n')}`;

  const geminiResult = await geminiService.generateText(prompt);

  if (geminiResult.success && geminiResult.text) {
    return {
      answer: geminiResult.text,
      sources,
      totalDocumentsSearched,
      answerSource: 'gemini',
    };
  }

  return {
    answer: buildFallbackRagAnswer(question, matches),
    sources,
    totalDocumentsSearched,
    answerSource: 'fallback',
  };
};

module.exports = {
  tokenize,
  buildFeedbackDocumentText,
  computeTermFrequency,
  computeIdf,
  vectorizeTokens,
  cosineSimilarity,
  retrieveRelevantFeedback,
  buildFallbackRagAnswer,
  answerQuestionWithRag,
};
