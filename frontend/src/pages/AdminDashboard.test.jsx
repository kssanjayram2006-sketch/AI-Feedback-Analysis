import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminDashboard from './AdminDashboard';
import { adminApi, feedbackApi } from '../services/api';

jest.mock('react-chartjs-2', () => ({
  Doughnut: () => <div data-testid="mock-doughnut-chart" />,
  Bar: () => <div data-testid="mock-bar-chart" />,
}));

jest.mock('../services/api', () => ({
  feedbackApi: {
    getCategories: jest.fn(),
    getAllFeedback: jest.fn(),
    deleteFeedback: jest.fn(),
  },
  adminApi: {
    getDashboard: jest.fn(),
    getCategoryReport: jest.fn(),
    askQuestion: jest.fn(),
  },
}));

describe('AdminDashboard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    feedbackApi.getCategories.mockResolvedValue({
      categories: ['Hostel Facilities', 'Library'],
    });
    adminApi.getDashboard.mockResolvedValue({
      cached: true,
      aiSummarySource: 'gemini',
      stats: {
        totalFeedback: 8,
        positiveCount: 5,
        neutralCount: 1,
        negativeCount: 2,
        averageRating: 4.1,
        sentimentDistribution: { Positive: 5, Neutral: 1, Negative: 2 },
        categoryBreakdown: [
          { category: 'Hostel Facilities', count: 3, averageRating: 2.7 },
          { category: 'Library', count: 5, averageRating: 4.8 },
        ],
        frequentlyReportedIssues: [{ issue: 'Slow hostel Wi-Fi', count: 2 }],
        recommendations: ['Upgrade hostel routers'],
        overallSummary: 'Overall campus satisfaction is strong, with hostel Wi-Fi needing attention.',
      },
    });
    adminApi.getCategoryReport.mockResolvedValue({
      cached: false,
      report: {
        totalFeedback: 3,
        averageRating: 2.7,
        sentimentDistribution: { Positive: 0, Neutral: 1, Negative: 2 },
      },
    });
    feedbackApi.getAllFeedback.mockResolvedValue({
      feedback: [
        {
          _id: 'fb-1',
          userId: { name: 'Riya' },
          category: 'Hostel Facilities',
          rating: 2,
          sentiment: 'Negative',
          description: 'Wi-Fi drops every evening.',
          identifiedIssue: 'Slow hostel Wi-Fi',
        },
      ],
    });
  });

  test('renders analytics, charts, and answers admin RAG questions', async () => {
    const user = userEvent.setup();
    adminApi.askQuestion.mockResolvedValue({
      answerSource: 'gemini',
      totalDocumentsSearched: 8,
      answer: 'Two students reported evening Wi-Fi disconnections in Hostel Facilities.',
      sources: [
        {
          id: 'fb-1',
          category: 'Hostel Facilities',
          rating: 2,
          sentiment: 'Negative',
          identifiedIssue: 'Slow hostel Wi-Fi',
          similarityScore: 0.87,
        },
      ],
    });

    render(<AdminDashboard />);

    expect(await screen.findByText(/Admin Analytics Dashboard/i)).toBeInTheDocument();
    expect(screen.getByText('Redis Cache Hit')).toBeInTheDocument();
    expect(screen.getByTestId('mock-doughnut-chart')).toBeInTheDocument();
    expect(screen.getByTestId('mock-bar-chart')).toBeInTheDocument();
    expect(screen.getByText(/Upgrade hostel routers/i)).toBeInTheDocument();

    await user.type(
      screen.getByLabelText(/Ask AI Feedback Assistant/i),
      'What are the main Wi-Fi complaints?'
    );
    await user.click(screen.getByRole('button', { name: /Ask AI/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Two students reported evening Wi-Fi disconnections in Hostel Facilities\./i)
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/Relevance: 87%/i)).toBeInTheDocument();
  });
});
