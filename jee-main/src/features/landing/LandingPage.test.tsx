import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { LandingPage } from './LandingPage';

describe('Public LandingPage', () => {
  it('renders without authentication, contains zero Boards/II PUC wording, and switches interactive preview tabs', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Your JEE preparation/i);
    expect(screen.getByText(/Sample Demo Data/i)).toBeInTheDocument();

    // Ensure no Boards or II PUC terminology leaked into the rebuilt product
    expect(document.body.textContent).not.toMatch(/II PUC|KSEAB|Board exam/i);

    await user.click(screen.getByRole('button', { name: /Syllabus/i }));
    expect(screen.getByText('Rotational Motion')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^AI Mentor$/i }));
    expect(screen.getByText(/Gemini BYOK · Test Analyst Mode/i)).toBeInTheDocument();
  });
});
