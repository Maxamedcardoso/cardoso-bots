import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  BackgroundJobScheduler,
  buildDiscordBotInviteUrl,
  createLogger,
  FileBotConfigStore,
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
    expect(initial).toHaveLength(10);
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
});
