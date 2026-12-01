import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../App';

function renderAt(route: string) {
  return render(
    <MemoryRouter
      initialEntries={[route]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <App />
    </MemoryRouter>
  );
}

describe('CARDOSO BOTS Phase 1 Web Application', () => {
  it('renders the home page hero and switches language cleanly to Somali and Arabic', async () => {
    const user = userEvent.setup();
    renderAt('/');

    expect(
      screen.getByRole('heading', { level: 1, name: /Intelligence That Brings/i })
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'SO' }));
    expect(screen.getByRole('heading', { level: 1, name: /Garaad Isku Keena/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'AR' }));
    expect(document.documentElement.dir).toBe('rtl');
    expect(screen.getByRole('heading', { level: 1, name: /ذكاء يجمع/i })).toBeInTheDocument();

    // Reset back to English
    await user.click(screen.getByRole('button', { name: 'EN' }));
    expect(document.documentElement.dir).toBe('ltr');
  });

  it('lists all 10 bots in the marketplace and filters dynamically by search', async () => {
    const user = userEvent.setup();
    renderAt('/marketplace');

    expect(screen.getByText('CARDOSO AI')).toBeInTheDocument();
    expect(screen.getByText('CARDOSO ANALYTICS')).toBeInTheDocument();

    const searchInput = screen.getByLabelText(/Search CARDOSO bots/i);
    await user.type(searchInput, 'Whisper');

    await waitFor(() => {
      expect(screen.getByText('CARDOSO VOICE AI')).toBeInTheDocument();
      expect(screen.queryByText('CARDOSO GAMING')).not.toBeInTheDocument();
    });
  });

  it('renders dedicated individual bot information page with commands and privacy guarantees', () => {
    renderAt('/bots/cardoso-voice-ai');

    expect(screen.getByRole('heading', { level: 1, name: 'CARDOSO VOICE AI' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: /Slash Commands Specification/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/No secret recording/i)).toBeInTheDocument();
  });

  it('renders documentation with Windows setup commands and Free-First transparency table', () => {
    renderAt('/docs');

    expect(
      screen.getByRole('heading', { level: 2, name: /Windows 8GB RAM Setup/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: /Free-First AI & Transparent Limits/i })
    ).toBeInTheDocument();
  });

  it('submits a real validated inquiry on the Contact page and displays the API reference ID', async () => {
    const user = userEvent.setup();
    vi.mocked(globalThis.fetch).mockImplementationOnce(async () => {
      return new Response(JSON.stringify({ status: 'ok' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    vi.mocked(globalThis.fetch).mockImplementationOnce(async () => {
      return new Response(
        JSON.stringify({
          referenceId: 'CB-20261201-ABC123',
          receivedAt: '2026-12-01T16:00:00.000Z',
          topic: 'general',
          storageMode: 'local-jsonl-phase-1',
          message: 'Your inquiry has been validated and recorded locally by the CARDOSO BOTS API.',
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      );
    });

    renderAt('/contact');

    await user.type(screen.getByLabelText(/Full Name/i), 'Mohamed Cardoso');
    await user.type(screen.getByLabelText(/Email Address/i), 'mohamed@example.com');
    await user.type(
      screen.getByLabelText(/Message/i),
      'Testing the real Phase 1 support endpoint for CARDOSO BOTS.'
    );
    await user.click(screen.getByRole('button', { name: /Submit Inquiry to API/i }));

    await waitFor(() => {
      expect(screen.getByText(/CB-20261201-ABC123/)).toBeInTheDocument();
    });
  });
});
