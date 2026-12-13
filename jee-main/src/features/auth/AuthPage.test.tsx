import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../../hooks/useAuth';
import { AuthPage } from './AuthPage';

describe('AuthPage (Google-Only)', () => {
  it('renders CanonEvent Google-only sign in without email/password forms', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AuthProvider>
          <AuthPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Sign in to CanonEvent/i);
    const googleBtn = screen.getByRole('button', { name: /Continue with Google/i });
    expect(googleBtn).toBeInTheDocument();

    // Ensure zero email/password fields or signup/forgot toggles exist
    expect(screen.queryByPlaceholderText(/password/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/email/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Forgot password/i)).not.toBeInTheDocument();

    // Clicking Continue with Google reports honest config error when unconfigured
    await user.click(googleBtn);
    expect(screen.getByRole('alert')).toHaveTextContent(/not connected|VITE_GOOGLE_OAUTH_ENABLED/i);
  });
});
