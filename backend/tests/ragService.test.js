jest.mock('../services/geminiService', () => ({
  generateText: jest.fn(),
  parseJsonResponse: jest.fn(),
}));

const geminiService = require('../services/geminiService');
const {
  tokenize,
  cosineSimilarity,
  retrieveRelevantFeedback,
  answerQuestionWithRag,
} = require('../services/ragService');

const sampleFeedback = [
  {
    _id: 'fb1',
    category: 'Hostel Facilities',
    rating: 2,
    sentiment: 'Negative',
    description: 'Hostel wifi router disconnects constantly in Block B.',
    summary: 'Frequent Wi-Fi disconnections in Hostel Block B.',
    identifiedIssue: 'Unstable Wi-Fi in Block B',
    keywords: ['wifi', 'router', 'hostel'],
    recommendations: ['Replace faulty access points'],
  },
  {
    _id: 'fb2',
    category: 'Food and Canteen',
    rating: 4,
    sentiment: 'Positive',
    description: 'Canteen lunch menu has improved and hygiene is good.',
    summary: 'Positive review of canteen hygiene and lunch menu.',
    identifiedIssue: 'No major issue reported',
    keywords: ['canteen', 'lunch', 'hygiene'],
    recommendations: ['Maintain current food quality'],
  },
  {
    _id: 'fb3',
    category: 'Library',
    rating: 1,
    sentiment: 'Negative',
    description: 'Library lacks enough textbooks for semester exams and AC is broken.',
    summary: 'Shortage of exam textbooks and broken AC in library.',
    identifiedIssue: 'Textbook shortage and faulty AC',
    keywords: ['library', 'textbooks', 'exams'],
    recommendations: ['Order additional exam reference books'],
  },
];

describe('ragService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('tokenize removes punctuation and stop words', () => {
    const tokens = tokenize('What are the main Wi-Fi issues in the hostel?');
    expect(tokens).toEqual(['main', 'wi', 'fi', 'issues', 'hostel']);
  });

  test('cosineSimilarity returns 1 for identical vectors and 0 for orthogonal vectors', () => {
    const v1 = new Map([['wifi', 2], ['hostel', 1]]);
    const v2 = new Map([['wifi', 2], ['hostel', 1]]);
    const v3 = new Map([['canteen', 3]]);

    expect(cosineSimilarity(v1, v2)).toBeCloseTo(1, 5);
    expect(cosineSimilarity(v1, v3)).toBe(0);
  });

  test('retrieveRelevantFeedback ranks matching feedback highest', () => {
    const matches = retrieveRelevantFeedback('wifi issues in hostel', sampleFeedback, 3);

    expect(matches.length).toBeGreaterThan(0);
    expect(matches[0].item._id).toBe('fb1');
    expect(matches[0].similarityScore).toBeGreaterThan(0);
  });

  test('answerQuestionWithRag uses Gemini when available and returns sources', async () => {
    geminiService.generateText.mockResolvedValue({
      success: true,
      text: 'Students in Hostel Block B reported frequent Wi-Fi router disconnections.',
    });

    const result = await answerQuestionWithRag('What wifi problems exist in the hostel?', sampleFeedback);

    expect(geminiService.generateText).toHaveBeenCalledTimes(1);
    expect(result.answerSource).toBe('gemini');
    expect(result.answer).toContain('Block B');
    expect(result.totalDocumentsSearched).toBe(3);
    expect(result.sources[0].id).toBe('fb1');
  });

  test('answerQuestionWithRag falls back cleanly when Gemini fails', async () => {
    geminiService.generateText.mockResolvedValue({
      success: false,
      text: null,
      error: 'API unavailable',
    });

    const result = await answerQuestionWithRag('library textbooks', sampleFeedback);

    expect(result.answerSource).toBe('fallback');
    expect(result.sources[0].id).toBe('fb3');
    expect(result.answer).toContain('Library');
  });

  test('answerQuestionWithRag handles empty corpus and unmatched queries', async () => {
    const emptyRes = await answerQuestionWithRag('anything', []);
    expect(emptyRes.sources).toEqual([]);
    expect(emptyRes.totalDocumentsSearched).toBe(0);

    const noMatchRes = await answerQuestionWithRag('swimming pool olympics', sampleFeedback);
    expect(noMatchRes.sources).toEqual([]);
    expect(noMatchRes.totalDocumentsSearched).toBe(3);
    expect(geminiService.generateText).not.toHaveBeenCalled();
  });
});
