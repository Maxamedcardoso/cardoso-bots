import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  BackgroundJobScheduler,
  buildDiscordBotInviteUrl,
  createLogger,
  FileBotConfigStore,
  FileFeatureDataStore,
  redactSensitiveData,
  type LogEntry,
} from './index.js';

describe('@cardoso/database Phase 3 core primitives', () => {
  let tempDir: string;

  beforeAll(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cardoso-db-test-'));
  });

  afterAll(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('redacts tokens, secrets, passwords, and bearer headers inside structured logs', () => {
    const entries: LogEntry[] = [];
    const logger = createLogger('test-service', {
      minLevel: 'debug',
      sink: (entry) => entries.push(entry),
    });

    logger.info('Auth attempt Bearer mySuperSecretJwt123', {
      discordBotToken: 'secret-token-value',
      password: 'plain-password',
      apiKey: 'sk-12345',
      guildId: '1234567890',
    });

    expect(entries).toHaveLength(1);
    expect(entries[0]?.message).not.toContain('mySuperSecretJwt123');
    expect(entries[0]?.context?.discordBotToken).toBe('[REDACTED]');
    expect(entries[0]?.context?.password).toBe('[REDACTED]');
    expect(entries[0]?.context?.apiKey).toBe('[REDACTED]');
    expect(entries[0]?.context?.guildId).toBe('1234567890');
    expect(redactSensitiveData({ nested: { clientSecret: 'abc' } })).toEqual({
      nested: { clientSecret: '[REDACTED]' },
    });
  });

  it('executes registered background jobs and isolates job failures cleanly', async () => {
    const entries: LogEntry[] = [];
    const logger = createLogger('jobs-test', {
      minLevel: 'debug',
      sink: (entry) => entries.push(entry),
    });
    const scheduler = new BackgroundJobScheduler(logger);

    let ran = 0;
    scheduler.register({
      name: 'ok-job',
      description: 'Clean periodic task',
      intervalMs: 60_000,
      handler: async () => {
        ran += 1;
      },
    });
    scheduler.register({
      name: 'failing-job',
      description: 'Simulated error task',
      intervalMs: 60_000,
      handler: async () => {
        throw new Error('Transient network failure');
      },
    });

    const okStatus = await scheduler.runNow('ok-job');
    expect(okStatus.lastStatus).toBe('ok');
    expect(okStatus.runCount).toBe(1);
    expect(ran).toBe(1);

    const failStatus = await scheduler.runNow('failing-job');
    expect(failStatus.lastStatus).toBe('error');
    expect(failStatus.lastError).toBe('Transient network failure');
    expect(scheduler.getStatuses()).toHaveLength(2);
  });

  it('persists tenant-isolated per-server bot toggles and validates configuration keys', async () => {
    const store = new FileBotConfigStore(tempDir);

    const initial = await store.listGuildModules('guild-A');
    expect(initial).toHaveLength(11);
    expect(initial.every((m) => m.enabled === false)).toBe(true);

    const updated = await store.upsertGuildModule({
      guildId: 'guild-A',
      botId: 'cardoso-moderator',
      enabled: true,
      config: { antiSpamThreshold: 8, antiPhishingEnabled: true },
      updatedByUserId: 'usr_1',
    });

    expect(updated.enabled).toBe(true);
    expect(updated.config.antiSpamThreshold).toBe(8);
    expect(await store.isBotEnabled('guild-A', 'cardoso-moderator')).toBe(true);

    // Tenant isolation: guild-B remains untouched
    expect(await store.isBotEnabled('guild-B', 'cardoso-moderator')).toBe(false);

    // Unknown option key is rejected cleanly
    await expect(
      store.upsertGuildModule({
        guildId: 'guild-A',
        botId: 'cardoso-moderator',
        enabled: true,
        config: { invalidOptionKey: 'nope' },
        updatedByUserId: 'usr_1',
      })
    ).rejects.toThrow(/Unknown configuration option/);

    const invite = buildDiscordBotInviteUrl('1577372228650012722', 'guild-A');
    expect(invite).toContain('client_id=1577372228650012722');
    expect(invite).toContain('guild_id=guild-A');
    expect(invite).toContain('applications.commands');
  });

  it('persists tenant-isolated moderation logs, tickets, gaming XP with cooldowns, and workflows', async () => {
    const featureStore = new FileFeatureDataStore(tempDir);

    await featureStore.addModerationLog({
      guildId: 'guild-A',
      action: 'WARN',
      targetDiscordId: 'u-bad-1',
      actorDiscordId: 'u-mod-1',
      reason: 'Spamming links',
    });
    expect(await featureStore.listModerationLogs('guild-A')).toHaveLength(1);
    expect(await featureStore.listModerationLogs('guild-B')).toHaveLength(0);

    const ticket = await featureStore.createTicket({
      guildId: 'guild-A',
      department: 'Technical',
      subject: 'Need help configuring translator',
      creatorDiscordId: 'u-1',
    });
    const claimed = await featureStore.claimTicket('guild-A', ticket.id, 'u-staff-1');
    expect(claimed?.status).toBe('CLAIMED');
    const closed = await featureStore.closeTicket('guild-A', ticket.id, 5);
    expect(closed?.feedbackRating).toBe(5);

    const firstXp = await featureStore.awardXp({
      guildId: 'guild-A',
      discordUserId: 'u-gamer-1',
      username: 'SomaliGamer',
      xpDelta: 120,
      cooldownSeconds: 60,
    });
    expect(firstXp.awarded).toBe(true);
    expect(firstXp.profile.level).toBe(2);

    // Cooldown prevents spam XP immediately after
    const spamXp = await featureStore.awardXp({
      guildId: 'guild-A',
      discordUserId: 'u-gamer-1',
      username: 'SomaliGamer',
      xpDelta: 120,
      cooldownSeconds: 60,
    });
    expect(spamXp.awarded).toBe(false);

    const wf = await featureStore.createWorkflow({
      guildId: 'guild-A',
      channelId: 'ch-1',
      intervalMinutes: 60,
      message: 'Friday community announcement!',
      createdBy: 'u-admin-1',
    });
    expect(wf.enabled).toBe(true);
    expect(await featureStore.listDueWorkflows()).toHaveLength(1);
    await featureStore.markWorkflowRan('guild-A', wf.id);
    expect(await featureStore.listDueWorkflows()).toHaveLength(0);
  });

  it('tracks tenant-isolated command usage analytics and purges moderation logs safely for one guild', async () => {
    const featureStore = new FileFeatureDataStore(tempDir);

    await featureStore.recordCommandUsage({
      guildId: 'guild-analytics-1',
      botId: 'cardoso-ai',
      commandName: 'ai',
      succeeded: true,
    });
    await featureStore.recordCommandUsage({
      guildId: 'guild-analytics-1',
      botId: 'cardoso-analytics',
      commandName: 'analytics',
      succeeded: true,
    });
    await featureStore.recordCommandUsage({
      guildId: 'guild-analytics-2',
      botId: 'cardoso-music',
      commandName: 'music',
      succeeded: true,
    });

    const g1Usage = await featureStore.listCommandUsage('guild-analytics-1', 7);
    const g2Usage = await featureStore.listCommandUsage('guild-analytics-2', 7);
    expect(g1Usage).toHaveLength(2);
    expect(g2Usage).toHaveLength(1);

    await featureStore.addModerationLog({
      guildId: 'guild-analytics-1',
      action: 'WARN',
      targetDiscordId: 'u-100',
      actorDiscordId: 'u-mod',
      reason: 'Rule 1 warning',
    });
    await featureStore.addModerationLog({
      guildId: 'guild-analytics-2',
      action: 'TIMEOUT',
      targetDiscordId: 'u-200',
      actorDiscordId: 'u-mod',
      reason: 'Cooldown timeout',
    });

    const purgedCount = await featureStore.purgeModerationLogs('guild-analytics-1');
    expect(purgedCount).toBe(1);
    expect(await featureStore.listModerationLogs('guild-analytics-1')).toHaveLength(0);
    // Tenant isolation: guild-analytics-2 logs remain completely untouched
    expect(await featureStore.listModerationLogs('guild-analytics-2')).toHaveLength(1);
  });

  it('records redacted security audit events and computes global Phase 7 admin rollups', async () => {
    const featureStore = new FileFeatureDataStore(tempDir);

    await featureStore.recordAuditEvent({
      severity: 'security',
      category: 'rbac',
      action: 'ROLE_CHECK',
      actorUserId: 'usr_admin_1',
      message: 'Blocked spoofed header Bearer superSecretToken999',
    });

    const secEvents = await featureStore.listAuditEvents(10, 'security');
    expect(secEvents.length).toBeGreaterThanOrEqual(1);
    expect(secEvents[0]?.message).not.toContain('superSecretToken999');

    const snapshot = await featureStore.getGlobalAnalyticsSnapshot(30);
    expect(snapshot.securityEventsTotal).toBeGreaterThanOrEqual(1);
  });

  it('tracks server owner metadata, preserves joinedAt, and toggles admin server suspension', async () => {
    const store = new FileBotConfigStore(tempDir);

    const joined = await store.upsertServerPresence({
      guildId: 'guild-owner-track-1',
      name: 'Mogadishu Devs',
      iconUrl: 'https://cdn.discordapp.com/icons/1/abc.png',
      ownerDiscordId: 'owner-999',
      ownerUsername: 'Mohamed (@cardoso)',
      botPresent: true,
      memberCount: 145,
    });
    expect(joined.ownerDiscordId).toBe('owner-999');
    expect(joined.ownerUsername).toBe('Mohamed (@cardoso)');
    expect(joined.suspended).toBe(false);
    const originalJoinedAt = joined.joinedAt;

    // Subsequent presence update preserves original joinedAt and owner info
    const updatedPresence = await store.upsertServerPresence({
      guildId: 'guild-owner-track-1',
      name: 'Mogadishu Devs Hub',
      botPresent: true,
      memberCount: 160,
    });
    expect(updatedPresence.joinedAt).toBe(originalJoinedAt);
    expect(updatedPresence.ownerUsername).toBe('Mohamed (@cardoso)');
    expect(updatedPresence.memberCount).toBe(160);

    // Admin suspends server
    const suspended = await store.setServerSuspended({
      guildId: 'guild-owner-track-1',
      suspended: true,
      reason: 'Abuse review',
      actorUserId: 'usr_admin_1',
    });
    expect(suspended.suspended).toBe(true);
    expect(suspended.suspendedReason).toBe('Abuse review');
    expect(suspended.suspendedBy).toBe('usr_admin_1');
    expect(await store.getServerSuspension('guild-owner-track-1')).toEqual({
      suspended: true,
      reason: 'Abuse review',
    });

    // Admin reinstates server
    const reopened = await store.setServerSuspended({
      guildId: 'guild-owner-track-1',
      suspended: false,
      actorUserId: 'usr_admin_1',
    });
    expect(reopened.suspended).toBe(false);
    expect(reopened.suspendedReason).toBeNull();
    expect(await store.getServerSuspension('guild-owner-track-1')).toEqual({
      suspended: false,
      reason: null,
    });
  });

  it('persists shared CARDOSO TICKETS v2 lifecycle (open, claim, priority, transcript, close, reopen, rate)', async () => {
    const store = new FileBotConfigStore(tempDir);

    const created = await store.createSupportTicket({
      guildId: 'guild-tkt-v2',
      channelId: 'ch-tkt-900',
      department: 'Technical',
      subject: 'Need Discord role sync',
      details: 'My verified role did not appear after joining.',
      priority: 'HIGH',
      creatorDiscordId: 'u-member-7',
      creatorUsername: 'Amina',
    });
    expect(created.id).toMatch(/^TKT-/);
    expect(created.status).toBe('OPEN');
    expect(created.priority).toBe('HIGH');
    expect(await store.countOpenSupportTicketsByUser('guild-tkt-v2', 'u-member-7')).toBe(1);

    const byChannel = await store.getSupportTicketByChannel('guild-tkt-v2', 'ch-tkt-900');
    expect(byChannel?.id).toBe(created.id);

    const claimed = await store.claimSupportTicket({
      guildId: 'guild-tkt-v2',
      ticketId: created.id,
      staffDiscordId: 'u-staff-3',
      staffUsername: 'StaffAli',
    });
    expect(claimed?.status).toBe('CLAIMED');
    expect(claimed?.assigneeUsername).toBe('StaffAli');

    const urgent = await store.updateSupportTicketPriority({
      guildId: 'guild-tkt-v2',
      ticketId: created.id,
      priority: 'URGENT',
    });
    expect(urgent?.priority).toBe('URGENT');

    const closed = await store.closeSupportTicket({
      guildId: 'guild-tkt-v2',
      ticketId: created.id,
      reason: 'Role synced and verified',
      transcript: [
        {
          authorId: 'u-member-7',
          authorTag: 'Amina',
          content: 'Hello, my role is missing.',
          createdAt: new Date().toISOString(),
        },
      ],
    });
    expect(closed?.status).toBe('CLOSED');
    expect(closed?.closeReason).toBe('Role synced and verified');
    expect(closed?.transcript).toHaveLength(1);
    expect(await store.countOpenSupportTicketsByUser('guild-tkt-v2', 'u-member-7')).toBe(0);

    const rated = await store.rateSupportTicket({
      guildId: 'guild-tkt-v2',
      ticketId: created.id,
      rating: 5,
    });
    expect(rated?.feedbackRating).toBe(5);

    const reopened = await store.reopenSupportTicket('guild-tkt-v2', created.id);
    expect(reopened?.status).toBe('CLAIMED');
    expect(reopened?.closedAt).toBeNull();

    // Sequential numbering, PENDING status, unclaim, assign, transfer, staff notes, firstResponseAt & activity log
    const second = await store.createSupportTicket({
      guildId: 'guild-tkt-v2',
      channelId: 'ch-tkt-901',
      department: 'Report Admin',
      departmentId: 'report-admin',
      formType: 'report-admin',
      reportedTarget: 'AdminUser#01',
      reportReason: 'Abuse of permissions',
      evidenceUrl: 'https://example.com/proof.png',
      subject: 'Report Admin — AdminUser#01',
      priority: 'URGENT',
      creatorDiscordId: 'u-member-8',
      creatorUsername: 'Hassan',
    });
    expect(created.ticketNumber).toBe(1);
    expect(second.ticketNumber).toBe(2);
    expect(second.formType).toBe('report-admin');
    expect(second.reportedTarget).toBe('AdminUser#01');

    const pending = await store.setSupportTicketStatus({
      guildId: 'guild-tkt-v2',
      ticketId: second.id,
      status: 'PENDING',
      actorDiscordId: 'u-staff-1',
      actorUsername: 'LeadMod',
    });
    expect(pending?.status).toBe('PENDING');

    const assigned = await store.assignSupportTicket({
      guildId: 'guild-tkt-v2',
      ticketId: second.id,
      staffDiscordId: 'u-senior-1',
      staffUsername: 'SeniorLead',
      actorDiscordId: 'u-staff-1',
      actorUsername: 'LeadMod',
    });
    expect(assigned?.status).toBe('CLAIMED');
    expect(assigned?.assigneeDiscordId).toBe('u-senior-1');

    const unclaimed = await store.unclaimSupportTicket({
      guildId: 'guild-tkt-v2',
      ticketId: second.id,
      actorDiscordId: 'u-senior-1',
      actorUsername: 'SeniorLead',
    });
    expect(unclaimed?.status).toBe('OPEN');
    expect(unclaimed?.assigneeDiscordId).toBeNull();

    const transferred = await store.transferSupportTicket({
      guildId: 'guild-tkt-v2',
      ticketId: second.id,
      department: 'Report Leader',
      departmentId: 'report-leader',
      actorDiscordId: 'u-senior-1',
      actorUsername: 'SeniorLead',
    });
    expect(transferred?.department).toBe('Report Leader');

    const noteResult = await store.addSupportTicketNote({
      guildId: 'guild-tkt-v2',
      ticketId: second.id,
      authorDiscordId: 'u-senior-1',
      authorUsername: 'SeniorLead',
      content: 'Verified audit log evidence — escalating privately.',
    });
    expect(noteResult?.ticket.staffNotes).toHaveLength(1);
    expect(noteResult?.note.content).toContain('escalating privately');

    await store.touchSupportTicketActivity({
      guildId: 'guild-tkt-v2',
      ticketId: second.id,
      isStaffResponder: true,
    });
    const refreshed = await store.getSupportTicket('guild-tkt-v2', second.id);
    expect(refreshed?.firstResponseAt).not.toBeNull();
    expect((refreshed?.activityLog?.length ?? 0)).toBeGreaterThanOrEqual(5);

    // Persistent Batuulo persona memory survives store reloads (KataBump restarts)
    await store.upsertBatuuloProfile({
      guildId: 'guild-tkt-v2',
      userId: 'u-maxamed-1',
      discordName: 'Maxamed',
      preferredName: 'Maxamed',
      gender: 'male',
      stage: 'acquainted',
      turnsCount: 5,
      lastFlavorIndex: 2,
      facts: ['Location: Muqdisho', 'Likes: qahwaha'],
      history: [
        { role: 'user', content: 'Asc batuulo' },
        { role: 'assistant', content: 'Wcs Maxamed, maanta sidee tahay qalbi?' },
      ],
      updatedAt: new Date().toISOString(),
    });
    const reloadedStore = new FileBotConfigStore(tempDir);
    const savedBatuulo = await reloadedStore.getBatuuloProfile('guild-tkt-v2', 'u-maxamed-1');
    expect(savedBatuulo?.stage).toBe('acquainted');
    expect(savedBatuulo?.facts).toContain('Location: Muqdisho');
    expect(savedBatuulo?.history).toHaveLength(2);
    await reloadedStore.deleteBatuuloProfile('guild-tkt-v2', 'u-maxamed-1');
    expect(await reloadedStore.getBatuuloProfile('guild-tkt-v2', 'u-maxamed-1')).toBeNull();
  });
});
