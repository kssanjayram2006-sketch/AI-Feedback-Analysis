import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import RegisterPage from './RegisterPage';
import { useAuth } from '../context/AuthContext';

const mockNavigate = jest.fn();

jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: () => mockNavigate,
}));

jest.mock('../context/AuthContext', () => ({
  useAuth: jest.fn(),
}));

describe('RegisterPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('validates short password and submits registration with selected role', async () => {
    const user = userEvent.setup();
    const registerMock = jest.fn().mockResolvedValue({ user: { role: 'admin' } });
    useAuth.mockReturnValue({ register: registerMock });

    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/full name/i), 'Priya');
    await user.type(screen.getByLabelText(/email address/i), 'priya@college.edu');
    await user.type(screen.getByLabelText(/password/i), '123');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText(/at least 6 characters/i)).toBeInTheDocument();
    expect(registerMock).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText(/password/i));
    await user.type(screen.getByLabelText(/password/i), 'securePass1');
    await user.selectOptions(screen.getByLabelText(/account role/i), 'admin');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => {
      expect(registerMock).toHaveBeenCalledWith({
        name: 'Priya',
        email: 'priya@college.edu',
        password: 'securePass1',
        role: 'admin',
      });
    });
    expect(mockNavigate).toHaveBeenCalledWith('/admin', { replace: true });
  });
});
