import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { FileBotConfigStore, FileFeatureDataStore } from '@cardoso/database';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { FileAuthStore } from './auth/store.js';

describe('CARDOSO BOTS Phase 6 Customer Dashboard & Tenant Isolation API', () => {
  let tempDir: string;
  let authStore: FileAuthStore;
  let botConfigStore: FileBotConfigStore;
  let featureStore: FileFeatureDataStore;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cardoso-p6-dash-test-'));
    authStore = new FileAuthStore(tempDir);
    botConfigStore = new FileBotConfigStore(tempDir);
    featureStore = new FileFeatureDataStore(tempDir);
    app = createApp({
      nodeEnv: 'test',
      supportDataDir: tempDir,
      authDataDir: tempDir,
      botDataDir: tempDir,
      authStore,
      botConfigStore,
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

    // 7. Modern CARDOSO TICKETS Studio API (v2 multi-panel, custom depts, language, privacy-gated AI, real analytics, full staff lifecycle)
    // Privacy gate: enabling AI Assist without explicit consent MUST fail with 400
    const blockedAi = await agentA
      .put('/api/dashboard/servers/guild-dash-1/ticket-settings')
      .send({
        enabled: true,
        language: 'so',
        departments: 'Caawinaad, Report Player, Report Leader, Report Admin',
        categoryId: '111222333444',
        staffRoleId: '555666777888',
        logChannelId: '999000111222',
        maxOpenPerUser: 3,
        panelTitle: 'Somali Hub Support Desk',
        panelDescription: 'Pick a department to open a private channel.',
        welcomeMessage: 'Ku soo dhawoow {user} ({department} · {ticketId})!',
        collectFeedback: true,
        aiAssistEnabled: true,
        aiAssistConsentAccepted: false,
      });
    expect(blockedAi.status).toBe(400);

    const savedTicketSettings = await agentA
      .put('/api/dashboard/servers/guild-dash-1/ticket-settings')
      .send({
        enabled: true,
        language: 'so',
        departments: 'Caawinaad, Report Player, Report Leader, Report Admin',
        customDepartments: [
          {
            id: 'caawinaad',
            name: 'Caawinaad',
            emoji: '🎫',
            description: 'General support and questions.',
            formType: 'general',
            restrictedToHighStaff: false,
          },
          {
            id: 'report-admin',
            name: 'Report Admin',
            emoji: '⚠️',
            description: 'Report an administrator.',
            formType: 'report-admin',
            restrictedToHighStaff: true,
          },
        ],
        panels: [
          {
            id: 'panel-1',
            name: 'Main Support Panel',
            title: 'CARDOSO TICKETS',
            description: 'Select a department below.',
            colorHex: '#7c3aed',
            style: 'dropdown',
            departmentIds: ['caawinaad', 'report-admin'],
          },
        ],
        faqs: [
          {
            id: 'faq-1',
            trigger: 'role, verify',
            question: 'How to verify?',
            answer: 'Click Verify in #welcome.',
          },
        ],
        categoryId: '111222333444',
        staffRoleId: '555666777888',
        highStaffRoleId: '777888999000',
        logChannelId: '999000111222',
        maxOpenPerUser: 3,
        channelNamingPattern: '🎫-{dept}-{num}',
        panelTitle: 'Somali Hub Support Desk',
        panelDescription: 'Pick a department to open a private channel.',
        panelColorHex: '#7c3aed',
        welcomeMessage: 'Ku soo dhawoow {user} ({department} · {ticketId})!',
        collectFeedback: true,
        inactivityReminderHours: 12,
        autoCloseHours: 48,
        aiAssistEnabled: true,
        aiAssistConsentAccepted: true,
      });
    expect(savedTicketSettings.status).toBe(200);
    expect(savedTicketSettings.body.settings.panelTitle).toBe('Somali Hub Support Desk');
    expect(savedTicketSettings.body.settings.language).toBe('so');
    expect(savedTicketSettings.body.settings.panels).toHaveLength(1);
    expect(savedTicketSettings.body.settings.faqs).toHaveLength(1);
    expect(savedTicketSettings.body.settings.highStaffRoleId).toBe('777888999000');

    const dbTicket = await botConfigStore.createSupportTicket({
      guildId: 'guild-dash-1',
      channelId: 'ch-priv-1',
      department: 'Caawinaad',
      subject: 'Music bot setup help',
      priority: 'NORMAL',
      creatorDiscordId: 'u-900',
      creatorUsername: 'Farah',
    });

    const ticketsOverview = await agentA.get('/api/dashboard/servers/guild-dash-1/tickets');
    expect(ticketsOverview.status).toBe(200);
    expect(ticketsOverview.body.stats.open).toBe(1);
    expect(ticketsOverview.body.stats.pending).toBe(0);
    expect(Array.isArray(ticketsOverview.body.stats.byDepartment)).toBe(true);
    expect(Array.isArray(ticketsOverview.body.stats.staffLeaderboard)).toBe(true);
    expect(ticketsOverview.body.tickets.some((t: { id: string }) => t.id === dbTicket.id)).toBe(true);

    // Customer B is strictly blocked from Customer A's Tickets Studio
    expect((await agentB.get('/api/dashboard/servers/guild-dash-1/tickets')).status).toBe(403);
    expect(
      (
        await agentB
          .patch(`/api/dashboard/servers/guild-dash-1/tickets/${dbTicket.id}`)
          .send({ action: 'close' })
      ).status
    ).toBe(403);

    // Customer A can set pending, transfer, add staff-only note, reprioritize, close, and reopen tickets live
    const pendingPatch = await agentA
      .patch(`/api/dashboard/servers/guild-dash-1/tickets/${dbTicket.id}`)
      .send({ action: 'pending' });
    expect(pendingPatch.status).toBe(200);
    expect(pendingPatch.body.ticket.status).toBe('PENDING');

    const transferPatch = await agentA
      .patch(`/api/dashboard/servers/guild-dash-1/tickets/${dbTicket.id}`)
      .send({ action: 'transfer', department: 'Report Admin' });
    expect(transferPatch.status).toBe(200);
    expect(transferPatch.body.ticket.department).toBe('Report Admin');

    const notePatch = await agentA
      .patch(`/api/dashboard/servers/guild-dash-1/tickets/${dbTicket.id}`)
      .send({ action: 'note', noteText: 'Checked internally via Web Studio' });
    expect(notePatch.status).toBe(200);
    expect(notePatch.body.ticket.staffNotes).toHaveLength(1);

    const prioPatch = await agentA
      .patch(`/api/dashboard/servers/guild-dash-1/tickets/${dbTicket.id}`)
      .send({ action: 'priority', priority: 'URGENT' });
    expect(prioPatch.status).toBe(200);
    expect(prioPatch.body.ticket.priority).toBe('URGENT');

    const closePatch = await agentA
      .patch(`/api/dashboard/servers/guild-dash-1/tickets/${dbTicket.id}`)
      .send({ action: 'close', reason: 'Resolved from Web Studio' });
    expect(closePatch.status).toBe(200);
    expect(closePatch.body.ticket.status).toBe('CLOSED');

    const reopenPatch = await agentA
      .patch(`/api/dashboard/servers/guild-dash-1/tickets/${dbTicket.id}`)
      .send({ action: 'reopen' });
    expect(reopenPatch.status).toBe(200);
    expect(reopenPatch.body.ticket.status).toBe('OPEN');
  });
});
