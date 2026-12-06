import type { CentralAiEngine } from '@cardoso/ai';
import type {
  BotConfigStore,
  FileFeatureDataStore,
  StructuredLogger,
} from '@cardoso/database';
import {
  AzureNeuralTtsAdapter,
  DiscordMusicPlayer,
  DiscordVoiceBridge,
  GroqOrpheusTtsAdapter,
  GroqWhisperSttAdapter,
  MusicQueueManager,
  PiperTtsAdapter,
  VoiceSessionManager,
  WhisperCppSttAdapter,
  WindowsSapiTtsAdapter,
} from '@cardoso/voice';
import {
  PermissionFlagsBits,
  SlashCommandBuilder,
  type RESTPostAPIChatInputApplicationCommandsJSONBody,
} from 'discord.js';
import type {
  BotModuleContext,
  BotModulePlugin,
  CommandInteractionLike,
  GuildMessageEventLike,
} from './types.js';

export function buildCoreEngineCommandJson(): RESTPostAPIChatInputApplicationCommandsJSONBody {
  return new SlashCommandBuilder()
    .setName('cardoso')
    .setDescription('CARDOSO BOTS Central Engine controls and modular status')
    .addSubcommand((sub) =>
      sub.setName('ping').setDescription('Verify live responsiveness of the CARDOSO Central Engine')
    )
    .addSubcommand((sub) =>
      sub
        .setName('status')
        .setDescription('Show engine storage mode, enabled bots, and active platform phase')
    )
    .addSubcommand((sub) =>
      sub
        .setName('modules')
        .setDescription('List all 10 modular CARDOSO bots and their ON/OFF state for this server')
    )
    .addSubcommand((sub) =>
      sub
        .setName('toggle')
        .setDescription(
          'Enable or disable a CARDOSO bot module for this server (Manage Server required)'
        )
        .addStringOption((opt) =>
          opt
            .setName('bot')
            .setDescription('Bot module slug (e.g. cardoso-ai, cardoso-moderator, cardoso-translator)')
            .setRequired(true)
        )
        .addBooleanOption((opt) =>
          opt
            .setName('enabled')
            .setDescription('Turn module ON (true) or OFF (false)')
            .setRequired(true)
        )
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.SendMessages)
    .toJSON();
}

export class ModularBotRegistry {
  private readonly modules = new Map<string, BotModulePlugin>();
  private readonly commandToModule = new Map<string, string>();
  private readonly store: BotConfigStore;
  private readonly featureStore: FileFeatureDataStore;
  private readonly aiEngine: CentralAiEngine;
  private readonly voiceManager: VoiceSessionManager;
  private readonly musicManager: MusicQueueManager;
  private readonly musicPlayer: DiscordMusicPlayer;
  private readonly voiceBridge: DiscordVoiceBridge;
  private readonly logger: StructuredLogger;

  constructor(deps: {
    store: BotConfigStore;
    featureStore: FileFeatureDataStore;
    aiEngine: CentralAiEngine;
    voiceManager?: VoiceSessionManager;
    musicManager?: MusicQueueManager;
    musicPlayer?: DiscordMusicPlayer;
    voiceBridge?: DiscordVoiceBridge;
    logger: StructuredLogger;
  }) {
    this.store = deps.store;
    this.featureStore = deps.featureStore;
    this.aiEngine = deps.aiEngine;
    this.logger = deps.logger;
    this.voiceManager =
      deps.voiceManager ??
      new VoiceSessionManager({
        aiEngine: deps.aiEngine,
        sttAdapters: [
          new GroqWhisperSttAdapter({
            apiKey: process.env.GROQ_API_KEY,
            baseUrl: process.env.GROQ_BASE_URL,
          }),
          new WhisperCppSttAdapter({
            binaryPath: process.env.WHISPER_CPP_PATH,
            modelPath: process.env.WHISPER_MODEL_PATH,
          }),
        ],
        ttsAdapters:
          process.env.VOICE_FAST_LOCAL_TTS?.trim().toLowerCase() === 'true'
            ? [
                new PiperTtsAdapter({
                  binaryPath: process.env.PIPER_TTS_PATH,
                  voiceModelPath: process.env.PIPER_VOICE_MODEL_PATH,
                }),
                new WindowsSapiTtsAdapter(),
                new AzureNeuralTtsAdapter({
                  apiKey: process.env.AZURE_SPEECH_KEY,
                  region: process.env.AZURE_SPEECH_REGION,
                  somaliVoice: process.env.AZURE_SOMALI_VOICE,
                }),
                new GroqOrpheusTtsAdapter({
                  apiKey: process.env.GROQ_API_KEY,
                  baseUrl: process.env.GROQ_BASE_URL,
                  voice: process.env.VOICE_ORPHEUS_VOICE,
                }),
              ]
            : [
                new AzureNeuralTtsAdapter({
                  apiKey: process.env.AZURE_SPEECH_KEY,
                  region: process.env.AZURE_SPEECH_REGION,
                  somaliVoice: process.env.AZURE_SOMALI_VOICE,
                }),
                new GroqOrpheusTtsAdapter({
                  apiKey: process.env.GROQ_API_KEY,
                  baseUrl: process.env.GROQ_BASE_URL,
                  voice: process.env.VOICE_ORPHEUS_VOICE,
                }),
                new PiperTtsAdapter({
                  binaryPath: process.env.PIPER_TTS_PATH,
                  voiceModelPath: process.env.PIPER_VOICE_MODEL_PATH,
                }),
                new WindowsSapiTtsAdapter(),
              ],
        logger: deps.logger,
      });
    const extraMusicHosts = (process.env.MUSIC_ALLOWED_HOSTS ?? '')
      .split(',')
      .map((h) => h.trim())
      .filter(Boolean);
    this.musicManager =
      deps.musicManager ??
      new MusicQueueManager({
        extraAllowedHosts: extraMusicHosts,
        isVoiceAiBusy: (guildId) => this.voiceManager.hasActiveSession(guildId),
      });
    this.musicPlayer =
      deps.musicPlayer ?? new DiscordMusicPlayer(this.musicManager, deps.logger);
    this.voiceBridge = deps.voiceBridge ?? new DiscordVoiceBridge(this.voiceManager, deps.logger);
  }

  getMusicManager(): MusicQueueManager {
    return this.musicManager;
  }

  getMusicPlayer(): DiscordMusicPlayer {
    return this.musicPlayer;
  }

  register(plugin: BotModulePlugin): void {
    if (this.modules.has(plugin.id)) {
      throw new Error(`Bot module "${plugin.id}" is already registered.`);
    }

    for (const commandName of plugin.commandNames) {
      const normalized = commandName.toLowerCase();
      if (normalized === 'cardoso') {
        throw new Error('Command name "cardoso" is reserved for the Central Bot Engine.');
      }
      if (this.commandToModule.has(normalized)) {
        throw new Error(`Slash command "/${normalized}" is already claimed by another module.`);
      }
      this.commandToModule.set(normalized, plugin.id);
    }

    this.modules.set(plugin.id, plugin);
    this.logger.debug('Registered bot module', {
      moduleId: plugin.id,
      commands: plugin.commandNames,
      releasePhase: plugin.definition.releasePhase,
    });
  }

  listModules(): BotModulePlugin[] {
    return Array.from(this.modules.values());
  }

  getModule(id: string): BotModulePlugin | undefined {
    return this.modules.get(id);
  }

  async initializeAll(): Promise<void> {
    const ctx = this.createContext();
    for (const mod of this.modules.values()) {
      if (mod.onLoad) {
        await mod.onLoad(ctx);
      }
    }
    this.logger.info('All modular CARDOSO bots initialized in registry', {
      registeredModulesCount: this.modules.size,
      storageEngine: this.store.engine,
    });
  }

  async shutdownAll(): Promise<void> {
    const ctx = this.createContext();
    for (const mod of this.modules.values()) {
      if (mod.onUnload) {
        await mod.onUnload(ctx);
      }
    }
  }

  toDiscordCommandsJson(): RESTPostAPIChatInputApplicationCommandsJSONBody[] {
    const commands: RESTPostAPIChatInputApplicationCommandsJSONBody[] = [
      buildCoreEngineCommandJson(),
    ];
    for (const mod of this.modules.values()) {
      commands.push(...mod.commandsJson);
    }
    return commands;
  }

  async dispatchMessage(event: GuildMessageEventLike): Promise<void> {
    if (event.authorIsBot) return;
    const suspension = await this.store.getServerSuspension(event.guildId);
    if (suspension.suspended) {
      if (this.musicPlayer.hasActiveConnection(event.guildId)) {
        this.musicPlayer.stopAndDisconnect(event.guildId);
      }
      if (this.voiceManager.hasActiveSession(event.guildId)) {
        this.voiceManager.leaveSession(event.guildId);
      }
      return;
    }

    const ctx = this.createContext();

    for (const mod of this.modules.values()) {
      if (!mod.handleMessage) continue;
      const enabled = await this.store.isBotEnabled(event.guildId, mod.id);
      if (!enabled) continue;
      try {
        await mod.handleMessage(event, ctx);
      } catch (error) {
        this.logger.error('Error in modular message handler', {
          moduleId: mod.id,
          guildId: event.guildId,
          error,
        });
      }
    }
  }

  async dispatchCommand(interaction: CommandInteractionLike): Promise<void> {
    const startedAt = Date.now();
    const cmdName = interaction.commandName.toLowerCase();
    const subCmd = interaction.getSubcommand()?.toLowerCase() ?? '';
    const isEphemeralCommand =
      cmdName === 'cardoso' ||
      cmdName === 'mod' ||
      cmdName === 'analytics' ||
      (cmdName === 'ticket' &&
        (subCmd === 'setup' ||
          subCmd === 'panel' ||
          subCmd === 'check' ||
          subCmd === 'test' ||
          subCmd === 'open' ||
          subCmd === 'note' ||
          subCmd === 'notes' ||
          subCmd === 'list' ||
          subCmd === 'transcript'));

    // Acknowledge Discord immediately (<200ms) before any disk, DB, or AI I/O
    // so Discord never hits its strict 3-second "The application did not respond" timeout.
    await interaction.deferReply(isEphemeralCommand);

    if (interaction.guildId) {
      const suspension = await this.store.getServerSuspension(interaction.guildId);
      if (suspension.suspended) {
        if (this.musicPlayer.hasActiveConnection(interaction.guildId)) {
          this.musicPlayer.stopAndDisconnect(interaction.guildId);
        }
        if (this.voiceManager.hasActiveSession(interaction.guildId)) {
          this.voiceManager.leaveSession(interaction.guildId);
        }
        await interaction.reply({
          content: [
            '⛔ **CARDOSO BOTS is currently suspended for this server by platform administration.**',
            ...(suspension.reason ? [`Reason: _${suspension.reason}_`] : []),
            'Please contact platform support if you believe this was in error.',
          ].join('\n'),
          ephemeral: true,
        });
        return;
      }
    }

    if (cmdName === 'cardoso') {
      await this.handleCoreCommand(interaction);
      this.logger.info('Handled core engine command', {
        command: cmdName,
        subcommand: interaction.getSubcommand(),
        guildId: interaction.guildId,
        durationMs: Date.now() - startedAt,
      });
      return;
    }

    const moduleId = this.commandToModule.get(cmdName);
    if (!moduleId) {
      await interaction.reply({
        content: `Unknown command \`/${cmdName}\`. Use \`/cardoso modules\` to inspect available CARDOSO modules.`,
        ephemeral: true,
      });
      return;
    }

    const plugin = this.modules.get(moduleId);
    if (!plugin) {
      await interaction.reply({
        content: 'Requested bot module is not loaded in the Central Bot Engine.',
        ephemeral: true,
      });
      return;
    }

    if (!interaction.guildId) {
      await interaction.reply({
        content: 'CARDOSO modular bot commands can only be executed inside a Discord server.',
        ephemeral: true,
      });
      return;
    }

    const enabled = await this.store.isBotEnabled(interaction.guildId, plugin.id);
    if (!enabled) {
      await interaction.reply({
        content: `**${plugin.definition.name}** is currently **disabled** for this server. A server administrator can enable it via \`/cardoso toggle bot:${plugin.id} enabled:true\` or from the CARDOSO web console.`,
        ephemeral: true,
      });
      return;
    }

    if (!plugin.handleCommand) {
      await interaction.reply({
        content: `**${plugin.definition.name}** is enabled for this server! Its full runtime handler activates in **Phase ${plugin.definition.releasePhase}**.`,
        ephemeral: true,
      });
      return;
    }

    await plugin.handleCommand(interaction, this.createContext());
    const durationMs = Date.now() - startedAt;
    await this.featureStore
      .recordCommandUsage({
        guildId: interaction.guildId,
        botId: plugin.id,
        commandName: cmdName,
        latencyMs: durationMs,
      })
      .catch(() => undefined);

    this.logger.info('Dispatched modular bot command', {
      moduleId: plugin.id,
      command: cmdName,
      guildId: interaction.guildId,
      durationMs,
    });
  }

  private createContext(): BotModuleContext {
    return {
      store: this.store,
      featureStore: this.featureStore,
      aiEngine: this.aiEngine,
      voiceManager: this.voiceManager,
      musicManager: this.musicManager,
      musicPlayer: this.musicPlayer,
      voiceBridge: this.voiceBridge,
      logger: this.logger,
      registeredModulesCount: this.modules.size,
    };
  }

  private async handleCoreCommand(interaction: CommandInteractionLike): Promise<void> {
    const subcommand = interaction.getSubcommand();

    if (subcommand === 'ping') {
      await interaction.reply({
        content: `CARDOSO Central Bot Engine online (Phase 4 · Storage: \`${this.store.engine}\` · Modules registered: **${this.modules.size}**).`,
        ephemeral: true,
      });
      return;
    }

    if (!interaction.guildId) {
      await interaction.reply({
        content: 'Please run `/cardoso` server management commands inside a Discord server.',
        ephemeral: true,
      });
      return;
    }

    if (subcommand === 'status') {
      const states = await this.store.listGuildModules(interaction.guildId);
      const enabledCount = states.filter((s) => s.enabled).length;
      await interaction.reply({
        content: [
          `**CARDOSO BOTS — Central Bot Engine (Phase 4)**`,
          `• Server: **${interaction.guildName ?? interaction.guildId}**`,
          `• Storage Engine: \`${this.store.engine}\``,
          `• Enabled Modules: **${enabledCount} / ${states.length}**`,
        ].join('\n'),
        ephemeral: true,
      });
      return;
    }

    if (subcommand === 'modules') {
      const states = await this.store.listGuildModules(interaction.guildId);
      const lines = states.map(
        (s) =>
          `${s.enabled ? '🟢' : '⚪'} **${s.bot.name}** (\`${s.bot.id}\`) — ${
            s.enabled ? 'Enabled' : 'Disabled'
          } · Phase ${s.bot.releasePhase}`
      );
      await interaction.reply({
        content: [`**CARDOSO Modular Bot Registry (${states.length} Bots)**`, ...lines].join('\n'),
        ephemeral: true,
      });
      return;
    }

    if (subcommand === 'toggle') {
      if (!interaction.hasManageGuildPermission) {
        await interaction.reply({
          content:
            'Permission denied: you must hold **Manage Server** or **Administrator** permission to toggle CARDOSO bot modules.',
          ephemeral: true,
        });
        return;
      }

      const botId = interaction.getStringOption('bot')?.trim().toLowerCase() ?? '';
      const enabled = interaction.getBooleanOption('enabled');

      if (!botId || enabled === null) {
        await interaction.reply({
          content: 'Please provide both `bot` (e.g. `cardoso-ai`) and `enabled` (`true` or `false`).',
          ephemeral: true,
        });
        return;
      }

      try {
        const updated = await this.store.upsertGuildModule({
          guildId: interaction.guildId,
          guildName: interaction.guildName ?? undefined,
          botId,
          enabled,
          updatedByUserId: `discord:${interaction.userId}`,
        });

        await interaction.reply({
          content: `**${updated.bot.name}** is now **${updated.enabled ? 'ENABLED' : 'DISABLED'}** for **${interaction.guildName ?? interaction.guildId}** (saved via \`${this.store.engine}\`).`,
          ephemeral: true,
        });
      } catch (error) {
        await interaction.reply({
          content:
            error instanceof Error
              ? error.message
              : 'Unable to update bot module state right now.',
          ephemeral: true,
        });
      }
      return;
    }

    await interaction.reply({
      content: 'Available `/cardoso` commands: `ping`, `status`, `modules`, `toggle`.',
      ephemeral: true,
    });
  }
}
