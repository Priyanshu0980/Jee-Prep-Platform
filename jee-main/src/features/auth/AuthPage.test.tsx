import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../../hooks/useAuth';
import { AuthPage } from './AuthPage';

describe('AuthPage', () => {
  it('renders email/password sign in, Google OAuth button, and switches to signup/forgot modes', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AuthProvider>
          <AuthPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Sign in to your workspace/i);
    expect(screen.getByRole('button', { name: /Continue with Google/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Create an account/i }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Create your JEE 2028 account/i);

    await user.click(screen.getByRole('button', { name: /Back to sign in/i }));
    await user.click(screen.getByRole('button', { name: /Forgot password\?/i }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Reset your password/i);
  });
});
