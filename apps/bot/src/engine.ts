import { CentralAiEngine } from '@cardoso/ai';
import {
  BackgroundJobScheduler,
  createLogger,
  disconnectPrisma,
  FileBotConfigStore,
  FileFeatureDataStore,
  PrismaBotConfigStore,
  probePostgresConnection,
  type BotConfigStore,
  type StructuredLogger,
} from '@cardoso/database';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Client,
  Events,
  GatewayIntentBits,
  MessageFlags,
  PermissionFlagsBits,
  type ChatInputCommandInteraction,
  type TextBasedChannel,
} from 'discord.js';
import type { BotRuntimeConfig } from './config.js';
import { createCatalogModulePlugins } from './modules/createDefaultModules.js';
import { formatWelcomeTemplate } from './modules/welcomeModule.js';
import { ModularBotRegistry } from './registry/moduleRegistry.js';
import type { CommandInteractionLike } from './registry/types.js';

export const VERIFY_BUTTON_ID = 'cardoso_verify_member';

function adaptDiscordInteraction(
  interaction: ChatInputCommandInteraction
): CommandInteractionLike {
  const hasManageGuildPermission = Boolean(
    interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) ||
      interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)
  );
  const hasModerateMembersPermission = Boolean(
    interaction.memberPermissions?.has(PermissionFlagsBits.ModerateMembers) ||
      hasManageGuildPermission
  );

  const sendPayload = async (payload: {
    content: string;
    ephemeral?: boolean;
    withVerifyButton?: boolean;
  }) => {
    const components = payload.withVerifyButton
      ? [
          new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder()
              .setCustomId(VERIFY_BUTTON_ID)
              .setLabel('Verify Me')
              .setStyle(ButtonStyle.Success)
          ),
        ]
      : undefined;

    if (interaction.deferred || interaction.replied) {
      await interaction.editReply({
        content: payload.content,
        ...(components ? { components } : {}),
      });
    } else {
      await interaction.reply({
        content: payload.content,
        ...(payload.ephemeral !== false ? { flags: MessageFlags.Ephemeral } : {}),
        ...(components ? { components } : {}),
      });
    }
  };

  return {
    commandName: interaction.commandName,
    guildId: interaction.guildId,
    guildName: interaction.guild?.name ?? null,
    channelId: interaction.channelId,
    userId: interaction.user.id,
    username: interaction.user.username,
    hasManageGuildPermission,
    hasModerateMembersPermission,
    getSubcommand: () => interaction.options.getSubcommand(false),
    getStringOption: (name: string) => interaction.options.getString(name),
    getBooleanOption: (name: string) => interaction.options.getBoolean(name),
    getIntegerOption: (name: string) => interaction.options.getInteger(name),
    getUserOption: (name: string) => {
      const u = interaction.options.getUser(name);
      return u ? { id: u.id, username: u.username } : null;
    },
    getChannelIdOption: (name: string) => interaction.options.getChannel(name)?.id ?? null,
    getRoleIdOption: (name: string) => interaction.options.getRole(name)?.id ?? null,
    deferReply: async (ephemeral = false) => {
      if (!interaction.deferred && !interaction.replied) {
        await interaction.deferReply(ephemeral ? { flags: MessageFlags.Ephemeral } : {});
      }
    },
    reply: sendPayload,
    executeGuildModeration: async ({ action, targetUserId, reason, durationMinutes }) => {
      const guild = interaction.guild;
      if (!guild) {
        throw new Error('Guild context is unavailable.');
      }

      if (action === 'BAN') {
        await guild.members.ban(targetUserId, { reason });
        return 'Member banned from server.';
      }

      const member = await guild.members.fetch(targetUserId);
      if (!member.moderatable) {
        throw new Error('Bot role hierarchy is too low to moderate that member.');
      }

      if (action === 'TIMEOUT') {
        const ms = Math.max(1, durationMinutes ?? 10) * 60 * 1000;
        await member.timeout(ms, reason);
        return `Timed out for ${durationMinutes ?? 10} minute(s).`;
      }

      await member.kick(reason);
      return 'Member kicked from server.';
    },
    joinCurrentVoiceChannel: async (bridge, overrideChannelId, autoListen) => {
      const guild = interaction.guild;
      if (!guild) {
        throw new Error('Voice commands must be run inside a Discord server.');
      }

      let targetChannelId = overrideChannelId ?? null;
      if (!targetChannelId) {
        const member = await guild.members.fetch(interaction.user.id);
        targetChannelId = member.voice?.channelId ?? null;
      }

      if (!targetChannelId) {
        throw new Error('Gal Voice Channel marka hore kadibna qor `/join`!');
      }

      const textChannel = interaction.channel;
      const { consentNotice } = await bridge.connectVoiceAi({
        guildId: guild.id,
        voiceChannelId: targetChannelId,
        textChannelId: interaction.channelId,
        adapterCreator: guild.voiceAdapterCreator,
        autoListen,
        onReplyText: async (text) => {
          if (textChannel && 'send' in textChannel) {
            await textChannel.send(text);
          }
        },
      });

      return { voiceChannelId: targetChannelId, consentNotice };
    },
  };
}

export class CardosoBotEngine {
  private readonly config: BotRuntimeConfig;
  private readonly logger: StructuredLogger;
  private readonly jobScheduler: BackgroundJobScheduler;
  private readonly aiEngine: CentralAiEngine;
  private client: Client | null = null;
  private store: BotConfigStore | null = null;
  private featureStore: FileFeatureDataStore | null = null;
  private registry: ModularBotRegistry | null = null;

  constructor(config: BotRuntimeConfig, logger?: StructuredLogger, aiEngine?: CentralAiEngine) {
    this.config = config;
    this.logger =
      logger ?? createLogger('cardoso-bot-engine', { minLevel: config.logLevel });
    this.jobScheduler = new BackgroundJobScheduler(this.logger);
    this.aiEngine = aiEngine ?? new CentralAiEngine({ logger: this.logger });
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
    this.featureStore = new FileFeatureDataStore(this.config.botDataDir);

    if (pgProbe.connected) {
      this.logger.info('Bot Engine connected to PostgreSQL via Prisma ORM');
    } else {
      this.logger.warn(
        'Bot Engine running in local-file-fallback mode (start PostgreSQL via `npm run db:up` to use Prisma)',
        { reason: pgProbe.error }
      );
    }

    this.registry = new ModularBotRegistry({
      store: this.store,
      featureStore: this.featureStore,
      aiEngine: this.aiEngine,
      logger: this.logger,
    });
    for (const plugin of createCatalogModulePlugins()) {
      this.registry.register(plugin);
    }
    await this.registry.initializeAll();

    const intents: GatewayIntentBits[] = [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.GuildVoiceStates,
    ];
    if (this.config.enablePrivilegedIntents) {
      intents.push(GatewayIntentBits.MessageContent, GatewayIntentBits.GuildMembers);
    }

    const client = new Client({ intents });
    this.client = client;

    client.once(Events.ClientReady, async (readyClient) => {
      this.logger.info('CARDOSO Central Bot Engine (Phase 4) connected to Discord Gateway', {
        botTag: readyClient.user.tag,
        guildCount: readyClient.guilds.cache.size,
        storageEngine: this.store?.engine,
        privilegedIntents: this.config.enablePrivilegedIntents,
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

    client.on(Events.MessageCreate, async (message) => {
      if (!message.guildId || message.author.bot) return;
      const sendableChannel = message.channel as TextBasedChannel;
      const botUserId = client.user?.id ?? '';
      const botMentioned = Boolean(botUserId && message.mentions.users.has(botUserId));
      let repliedToBot = false;
      if (botUserId && message.reference?.messageId) {
        const refMsg = await message.fetchReference().catch(() => null);
        repliedToBot = refMsg?.author.id === botUserId;
      }
      const cleanContentWithoutBotMention = botUserId
        ? (message.content ?? '').replace(new RegExp(`<@!?${botUserId}>`, 'g'), '').trim()
        : (message.content ?? '').trim();

      await this.registry?.dispatchMessage({
        guildId: message.guildId,
        channelId: message.channelId,
        authorId: message.author.id,
        authorUsername: message.author.username,
        authorIsBot: message.author.bot,
        content: message.content ?? '',
        botMentioned,
        repliedToBot,
        cleanContentWithoutBotMention,
        deleteMessage: async () => {
          if (message.deletable) {
            await message.delete();
          }
        },
        sendChannelNotice: async (text) => {
          if ('send' in sendableChannel) {
            await sendableChannel.send(text);
          }
        },
        replyToMessage: async (text) => {
          await message.reply({ content: text, allowedMentions: { repliedUser: false } });
        },
        sendTyping: async () => {
          if ('sendTyping' in sendableChannel) {
            await sendableChannel.sendTyping();
          }
        },
      });
    });

    client.on(Events.GuildMemberAdd, async (member) => {
      if (!this.store || !this.featureStore) return;
      const welcomeEnabled = await this.store.isBotEnabled(member.guild.id, 'cardoso-welcome');
      if (!welcomeEnabled) return;

      const settings = await this.featureStore.getWelcomeSettings(member.guild.id);
      if (!settings.welcomeChannelId) return;

      const channel = await member.guild.channels.fetch(settings.welcomeChannelId).catch(() => null);
      if (channel && channel.isTextBased() && 'send' in channel) {
        await channel.send(
          formatWelcomeTemplate(settings.welcomeMessage, {
            user: `<@${member.id}>`,
            server: member.guild.name,
            memberCount: member.guild.memberCount,
          })
        );
      }
    });

    client.on(Events.InteractionCreate, async (interaction) => {
      if (interaction.isButton() && interaction.customId === VERIFY_BUTTON_ID) {
        if (!interaction.guild || !this.featureStore || !this.store) return;
        const enabled = await this.store.isBotEnabled(interaction.guild.id, 'cardoso-welcome');
        if (!enabled) {
          await interaction.reply({
            content: 'CARDOSO WELCOME verification is currently disabled for this server.',
            ephemeral: true,
          });
          return;
        }
        const settings = await this.featureStore.getWelcomeSettings(interaction.guild.id);
        if (!settings.verifyRoleId) {
          await interaction.reply({
            content: 'Verification role is not configured yet.',
            ephemeral: true,
          });
          return;
        }
        try {
          const member = await interaction.guild.members.fetch(interaction.user.id);
          await member.roles.add(settings.verifyRoleId);
          await interaction.reply({
            content: `✅ Verified! You have received <@&${settings.verifyRoleId}>.`,
            ephemeral: true,
          });
        } catch {
          await interaction.reply({
            content: 'Unable to assign verified role. Please ensure the CARDOSO bot role is above the target role.',
            ephemeral: true,
          });
        }
        return;
      }

      if (!interaction.isChatInputCommand()) return;
      try {
        await this.registry?.dispatchCommand(adaptDiscordInteraction(interaction));
      } catch (error) {
        this.logger.error('Error handling Discord slash command', {
          commandName: interaction.commandName,
          guildId: interaction.guildId,
          error,
        });
        try {
          if (interaction.deferred && !interaction.replied) {
            await interaction.editReply({
              content: 'An internal error occurred while executing that command. Please try again.',
            });
          } else if (!interaction.replied && !interaction.deferred) {
            await interaction.reply({
              content: 'An internal error occurred while executing that command. Please try again.',
              ephemeral: true,
            });
          }
        } catch {
          // Interaction token already expired or already acknowledged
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

    this.jobScheduler.register({
      name: 'automation-scheduled-announcements',
      description: 'Executes due CARDOSO AUTOMATION scheduled server announcements',
      intervalMs: 60 * 1000,
      handler: async () => {
        if (!this.store || !this.featureStore || !client.isReady()) return;
        const due = await this.featureStore.listDueWorkflows();
        for (const wf of due) {
          const enabled = await this.store.isBotEnabled(wf.guildId, 'cardoso-automation');
          if (!enabled) continue;
          const channel = await client.channels.fetch(wf.channelId).catch(() => null);
          if (channel && channel.isTextBased() && 'send' in channel) {
            await channel.send(wf.message);
            await this.featureStore.markWorkflowRan(wf.guildId, wf.id);
          }
        }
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
