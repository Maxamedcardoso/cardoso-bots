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
import type {
  DiscordMusicPlayer,
  MusicQueueManager,
  MusicTrack,
} from '@cardoso/voice';
import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  Client,
  EmbedBuilder,
  Events,
  GatewayIntentBits,
  MessageFlags,
  PermissionFlagsBits,
  type ChatInputCommandInteraction,
  type Guild,
  type TextBasedChannel,
} from 'discord.js';
import type { BotRuntimeConfig } from './config.js';
import { createCatalogModulePlugins } from './modules/createDefaultModules.js';
import { buildNowPlayingEmbed } from './modules/musicModule.js';
import { formatWelcomeTemplate } from './modules/welcomeModule.js';
import { ModularBotRegistry } from './registry/moduleRegistry.js';
import type {
  CommandInteractionLike,
  CommandReplyPayload,
  DiscordRichEmbedSpec,
} from './registry/types.js';
import {
  captureChannelMessages,
  checkGuildTicketPermissions,
  closeDiscordTicketFlow,
  handleTicketInteractiveEvent,
  manageTicketChannelMember,
  openDiscordTicketWithChannel,
  publishTicketPanelToChannel,
  reopenDiscordTicketFlow,
  runTicketInactivityAutomation,
  syncTicketControlMessage,
} from './tickets/ticketActions.js';
import { buildTicketTranscriptHtml } from './tickets/ticketUi.js';

function buildDiscordEmbed(spec: DiscordRichEmbedSpec): EmbedBuilder {
  const embed = new EmbedBuilder().setColor(spec.color).setTitle(spec.title);
  if (spec.url) embed.setURL(spec.url);
  if (spec.thumbnailUrl) embed.setThumbnail(spec.thumbnailUrl);
  if (spec.author) embed.setAuthor({ name: spec.author });
  if (spec.description) embed.setDescription(spec.description);
  if (spec.fields && spec.fields.length > 0) {
    embed.addFields(
      spec.fields.map((f) => ({
        name: f.name,
        value: f.value,
        inline: f.inline ?? false,
      }))
    );
  }
  if (spec.footer) embed.setFooter({ text: spec.footer });
  if (spec.timestamp) embed.setTimestamp();
  return embed;
}

export const VERIFY_BUTTON_ID = 'cardoso_verify_member';
export const MUSIC_BTN_PAUSE = 'cardoso_music_pause';
export const MUSIC_BTN_SKIP = 'cardoso_music_skip';
export const MUSIC_BTN_LOOP = 'cardoso_music_loop';
export const MUSIC_BTN_STOP = 'cardoso_music_stop';
export const MUSIC_BTN_PICK_PREFIX = 'cardoso_music_pick:';

function buildMusicControlRow(): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(MUSIC_BTN_PAUSE)
      .setLabel('Pause / Resume')
      .setEmoji('⏯️')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(MUSIC_BTN_SKIP)
      .setLabel('Skip')
      .setEmoji('⏭️')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(MUSIC_BTN_LOOP)
      .setLabel('Loop')
      .setEmoji('🔁')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(MUSIC_BTN_STOP)
      .setLabel('Stop')
      .setEmoji('⏹️')
      .setStyle(ButtonStyle.Danger)
  );
}

function buildMusicPickRow(count: number): ActionRowBuilder<ButtonBuilder> {
  const row = new ActionRowBuilder<ButtonBuilder>();
  const capped = Math.max(1, Math.min(5, count));
  for (let i = 0; i < capped; i++) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`${MUSIC_BTN_PICK_PREFIX}${i}`)
        .setLabel(`Play #${i + 1}`)
        .setStyle(ButtonStyle.Success)
    );
  }
  return row;
}

function buildMessageComponents(
  payload: Pick<CommandReplyPayload, 'withVerifyButton' | 'withMusicControls' | 'musicSearchPickCount'>
): ActionRowBuilder<ButtonBuilder>[] {
  const components: ActionRowBuilder<ButtonBuilder>[] = [];
  if (payload.withVerifyButton) {
    components.push(
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId(VERIFY_BUTTON_ID)
          .setLabel('Verify Me')
          .setStyle(ButtonStyle.Success)
      )
    );
  }
  if (payload.withMusicControls) {
    components.push(buildMusicControlRow());
  }
  if (payload.musicSearchPickCount && payload.musicSearchPickCount > 0) {
    components.push(buildMusicPickRow(payload.musicSearchPickCount));
  }
  return components;
}

async function startGuildMusicInMemberVoiceChannel(params: {
  guild: Guild;
  userId: string;
  textChannel: TextBasedChannel | null;
  player: DiscordMusicPlayer;
  musicManager?: MusicQueueManager;
  track: MusicTrack;
}): Promise<{ voiceChannelId: string }> {
  const member = await params.guild.members.fetch(params.userId);
  const targetChannelId = member.voice?.channelId ?? null;
  if (!targetChannelId) {
    throw new Error('Join a Discord Voice Channel first, then run `!play` or `/play`!');
  }

  await params.player.playTrack(
    {
      guildId: params.guild.id,
      voiceChannelId: targetChannelId,
      adapterCreator: params.guild.voiceAdapterCreator,
      onTrackStart: async (nextTrack) => {
        if (params.textChannel && 'send' in params.textChannel) {
          if (params.musicManager) {
            const st = params.musicManager.getState(params.guild.id);
            await params.textChannel.send({
              embeds: [buildDiscordEmbed(buildNowPlayingEmbed(nextTrack, st, targetChannelId))],
              components: [buildMusicControlRow()],
            });
          } else {
            await params.textChannel.send(`🎵 **Now Playing Next:** **${nextTrack.title}**`);
          }
        }
      },
      onTrackError: async (failedTrack, reason) => {
        if (params.textChannel && 'send' in params.textChannel) {
          await params.textChannel.send(
            `⚠️ Skipping **${failedTrack.title}** — stream failed to start (${reason}).`
          );
        }
      },
    },
    params.track
  );

  return { voiceChannelId: targetChannelId };
}

function adaptDiscordInteraction(
  interaction: ChatInputCommandInteraction,
  musicManager?: MusicQueueManager,
  store?: BotConfigStore | null
): CommandInteractionLike {
  const hasManageGuildPermission = Boolean(
    interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) ||
      interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)
  );
  const hasModerateMembersPermission = Boolean(
    interaction.memberPermissions?.has(PermissionFlagsBits.ModerateMembers) ||
      hasManageGuildPermission
  );

  const sendPayload = async (payload: CommandReplyPayload) => {
    const components = buildMessageComponents(payload);
    const embeds = payload.embed ? [buildDiscordEmbed(payload.embed)] : undefined;
    const content = embeds ? '' : payload.content;

    if (interaction.deferred || interaction.replied) {
      await interaction.editReply({
        content,
        ...(embeds ? { embeds } : {}),
        ...(components.length > 0 ? { components } : {}),
      });
    } else {
      await interaction.reply({
        content,
        ...(embeds ? { embeds } : {}),
        ...(payload.ephemeral !== false ? { flags: MessageFlags.Ephemeral } : {}),
        ...(components.length > 0 ? { components } : {}),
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
    playMusicInCurrentVoiceChannel: async (player, track) => {
      const guild = interaction.guild;
      if (!guild) {
        throw new Error('Music commands must be run inside a Discord server.');
      }

      return startGuildMusicInMemberVoiceChannel({
        guild,
        userId: interaction.user.id,
        textChannel: interaction.channel,
        player,
        musicManager,
        track,
      });
    },
    publishTicketPanel: async (input) => {
      const guild = interaction.guild;
      if (!guild) {
        throw new Error('Ticket commands must be run inside a Discord server.');
      }
      return publishTicketPanelToChannel({
        guild,
        channelId: input.channelId,
        settings: input.settings,
        titleOverride: input.titleOverride,
        descriptionOverride: input.descriptionOverride,
        departmentsOverride: input.departmentsOverride,
        colorHexOverride: input.colorHexOverride,
        style: input.style,
      });
    },
    openTicketChannel: async (input) => {
      const guild = interaction.guild;
      if (!guild || !store) {
        throw new Error('Ticket store is unavailable.');
      }
      return openDiscordTicketWithChannel({
        guild,
        store,
        creatorId: interaction.user.id,
        creatorUsername: interaction.user.username,
        departmentKey: input.department,
        subject: input.subject,
        details: input.details,
        reportedTarget: input.reportedTarget,
        reportReason: input.reportReason,
        evidenceUrl: input.evidenceUrl,
        priority: input.priority,
        fallbackParentChannel: interaction.channel,
      });
    },
    closeTicketChannel: async (input) => {
      const guild = interaction.guild;
      if (!guild || !store) {
        throw new Error('Ticket store is unavailable.');
      }
      const res = await closeDiscordTicketFlow({
        guild,
        store,
        ticketId: input.ticketId,
        closedByDiscordId: interaction.user.id,
        closedByUsername: interaction.user.username,
        reason: input.reason,
        rating: input.rating,
      });
      return { ticket: res.ticket, messageCount: res.messageCount };
    },
    reopenTicketChannel: async (ticketId) => {
      const guild = interaction.guild;
      if (!guild || !store) {
        throw new Error('Ticket store is unavailable.');
      }
      return reopenDiscordTicketFlow({
        guild,
        store,
        ticketId,
        reopenedByDiscordId: interaction.user.id,
        reopenedByUsername: interaction.user.username,
      });
    },
    syncTicketEmbed: async (ticket, settings) => {
      const guild = interaction.guild;
      if (!guild) return;
      await syncTicketControlMessage(guild, ticket, settings);
    },
    checkTicketPermissions: async (settings) => {
      const guild = interaction.guild;
      if (!guild) {
        throw new Error('Ticket commands must be run inside a Discord server.');
      }
      return checkGuildTicketPermissions(guild, settings);
    },
    manageTicketMember: async (input) => {
      const guild = interaction.guild;
      if (!guild) {
        throw new Error('Ticket commands must be run inside a Discord server.');
      }
      await manageTicketChannelMember({
        guild,
        channelId: input.channelId,
        targetUserId: input.targetUserId,
        mode: input.mode,
      });
    },
    sendTicketTranscript: async (ticket) => {
      const guild = interaction.guild;
      if (!guild) {
        throw new Error('Ticket commands must be run inside a Discord server.');
      }
      const targetChannel = ticket.channelId
        ? await guild.channels.fetch(ticket.channelId).catch(() => null)
        : null;
      const liveMessages = await captureChannelMessages(targetChannel, 100);
      const finalMessages = liveMessages.length > 0 ? liveMessages : ticket.transcript ?? [];
      const html = buildTicketTranscriptHtml(ticket, guild.name, finalMessages);
      const attachment = new AttachmentBuilder(Buffer.from(html, 'utf8'), {
        name: `transcript-${ticket.id.toLowerCase()}.html`,
      });
      if (interaction.deferred || interaction.replied) {
        await interaction
          .followUp({
            content: `📄 HTML Transcript for **${ticket.id}** (${finalMessages.length} message(s)):`,
            files: [attachment],
            flags: MessageFlags.Ephemeral,
          })
          .catch(() => undefined);
      }
      return { messageCount: finalMessages.length };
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

    const syncGuild = async (guild: Guild, notifyJoin = false) => {
      const owner = await guild.fetchOwner().catch(() => null);
      const ownerDiscordId = guild.ownerId || owner?.id || null;
      const ownerUsername = owner?.user
        ? owner.user.globalName
          ? `${owner.user.globalName} (@${owner.user.username})`
          : owner.user.username
        : null;
      const iconUrl = guild.iconURL({ size: 128 });

      await this.store?.upsertServerPresence({
        guildId: guild.id,
        name: guild.name,
        iconUrl,
        ownerDiscordId,
        ownerUsername,
        botPresent: true,
        memberCount: guild.memberCount,
      });

      if (notifyJoin) {
        await this.featureStore
          ?.recordAuditEvent({
            severity: 'info',
            category: 'bot',
            action: 'SERVER_BOT_JOINED',
            targetId: guild.id,
            message: `Bot added to "${guild.name}" (${guild.id}) · Owner: ${
              ownerUsername ?? ownerDiscordId ?? 'unknown'
            } · Members: ${guild.memberCount}`,
          })
          .catch(() => undefined);

        const alertChannelId = process.env.ADMIN_ALERT_CHANNEL_ID?.trim();
        if (alertChannelId) {
          const alertCh = await client.channels.fetch(alertChannelId).catch(() => null);
          if (alertCh && alertCh.isTextBased() && 'send' in alertCh) {
            await alertCh
              .send(
                `🆕 **CARDOSO BOTS added to a new server!**\n• Server: **${guild.name}** (\`${guild.id}\`)\n• Owner: **${
                  ownerUsername ?? ownerDiscordId ?? 'Unknown'
                }**\n• Members: **${guild.memberCount}**`
              )
              .catch(() => undefined);
          }
        }
      }
    };

    client.once(Events.ClientReady, async (readyClient) => {
      this.logger.info('CARDOSO Central Bot Engine (Phase 4) connected to Discord Gateway', {
        botTag: readyClient.user.tag,
        guildCount: readyClient.guilds.cache.size,
        storageEngine: this.store?.engine,
        privilegedIntents: this.config.enablePrivilegedIntents,
      });

      const activeGuildIds = new Set<string>();
      for (const guild of readyClient.guilds.cache.values()) {
        activeGuildIds.add(guild.id);
        await syncGuild(guild, false);
      }

      // Mark any DB server previously flagged as botPresent=true that the bot is no longer in
      const storedServers = (await this.store?.listAllServerPresences().catch(() => [])) ?? [];
      for (const srv of storedServers) {
        if (srv.botPresent && !activeGuildIds.has(srv.guildId)) {
          await this.store?.upsertServerPresence({
            guildId: srv.guildId,
            name: srv.name,
            botPresent: false,
          });
        }
      }
    });

    client.on(Events.GuildCreate, async (guild) => {
      this.logger.info('Bot joined Discord server', {
        guildId: guild.id,
        guildName: guild.name,
        ownerId: guild.ownerId,
        memberCount: guild.memberCount,
      });
      await syncGuild(guild, true);
    });

    client.on(Events.GuildDelete, async (guild) => {
      this.logger.info('Bot removed from Discord server', {
        guildId: guild.id,
        guildName: guild.name,
      });
      this.registry?.getMusicPlayer().stopAndDisconnect(guild.id);
      await this.store?.upsertServerPresence({
        guildId: guild.id,
        name: guild.name,
        botPresent: false,
      });
      await this.featureStore
        ?.recordAuditEvent({
          severity: 'warn',
          category: 'bot',
          action: 'SERVER_BOT_LEFT',
          targetId: guild.id,
          message: `Bot removed from "${guild.name}" (${guild.id}).`,
        })
        .catch(() => undefined);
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
      let cleanContentWithoutBotMention = botUserId
        ? (message.content ?? '').replace(new RegExp(`<@!?${botUserId}>`, 'g'), '').trim()
        : (message.content ?? '').trim();
      for (const role of message.mentions.roles.values()) {
        if (/^b(?:aa|a)tuu?lo$/i.test(role.name.trim())) {
          cleanContentWithoutBotMention = cleanContentWithoutBotMention
            .replace(new RegExp(`<@&${role.id}>`, 'g'), '@batuulo')
            .trim();
        }
      }

      const authorDisplayName =
        message.member?.displayName || message.author.globalName || message.author.username;

      await this.registry?.dispatchMessage({
        messageId: message.id,
        guildId: message.guildId,
        channelId: message.channelId,
        authorId: message.author.id,
        authorUsername: message.author.username,
        authorDisplayName,
        authorIsBot: message.author.bot,
        content: message.content ?? '',
        botMentioned,
        repliedToBot,
        repliedToMessageId: message.reference?.messageId ?? null,
        cleanContentWithoutBotMention,
        deleteMessage: async () => {
          if (message.deletable) {
            await message.delete();
          }
        },
        sendChannelNotice: async (text) => {
          if ('send' in sendableChannel) {
            const sent = await sendableChannel.send(text);
            return sent.id;
          }
        },
        replyToMessage: async (text) => {
          const sent = await message.reply({ content: text, allowedMentions: { repliedUser: false } });
          return sent.id;
        },
        sendRichReply: async (payload) => {
          const components = buildMessageComponents(payload);
          const embeds = payload.embed ? [buildDiscordEmbed(payload.embed)] : undefined;
          const content = embeds ? '' : payload.content;
          await message.reply({
            content,
            ...(embeds ? { embeds } : {}),
            ...(components.length > 0 ? { components } : {}),
            allowedMentions: { repliedUser: false },
          });
        },
        sendTyping: async () => {
          if ('sendTyping' in sendableChannel) {
            await sendableChannel.sendTyping();
          }
        },
        playMusicInCurrentVoiceChannel: async (player, track) => {
          if (!message.guild) {
            throw new Error('Music commands must be run inside a Discord server.');
          }
          return startGuildMusicInMemberVoiceChannel({
            guild: message.guild,
            userId: message.author.id,
            textChannel: sendableChannel,
            player,
            musicManager: this.registry?.getMusicManager(),
            track,
          });
        },
      });
    });

    client.on(Events.GuildMemberAdd, async (member) => {
      if (!this.store || !this.featureStore) return;
      const suspension = await this.store.getServerSuspension(member.guild.id);
      if (suspension.suspended) return;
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
      if (
        (interaction.isButton() ||
          interaction.isStringSelectMenu() ||
          interaction.isModalSubmit()) &&
        interaction.customId.startsWith('cardoso_ticket_')
      ) {
        if (!this.store) return;
        const handled = await handleTicketInteractiveEvent(
          interaction,
          this.store,
          this.logger,
          this.aiEngine
        );
        if (handled) return;
      }

      if (interaction.isButton() && interaction.customId === VERIFY_BUTTON_ID) {
        if (!interaction.guild || !this.featureStore || !this.store) return;
        const suspension = await this.store.getServerSuspension(interaction.guild.id);
        if (suspension.suspended) {
          await interaction.reply({
            content: '⛔ CARDOSO BOTS is currently suspended for this server by platform administration.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        const enabled = await this.store.isBotEnabled(interaction.guild.id, 'cardoso-welcome');
        if (!enabled) {
          await interaction.reply({
            content: 'CARDOSO WELCOME verification is currently disabled for this server.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        const settings = await this.featureStore.getWelcomeSettings(interaction.guild.id);
        if (!settings.verifyRoleId) {
          await interaction.reply({
            content: 'Verification role is not configured yet.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        try {
          const member = await interaction.guild.members.fetch(interaction.user.id);
          await member.roles.add(settings.verifyRoleId);
          await interaction.reply({
            content: `✅ Verified! You have received <@&${settings.verifyRoleId}>.`,
            flags: MessageFlags.Ephemeral,
          });
        } catch {
          await interaction.reply({
            content: 'Unable to assign verified role. Please ensure the CARDOSO bot role is above the target role.',
            flags: MessageFlags.Ephemeral,
          });
        }
        return;
      }

      if (interaction.isButton() && interaction.customId.startsWith('cardoso_music_')) {
        if (!interaction.guild || !this.registry) return;
        const guildId = interaction.guild.id;
        const musicManager = this.registry.getMusicManager();
        const musicPlayer = this.registry.getMusicPlayer();
        if (this.store) {
          const suspension = await this.store.getServerSuspension(guildId);
          if (suspension.suspended) {
            musicPlayer.stopAndDisconnect(guildId);
            await interaction.reply({
              content: '⛔ CARDOSO BOTS is currently suspended for this server by platform administration.',
              flags: MessageFlags.Ephemeral,
            });
            return;
          }
        }

        try {
          if (interaction.customId === MUSIC_BTN_PAUSE) {
            const cur = musicManager.getState(guildId);
            if (!cur.currentTrack) {
              await interaction.reply({ content: 'Nothing is currently playing.', flags: MessageFlags.Ephemeral });
              return;
            }
            const st =
              cur.status === 'paused'
                ? (() => {
                    musicPlayer.resumeGuild(guildId);
                    return musicManager.resume(guildId);
                  })()
                : (() => {
                    musicPlayer.pauseGuild(guildId);
                    return musicManager.pause(guildId);
                  })();

            if (st.currentTrack) {
              await interaction.update({
                content: '',
                embeds: [buildDiscordEmbed(buildNowPlayingEmbed(st.currentTrack, st))],
                components: [buildMusicControlRow()],
              });
            }
            return;
          }

          if (interaction.customId === MUSIC_BTN_SKIP) {
            const res = musicManager.skip(guildId);
            if (!res.skipped) {
              await interaction.reply({ content: 'Nothing to skip.', flags: MessageFlags.Ephemeral });
              return;
            }
            await musicPlayer.skipGuild(guildId, res.next);
            if (res.next) {
              await interaction.update({
                content: '',
                embeds: [buildDiscordEmbed(buildNowPlayingEmbed(res.next, res.state))],
                components: [buildMusicControlRow()],
              });
            } else {
              await interaction.update({
                content: '',
                embeds: [
                  buildDiscordEmbed({
                    color: 0x64748b,
                    author: '⏭️ CARDOSO AUDIO · QUEUE FINISHED',
                    title: `Skipped ${res.skipped.title}`,
                    description: 'Queue is now empty. Start another track anytime!',
                    footer: 'CARDOSO BOTS',
                    timestamp: true,
                  }),
                ],
                components: [],
              });
            }
            return;
          }

          if (interaction.customId === MUSIC_BTN_LOOP) {
            const st = musicManager.cycleLoopMode(guildId);
            if (st.currentTrack) {
              await interaction.update({
                content: '',
                embeds: [buildDiscordEmbed(buildNowPlayingEmbed(st.currentTrack, st))],
                components: [buildMusicControlRow()],
              });
            } else {
              await interaction.reply({
                content: `🔁 Loop mode: **${st.loopMode.toUpperCase()}**.`,
                flags: MessageFlags.Ephemeral,
              });
            }
            return;
          }

          if (interaction.customId === MUSIC_BTN_STOP) {
            musicPlayer.stopAndDisconnect(guildId);
            await interaction.update({
              content: '',
              embeds: [
                buildDiscordEmbed({
                  color: 0xef4444,
                  author: '⏹️ CARDOSO AUDIO · STOPPED',
                  title: 'Playback Stopped',
                  description: 'Cleared queue and disconnected cleanly from the voice channel.',
                  footer: `Stopped by ${interaction.user.username} · CARDOSO BOTS`,
                  timestamp: true,
                }),
              ],
              components: [],
            });
            return;
          }

          if (interaction.customId.startsWith(MUSIC_BTN_PICK_PREFIX)) {
            await interaction.deferReply();
            const idx = Number(interaction.customId.slice(MUSIC_BTN_PICK_PREFIX.length));
            const picked = musicPlayer.getCachedSearchResult(guildId, interaction.user.id, idx);
            if (!picked) {
              await interaction.editReply({
                content: 'Search results expired. Please run `!search` or `/search` again.',
              });
              return;
            }

            if (picked.availability === 'metadata_only' || !picked.url) {
              const sourceLink = picked.sourceUrl ? `\n🔗 Source: ${picked.sourceUrl}` : '';
              await interaction.editReply({
                content: `ℹ️ **${picked.title}** (${picked.artist}) is metadata-only and cannot be streamed directly.\n${
                  picked.unavailableReason ?? 'Direct audio playback is not licensed by this source.'
                }${sourceLink}`,
              });
              return;
            }

            const enqueued = musicManager.enqueue({
              guildId,
              url: picked.url,
              sourceUrl: picked.sourceUrl,
              thumbnailUrl: picked.thumbnailUrl,
              album: picked.album,
              title: picked.title,
              artist: picked.artist,
              source: picked.source,
              providerLabel: picked.providerLabel,
              availability: picked.availability,
              durationSeconds: picked.durationSeconds,
              isLiveStream: picked.isLiveStream,
              streamHeaders: picked.streamHeaders,
              fallbackUrls: picked.fallbackUrls,
              trustedVerifiedStream: true,
              requestedBy: interaction.user.username,
            });

            let voiceChannelId: string | undefined;
            if (enqueued.startedImmediately) {
              try {
                const joined = await startGuildMusicInMemberVoiceChannel({
                  guild: interaction.guild,
                  userId: interaction.user.id,
                  textChannel: interaction.channel,
                  player: musicPlayer,
                  musicManager,
                  track: enqueued.track,
                });
                voiceChannelId = joined.voiceChannelId;
              } catch (voiceErr) {
                musicPlayer.stopAndDisconnect(guildId);
                throw voiceErr;
              }
            }

            const latestState = musicManager.getState(guildId);
            await interaction.editReply({
              content: enqueued.startedImmediately
                ? ''
                : `➕ Added to queue (#${latestState.queue.length}): **${enqueued.track.title}**`,
              ...(enqueued.startedImmediately
                ? {
                    embeds: [
                      buildDiscordEmbed(
                        buildNowPlayingEmbed(enqueued.track, latestState, voiceChannelId)
                      ),
                    ],
                    components: [buildMusicControlRow()],
                  }
                : {}),
            });
            return;
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Music button action failed.';
          if (interaction.deferred || interaction.replied) {
            await interaction.editReply({ content: msg }).catch(() => undefined);
          } else {
            await interaction.reply({ content: msg, flags: MessageFlags.Ephemeral }).catch(() => undefined);
          }
        }
        return;
      }

      if (!interaction.isChatInputCommand()) return;
      try {
        await this.registry?.dispatchCommand(
          adaptDiscordInteraction(interaction, this.registry?.getMusicManager(), this.store)
        );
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
              flags: MessageFlags.Ephemeral,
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
        // Stop active music/radio sessions on any guild suspended by platform admins
        const presences = await this.store.listAllServerPresences().catch(() => []);
        for (const srv of presences) {
          if (srv.suspended) {
            this.registry?.getMusicPlayer().stopAndDisconnect(srv.guildId);
          }
        }
        const due = await this.featureStore.listDueWorkflows();
        for (const wf of due) {
          const suspension = await this.store.getServerSuspension(wf.guildId);
          if (suspension.suspended) continue;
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

    this.jobScheduler.register({
      name: 'ticket-inactivity-automation',
      description: 'Checks idle CARDOSO TICKETS for optional inactivity reminders and auto-closure',
      intervalMs: 15 * 60 * 1000,
      handler: async () => {
        if (!this.store || !client.isReady()) return;
        await runTicketInactivityAutomation(client, this.store, this.logger);
      },
    });

    if (this.config.keepAliveUrl) {
      const keepAliveTarget = this.config.keepAliveUrl;
      const keepAliveMinutes = Math.round(this.config.keepAliveIntervalMs / 60_000);
      this.jobScheduler.register({
        name: 'web-api-keep-alive',
        description: `Pings ${keepAliveTarget} every ${keepAliveMinutes} minute(s) to keep Web/API responsive`,
        intervalMs: this.config.keepAliveIntervalMs,
        handler: async () => {
          try {
            const res = await fetch(keepAliveTarget, {
              method: 'GET',
              headers: { 'User-Agent': 'CARDOSO-Bot-HealthCheck/1.0' },
              signal: AbortSignal.timeout(10_000),
            });
            if (!res.ok) {
              this.logger.warn('Web/API keep-alive health check returned non-OK status', {
                url: keepAliveTarget,
                status: res.status,
              });
            } else {
              this.logger.debug('Web/API keep-alive health check succeeded', {
                url: keepAliveTarget,
                status: res.status,
              });
            }
          } catch (error) {
            this.logger.warn('Web/API keep-alive health check unreachable', {
              url: keepAliveTarget,
              error: error instanceof Error ? error.message : String(error),
            });
          }
        },
      });
      this.logger.info('Web/API keep-alive schedule enabled', {
        url: keepAliveTarget,
        intervalMinutes: keepAliveMinutes,
      });
    }

    this.jobScheduler.startAll(false);
    if (this.config.keepAliveUrl) {
      void this.jobScheduler.runNow('web-api-keep-alive').catch(() => undefined);
    }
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
