import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { LandingPage } from './LandingPage';

describe('CanonEvent Public LandingPage', () => {
  it('renders Track. Analyse. Improve., Harsh demo preview, legal links, and zero Boards wording', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Track\. Analyse\. Improve\./i);
    expect(screen.getByText(/Demo Persona: Harsh/i)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Continue with Google/i }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('link', { name: /Privacy Policy/i })).toHaveAttribute('href', '/privacy');
    expect(screen.getByRole('link', { name: /Terms of Service/i })).toHaveAttribute('href', '/terms');

    expect(document.body.textContent).not.toMatch(/II PUC|KSEAB|Board exam|ApexJEE/i);

    const geminiFaq = screen.getByRole('button', { name: /Do I need my own Gemini API key\?/i });
    await user.click(geminiFaq);
    expect(screen.getByText(/encrypted server-side/i)).toBeInTheDocument();
  });
});
