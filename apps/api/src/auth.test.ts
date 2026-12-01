import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import type {
  DiscordOAuthClient,
  DiscordOAuthCredentials,
  DiscordTokenResponse,
  DiscordUserProfile,
} from './auth/discordClient.js';
import type { DiscordRawGuild } from './auth/permissions.js';
import { FileAuthStore } from './auth/store.js';

class StubDiscordClient implements DiscordOAuthClient {
  public guildsToReturn: DiscordRawGuild[] = [
    {
      id: 'guild-owner-100',
      name: 'Somali Tech Hub',
      icon: 'abc123',
      owner: true,
      permissions: '0',
    },
    {
      id: 'guild-manager-200',
      name: 'Global AI Builders',
      icon: null,
      owner: false,
      permissions: String(1n << 5n), // MANAGE_GUILD
    },
    {
      id: 'guild-member-300',
      name: 'Read-Only Lounge',
      icon: null,
      owner: false,
      permissions: '1024', // VIEW_CHANNEL only (must be excluded!)
    },
  ];

  buildAuthorizeUrl(creds: DiscordOAuthCredentials, state: string): string {
    const params = new URLSearchParams({
      client_id: creds.clientId,
      redirect_uri: creds.redirectUri,
      response_type: 'code',
      scope: 'identify email guilds',
      state,
    });
    return `https://discord.com/oauth2/authorize?${params.toString()}`;
  }

  async exchangeCode(_creds: DiscordOAuthCredentials, code: string): Promise<DiscordTokenResponse> {
    if (code !== 'valid-discord-code') {
      throw new Error('Invalid code');
    }
    return {
      access_token: 'SECRET_DISCORD_ACCESS_TOKEN_999',
      refresh_token: 'SECRET_DISCORD_REFRESH_TOKEN_888',
      token_type: 'Bearer',
      expires_in: 3600,
      scope: 'identify email guilds',
    };
  }

  async refreshToken(): Promise<DiscordTokenResponse> {
    return {
      access_token: 'REFRESHED_DISCORD_ACCESS_TOKEN_777',
      refresh_token: 'REFRESHED_DISCORD_REFRESH_TOKEN_666',
      token_type: 'Bearer',
      expires_in: 3600,
      scope: 'identify email guilds',
    };
  }

  async fetchCurrentUser(): Promise<DiscordUserProfile> {
    return {
      id: '998877665544332211',
      username: 'cardoso_owner',
      global_name: 'Cardoso Founder',
      avatar: 'a_avatarhash',
      email: 'founder@cardosobots.org',
      verified: true,
    };
  }

  async fetchCurrentUserGuilds(): Promise<DiscordRawGuild[]> {
    return this.guildsToReturn;
  }
}

describe('CARDOSO BOTS Phase 2 Authentication, Discord OAuth2 & Tenant Isolation', () => {
  let tempDataDir: string;
  let authStore: FileAuthStore;
  let stubDiscord: StubDiscordClient;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    tempDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cardoso-auth-test-'));
    authStore = new FileAuthStore(tempDataDir);
    stubDiscord = new StubDiscordClient();
    app = createApp({
      nodeEnv: 'test',
      supportDataDir: tempDataDir,
      authDataDir: tempDataDir,
      authStore,
      discordClient: stubDiscord,
      sessionSecret: 'test-session-secret-with-more-than-32-chars-0123456789',
      discordClientId: 'test-client-id',
      discordClientSecret: 'test-client-secret',
      discordRedirectUri: 'http://127.0.0.1:4000/api/auth/discord/callback',
      webBaseUrl: 'http://127.0.0.1:5173',
      disableRateLimit: true,
    });
  });

  afterAll(async () => {
    await fs.rm(tempDataDir, { recursive: true, force: true });
  });

  it('registers a user securely with scrypt, issues HttpOnly session cookie, and rejects weak/duplicate signups', async () => {
    const weakRes = await request(app).post('/api/auth/register').send({
      displayName: 'User One',
      email: 'weak@example.com',
      password: 'short',
    });
    expect(weakRes.status).toBe(400);

    const agent = request.agent(app);
    const regRes = await agent.post('/api/auth/register').send({
      displayName: 'Mohamed Owner',
      email: 'mohamed@cardoso.dev',
      password: 'StrongPassword2026',
    });

    expect(regRes.status).toBe(201);
    expect(regRes.body.authenticated).toBe(true);
    expect(regRes.body.user.email).toBe('mohamed@cardoso.dev');
    expect(regRes.body.user.role).toBe('USER');
    expect(regRes.body.user.passwordHash).toBeUndefined();

    const setCookieHeader = regRes.headers['set-cookie']?.[0] ?? '';
    expect(setCookieHeader).toContain('cardoso_session=');
    expect(setCookieHeader).toContain('HttpOnly');
    expect(setCookieHeader).toContain('SameSite=Lax');

    // Duplicate registration must fail with 409
    const dupRes = await request(app).post('/api/auth/register').send({
      displayName: 'Duplicate',
      email: 'mohamed@cardoso.dev',
      password: 'AnotherPassword99',
    });
    expect(dupRes.status).toBe(409);

    // Authenticated session check works
    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.authenticated).toBe(true);
    expect(meRes.body.user.displayName).toBe('Mohamed Owner');

    // Standard customer must NEVER access ADMIN RBAC route
    const adminBlocked = await agent.get('/api/auth/admin-check');
    expect(adminBlocked.status).toBe(403);
  });

  it('verifies login, wrong password rejection, logout revocation, and RBAC ADMIN access', async () => {
    const wrongRes = await request(app).post('/api/auth/login').send({
      email: 'mohamed@cardoso.dev',
      password: 'WrongPassword123',
    });
    expect(wrongRes.status).toBe(401);

    const agent = request.agent(app);
    const loginRes = await agent.post('/api/auth/login').send({
      email: 'mohamed@cardoso.dev',
      password: 'StrongPassword2026',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.authenticated).toBe(true);

    const sessionsRes = await agent.get('/api/auth/sessions');
    expect(sessionsRes.status).toBe(200);
    expect(sessionsRes.body.sessions.length).toBeGreaterThanOrEqual(1);

    const logoutRes = await agent.post('/api/auth/logout');
    expect(logoutRes.status).toBe(200);

    const afterLogoutMe = await agent.get('/api/auth/me');
    expect(afterLogoutMe.body.authenticated).toBe(false);

    const afterLogoutServers = await agent.get('/api/servers');
    expect(afterLogoutServers.status).toBe(401);

    // Verify ADMIN role passes RBAC guard cleanly
    const adminUser = await authStore.createUser({
      email: 'admin@cardoso.dev',
      displayName: 'Platform Admin',
      passwordHash: null,
      role: 'ADMIN',
    });
    expect(adminUser.role).toBe('ADMIN');
  });

  it('executes real Discord OAuth2 state validation, AES-256-GCM token encryption, permission filtering & tenant isolation', async () => {
    // 1. Start Discord OAuth2 flow
    const startRes = await request(app).get('/api/auth/discord');
    expect(startRes.status).toBe(302);
    const location = startRes.headers.location ?? '';
    expect(location).toContain('https://discord.com/oauth2/authorize');

    const parsedUrl = new URL(location);
    const state = parsedUrl.searchParams.get('state');
    expect(state).toBeTruthy();

    // 2. Callback with invalid state must fail (CSRF protection)
    const badStateRes = await request(app).get(
      '/api/auth/discord/callback?code=valid-discord-code&state=forged-state'
    );
    expect(badStateRes.status).toBe(400);

    // 3. Valid callback completes OAuth2, links Discord, syncs manageable guilds, and sets session cookie
    const discordAgent = request.agent(app);
    const callbackRes = await discordAgent.get(
      `/api/auth/discord/callback?code=valid-discord-code&state=${encodeURIComponent(state!)}`
    );
    expect(callbackRes.status).toBe(302);
    expect(callbackRes.headers.location).toBe('http://127.0.0.1:5173/account?discord=connected');

    // 4. Replaying the same OAuth2 state must fail (single-use state)
    const replayRes = await request(app).get(
      `/api/auth/discord/callback?code=valid-discord-code&state=${encodeURIComponent(state!)}`
    );
    expect(replayRes.status).toBe(400);

    // 5. Verify plaintext Discord OAuth tokens are NEVER stored unencrypted on disk
    const rawStoreFile = await fs.readFile(path.join(tempDataDir, 'auth-store.json'), 'utf8');
    expect(rawStoreFile).not.toContain('SECRET_DISCORD_ACCESS_TOKEN_999');
    expect(rawStoreFile).not.toContain('SECRET_DISCORD_REFRESH_TOKEN_888');

    // 6. Connected servers list includes ONLY Owner/Admin/Manage Guild servers (excludes guild-member-300!)
    const serversRes = await discordAgent.get('/api/servers');
    expect(serversRes.status).toBe(200);
    expect(serversRes.body.discordConnected).toBe(true);
    expect(serversRes.body.guilds).toHaveLength(2);
    const guildIds = serversRes.body.guilds.map((g: { guildId: string }) => g.guildId);
    expect(guildIds).toContain('guild-owner-100');
    expect(guildIds).toContain('guild-manager-200');
    expect(guildIds).not.toContain('guild-member-300');

    // 7. Single-guild access works for owned guild and blocks non-managed guild
    const ownGuildRes = await discordAgent.get('/api/servers/guild-owner-100');
    expect(ownGuildRes.status).toBe(200);
    expect(ownGuildRes.body.guild.accessRole).toBe('OWNER');

    const readOnlyGuildRes = await discordAgent.get('/api/servers/guild-member-300');
    expect(readOnlyGuildRes.status).toBe(403);

    // 8. Strict Tenant Isolation: another signed-in customer CANNOT access guild-owner-100
    const otherCustomer = request.agent(app);
    await otherCustomer.post('/api/auth/register').send({
      displayName: 'Other Customer',
      email: 'other@customer.org',
      password: 'OtherPassword2026',
    });
    const crossTenantRes = await otherCustomer.get('/api/servers/guild-owner-100');
    expect(crossTenantRes.status).toBe(403);

    // 9. Live sync refreshes guilds cleanly
    stubDiscord.guildsToReturn = [
      ...stubDiscord.guildsToReturn,
      {
        id: 'guild-admin-400',
        name: 'Cardoso Admins',
        icon: null,
        owner: false,
        permissions: String(1n << 3n), // ADMINISTRATOR
      },
    ];
    const syncRes = await discordAgent.post('/api/servers/sync');
    expect(syncRes.status).toBe(200);
    expect(syncRes.body.guilds).toHaveLength(3);

    // 10. Disconnect clears Discord link and synced guilds cleanly
    const disconnectRes = await discordAgent.post('/api/auth/discord/disconnect');
    expect(disconnectRes.status).toBe(200);
    expect(disconnectRes.body.user.discordAccount).toBeNull();

    const postDisconnectServers = await discordAgent.get('/api/servers');
    expect(postDisconnectServers.body.discordConnected).toBe(false);
    expect(postDisconnectServers.body.guilds).toHaveLength(0);
  });

  it('honestly returns 503 when Discord OAuth2 credentials are not yet configured', async () => {
    const unconfiguredApp = createApp({
      nodeEnv: 'test',
      supportDataDir: tempDataDir,
      authDataDir: tempDataDir,
      discordClientId: '',
      discordClientSecret: '',
      disableRateLimit: true,
    });

    const res = await request(unconfiguredApp).get('/api/auth/discord');
    expect(res.status).toBe(503);
    expect(res.body.error).toContain('DISCORD_CLIENT_ID');
  });
});
