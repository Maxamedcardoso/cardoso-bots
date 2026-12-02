import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { FileBotConfigStore, FileFeatureDataStore } from '@cardoso/database';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { FileAuthStore } from './auth/store.js';

describe('CARDOSO BOTS Phase 7 Admin Dashboard & Strict RBAC API', () => {
  let tempDir: string;
  let authStore: FileAuthStore;
  let botConfigStore: FileBotConfigStore;
  let featureStore: FileFeatureDataStore;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cardoso-p7-admin-test-'));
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
      adminEmails: ['founder@cardosobots.org'],
      disableRateLimit: true,
    });
  });

  afterAll(async () => {
    await fs.rm(tempDir, { recursive: true, force: true, maxRetries: 3 });
  });

  it('strictly blocks unauthenticated (401) and standard USER (403) accounts from every /api/admin endpoint while granting full control to ADMIN', async () => {
    // 1. Unauthenticated requests -> 401
    expect((await request(app).get('/api/admin/overview')).status).toBe(401);
    expect((await request(app).get('/api/admin/users')).status).toBe(401);
    expect((await request(app).get('/api/admin/servers')).status).toBe(401);
    expect((await request(app).get('/api/admin/system')).status).toBe(401);
    expect((await request(app).get('/api/admin/logs')).status).toBe(401);

    // 2. Register a standard customer (USER)
    const customerAgent = request.agent(app);
    const customerReg = await customerAgent.post('/api/auth/register').send({
      displayName: 'Standard Customer',
      email: 'customer@example.com',
      password: 'Password2026',
    });
    expect(customerReg.status).toBe(201);
    expect(customerReg.body.user.role).toBe('USER');
    const customerId = customerReg.body.user.id as string;

    // Customer MUST receive 403 Forbidden on ALL admin endpoints
    expect((await customerAgent.get('/api/admin/overview')).status).toBe(403);
    expect((await customerAgent.get('/api/admin/users')).status).toBe(403);
    expect((await customerAgent.get('/api/admin/servers')).status).toBe(403);
    expect((await customerAgent.get('/api/admin/system')).status).toBe(403);
    expect((await customerAgent.get('/api/admin/logs')).status).toBe(403);
    expect(
      (
        await customerAgent
          .patch(`/api/admin/users/${customerId}/role`)
          .send({ role: 'ADMIN' })
      ).status
    ).toBe(403);
    expect((await customerAgent.delete(`/api/admin/users/${customerId}/sessions`)).status).toBe(403);

    // 3. Register platform ADMIN via ADMIN_EMAILS config
    const adminAgent = request.agent(app);
    const adminReg = await adminAgent.post('/api/auth/register').send({
      displayName: 'Mohamed Founder',
      email: 'founder@cardosobots.org',
      password: 'AdminPass2026',
    });
    expect(adminReg.status).toBe(201);
    expect(adminReg.body.user.role).toBe('ADMIN');
    const adminId = adminReg.body.user.id as string;

    // Seed real server presence, bot toggle, support inquiry, and command usage
    await botConfigStore.upsertServerPresence({
      guildId: 'guild-fleet-1',
      name: 'Somali Global Community',
      botPresent: true,
      memberCount: 250,
    });
    await botConfigStore.upsertGuildModule({
      guildId: 'guild-fleet-1',
      guildName: 'Somali Global Community',
      botId: 'cardoso-ai',
      enabled: true,
      updatedByUserId: adminId,
    });
    await featureStore.recordCommandUsage({
      guildId: 'guild-fleet-1',
      botId: 'cardoso-ai',
      commandName: 'natural-chat',
      latencyMs: 320,
    });
    await request(app).post('/api/support/inquiries').send({
      name: 'Community Owner',
      email: 'owner@community.org',
      topic: 'bot-setup',
      serverSize: '100-1000',
      message: 'Need assistance setting up CARDOSO WELCOME and Voice AI.',
    });

    // 4. Admin Overview returns real global totals & 10-bot adoption
    const overview = await adminAgent.get('/api/admin/overview');
    expect(overview.status).toBe(200);
    expect(overview.body.phase).toBe(8);
    expect(overview.body.totals.usersCount).toBe(2);
    expect(overview.body.totals.adminUsersCount).toBe(1);
    expect(overview.body.totals.serversCount).toBe(1);
    expect(overview.body.totals.enabledBotsTotal).toBe(1);
    expect(overview.body.totals.supportInquiriesCount).toBe(1);
    expect(overview.body.botAdoption).toHaveLength(10);

    // 5. Admin Users lists users without ever exposing passwordHash
    const usersRes = await adminAgent.get('/api/admin/users');
    expect(usersRes.status).toBe(200);
    expect(usersRes.body.users).toHaveLength(2);
    expect(JSON.stringify(usersRes.body)).not.toContain('passwordHash');

    // 6. Last-admin self-lockout protection prevents demoting the sole ADMIN
    const selfDemote = await adminAgent
      .patch(`/api/admin/users/${adminId}/role`)
      .send({ role: 'USER' });
    expect(selfDemote.status).toBe(400);

    // 7. Promote customer to ADMIN and demote back cleanly
    const promote = await adminAgent
      .patch(`/api/admin/users/${customerId}/role`)
      .send({ role: 'ADMIN' });
    expect(promote.status).toBe(200);
    expect(promote.body.user.role).toBe('ADMIN');

    const demote = await adminAgent
      .patch(`/api/admin/users/${customerId}/role`)
      .send({ role: 'USER' });
    expect(demote.status).toBe(200);
    expect(demote.body.user.role).toBe('USER');

    // 8. Force-revoking customer sessions immediately invalidates their active cookie
    const revoke = await adminAgent.delete(`/api/admin/users/${customerId}/sessions`);
    expect(revoke.status).toBe(200);
    expect(revoke.body.revokedCount).toBeGreaterThanOrEqual(1);
    const customerMeAfterRevoke = await customerAgent.get('/api/auth/me');
    expect(customerMeAfterRevoke.body.authenticated).toBe(false);

    // 9. Servers fleet & System diagnostics return real live telemetry
    const serversRes = await adminAgent.get('/api/admin/servers');
    expect(serversRes.status).toBe(200);
    expect(serversRes.body.servers[0]?.guildId).toBe('guild-fleet-1');
    expect(serversRes.body.servers[0]?.enabledBotsCount).toBe(1);

    const systemRes = await adminAgent.get('/api/admin/system');
    expect(systemRes.status).toBe(200);
    expect(systemRes.body.aiStatus.neverSilentPaidSwitch).toBe(true);
    expect(systemRes.body.voiceStatus.zeroSecretRecording).toBe(true);
    expect(systemRes.body.memoryMb.rss).toBeGreaterThan(0);

    // 10. Security audit logs & support inbox contain recorded RBAC events + real inquiry
    const logsRes = await adminAgent.get('/api/admin/logs?severity=security');
    expect(logsRes.status).toBe(200);
    expect(logsRes.body.auditEvents.some((e: { action: string }) => e.action === 'USER_ROLE_UPDATED')).toBe(true);
    expect(logsRes.body.auditEvents.some((e: { action: string }) => e.action === 'ADMIN_REVOKED_USER_SESSIONS')).toBe(true);
    expect(logsRes.body.supportInquiries).toHaveLength(1);
    expect(logsRes.body.supportInquiries[0]?.email).toBe('owner@community.org');
  });
});
