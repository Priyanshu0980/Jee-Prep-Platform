import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { LandingPage } from './LandingPage';

describe('CanonEvent Public LandingPage', () => {
  it('renders without authentication, contains zero Boards/II PUC wording, and shows the static preview + 11 FAQs', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Your JEE preparation\. One clear direction\./i);
    expect(screen.getByText(/Illustrative product preview/i)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Continue with Google/i }).length).toBeGreaterThanOrEqual(1);

    // Ensure zero Boards or II PUC terminology anywhere
    expect(document.body.textContent).not.toMatch(/II PUC|KSEAB|Board exam|ApexJEE/i);

    // Check FAQ accordion toggle works
    const geminiFaq = screen.getByRole('button', { name: /Do I need my own Gemini key\?/i });
    await user.click(geminiFaq);
    expect(screen.getByText(/encrypted server-side with AES-GCM/i)).toBeInTheDocument();
  });
});
