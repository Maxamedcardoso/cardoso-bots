import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CARDOSO_BOTS } from '@cardoso/shared';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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

describe('CARDOSO BOTS Phase 1 & Phase 2 Web Application', () => {
  beforeEach(() => {
    vi.mocked(globalThis.fetch).mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/auth/me')) {
        return new Response(
          JSON.stringify({
            authenticated: false,
            user: null,
            discordOAuthConfigured: false,
            discordRedirectUri: 'http://127.0.0.1:4000/api/auth/discord/callback',
            sessionExpiresAt: null,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/health')) {
        return new Response(JSON.stringify({ status: 'ok', phase: 2 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ status: 'fallback' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      });
    });
  });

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
    vi.mocked(globalThis.fetch).mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/support/inquiries')) {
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
      }
      return new Response(
        JSON.stringify({
          authenticated: false,
          user: null,
          discordOAuthConfigured: false,
          discordRedirectUri: 'http://127.0.0.1:4000/api/auth/discord/callback',
          sessionExpiresAt: null,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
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

  it('registers a real account via /register and displays Connected Discord Servers on /account', async () => {
    const user = userEvent.setup();

    vi.mocked(globalThis.fetch).mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/auth/register')) {
        return new Response(
          JSON.stringify({
            authenticated: true,
            sessionExpiresAt: '2026-12-08T16:00:00.000Z',
            user: {
              id: 'usr_test_1',
              email: 'owner@cardosobots.org',
              displayName: 'Somali Community Owner',
              role: 'USER',
              discordAccount: null,
              createdAt: '2026-12-01T16:00:00.000Z',
              lastLoginAt: '2026-12-01T16:00:00.000Z',
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/servers')) {
        return new Response(
          JSON.stringify({
            discordConnected: true,
            syncedAt: '2026-12-01T16:00:00.000Z',
            guilds: [
              {
                guildId: 'guild-owner-100',
                name: 'Somali Tech Hub',
                iconUrl: null,
                owner: true,
                permissionsBitfield: '8',
                hasAdministrator: true,
                hasManageGuild: true,
                accessRole: 'OWNER',
                syncedAt: '2026-12-01T16:00:00.000Z',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/auth/sessions')) {
        return new Response(
          JSON.stringify({
            sessions: [
              {
                id: 'ses_1',
                createdAt: '2026-12-01T16:00:00.000Z',
                expiresAt: '2026-12-08T16:00:00.000Z',
                userAgent: 'Vitest',
                current: true,
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          authenticated: false,
          user: null,
          discordOAuthConfigured: true,
          discordRedirectUri: 'http://127.0.0.1:4000/api/auth/discord/callback',
          sessionExpiresAt: null,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    renderAt('/register');

    expect(
      screen.getByRole('heading', { level: 1, name: /Create Your CARDOSO Account/i })
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('link', { name: /Continue with Discord/i })
    ).toHaveAttribute('href', '/api/auth/discord?redirectTo=/account');

    await user.type(screen.getByLabelText(/Display Name/i), 'Somali Community Owner');
    await user.type(screen.getByLabelText(/Email Address/i), 'owner@cardosobots.org');
    await user.type(screen.getByLabelText(/Password/i), 'CardosoPass2026');
    await user.click(screen.getByRole('button', { name: /Create Secure Account/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { level: 1, name: /Account & Connected Discord Servers/i })
      ).toBeInTheDocument();
      expect(screen.getByText('Somali Tech Hub')).toBeInTheDocument();
      expect(screen.getByText('OWNER')).toBeInTheDocument();
    });
  });

  it('opens Phase 3 Configure Bots panel and saves a modular bot toggle', async () => {
    const user = userEvent.setup();
    const aiBot = CARDOSO_BOTS[0]!;

    vi.mocked(globalThis.fetch).mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/auth/me')) {
        return new Response(
          JSON.stringify({
            authenticated: true,
            discordOAuthConfigured: true,
            discordRedirectUri: 'http://127.0.0.1:4000/api/auth/discord/callback',
            sessionExpiresAt: '2026-12-08T16:00:00.000Z',
            user: {
              id: 'usr_p3_1',
              email: 'owner@cardosobots.org',
              displayName: 'Guild Owner',
              role: 'USER',
              discordAccount: {
                discordId: '123456',
                username: 'guild_owner',
                globalName: 'Guild Owner',
                avatarUrl: null,
                connectedAt: '2026-12-01T16:00:00.000Z',
                lastSyncedAt: '2026-12-01T16:00:00.000Z',
              },
              createdAt: '2026-12-01T16:00:00.000Z',
              lastLoginAt: '2026-12-01T16:00:00.000Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/servers/guild-owner-100/bots/cardoso-ai') && init?.method === 'PUT') {
        return new Response(
          JSON.stringify({
            guildId: 'guild-owner-100',
            storageEngine: 'postgresql-prisma',
            module: {
              bot: aiBot,
              enabled: true,
              config: { personality: 'helpful-global', memoryRetentionDays: 7, fallbackToOllama: true },
              updatedAt: '2026-12-01T18:00:00.000Z',
              updatedByUserId: 'usr_p3_1',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/servers/guild-owner-100/bots')) {
        return new Response(
          JSON.stringify({
            guildId: 'guild-owner-100',
            guildName: 'Somali Tech Hub',
            botPresent: false,
            inviteUrl: 'https://discord.com/oauth2/authorize?client_id=1577372228650012722&guild_id=guild-owner-100',
            storageEngine: 'postgresql-prisma',
            modules: [
              {
                bot: aiBot,
                enabled: false,
                config: { personality: 'helpful-global', memoryRetentionDays: 7, fallbackToOllama: true },
                updatedAt: null,
                updatedByUserId: null,
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/servers')) {
        return new Response(
          JSON.stringify({
            discordConnected: true,
            syncedAt: '2026-12-01T16:00:00.000Z',
            guilds: [
              {
                guildId: 'guild-owner-100',
                name: 'Somali Tech Hub',
                iconUrl: null,
                owner: true,
                permissionsBitfield: '8',
                hasAdministrator: true,
                hasManageGuild: true,
                accessRole: 'OWNER',
                syncedAt: '2026-12-01T16:00:00.000Z',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/auth/sessions')) {
        return new Response(JSON.stringify({ sessions: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/platform/engine')) {
        return new Response(
          JSON.stringify({
            phase: 3,
            storageEngine: 'postgresql-prisma',
            databaseUrlConfigured: true,
            discordBotTokenConfigured: false,
            discordClientIdConfigured: true,
            registeredModulesCount: 10,
            jobs: [],
            timestamp: '2026-12-01T18:00:00.000Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ status: 'ok', phase: 3 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    renderAt('/account');

    const configButton = await screen.findByRole('button', { name: /Configure Bots/i });
    await user.click(configButton);

    expect(await screen.findByRole('link', { name: /Invite Bot to Server/i })).toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: /Toggle CARDOSO AI/i }));
    await user.click(screen.getByRole('button', { name: /Save Settings/i }));

    await waitFor(() => {
      expect(screen.getByText(/CARDOSO AI saved \(ENABLED\)/i)).toBeInTheDocument();
    });
  });

  it('tests the Phase 4 Central AI Engine Playground in Somali on /account', async () => {
    const user = userEvent.setup();

    vi.mocked(globalThis.fetch).mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/auth/me')) {
        return new Response(
          JSON.stringify({
            authenticated: true,
            discordOAuthConfigured: true,
            discordRedirectUri: 'http://127.0.0.1:4000/api/auth/discord/callback',
            sessionExpiresAt: '2026-12-08T16:00:00.000Z',
            user: {
              id: 'usr_p4_1',
              email: 'owner@cardosobots.org',
              displayName: 'Somali Owner',
              role: 'USER',
              discordAccount: null,
              createdAt: '2026-12-01T16:00:00.000Z',
              lastLoginAt: '2026-12-01T16:00:00.000Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/ai/status')) {
        return new Response(
          JSON.stringify({
            neverSilentPaidSwitch: true,
            freeFirstNotice: 'Free-First AI Chain active.',
            providers: [
              {
                name: 'google-gemini-free',
                kind: 'gemini-free',
                model: 'gemini-2.5-flash',
                configured: true,
                reachable: true,
                note: 'Configured with 1 official key.',
              },
            ],
            timestamp: '2026-12-01T22:00:00.000Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/ai/chat') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            reply: 'Waan ku salaamay walaal! CARDOSO AI waa diyaar.',
            providerName: 'google-gemini-free',
            providerKind: 'gemini-free',
            model: 'gemini-2.5-flash',
            detectedLanguage: 'so',
            usedFallback: false,
            latencyMs: 145,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/servers')) {
        return new Response(
          JSON.stringify({ discordConnected: false, guilds: [], syncedAt: null }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/auth/sessions')) {
        return new Response(JSON.stringify({ sessions: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ status: 'ok', phase: 4 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    renderAt('/account');

    const promptInput = await screen.findByLabelText(/Test Prompt/i);
    await user.type(promptInput, 'Asc walaal sidee tahay?');
    await user.click(screen.getByRole('button', { name: /Test Central AI Engine/i }));

    await waitFor(() => {
      expect(screen.getByText(/Waan ku salaamay walaal! CARDOSO AI waa diyaar\./i)).toBeInTheDocument();
    });
  });

  it('renders Phase 6 Customer Dashboard (/dashboard), shows guild analytics, and saves Server AI settings', async () => {
    const user = userEvent.setup();
    const aiBot = CARDOSO_BOTS[0]!;

    vi.mocked(globalThis.fetch).mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/auth/me')) {
        return new Response(
          JSON.stringify({
            authenticated: true,
            discordOAuthConfigured: true,
            discordRedirectUri: 'http://127.0.0.1:4000/api/auth/discord/callback',
            sessionExpiresAt: '2026-12-08T16:00:00.000Z',
            user: {
              id: 'usr_p6_1',
              email: 'owner@cardosobots.org',
              displayName: 'Mohamed Owner',
              role: 'USER',
              discordAccount: {
                discordId: '111222333',
                username: 'mohamed_owner',
                globalName: 'Mohamed Owner',
                avatarUrl: null,
                connectedAt: '2026-12-01T16:00:00.000Z',
                lastSyncedAt: '2026-12-01T16:00:00.000Z',
              },
              createdAt: '2026-12-01T16:00:00.000Z',
              lastLoginAt: '2026-12-01T16:00:00.000Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/dashboard/overview')) {
        return new Response(
          JSON.stringify({
            storageEngine: 'postgresql-prisma',
            totals: {
              serversCount: 1,
              enabledBotsTotal: 4,
              commandsExecutedTotal: 27,
              moderationActionsTotal: 2,
              openTicketsTotal: 1,
            },
            servers: [
              {
                guildId: 'guild-dash-1',
                name: 'Somali Developers HQ',
                iconUrl: null,
                accessRole: 'OWNER',
                botPresent: true,
                enabledBotsCount: 4,
                totalBotsCount: 10,
                commandsLast30Days: 27,
                moderationActionsCount: 2,
                openTicketsCount: 1,
                inviteUrl: 'https://discord.com/oauth2/authorize?client_id=1577372228650012722&guild_id=guild-dash-1',
              },
            ],
            timestamp: '2026-12-02T09:00:00.000Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/dashboard/servers/guild-dash-1/analytics')) {
        return new Response(
          JSON.stringify({
            guildId: 'guild-dash-1',
            guildName: 'Somali Developers HQ',
            periodDays: 7,
            privacyNotice: 'Aggregate server counts only — no private messages or voice audio stored.',
            summary: {
              totalCommands: 27,
              totalModerationActions: 2,
              openTickets: 1,
              closedTickets: 3,
              averageTicketRating: 4.8,
              rankedMembers: 12,
              activeWorkflows: 2,
            },
            dailyCommands: [
              { date: '2026-12-01', count: 10 },
              { date: '2026-12-02', count: 17 },
            ],
            commandsByBot: [{ botId: 'cardoso-ai', count: 20 }],
            moderationByAction: [{ action: 'WARN', count: 2 }],
            generatedAt: '2026-12-02T09:00:00.000Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/servers/guild-dash-1/activity')) {
        return new Response(
          JSON.stringify({
            guildId: 'guild-dash-1',
            moderationLogs: [],
            tickets: [],
            leaderboard: [],
            workflows: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/dashboard/servers/guild-dash-1/moderation-logs')) {
        return new Response(
          JSON.stringify({
            guildId: 'guild-dash-1',
            logs: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/servers/guild-dash-1/bots')) {
        return new Response(
          JSON.stringify({
            guildId: 'guild-dash-1',
            guildName: 'Somali Developers HQ',
            botPresent: true,
            inviteUrl: null,
            storageEngine: 'postgresql-prisma',
            modules: [
              {
                bot: aiBot,
                enabled: true,
                config: {
                  personality: 'helpful-global',
                  memoryRetentionDays: 7,
                  fallbackToOllama: true,
                },
                updatedAt: '2026-12-02T08:00:00.000Z',
                updatedByUserId: 'usr_p6_1',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/dashboard/servers/guild-dash-1/ai-settings') && init?.method === 'PUT') {
        return new Response(
          JSON.stringify({
            guildId: 'guild-dash-1',
            module: {
              bot: aiBot,
              enabled: true,
              config: {
                personality: 'coder',
                memoryRetentionDays: 14,
                fallbackToOllama: true,
              },
              updatedAt: '2026-12-02T09:05:00.000Z',
              updatedByUserId: 'usr_p6_1',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/ai/status')) {
        return new Response(
          JSON.stringify({
            neverSilentPaidSwitch: true,
            freeFirstNotice: 'Free-First AI Chain active.',
            providers: [],
            timestamp: '2026-12-02T09:00:00.000Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ status: 'ok', phase: 6 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    renderAt('/dashboard');

    expect(await screen.findByText(/CARDOSO ANALYTICS — Server Insights/i)).toBeInTheDocument();
    expect(screen.getAllByText('Somali Developers HQ').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('4.8 / 5')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /AI Settings/i }));
    await user.selectOptions(screen.getByLabelText(/Default AI Personality/i), 'coder');
    await user.click(screen.getByRole('button', { name: /Save Server AI Settings/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Server AI settings saved securely for this Discord server\./i)
      ).toBeInTheDocument();
    });
  });

  it('blocks standard USER accounts from Phase 7 /admin with strict Access Denied screen', async () => {
    vi.mocked(globalThis.fetch).mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/auth/me')) {
        return new Response(
          JSON.stringify({
            authenticated: true,
            discordOAuthConfigured: true,
            discordRedirectUri: 'http://127.0.0.1:4000/api/auth/discord/callback',
            sessionExpiresAt: '2026-12-08T16:00:00.000Z',
            user: {
              id: 'usr_customer_p7',
              email: 'customer@example.com',
              displayName: 'Regular Customer',
              role: 'USER',
              discordAccount: null,
              createdAt: '2026-12-02T10:00:00.000Z',
              lastLoginAt: '2026-12-02T10:00:00.000Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ status: 'ok', phase: 7 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    renderAt('/admin');

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /Access Denied — Administrator Clearance Required/i,
      })
    ).toBeInTheDocument();
  });

  it('renders Phase 7 Admin Control Center (/admin) for ADMIN users and promotes a user role', async () => {
    const user = userEvent.setup();

    vi.mocked(globalThis.fetch).mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/auth/me')) {
        return new Response(
          JSON.stringify({
            authenticated: true,
            discordOAuthConfigured: true,
            discordRedirectUri: 'http://127.0.0.1:4000/api/auth/discord/callback',
            sessionExpiresAt: '2026-12-08T16:00:00.000Z',
            user: {
              id: 'usr_admin_p7',
              email: 'founder@cardosobots.org',
              displayName: 'Mohamed Admin',
              role: 'ADMIN',
              discordAccount: null,
              createdAt: '2026-12-01T10:00:00.000Z',
              lastLoginAt: '2026-12-02T20:00:00.000Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/admin/overview')) {
        return new Response(
          JSON.stringify({
            phase: 7,
            storageEngine: 'local-file-fallback',
            totals: {
              usersCount: 2,
              adminUsersCount: 1,
              activeSessionsCount: 2,
              serversCount: 1,
              botPresentServersCount: 1,
              enabledBotsTotal: 3,
              commands30dTotal: 42,
              moderationActionsTotal: 4,
              openTicketsTotal: 1,
              supportInquiriesCount: 1,
              securityEventsCount: 2,
            },
            botAdoption: [
              {
                botId: 'cardoso-ai',
                name: 'CARDOSO AI',
                categoryLabel: 'AI & Voice',
                enabledServersCount: 1,
              },
            ],
            timestamp: '2026-12-02T20:00:00.000Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/admin/users/usr_member_2/role') && init?.method === 'PATCH') {
        return new Response(
          JSON.stringify({
            user: {
              id: 'usr_member_2',
              email: 'helper@cardosobots.org',
              displayName: 'Staff Helper',
              role: 'ADMIN',
              discordAccount: null,
              createdAt: '2026-12-02T10:00:00.000Z',
              lastLoginAt: '2026-12-02T12:00:00.000Z',
            },
            message: 'Role updated to ADMIN for helper@cardosobots.org.',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/admin/users')) {
        return new Response(
          JSON.stringify({
            users: [
              {
                id: 'usr_admin_p7',
                email: 'founder@cardosobots.org',
                displayName: 'Mohamed Admin',
                role: 'ADMIN',
                discordConnected: true,
                discordUsername: 'mohamed',
                connectedServersCount: 1,
                activeSessionsCount: 1,
                createdAt: '2026-12-01T10:00:00.000Z',
                lastLoginAt: '2026-12-02T20:00:00.000Z',
              },
              {
                id: 'usr_member_2',
                email: 'helper@cardosobots.org',
                displayName: 'Staff Helper',
                role: 'USER',
                discordConnected: false,
                discordUsername: null,
                connectedServersCount: 0,
                activeSessionsCount: 1,
                createdAt: '2026-12-02T10:00:00.000Z',
                lastLoginAt: '2026-12-02T12:00:00.000Z',
              },
            ],
            total: 2,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/admin/servers')) {
        return new Response(JSON.stringify({ servers: [], total: 0 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/admin/system')) {
        return new Response(
          JSON.stringify({
            phase: 7,
            storageEngine: 'local-file-fallback',
            nodeVersion: 'v22.17.0',
            platform: 'win32',
            uptimeSeconds: 120,
            memoryMb: { rss: 84, heapUsed: 32, heapTotal: 48 },
            databaseUrlConfigured: true,
            discordBotTokenConfigured: true,
            discordOAuthConfigured: true,
            adminEmailsConfiguredCount: 1,
            aiStatus: {
              neverSilentPaidSwitch: true,
              freeFirstNotice: 'Free-First active.',
              providers: [],
              timestamp: '2026-12-02T20:00:00.000Z',
            },
            voiceStatus: {
              phase: 5,
              mode: 'single-speaker-mvp',
              zeroSecretRecording: true,
              storeRecordingsByDefault: false,
              musicCopyrightGuardActive: true,
              separateWorkerCommand: 'npm run dev:voice',
              binaries: [],
              timestamp: '2026-12-02T20:00:00.000Z',
            },
            jobs: [],
            timestamp: '2026-12-02T20:00:00.000Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/admin/logs')) {
        return new Response(
          JSON.stringify({
            auditEvents: [],
            supportInquiries: [],
            timestamp: '2026-12-02T20:00:00.000Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ status: 'ok', phase: 7 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    renderAt('/admin');

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /Platform Administration & Monitoring/i,
      })
    ).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Users & RBAC/i }));
    await user.click(screen.getByRole('button', { name: /Promote to ADMIN/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Role updated to ADMIN for helper@cardosobots\.org\./i)
      ).toBeInTheDocument();
    });
  });

  it('allows platform ADMIN to inspect connected servers, suspend/re-open a server, and toggle bots from Servers & Bots tab', async () => {
    const user = userEvent.setup();
    let suspendedState = false;
    let musicEnabledState = true;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/api/auth/me')) {
        return new Response(
          JSON.stringify({
            authenticated: true,
            user: {
              id: 'usr_admin_fleet',
              email: 'founder@cardosobots.org',
              displayName: 'Mohamed Admin',
              role: 'ADMIN',
              discordAccount: null,
              createdAt: '2026-12-01T10:00:00.000Z',
              lastLoginAt: '2026-12-04T06:00:00.000Z',
            },
            discordOAuthConfigured: true,
            discordRedirectUri: 'http://127.0.0.1:4000/api/auth/discord/callback',
            sessionExpiresAt: '2026-12-10T20:00:00.000Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/admin/overview')) {
        return new Response(
          JSON.stringify({
            phase: 8,
            storageEngine: 'postgresql-prisma',
            totals: {
              usersCount: 2,
              adminUsersCount: 1,
              activeSessionsCount: 1,
              serversCount: 1,
              botPresentServersCount: 1,
              suspendedServersCount: suspendedState ? 1 : 0,
              enabledBotsTotal: musicEnabledState ? 1 : 0,
              commands30dTotal: 42,
              moderationActionsTotal: 3,
              openTicketsTotal: 1,
              supportInquiriesCount: 0,
              securityEventsCount: 1,
            },
            botAdoption: [],
            timestamp: '2026-12-04T06:00:00.000Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/admin/users')) {
        return new Response(JSON.stringify({ users: [], total: 0 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/admin/servers/999000111/status') && init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body ?? '{}')) as { suspended: boolean };
        suspendedState = body.suspended;
        return new Response(
          JSON.stringify({
            message: suspendedState
              ? 'Server "Somali Music Club" has been suspended.'
              : 'Server "Somali Music Club" has been re-opened.',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/admin/servers/999000111/bots/cardoso-music') && init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body ?? '{}')) as { enabled: boolean };
        musicEnabledState = body.enabled;
        return new Response(
          JSON.stringify({
            guildId: '999000111',
            module: {
              bot: {
                id: 'cardoso-music',
                slug: 'cardoso-music',
                name: 'CARDOSO MUSIC',
                categoryLabel: 'Engagement',
              },
              enabled: musicEnabledState,
              config: {},
              updatedAt: '2026-12-04T06:05:00.000Z',
              updatedByUserId: 'usr_admin_fleet',
            },
            message: `CARDOSO MUSIC ${musicEnabledState ? 'enabled' : 'disabled'} for Somali Music Club.`,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/admin/servers/999000111/bots')) {
        return new Response(
          JSON.stringify({
            guildId: '999000111',
            modules: [
              {
                bot: {
                  id: 'cardoso-music',
                  slug: 'cardoso-music',
                  name: 'CARDOSO MUSIC',
                  categoryLabel: 'Engagement',
                },
                enabled: musicEnabledState,
                config: {},
                updatedAt: '2026-12-04T06:00:00.000Z',
                updatedByUserId: 'usr_admin_fleet',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/admin/servers')) {
        return new Response(
          JSON.stringify({
            servers: [
              {
                guildId: '999000111',
                name: 'Somali Music Club',
                ownerDiscordId: 'owner-123',
                ownerUsername: 'Hassan (@hassan)',
                joinedAt: '2026-12-03T12:00:00.000Z',
                botPresent: true,
                suspended: suspendedState,
                suspendedReason: suspendedState ? 'Spam alert' : null,
                memberCount: 320,
                enabledBotsCount: musicEnabledState ? 1 : 0,
                totalBotsCount: 11,
                enabledBotIds: musicEnabledState ? ['cardoso-music'] : [],
                commands30d: 42,
                moderationActions: 3,
                openTickets: 1,
                updatedAt: '2026-12-04T06:00:00.000Z',
              },
            ],
            total: 1,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/admin/system')) {
        return new Response(
          JSON.stringify({
            phase: 8,
            storageEngine: 'postgresql-prisma',
            nodeVersion: 'v22.17.0',
            platform: 'win32',
            uptimeSeconds: 120,
            memoryMb: { rss: 84, heapUsed: 32, heapTotal: 48 },
            databaseUrlConfigured: true,
            discordBotTokenConfigured: true,
            discordOAuthConfigured: true,
            adminEmailsConfiguredCount: 1,
            aiStatus: {
              neverSilentPaidSwitch: true,
              freeFirstNotice: 'Free-First active.',
              providers: [],
              timestamp: '2026-12-04T06:00:00.000Z',
            },
            voiceStatus: {
              phase: 5,
              mode: 'single-speaker-mvp',
              zeroSecretRecording: true,
              storeRecordingsByDefault: false,
              musicCopyrightGuardActive: true,
              separateWorkerCommand: 'npm run dev:voice',
              binaries: [],
              timestamp: '2026-12-04T06:00:00.000Z',
            },
            jobs: [],
            timestamp: '2026-12-04T06:00:00.000Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/admin/logs')) {
        return new Response(
          JSON.stringify({
            auditEvents: [],
            supportInquiries: [],
            timestamp: '2026-12-04T06:00:00.000Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ status: 'ok' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    renderAt('/admin');
    await screen.findByRole('heading', { level: 1, name: /Platform Administration & Monitoring/i });

    await user.click(screen.getByRole('tab', { name: /Servers & Bots/i }));
    expect(await screen.findByText('Somali Music Club')).toBeInTheDocument();
    expect(screen.getByText(/Hassan \(@hassan\)/i)).toBeInTheDocument();

    // Manage bots drawer + toggle CARDOSO MUSIC OFF
    await user.click(screen.getByRole('button', { name: /Manage Bots/i }));
    const toggleBtn = await screen.findByRole('button', {
      name: /Toggle CARDOSO MUSIC for Somali Music Club/i,
    });
    await user.click(toggleBtn);
    await waitFor(() => {
      expect(screen.getByText(/CARDOSO MUSIC disabled for Somali Music Club/i)).toBeInTheDocument();
    });

    // Suspend server with reason, then Re-open server
    await user.click(screen.getByRole('button', { name: /Suspend Server/i }));
    await user.type(
      screen.getByLabelText(/Suspension reason for Somali Music Club/i),
      'Spam alert'
    );
    await user.click(screen.getByRole('button', { name: /Confirm Suspend/i }));
    await waitFor(() => {
      expect(screen.getByText(/Server "Somali Music Club" has been suspended/i)).toBeInTheDocument();
    });

    const reopenBtn = await screen.findByRole('button', { name: /Re-open Server/i });
    await user.click(reopenBtn);
    await waitFor(() => {
      expect(screen.getByText(/Server "Somali Music Club" has been re-opened/i)).toBeInTheDocument();
    });
  });

  it('renders Modern Tickets Studio tab in /dashboard with live Discord preview, transcript viewer & close/reopen controls', async () => {
    const user = userEvent.setup();
    let ticketStatus: 'OPEN' | 'CLOSED' = 'OPEN';

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/api/auth/me')) {
        return new Response(
          JSON.stringify({
            authenticated: true,
            user: {
              id: 'usr_tkt_owner',
              email: 'owner@cardosobots.org',
              displayName: 'Somali Owner',
              role: 'USER',
              discordAccount: null,
              createdAt: '2026-12-01T10:00:00.000Z',
              lastLoginAt: '2026-12-06T07:00:00.000Z',
            },
            discordOAuthConfigured: true,
            discordRedirectUri: 'http://127.0.0.1:4000/api/auth/discord/callback',
            sessionExpiresAt: '2026-12-12T20:00:00.000Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/dashboard/overview')) {
        return new Response(
          JSON.stringify({
            user: {
              id: 'usr_tkt_owner',
              email: 'owner@cardosobots.org',
              displayName: 'Somali Owner',
              role: 'USER',
              discordAccount: null,
              createdAt: '2026-12-01T10:00:00.000Z',
              lastLoginAt: '2026-12-06T07:00:00.000Z',
            },
            discordConnected: true,
            storageEngine: 'postgresql-prisma',
            totals: {
              serversCount: 1,
              enabledBotsTotal: 2,
              commandsExecutedTotal: 15,
              moderationActionsTotal: 0,
              openTicketsTotal: ticketStatus === 'OPEN' ? 1 : 0,
              activeWorkflowsTotal: 0,
            },
            servers: [
              {
                guildId: 'guild-tkt-ui-1',
                name: 'Mogadishu Community',
                iconUrl: null,
                accessRole: 'OWNER',
                botPresent: true,
                inviteUrl: null,
                enabledBotsCount: 2,
                commandsCount: 15,
                moderationCount: 0,
                openTicketsCount: ticketStatus === 'OPEN' ? 1 : 0,
              },
            ],
            timestamp: '2026-12-06T07:00:00.000Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/dashboard/servers/guild-tkt-ui-1/analytics')) {
        return new Response(
          JSON.stringify({
            guildId: 'guild-tkt-ui-1',
            guildName: 'Mogadishu Community',
            periodDays: 7,
            privacyNotice: 'Privacy-by-Design',
            summary: {
              enabledBotsCount: 2,
              totalCommands: 15,
              totalModerationActions: 0,
              totalTickets: 1,
              openTickets: ticketStatus === 'OPEN' ? 1 : 0,
              closedTickets: ticketStatus === 'CLOSED' ? 1 : 0,
              averageTicketRating: 5,
              trackedMembers: 2,
              activeWorkflows: 0,
            },
            commandsByBot: [],
            moderationByAction: [],
            dailyCommands: [],
            topMembers: [],
            timestamp: '2026-12-06T07:00:00.000Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/dashboard/servers/guild-tkt-ui-1/ticket-settings') && init?.method === 'PUT') {
        const body = JSON.parse(String(init.body ?? '{}'));
        return new Response(
          JSON.stringify({
            settings: body,
            message: 'CARDOSO TICKETS Studio settings saved and synced live.',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/dashboard/servers/guild-tkt-ui-1/tickets/TKT-ABC123') && init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body ?? '{}')) as { action: 'close' | 'reopen' };
        ticketStatus = body.action === 'close' ? 'CLOSED' : 'OPEN';
        return new Response(
          JSON.stringify({
            guildId: 'guild-tkt-ui-1',
            ticket: {
              id: 'TKT-ABC123',
              guildId: 'guild-tkt-ui-1',
              department: 'Technical',
              subject: 'Voice setup help',
              priority: 'HIGH',
              creatorDiscordId: 'u-55',
              creatorUsername: 'Halima',
              assigneeDiscordId: null,
              status: ticketStatus,
              feedbackRating: 5,
              transcript: [
                {
                  authorId: 'u-55',
                  authorTag: 'Halima',
                  content: 'Salaan, waxaan u baahanahay caawimaad voice.',
                  createdAt: '2026-12-06T06:55:00.000Z',
                },
              ],
              createdAt: '2026-12-06T06:50:00.000Z',
              closedAt: ticketStatus === 'CLOSED' ? '2026-12-06T07:05:00.000Z' : null,
            },
            message: `Ticket TKT-ABC123 updated (${ticketStatus}).`,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/dashboard/servers/guild-tkt-ui-1/tickets')) {
        return new Response(
          JSON.stringify({
            guildId: 'guild-tkt-ui-1',
            guildName: 'Mogadishu Community',
            storageEngine: 'postgresql-prisma',
            settings: {
              enabled: true,
              language: 'en',
              departments: 'Caawinaad, Report Player, Report Leader, Report Admin',
              categoryId: '',
              staffRoleId: '',
              highStaffRoleId: '',
              logChannelId: '',
              maxOpenPerUser: 2,
              channelNamingPattern: '🎫-{dept}-{num}',
              panelTitle: 'CARDOSO TICKETS',
              panelDescription: 'Choose a department below to open a private support channel.',
              panelColorHex: '#7c3aed',
              welcomeMessage: 'Welcome {user}!',
              collectFeedback: true,
              inactivityReminderHours: 0,
              autoCloseHours: 0,
              aiAssistEnabled: false,
              aiAssistConsentAccepted: false,
            },
            stats: {
              total: 1,
              open: ticketStatus === 'OPEN' ? 1 : 0,
              claimed: 0,
              pending: 0,
              closed: ticketStatus === 'CLOSED' ? 1 : 0,
              averageRating: 5,
              ratingsCount: 1,
              avgFirstResponseMinutes: 4,
              avgResolutionMinutes: 15,
              byDepartment: [{ department: 'Technical', total: 1, open: ticketStatus === 'OPEN' ? 1 : 0 }],
              staffLeaderboard: [],
            },
            tickets: [
              {
                id: 'TKT-ABC123',
                guildId: 'guild-tkt-ui-1',
                department: 'Technical',
                subject: 'Voice setup help',
                priority: 'HIGH',
                creatorDiscordId: 'u-55',
                creatorUsername: 'Halima',
                assigneeDiscordId: null,
                status: ticketStatus,
                feedbackRating: 5,
                transcript: [
                  {
                    authorId: 'u-55',
                    authorTag: 'Halima',
                    content: 'Salaan, waxaan u baahanahay caawimaad voice.',
                    createdAt: '2026-12-06T06:55:00.000Z',
                  },
                ],
                createdAt: '2026-12-06T06:50:00.000Z',
                closedAt: ticketStatus === 'CLOSED' ? '2026-12-06T07:05:00.000Z' : null,
              },
            ],
            timestamp: '2026-12-06T07:00:00.000Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/dashboard/servers/guild-tkt-ui-1/moderation-logs')) {
        return new Response(JSON.stringify({ guildId: 'guild-tkt-ui-1', total: 0, logs: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/servers/guild-tkt-ui-1/bots')) {
        return new Response(
          JSON.stringify({
            guildId: 'guild-tkt-ui-1',
            guildName: 'Mogadishu Community',
            botPresent: true,
            inviteUrl: null,
            storageEngine: 'postgresql-prisma',
            modules: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/servers/guild-tkt-ui-1/activity')) {
        return new Response(
          JSON.stringify({
            guildId: 'guild-tkt-ui-1',
            moderationLogs: [],
            tickets: [],
            leaderboard: [],
            workflows: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ status: 'ok' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    renderAt('/dashboard');
    await screen.findByRole('heading', { level: 1, name: /Welcome, Somali Owner/i });

    await user.click(screen.getByRole('tab', { name: /Tickets Studio/i }));
    expect(await screen.findByText(/CARDOSO TICKETS Studio/i)).toBeInTheDocument();
    expect(screen.getByText(/Live Discord Preview/i)).toBeInTheDocument();
    expect(screen.getByText('TKT-ABC123')).toBeInTheDocument();

    // Inspect new v2 Studio sub-tabs (Departments, Automation/Privacy-gated AI) & Staff-Only Notes drawer
    await user.click(screen.getByRole('button', { name: /Departments \(4\)/i }));
    expect(screen.getByDisplayValue('Caawinaad')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Report Admin')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Automation, FAQ & AI/i }));
    expect(screen.getByText(/Optional Staff AI Assist/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Notes \(0\)/i }));
    expect(screen.getByText(/Staff-Only Internal Notes/i)).toBeInTheDocument();

    // Open archived transcript inline
    await user.click(screen.getByRole('button', { name: /Transcript \(1\)/i }));
    expect(
      await screen.findByText(/Salaan, waxaan u baahanahay caawimaad voice\./i)
    ).toBeInTheDocument();

    // Close ticket directly from Web Studio
    await user.click(screen.getByRole('button', { name: /^Close$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Ticket TKT-ABC123 updated \(CLOSED\)/i)).toBeInTheDocument();
    });

    // Save Ticket Studio settings
    await user.click(screen.getByRole('button', { name: /Save Ticket Studio Settings/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/CARDOSO TICKETS Studio settings saved and synced live\./i)
      ).toBeInTheDocument();
    });
  });
});
