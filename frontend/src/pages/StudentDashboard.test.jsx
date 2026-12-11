import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import StudentDashboard from './StudentDashboard';
import { feedbackApi } from '../services/api';

jest.mock('../services/api', () => ({
  feedbackApi: {
    getCategories: jest.fn(),
    getMyFeedback: jest.fn(),
    submitFeedback: jest.fn(),
    deleteFeedback: jest.fn(),
  },
}));

describe('StudentDashboard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    feedbackApi.getCategories.mockResolvedValue({
      categories: ['Teaching and Faculty', 'Library'],
    });
    feedbackApi.getMyFeedback.mockResolvedValue({
      feedback: [
        {
          _id: 'fb-existing',
          category: 'Library',
          rating: 5,
          description: 'Quiet study areas.',
          sentiment: 'Positive',
          summary: 'Positive feedback on library study rooms.',
        },
      ],
    });
  });

  test('loads feedback history and submits new feedback with AI analysis preview', async () => {
    const user = userEvent.setup();
    feedbackApi.submitFeedback.mockResolvedValue({
      analysisSource: 'gemini',
      feedback: {
        _id: 'fb-new',
        category: 'Teaching and Faculty',
        rating: 4,
        description: 'Professors explain concepts clearly with real examples.',
        sentiment: 'Positive',
        summary: 'Student appreciates clear explanations by faculty.',
        identifiedIssue: 'No major issue reported',
        keywords: ['professors', 'concepts'],
      },
    });

    render(<StudentDashboard />);

    expect(await screen.findByText(/Quiet study areas\./i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '4 ★' }));
    await user.type(
      screen.getByLabelText(/description/i),
      'Professors explain concepts clearly with real examples.'
    );
    await user.click(screen.getByRole('button', { name: /submit feedback/i }));

    await waitFor(() => {
      expect(screen.getByText(/latest ai analysis/i)).toBeInTheDocument();
    });

    expect(feedbackApi.submitFeedback).toHaveBeenCalledWith({
      category: 'Teaching and Faculty',
      rating: 4,
      description: 'Professors explain concepts clearly with real examples.',
    });
    expect(
      screen.getAllByText(/Student appreciates clear explanations by faculty\./i)
    ).toHaveLength(2);
  });
});
