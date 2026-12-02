import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { FileAuthStore } from './auth/store.js';

describe('CARDOSO BOTS Phase 3 Central Bot Config & Engine API', () => {
  let tempDataDir: string;
  let authStore: FileAuthStore;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    tempDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cardoso-p3-api-test-'));
    authStore = new FileAuthStore(tempDataDir);
    app = createApp({
      nodeEnv: 'test',
      supportDataDir: tempDataDir,
      authDataDir: tempDataDir,
      botDataDir: tempDataDir,
      authStore,
      discordClientId: '1577372228650012722',
      discordClientSecret: 'secret-for-tests',
      disableRateLimit: true,
    });
  });

  afterAll(async () => {
    await fs.rm(tempDataDir, { recursive: true, force: true });
  });

  it('GET /api/platform/engine returns Phase 4 telemetry, storageEngine, and registered background jobs', async () => {
    const res = await request(app).get('/api/platform/engine');
    expect(res.status).toBe(200);
    expect(res.body.phase).toBe(4);
    expect(res.body.registeredModulesCount).toBe(10);
    expect(res.body.storageEngine).toBe('local-file-fallback');
    expect(res.body.jobs.length).toBeGreaterThanOrEqual(2);
  });

  it('lists and updates per-server modular bot configurations with strict tenant isolation', async () => {
    const ownerAgent = request.agent(app);
    const ownerReg = await ownerAgent.post('/api/auth/register').send({
      displayName: 'Guild Owner A',
      email: 'ownera@cardoso.dev',
      password: 'OwnerPassword2026',
    });
    expect(ownerReg.status).toBe(201);
    const ownerUserId = ownerReg.body.user.id as string;

    await authStore.saveUserGuilds(
      ownerUserId,
      [
        {
          guildId: 'guild-somali-900',
          name: 'Somali Developers Guild',
          iconUrl: null,
          owner: true,
          permissionsBitfield: '8',
          hasAdministrator: true,
          hasManageGuild: true,
          accessRole: 'OWNER',
          syncedAt: new Date().toISOString(),
        },
      ],
      new Date().toISOString()
    );

    // 1. Fetch all 10 bot modules for the verified guild
    const listRes = await ownerAgent.get('/api/servers/guild-somali-900/bots');
    expect(listRes.status).toBe(200);
    expect(listRes.body.modules).toHaveLength(10);
    expect(listRes.body.inviteUrl).toContain('guild_id=guild-somali-900');
    expect(listRes.body.inviteUrl).toContain('client_id=1577372228650012722');

    // 2. Enable and configure CARDOSO AI for guild-somali-900
    const updateRes = await ownerAgent.put('/api/servers/guild-somali-900/bots/cardoso-ai').send({
      enabled: true,
      config: {
        personality: 'community',
        memoryRetentionDays: 14,
        fallbackToOllama: true,
      },
    });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.module.enabled).toBe(true);
    expect(updateRes.body.module.config.personality).toBe('community');
    expect(updateRes.body.module.config.memoryRetentionDays).toBe(14);

    // 3. Reject unknown option key with 400 and unknown bot with 404
    const badKeyRes = await ownerAgent.put('/api/servers/guild-somali-900/bots/cardoso-ai').send({
      enabled: true,
      config: { injectedOption: 'evil' },
    });
    expect(badKeyRes.status).toBe(400);

    const badBotRes = await ownerAgent.put('/api/servers/guild-somali-900/bots/not-a-bot').send({
      enabled: true,
    });
    expect(badBotRes.status).toBe(404);

    // 4. Tenant Isolation: User B cannot read or modify guild-somali-900 bot configs
    const otherAgent = request.agent(app);
    await otherAgent.post('/api/auth/register').send({
      displayName: 'User B',
      email: 'userb@cardoso.dev',
      password: 'UserBPassword2026',
    });

    const stolenRead = await otherAgent.get('/api/servers/guild-somali-900/bots');
    expect(stolenRead.status).toBe(403);

    const stolenWrite = await otherAgent
      .put('/api/servers/guild-somali-900/bots/cardoso-ai')
      .send({ enabled: false });
    expect(stolenWrite.status).toBe(403);
  });
});
