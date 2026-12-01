import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createLogger, FileBotConfigStore } from '@cardoso/database';
import { CARDOSO_BOTS } from '@cardoso/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createCatalogModulePlugins } from './modules/createDefaultModules.js';
import { ModularBotRegistry } from './registry/moduleRegistry.js';
import type { CommandInteractionLike, CommandReplyPayload } from './registry/types.js';

function createFakeInteraction(options: {
  commandName: string;
  subcommand?: string | null;
  guildId?: string | null;
  guildName?: string | null;
  userId?: string;
  hasManageGuildPermission?: boolean;
  strings?: Record<string, string>;
  booleans?: Record<string, boolean>;
}): { interaction: CommandInteractionLike; replies: CommandReplyPayload[] } {
  const replies: CommandReplyPayload[] = [];
  const interaction: CommandInteractionLike = {
    commandName: options.commandName,
    guildId: options.guildId ?? 'guild-test-1',
    guildName: options.guildName ?? 'Cardoso Test Guild',
    userId: options.userId ?? '999001',
    hasManageGuildPermission: options.hasManageGuildPermission ?? true,
    getSubcommand: () => options.subcommand ?? null,
    getStringOption: (name) => options.strings?.[name] ?? null,
    getBooleanOption: (name) => options.booleans?.[name] ?? null,
    reply: async (payload) => {
      replies.push(payload);
    },
  };
  return { interaction, replies };
}

describe('CARDOSO BOTS Phase 3 Modular Central Bot Engine', () => {
  let tempDir: string;
  let store: FileBotConfigStore;
  let registry: ModularBotRegistry;

  beforeAll(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cardoso-bot-test-'));
    store = new FileBotConfigStore(tempDir);
    const logger = createLogger('bot-test', { minLevel: 'error' });
    registry = new ModularBotRegistry(store, logger);

    for (const plugin of createCatalogModulePlugins()) {
      registry.register(plugin);
    }
    await registry.initializeAll();
  });

  afterAll(async () => {
    await registry.shutdownAll();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('registers all 10 CARDOSO bot modules and builds valid Discord slash command JSON', () => {
    expect(registry.listModules()).toHaveLength(10);
    const json = registry.toDiscordCommandsJson();
    expect(json.some((c) => c.name === 'cardoso')).toBe(true);
  });

  it('handles /cardoso ping, status, and modules cleanly', async () => {
    const ping = createFakeInteraction({ commandName: 'cardoso', subcommand: 'ping' });
    await registry.dispatchCommand(ping.interaction);
    expect(ping.replies[0]?.content).toContain('Central Bot Engine online');
    expect(ping.replies[0]?.content).toContain('10');

    const mods = createFakeInteraction({ commandName: 'cardoso', subcommand: 'modules' });
    await registry.dispatchCommand(mods.interaction);
    expect(mods.replies[0]?.content).toContain('CARDOSO AI');
    expect(mods.replies[0]?.content).toContain('CARDOSO ANALYTICS');
  });

  it('enforces Manage Server permission on /cardoso toggle and isolates guilds cleanly', async () => {
    const memberAttempt = createFakeInteraction({
      commandName: 'cardoso',
      subcommand: 'toggle',
      guildId: 'guild-alpha',
      hasManageGuildPermission: false,
      strings: { bot: 'cardoso-translator' },
      booleans: { enabled: true },
    });
    await registry.dispatchCommand(memberAttempt.interaction);
    expect(memberAttempt.replies[0]?.content).toContain('Permission denied');
    expect(await store.isBotEnabled('guild-alpha', 'cardoso-translator')).toBe(false);

    const adminToggle = createFakeInteraction({
      commandName: 'cardoso',
      subcommand: 'toggle',
      guildId: 'guild-alpha',
      hasManageGuildPermission: true,
      strings: { bot: 'cardoso-translator' },
      booleans: { enabled: true },
    });
    await registry.dispatchCommand(adminToggle.interaction);
    expect(adminToggle.replies[0]?.content).toContain('ENABLED');
    expect(await store.isBotEnabled('guild-alpha', 'cardoso-translator')).toBe(true);

    // Tenant isolation across Discord servers
    expect(await store.isBotEnabled('guild-beta', 'cardoso-translator')).toBe(false);
  });

  it('gates modular bot command dispatch strictly by per-server enable state', async () => {
    const logger = createLogger('bot-dispatch-test', { minLevel: 'error' });
    const isolatedRegistry = new ModularBotRegistry(store, logger);
    let executed = 0;

    isolatedRegistry.register({
      id: 'cardoso-ai',
      definition: CARDOSO_BOTS[0]!,
      commandNames: ['ai'],
      commandsJson: [],
      handleCommand: async (interaction) => {
        executed += 1;
        await interaction.reply({ content: 'AI handler reached', ephemeral: true });
      },
    });

    // Disabled by default -> blocked cleanly
    const disabledAttempt = createFakeInteraction({
      commandName: 'ai',
      guildId: 'guild-gate-test',
    });
    await isolatedRegistry.dispatchCommand(disabledAttempt.interaction);
    expect(executed).toBe(0);
    expect(disabledAttempt.replies[0]?.content).toContain('disabled');

    // Enable module -> executes cleanly
    await store.upsertGuildModule({
      guildId: 'guild-gate-test',
      botId: 'cardoso-ai',
      enabled: true,
      updatedByUserId: 'usr_test',
    });

    const enabledAttempt = createFakeInteraction({
      commandName: 'ai',
      guildId: 'guild-gate-test',
    });
    await isolatedRegistry.dispatchCommand(enabledAttempt.interaction);
    expect(executed).toBe(1);
    expect(enabledAttempt.replies[0]?.content).toBe('AI handler reached');
  });
});
