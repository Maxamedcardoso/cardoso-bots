import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { FileFeatureDataStore } from '@cardoso/database';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { FileAuthStore } from './auth/store.js';

describe('CARDOSO BOTS Phase 6 Customer Dashboard & Tenant Isolation API', () => {
  let tempDir: string;
  let authStore: FileAuthStore;
  let featureStore: FileFeatureDataStore;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cardoso-p6-dash-test-'));
    authStore = new FileAuthStore(tempDir);
    featureStore = new FileFeatureDataStore(tempDir);
    app = createApp({
      nodeEnv: 'test',
      supportDataDir: tempDir,
      authDataDir: tempDir,
      botDataDir: tempDir,
      authStore,
      featureStore,
      discordClientId: '1577372228650012722',
      disableRateLimit: true,
    });
  });

  afterAll(async () => {
    await fs.rm(tempDir, { recursive: true, force: true, maxRetries: 3 });
  });

  it('serves overview, analytics, AI settings, and log deletion strictly isolated per customer', async () => {
    const unauth = await request(app).get('/api/dashboard/overview');
    expect(unauth.status).toBe(401);

    // Customer A owns guild-dash-1
    const agentA = request.agent(app);
    const regA = await agentA.post('/api/auth/register').send({
      displayName: 'Customer A',
      email: 'customera@cardoso.dev',
      password: 'Password2026',
    });
    const userA = regA.body.user.id as string;

    await authStore.saveUserGuilds(
      userA,
      [
        {
          guildId: 'guild-dash-1',
          name: 'Somali Global Hub',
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

    // Seed real usage, moderation, and ticket events for guild-dash-1
    await featureStore.recordCommandUsage({
      guildId: 'guild-dash-1',
      botId: 'cardoso-ai',
      commandName: 'ai',
      latencyMs: 120,
    });
    await featureStore.addModerationLog({
      guildId: 'guild-dash-1',
      action: 'ANTI_PHISHING',
      targetDiscordId: 'u-bad',
      actorDiscordId: 'cardoso-moderator',
      reason: 'Blocked scam link',
    });
    const ticket = await featureStore.createTicket({
      guildId: 'guild-dash-1',
      department: 'General',
      subject: 'Question about Voice AI',
      creatorDiscordId: 'u-member',
    });
    await featureStore.closeTicket('guild-dash-1', ticket.id, 5);

    // 1. Overview
    const overview = await agentA.get('/api/dashboard/overview');
    expect(overview.status).toBe(200);
    expect(overview.body.totals.serversCount).toBe(1);
    expect(overview.body.totals.commandsExecutedTotal).toBe(1);
    expect(overview.body.totals.moderationActionsTotal).toBe(1);

    // 2. Analytics
    const analytics = await agentA.get('/api/dashboard/servers/guild-dash-1/analytics?days=7');
    expect(analytics.status).toBe(200);
    expect(analytics.body.summary.totalCommands).toBe(1);
    expect(analytics.body.summary.averageTicketRating).toBe(5);
    expect(analytics.body.dailyCommands).toHaveLength(7);

    // 3. Dedicated AI Settings update
    const aiUpdate = await agentA.put('/api/dashboard/servers/guild-dash-1/ai-settings').send({
      enabled: true,
      personality: 'coder',
      memoryRetentionDays: 14,
      fallbackToOllama: true,
    });
    expect(aiUpdate.status).toBe(200);
    expect(aiUpdate.body.module.config.personality).toBe('coder');
    expect(aiUpdate.body.module.config.memoryRetentionDays).toBe(14);

    // 4. Filterable moderation logs
    const modLogs = await agentA.get(
      '/api/dashboard/servers/guild-dash-1/moderation-logs?action=ANTI_PHISHING'
    );
    expect(modLogs.status).toBe(200);
    expect(modLogs.body.total).toBe(1);

    // 5. Strict Tenant Isolation — Customer B MUST receive 403 on all of Customer A's guild routes
    const agentB = request.agent(app);
    await agentB.post('/api/auth/register').send({
      displayName: 'Customer B',
      email: 'customerb@cardoso.dev',
      password: 'Password2026',
    });

    expect((await agentB.get('/api/dashboard/servers/guild-dash-1/analytics')).status).toBe(403);
    expect(
      (
        await agentB.put('/api/dashboard/servers/guild-dash-1/ai-settings').send({
          enabled: false,
          personality: 'formal',
          memoryRetentionDays: 7,
          fallbackToOllama: false,
        })
      ).status
    ).toBe(403);
    expect((await agentB.delete('/api/dashboard/servers/guild-dash-1/moderation-logs')).status).toBe(
      403
    );

    // 6. Controlled data deletion works cleanly for Customer A
    const purged = await agentA.delete('/api/dashboard/servers/guild-dash-1/moderation-logs');
    expect(purged.status).toBe(200);
    expect(purged.body.deletedCount).toBe(1);

    const afterPurge = await agentA.get('/api/dashboard/servers/guild-dash-1/moderation-logs');
    expect(afterPurge.body.total).toBe(0);
  });
});
