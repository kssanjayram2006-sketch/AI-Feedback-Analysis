jest.mock('../services/geminiService', () => ({
  generateText: jest.fn(),
  parseJsonResponse: jest.fn(),
}));

const geminiService = require('../services/geminiService');
const {
  analyzeFeedback,
  generateOverallSummary,
  extractSimpleKeywords,
} = require('../services/sentimentService');

describe('sentimentService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('extractSimpleKeywords filters stop words and returns top keywords', () => {
    const keywords = extractSimpleKeywords(
      'The hostel wifi connection keeps dropping and wifi speed is very slow during exams.'
    );
    expect(keywords).toContain('wifi');
    expect(keywords).toContain('hostel');
    expect(keywords).not.toContain('the');
    expect(keywords.length).toBeLessThanOrEqual(5);
  });

  test('analyzeFeedback uses Gemini structured output when available', async () => {
    geminiService.generateText.mockResolvedValue({
      success: true,
      text: '{"sentiment":"Negative"}',
    });
    geminiService.parseJsonResponse.mockReturnValue({
      sentiment: 'Negative',
      summary: 'Students report slow hostel Wi-Fi.',
      keywords: ['wifi', 'hostel', 'speed'],
      identifiedIssue: 'Unstable Wi-Fi in hostel blocks',
      recommendations: ['Upgrade hostel routers'],
      satisfactionLevel: 'Dissatisfied',
    });

    const result = await analyzeFeedback({
      category: 'Hostel Facilities',
      rating: 2,
      description: 'Hostel wifi disconnects every evening.',
    });

    expect(result.source).toBe('gemini');
    expect(result.sentiment).toBe('Negative');
    expect(result.satisfactionLevel).toBe('Dissatisfied');
    expect(result.identifiedIssue).toBe('Unstable Wi-Fi in hostel blocks');
    expect(result.recommendations).toEqual(['Upgrade hostel routers']);
  });

  test('analyzeFeedback falls back deterministically when Gemini fails', async () => {
    geminiService.generateText.mockResolvedValue({
      success: false,
      text: null,
      isRateLimited: true,
      error: 'Rate limit exceeded',
    });

    const result = await analyzeFeedback({
      category: 'Library',
      rating: 5,
      description: 'Quiet study rooms and helpful staff.',
    });

    expect(result.source).toBe('fallback');
    expect(result.sentiment).toBe('Positive');
    expect(result.satisfactionLevel).toBe('Satisfied');
    expect(result.identifiedIssue).toBe('No major issue reported');
  });

  test('generateOverallSummary handles empty feedback list without calling Gemini', async () => {
    const result = await generateOverallSummary([]);

    expect(geminiService.generateText).not.toHaveBeenCalled();
    expect(result.source).toBe('fallback');
    expect(result.overallSummary).toMatch(/No feedback/i);
  });
});
