import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { AppRoutes } from './App';
import { authApi } from './services/api';

jest.mock('./services/api', () => ({
  TOKEN_KEY: 'feedback_auth_token',
  authApi: {
    login: jest.fn(),
    registerStudent: jest.fn(),
    registerAdmin: jest.fn(),
    getMe: jest.fn(),
  },
  feedbackApi: {
    getCategories: jest.fn().mockResolvedValue({ categories: ['Library'] }),
    getMyFeedback: jest.fn().mockResolvedValue({ feedback: [] }),
    getAllFeedback: jest.fn().mockResolvedValue({ feedback: [] }),
    submitFeedback: jest.fn(),
    deleteFeedback: jest.fn(),
  },
  adminApi: {
    getDashboard: jest.fn(),
    getCategoryReport: jest.fn(),
    askQuestion: jest.fn(),
  },
}));

describe('App routing & login flow', () => {
  beforeEach(() => {
    localStorage.clear();
    jest.clearAllMocks();
  });

  test('redirects unauthenticated users to login page and signs in a student', async () => {
    const user = userEvent.setup();
    authApi.login.mockResolvedValue({
      token: 'jwt-student-token',
      user: { id: 'u1', name: 'Aarav', email: 'aarav@college.edu', role: 'student' },
    });

    render(
      <MemoryRouter initialEntries={['/student']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();

    await user.type(screen.getByLabelText(/email address/i), 'aarav@college.edu');
    await user.type(screen.getByLabelText(/password/i), 'secret123');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /student feedback portal/i })).toBeInTheDocument();
    });
    expect(authApi.login).toHaveBeenCalledWith({
      email: 'aarav@college.edu',
      password: 'secret123',
    });
  });
});
