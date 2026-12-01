import {
  BackgroundJobScheduler,
  createLogger,
  disconnectPrisma,
  FileBotConfigStore,
  PrismaBotConfigStore,
  probePostgresConnection,
  type BotConfigStore,
  type StructuredLogger,
} from '@cardoso/database';
import {
  Client,
  Events,
  GatewayIntentBits,
  PermissionFlagsBits,
  type ChatInputCommandInteraction,
} from 'discord.js';
import type { BotRuntimeConfig } from './config.js';
import { createCatalogModulePlugins } from './modules/createDefaultModules.js';
import { ModularBotRegistry } from './registry/moduleRegistry.js';
import type { CommandInteractionLike } from './registry/types.js';

function adaptDiscordInteraction(
  interaction: ChatInputCommandInteraction
): CommandInteractionLike {
  const hasManageGuildPermission = Boolean(
    interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) ||
      interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)
  );

  return {
    commandName: interaction.commandName,
    guildId: interaction.guildId,
    guildName: interaction.guild?.name ?? null,
    userId: interaction.user.id,
    hasManageGuildPermission,
    getSubcommand: () => interaction.options.getSubcommand(false),
    getStringOption: (name: string) => interaction.options.getString(name),
    getBooleanOption: (name: string) => interaction.options.getBoolean(name),
    reply: async (payload) => {
      await interaction.reply({
        content: payload.content,
        ephemeral: payload.ephemeral ?? true,
      });
    },
  };
}

export class CardosoBotEngine {
  private readonly config: BotRuntimeConfig;
  private readonly logger: StructuredLogger;
  private readonly jobScheduler: BackgroundJobScheduler;
  private client: Client | null = null;
  private store: BotConfigStore | null = null;
  private registry: ModularBotRegistry | null = null;

  constructor(config: BotRuntimeConfig, logger?: StructuredLogger) {
    this.config = config;
    this.logger =
      logger ?? createLogger('cardoso-bot-engine', { minLevel: config.logLevel });
    this.jobScheduler = new BackgroundJobScheduler(this.logger);
  }

  async start(): Promise<void> {
    if (!this.config.discordBotToken) {
      this.logger.warn(
        'DISCORD_BOT_TOKEN is not set in .env. Add your bot token from Discord Developer Portal -> Bot, then run `npm run dev:bot`.'
      );
      return;
    }

    const pgProbe = await probePostgresConnection(this.config.databaseUrl);
    this.store =
      pgProbe.connected && pgProbe.client
        ? new PrismaBotConfigStore(pgProbe.client)
        : new FileBotConfigStore(this.config.botDataDir);

    if (pgProbe.connected) {
      this.logger.info('Bot Engine connected to PostgreSQL via Prisma ORM');
    } else {
      this.logger.warn(
        'Bot Engine running in local-file-fallback mode (start PostgreSQL via `npm run db:up` to use Prisma)',
        { reason: pgProbe.error }
      );
    }

    this.registry = new ModularBotRegistry(this.store, this.logger);
    for (const plugin of createCatalogModulePlugins()) {
      this.registry.register(plugin);
    }
    await this.registry.initializeAll();

    const client = new Client({
      intents: [GatewayIntentBits.Guilds],
    });
    this.client = client;

    client.once(Events.ClientReady, async (readyClient) => {
      this.logger.info('CARDOSO Central Bot Engine connected to Discord Gateway', {
        botTag: readyClient.user.tag,
        guildCount: readyClient.guilds.cache.size,
        storageEngine: this.store?.engine,
      });

      for (const guild of readyClient.guilds.cache.values()) {
        await this.store?.upsertServerPresence({
          guildId: guild.id,
          name: guild.name,
          botPresent: true,
          memberCount: guild.memberCount,
        });
      }
    });

    client.on(Events.GuildCreate, async (guild) => {
      this.logger.info('Bot joined Discord server', {
        guildId: guild.id,
        guildName: guild.name,
      });
      await this.store?.upsertServerPresence({
        guildId: guild.id,
        name: guild.name,
        botPresent: true,
        memberCount: guild.memberCount,
      });
    });

    client.on(Events.GuildDelete, async (guild) => {
      this.logger.info('Bot removed from Discord server', {
        guildId: guild.id,
        guildName: guild.name,
      });
      await this.store?.upsertServerPresence({
        guildId: guild.id,
        name: guild.name,
        botPresent: false,
      });
    });

    client.on(Events.InteractionCreate, async (interaction) => {
      if (!interaction.isChatInputCommand()) return;
      try {
        await this.registry?.dispatchCommand(adaptDiscordInteraction(interaction));
      } catch (error) {
        this.logger.error('Error handling Discord slash command', {
          commandName: interaction.commandName,
          guildId: interaction.guildId,
          error,
        });
        if (!interaction.replied && !interaction.deferred) {
          await interaction.reply({
            content: 'An internal error occurred while executing that command. Please try again.',
            ephemeral: true,
          });
        }
      }
    });

    this.jobScheduler.register({
      name: 'bot-gateway-heartbeat',
      description: 'Logs Discord Gateway ping and connected guild count',
      intervalMs: 5 * 60 * 1000,
      handler: async () => {
        this.logger.debug('Bot gateway heartbeat', {
          pingMs: client.ws.ping,
          guilds: client.guilds.cache.size,
        });
      },
    });
    this.jobScheduler.startAll(false);

    await client.login(this.config.discordBotToken);
  }

  async stop(): Promise<void> {
    this.jobScheduler.stopAll();
    if (this.registry) {
      await this.registry.shutdownAll();
    }
    if (this.client) {
      this.client.destroy();
      this.client = null;
    }
    await disconnectPrisma();
    this.logger.info('CARDOSO Central Bot Engine shut down cleanly');
  }
}
