import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import RagAssistant from './RagAssistant';
import { adminApi } from '../services/api';

jest.mock('../services/api', () => ({
  adminApi: {
    askQuestion: jest.fn(),
  },
}));

describe('RagAssistant', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('validates short queries and sends selected category filter', async () => {
    const user = userEvent.setup();
    adminApi.askQuestion.mockResolvedValue({
      answerSource: 'fallback',
      totalDocumentsSearched: 4,
      answer: 'Found 1 relevant feedback entry across Library.',
      sources: [],
    });

    render(<RagAssistant categories={['Library', 'Hostel Facilities']} />);

    await user.click(screen.getByRole('button', { name: /ask ai/i }));
    expect(await screen.findByText(/at least 3 characters/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/ask ai feedback assistant/i), 'library hours');
    await user.selectOptions(screen.getByLabelText(/rag category filter/i), 'Library');
    await user.click(screen.getByRole('button', { name: /ask ai/i }));

    await waitFor(() => {
      expect(adminApi.askQuestion).toHaveBeenCalledWith({
        question: 'library hours',
        category: 'Library',
        topK: 5,
      });
    });
    expect(screen.getByText(/Extractive Fallback/i)).toBeInTheDocument();
  });
});
