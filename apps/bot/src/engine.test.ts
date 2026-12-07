import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { CentralAiEngine, type AiProviderAdapter } from '@cardoso/ai';
import { createLogger, FileBotConfigStore, FileFeatureDataStore } from '@cardoso/database';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadBotConfig } from './config.js';
import { extractNaturalChatIntent } from './modules/aiModule.js';
import { createCatalogModulePlugins } from './modules/createDefaultModules.js';
import {
  buildStaffNoteModal,
  buildTicketCloseModal,
  buildTicketControlButtons,
  buildTicketControlRows,
  buildTicketLauncherComponents,
  buildTicketOpenModal,
  buildTicketRatingRow,
  buildTicketTranscriptHtml,
  formatTicketChannelName,
  formatTicketWelcome,
  parseDepartments,
} from './tickets/ticketUi.js';
import { matchTicketFaq } from './tickets/ticketActions.js';
import { getDefaultDepartments, getTicketLocale } from './tickets/ticketI18n.js';
import { ModularBotRegistry } from './registry/moduleRegistry.js';
import type {
  CommandInteractionLike,
  CommandReplyPayload,
} from './registry/types.js';

function createStubAiEngine(): CentralAiEngine {
  const provider: AiProviderAdapter = {
    name: 'stub-gemini-free',
    kind: 'gemini-free',
    model: 'gemini-2.5-flash',
    isConfigured: () => true,
    checkHealth: async () => ({
      name: 'stub-gemini-free',
      kind: 'gemini-free',
      model: 'gemini-2.5-flash',
      configured: true,
      reachable: true,
      note: 'stub',
    }),
    generate: async (input) => {
      const prompt = input.messages[input.messages.length - 1]?.content ?? '';
      return {
        text: prompt.toLowerCase().includes('soomaali') || prompt.toLowerCase().includes('sidee')
          ? 'Waan fiicanahay walaal! Sideen kuu caawin karaa maanta?'
          : `Translated/Answered: ${prompt}`,
      };
    },
  };
  return new CentralAiEngine({
    providers: [provider],
    logger: createLogger('bot-ai-test', { minLevel: 'error' }),
  });
}

function createFakeInteraction(options: {
  commandName: string;
  subcommand?: string | null;
  guildId?: string | null;
  guildName?: string | null;
  channelId?: string | null;
  userId?: string;
  username?: string;
  hasManageGuildPermission?: boolean;
  hasModerateMembersPermission?: boolean;
  strings?: Record<string, string>;
  booleans?: Record<string, boolean>;
  integers?: Record<string, number>;
  users?: Record<string, { id: string; username: string }>;
  channels?: Record<string, string>;
  roles?: Record<string, string>;
}): { interaction: CommandInteractionLike; replies: CommandReplyPayload[] } {
  const replies: CommandReplyPayload[] = [];
  const interaction: CommandInteractionLike = {
    commandName: options.commandName,
    guildId: options.guildId ?? 'guild-test-1',
    guildName: options.guildName ?? 'Cardoso Test Guild',
    channelId: options.channelId ?? 'chan-100',
    userId: options.userId ?? '999001',
    username: options.username ?? 'cardoso_tester',
    hasManageGuildPermission: options.hasManageGuildPermission ?? true,
    hasModerateMembersPermission: options.hasModerateMembersPermission ?? true,
    getSubcommand: () => options.subcommand ?? null,
    getStringOption: (name) => options.strings?.[name] ?? null,
    getBooleanOption: (name) => options.booleans?.[name] ?? null,
    getIntegerOption: (name) => options.integers?.[name] ?? null,
    getUserOption: (name) => options.users?.[name] ?? null,
    getChannelIdOption: (name) => options.channels?.[name] ?? null,
    getRoleIdOption: (name) => options.roles?.[name] ?? null,
    deferReply: async () => undefined,
    reply: async (payload) => {
      replies.push(payload);
    },
  };
  return { interaction, replies };
}

describe('CARDOSO BOTS Phase 3 & Phase 4 Modular Central Bot Engine + 7 Core Bots', () => {
  let tempDir: string;
  let store: FileBotConfigStore;
  let featureStore: FileFeatureDataStore;
  let registry: ModularBotRegistry;

  beforeAll(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cardoso-bot-p4-test-'));
    store = new FileBotConfigStore(tempDir);
    featureStore = new FileFeatureDataStore(tempDir);
    const logger = createLogger('bot-test', { minLevel: 'error' });

    registry = new ModularBotRegistry({
      store,
      featureStore,
      aiEngine: createStubAiEngine(),
      logger,
    });

    for (const plugin of createCatalogModulePlugins()) {
      registry.register(plugin);
    }
    await registry.initializeAll();
  });

  afterAll(async () => {
    await registry.shutdownAll();
    await fs.rm(tempDir, { recursive: true, force: true, maxRetries: 3 });
  });

  it('registers all 11 CARDOSO modules and exports slash commands for core + modular bots', () => {
    expect(registry.listModules()).toHaveLength(11);
    const names = registry.toDiscordCommandsJson().map((c) => c.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'cardoso',
        'ai',
        'voice',
        'translate',
        'mod',
        'welcome',
        'ticket',
        'rank',
        'leaderboard',
        'challenge',
        'music',
        'auto',
        'analytics',
      ])
    );
  });

  it('blocks disabled bot commands and supports natural cardoso / @mention chat & TRANSLATOR once enabled', async () => {
    // Disabled initially -> cleanly blocked
    const blocked = createFakeInteraction({
      commandName: 'ai',
      subcommand: 'provider',
      guildId: 'guild-ai',
    });
    await registry.dispatchCommand(blocked.interaction);
    expect(blocked.replies[0]?.content).toContain('disabled');

    // Verify /ai ask and /cardoso ask are removed from slash commands
    const allCommands = registry.toDiscordCommandsJson();
    const aiCmd = allCommands.find((c) => c.name === 'ai');
    const cardosoCmd = allCommands.find((c) => c.name === 'cardoso');
    expect(aiCmd?.options?.some((o) => o.name === 'ask')).toBe(false);
    expect(cardosoCmd?.options?.some((o) => o.name === 'ask')).toBe(false);

    // Enable AI & Translator for guild-ai
    await store.upsertGuildModule({
      guildId: 'guild-ai',
      botId: 'cardoso-ai',
      enabled: true,
      updatedByUserId: 'admin',
    });
    await store.upsertGuildModule({
      guildId: 'guild-ai',
      botId: 'cardoso-translator',
      enabled: true,
      updatedByUserId: 'admin',
    });

    // 1. "cardoso <message>" triggers natural clean Somali chat
    let prefixReply = '';
    await registry.dispatchMessage({
      guildId: 'guild-ai',
      channelId: 'ch-1',
      authorId: 'u-friend-1',
      authorUsername: 'Mohamed',
      authorIsBot: false,
      content: 'cardoso asc walaal sidee tahay?',
      replyToMessage: async (text) => {
        prefixReply = text;
      },
    });
    expect(prefixReply).toContain('Waan fiicanahay');
    expect(prefixReply).not.toContain('Provider:');

    // 2. Direct @CARDOSO mention chat replies naturally without slash commands
    let mentionReply = '';
    await registry.dispatchMessage({
      guildId: 'guild-ai',
      channelId: 'ch-1',
      authorId: 'u-friend-1',
      authorUsername: 'Mohamed',
      authorIsBot: false,
      content: '<@1577372228650012722> Asc walaal sidee tahay?',
      botMentioned: true,
      cleanContentWithoutBotMention: 'Asc walaal sidee tahay?',
      replyToMessage: async (text) => {
        mentionReply = text;
      },
    });
    expect(mentionReply).toContain('Waan fiicanahay');

    // 3. Regular chat without "cardoso" or mention does NOT interrupt users
    let randomReply = '';
    await registry.dispatchMessage({
      guildId: 'guild-ai',
      channelId: 'ch-1',
      authorId: 'u-friend-2',
      authorUsername: 'Ali',
      authorIsBot: false,
      content: 'Normal conversation between members',
      replyToMessage: async (text) => {
        randomReply = text;
      },
    });
    expect(randomReply).toBe('');

    const translate = createFakeInteraction({
      commandName: 'translate',
      guildId: 'guild-ai',
      strings: { text: 'Ku soo dhawoow', to: 'en' },
    });
    await registry.dispatchCommand(translate.interaction);
    expect(translate.replies[0]?.content).toContain('CARDOSO TRANSLATOR');
  });

  it('executes CARDOSO MODERATOR warnings, anti-phishing auto-block, and per-server audit history', async () => {
    const guildId = 'guild-mod';
    await store.upsertGuildModule({
      guildId,
      botId: 'cardoso-moderator',
      enabled: true,
      updatedByUserId: 'admin',
    });

    const warn = createFakeInteraction({
      commandName: 'mod',
      subcommand: 'warn',
      guildId,
      users: { user: { id: 'u-spam-1', username: 'Spammer' } },
      strings: { reason: 'Repeated off-topic spam' },
    });
    await registry.dispatchCommand(warn.interaction);
    expect(warn.replies[0]?.content).toContain('Warned **Spammer**');

    let deleted = false;
    await registry.dispatchMessage({
      guildId,
      channelId: 'ch-1',
      authorId: 'u-spam-1',
      authorUsername: 'Spammer',
      authorIsBot: false,
      content: 'Claim your FREE NITRO at discord-gift.xyz now!',
      deleteMessage: async () => {
        deleted = true;
      },
    });
    expect(deleted).toBe(true);

    const history = createFakeInteraction({
      commandName: 'mod',
      subcommand: 'history',
      guildId,
      users: { user: { id: 'u-spam-1', username: 'Spammer' } },
    });
    await registry.dispatchCommand(history.interaction);
    expect(history.replies[0]?.content).toContain('ANTI_PHISHING');
    expect(history.replies[0]?.content).toContain('WARN');
  });

  it('executes CARDOSO WELCOME, TICKETS, GAMING, and AUTOMATION modular workflows end-to-end', async () => {
    const guildId = 'guild-community';
    for (const botId of [
      'cardoso-welcome',
      'cardoso-tickets',
      'cardoso-gaming',
      'cardoso-automation',
    ]) {
      await store.upsertGuildModule({ guildId, botId, enabled: true, updatedByUserId: 'admin' });
    }

    // WELCOME
    const welcomeSetup = createFakeInteraction({
      commandName: 'welcome',
      subcommand: 'setup',
      guildId,
      channels: { channel: 'ch-welcome' },
      strings: { message: 'Ku soo dhawoow {user}!' },
    });
    await registry.dispatchCommand(welcomeSetup.interaction);
    expect(welcomeSetup.replies[0]?.content).toContain('CARDOSO WELCOME');

    const verifyPanel = createFakeInteraction({
      commandName: 'welcome',
      subcommand: 'verify-panel',
      guildId,
      roles: { role: 'role-verified-1' },
    });
    await registry.dispatchCommand(verifyPanel.interaction);
    expect(verifyPanel.replies[0]?.withVerifyButton).toBe(true);

    // TICKETS
    const openTicket = createFakeInteraction({
      commandName: 'ticket',
      subcommand: 'open',
      guildId,
      strings: { department: 'Support', subject: 'Need Somali role' },
    });
    await registry.dispatchCommand(openTicket.interaction);
    expect(openTicket.replies[0]?.content).toContain('TKT-');

    // GAMING (message XP -> /rank -> /leaderboard)
    await registry.dispatchMessage({
      guildId,
      channelId: 'ch-general',
      authorId: 'u-gamer',
      authorUsername: 'CardosoPro',
      authorIsBot: false,
      content: 'Hello everyone!',
    });
    const rank = createFakeInteraction({
      commandName: 'rank',
      guildId,
      userId: 'u-gamer',
      username: 'CardosoPro',
    });
    await registry.dispatchCommand(rank.interaction);
    expect(rank.replies[0]?.content).toContain('20');

    // AUTOMATION
    const schedule = createFakeInteraction({
      commandName: 'auto',
      subcommand: 'schedule',
      guildId,
      channels: { channel: 'ch-announce' },
      integers: { interval_minutes: 60 },
      strings: { message: 'Weekly Somali Tech Meetup!' },
    });
    await registry.dispatchCommand(schedule.interaction);
    expect(schedule.replies[0]?.content).toContain('wf_');
  });

  it('executes Phase 5 CARDOSO VOICE AI consent workflow and CARDOSO MUSIC copyright-safe queue', async () => {
    const guildId = 'guild-voice-music';
    await store.upsertGuildModule({
      guildId,
      botId: 'cardoso-voice-ai',
      enabled: true,
      updatedByUserId: 'admin',
    });
    await store.upsertGuildModule({
      guildId,
      botId: 'cardoso-music',
      enabled: true,
      updatedByUserId: 'admin',
    });

    // 1. Voice Join posts visible consent notice
    const vJoin = createFakeInteraction({
      commandName: 'voice',
      subcommand: 'join',
      guildId,
      channels: { channel: 'vc-main' },
    });
    await registry.dispatchCommand(vJoin.interaction);
    expect(vJoin.replies[0]?.content).toContain('Zero Secret Recording');

    // 2. Voice Ask speaks via Central AI Engine in Somali
    const vAsk = createFakeInteraction({
      commandName: 'voice',
      subcommand: 'ask',
      guildId,
      strings: { prompt: 'Asc walaal sidee tahay?' },
    });
    await registry.dispatchCommand(vAsk.interaction);
    expect(vAsk.replies[0]?.content).toContain('CARDOSO VOICE AI');
    expect(vAsk.replies[0]?.content).toContain('Waan fiicanahay');

    // 3. Voice Leave disconnects cleanly
    const vLeave = createFakeInteraction({
      commandName: 'voice',
      subcommand: 'leave',
      guildId,
    });
    await registry.dispatchCommand(vLeave.interaction);
    expect(vLeave.replies[0]?.content).toContain('disconnected cleanly');

    // 3b. Open /join and /leave work for ANY regular server member (no Manage Server gate)
    const openJoin = createFakeInteraction({
      commandName: 'join',
      guildId,
      hasManageGuildPermission: false,
      hasModerateMembersPermission: false,
      channels: { channel: 'vc-open-1' },
    });
    await registry.dispatchCommand(openJoin.interaction);
    expect(openJoin.replies[0]?.content).toContain('Listening is ACTIVE');
    expect(openJoin.replies[0]?.content).toContain('Zero Secret Recording');

    const openLeave = createFakeInteraction({
      commandName: 'leave',
      guildId,
      hasManageGuildPermission: false,
      hasModerateMembersPermission: false,
    });
    await registry.dispatchCommand(openLeave.interaction);
    expect(openLeave.replies[0]?.content).toContain('ka baxay call-ka');

    // 4. Music rejects unauthorized scraping URL and accepts authorized public audio stream
    const badMusic = createFakeInteraction({
      commandName: 'music',
      subcommand: 'play',
      guildId,
      strings: { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
    });
    await registry.dispatchCommand(badMusic.interaction);
    expect(badMusic.replies[0]?.content).toContain('respects copyright');

    const goodMusic = createFakeInteraction({
      commandName: 'music',
      subcommand: 'play',
      guildId,
      strings: {
        url: 'https://upload.wikimedia.org/wikipedia/commons/a/a9/Example.ogg',
        title: 'Wikimedia Royalty-Free Sample',
      },
    });
    await registry.dispatchCommand(goodMusic.interaction);
    expect(goodMusic.replies[0]?.content).toContain('Now Playing');
  }, 45_000);

  it('executes Phase 6 CARDOSO ANALYTICS (Bot #10) overview & moderation reports cleanly', async () => {
    const guildId = 'guild-analytics-p6';
    await store.upsertGuildModule({
      guildId,
      botId: 'cardoso-analytics',
      enabled: true,
      updatedByUserId: 'admin',
    });

    await featureStore.recordCommandUsage({
      guildId,
      botId: 'cardoso-ai',
      commandName: 'ai',
      succeeded: true,
    });

    const analyticsOverview = createFakeInteraction({
      commandName: 'analytics',
      subcommand: 'overview',
      guildId,
      strings: { period: '7d' },
    });
    await registry.dispatchCommand(analyticsOverview.interaction);
    expect(analyticsOverview.replies[0]?.content).toContain('CARDOSO ANALYTICS — Server Overview');
    expect(analyticsOverview.replies[0]?.content).toContain('Commands Executed (7d)');

    const analyticsMod = createFakeInteraction({
      commandName: 'analytics',
      subcommand: 'moderation',
      guildId,
      strings: { period: '30d' },
    });
    await registry.dispatchCommand(analyticsMod.interaction);
    expect(analyticsMod.replies[0]?.content).toContain('CARDOSO ANALYTICS — Moderation & Support (30d)');
  }, 15_000);

  it('supports universal !prefix & top-level /slash music commands, Somali search, and playback confirmation gate', async () => {
    const guildId = 'guild-music-universal';
    await store.upsertGuildModule({
      guildId,
      botId: 'cardoso-music',
      enabled: true,
      updatedByUserId: 'admin',
    });

    // 1. All top-level music slash commands are registered cleanly
    const names = registry.toDiscordCommandsJson().map((c) => c.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'music',
        'play',
        'search',
        'pause',
        'resume',
        'skip',
        'stop',
        'queue',
        'nowplaying',
        'volume',
        'remove',
        'clear',
        'loop',
        'shuffle',
        'lyrics',
      ])
    );

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('itunes.apple.com/search')) {
        return new Response(
          JSON.stringify({
            results: [
              {
                trackId: 901,
                trackName: 'Macaanow',
                artistName: 'Nimco Dareen',
                artworkUrl100: 'https://is1-ssl.mzstatic.com/image/100x100bb.jpg',
                trackTimeMillis: 206000,
                trackViewUrl: 'https://music.apple.com/track/901',
                previewUrl: 'https://audio-ssl.itunes.apple.com/macaanow.m4a',
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes('api.deezer.com/search')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: 902,
                title: 'Baydhabo',
                duration: 328,
                preview: 'https://cdnt-preview.dzcdn.net/baydhabo.mp3',
                link: 'https://www.deezer.com/track/902',
                artist: { name: 'Xasan Aadan Samatar' },
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes('lrclib.net/api/search')) {
        return new Response(
          JSON.stringify([
            {
              trackName: 'Shape of You',
              artistName: 'Ed Sheeran',
              plainLyrics: 'The club is not the best place to find a lover...',
            },
          ]),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ data: [] }), { status: 200 });
    });

    try {
      // 2. If voice player rejects before playback confirmation, bot MUST NOT announce Now Playing
      const failedPlayReplies: CommandReplyPayload[] = [];
      await registry.dispatchMessage({
        guildId,
        channelId: 'ch-music',
        authorId: 'u-dj-1',
        authorUsername: 'SomaliDJ',
        authorIsBot: false,
        content: '!play Nimco Dareen',
        sendRichReply: async (p) => {
          failedPlayReplies.push(p);
        },
        playMusicInCurrentVoiceChannel: async () => {
          throw new Error('Audio stream timed out waiting for playback confirmation.');
        },
      });
      expect(failedPlayReplies[0]?.content).toContain('timed out');
      expect(failedPlayReplies[0]?.embed).toBeUndefined();
      expect(registry.getMusicManager().getState(guildId).currentTrack).toBeNull();

      // 3. Confirmed playback announces Now Playing with artist, provider, duration, status, thumbnail, and source link
      const playReplies: CommandReplyPayload[] = [];
      await registry.dispatchMessage({
        guildId,
        channelId: 'ch-music',
        authorId: 'u-dj-1',
        authorUsername: 'SomaliDJ',
        authorIsBot: false,
        content: '!play Nimco Dareen',
        sendRichReply: async (p) => {
          playReplies.push(p);
        },
        playMusicInCurrentVoiceChannel: async () => ({ voiceChannelId: 'vc-somali' }),
      });
      const npEmbed = playReplies[0]?.embed;
      expect(npEmbed?.title).toBe('Macaanow');
      expect(npEmbed?.thumbnailUrl).toContain('300x300bb');
      expect(npEmbed?.fields?.some((f) => f.value.includes('Nimco Dareen'))).toBe(true);
      expect(npEmbed?.fields?.some((f) => f.value.includes('30s Official Preview'))).toBe(true);
      expect(npEmbed?.fields?.some((f) => f.value.includes('https://music.apple.com/track/901'))).toBe(true);

      // 4. Queue second song via /play slash command, inspect !queue, !shuffle, !remove, !volume, !loop, !lyrics, !stop
      const secondPlay = createFakeInteraction({
        commandName: 'play',
        guildId,
        strings: { song: 'Xasan Aadan Samatar' },
      });
      await registry.dispatchCommand(secondPlay.interaction);
      expect(secondPlay.replies[0]?.embed?.title).toBe('Baydhabo');

      const volReplies: CommandReplyPayload[] = [];
      await registry.dispatchMessage({
        guildId,
        channelId: 'ch-music',
        authorId: 'u-dj-1',
        authorUsername: 'SomaliDJ',
        authorIsBot: false,
        content: '!volume 55',
        sendRichReply: async (p) => {
          volReplies.push(p);
        },
      });
      expect(volReplies[0]?.content).toContain('55%');

      const loopReplies: CommandReplyPayload[] = [];
      await registry.dispatchMessage({
        guildId,
        channelId: 'ch-music',
        authorId: 'u-dj-1',
        authorUsername: 'SomaliDJ',
        authorIsBot: false,
        content: '!loop',
        sendRichReply: async (p) => {
          loopReplies.push(p);
        },
      });
      expect(loopReplies[0]?.content).toContain('TRACK');

      const lyricsReplies: CommandReplyPayload[] = [];
      await registry.dispatchMessage({
        guildId,
        channelId: 'ch-music',
        authorId: 'u-dj-1',
        authorUsername: 'SomaliDJ',
        authorIsBot: false,
        content: '!lyrics Shape of You',
        sendRichReply: async (p) => {
          lyricsReplies.push(p);
        },
      });
      expect(lyricsReplies[0]?.embed?.description).toContain('best place');

      const stopReplies: CommandReplyPayload[] = [];
      await registry.dispatchMessage({
        guildId,
        channelId: 'ch-music',
        authorId: 'u-dj-1',
        authorUsername: 'SomaliDJ',
        authorIsBot: false,
        content: '!stop',
        sendRichReply: async (p) => {
          stopReplies.push(p);
        },
      });
      expect(stopReplies[0]?.content).toContain('stopped playback');
    } finally {
      fetchSpy.mockRestore();
    }
  }, 15_000);

  it('blocks slash commands and prefix messages when a guild is suspended by admin and restores access when reopened', async () => {
    const guildId = 'guild-suspend-enforce-1';
    await store.upsertGuildModule({
      guildId,
      botId: 'cardoso-ai',
      enabled: true,
      updatedByUserId: 'admin',
    });
    await store.setServerSuspended({
      guildId,
      guildName: 'Suspended Test Guild',
      suspended: true,
      reason: 'Billing pause',
      actorUserId: 'usr_admin_1',
    });

    // Slash command returns suspended notice
    const slashWhileSuspended = createFakeInteraction({
      commandName: 'cardoso',
      subcommand: 'status',
      guildId,
    });
    await registry.dispatchCommand(slashWhileSuspended.interaction);
    expect(slashWhileSuspended.replies[0]?.content).toContain('suspended');
    expect(slashWhileSuspended.replies[0]?.content).toContain('Billing pause');

    // Prefix message ("cardoso ...") is ignored while suspended
    let msgReplyWhileSuspended = '';
    await registry.dispatchMessage({
      guildId,
      channelId: 'ch-1',
      authorId: 'u-1',
      authorUsername: 'Tester',
      authorIsBot: false,
      content: 'cardoso asc walaal sidee tahay?',
      replyToMessage: async (text) => {
        msgReplyWhileSuspended = text;
      },
    });
    expect(msgReplyWhileSuspended).toBe('');

    // Re-open the server -> both slash commands and prefix chat work again immediately
    await store.setServerSuspended({
      guildId,
      suspended: false,
      actorUserId: 'usr_admin_1',
    });

    const slashAfterReopen = createFakeInteraction({
      commandName: 'cardoso',
      subcommand: 'status',
      guildId,
    });
    await registry.dispatchCommand(slashAfterReopen.interaction);
    expect(slashAfterReopen.replies[0]?.content).not.toContain('suspended');

    let msgReplyAfterReopen = '';
    await registry.dispatchMessage({
      guildId,
      channelId: 'ch-1',
      authorId: 'u-1',
      authorUsername: 'Tester',
      authorIsBot: false,
      content: 'cardoso asc walaal sidee tahay?',
      replyToMessage: async (text) => {
        msgReplyAfterReopen = text;
      },
    });
    expect(msgReplyAfterReopen).toContain('Waan fiicanahay');
  });

  it('derives HTTPS keep-alive health URL cleanly and defaults to 5-minute interval', () => {
    const prevKeepAlive = process.env.KEEP_ALIVE_URL;
    const prevWebBase = process.env.WEB_BASE_URL;
    const prevInterval = process.env.KEEP_ALIVE_INTERVAL_MINUTES;
    try {
      delete process.env.KEEP_ALIVE_URL;
      delete process.env.KEEP_ALIVE_INTERVAL_MINUTES;
      process.env.WEB_BASE_URL = 'https://cardoso-bots.onrender.com/';
      const derived = loadBotConfig();
      expect(derived.keepAliveUrl).toBe('https://cardoso-bots.onrender.com/api/health');
      expect(derived.keepAliveIntervalMs).toBe(5 * 60 * 1000);

      // Local HTTP URL is safely ignored
      process.env.WEB_BASE_URL = 'http://127.0.0.1:5173';
      const localCfg = loadBotConfig();
      expect(localCfg.keepAliveUrl).toBe('');

      // Explicit KEEP_ALIVE_URL overrides WEB_BASE_URL
      process.env.KEEP_ALIVE_URL = 'https://my-app.onrender.com/api/health';
      const explicit = loadBotConfig();
      expect(explicit.keepAliveUrl).toBe('https://my-app.onrender.com/api/health');
    } finally {
      if (prevKeepAlive === undefined) delete process.env.KEEP_ALIVE_URL;
      else process.env.KEEP_ALIVE_URL = prevKeepAlive;
      if (prevWebBase === undefined) delete process.env.WEB_BASE_URL;
      else process.env.WEB_BASE_URL = prevWebBase;
      if (prevInterval === undefined) delete process.env.KEEP_ALIVE_INTERVAL_MINUTES;
      else process.env.KEEP_ALIVE_INTERVAL_MINUTES = prevInterval;
    }
  });

  it('executes modern CARDOSO TICKETS v2 setup, panel, open limits, claim, priority, close, reopen, stats & safe HTML transcripts', async () => {
    const guildId = 'guild-tickets-modern-1';
    await store.upsertGuildModule({
      guildId,
      botId: 'cardoso-tickets',
      enabled: true,
      updatedByUserId: 'admin',
    });

    // 1. /ticket setup
    const setupRes = createFakeInteraction({
      commandName: 'ticket',
      subcommand: 'setup',
      guildId,
      channels: { category: 'cat-100', log_channel: 'log-200' },
      roles: { staff_role: 'role-staff-1' },
      integers: { max_open: 1 },
      strings: { departments: 'General, Technical, Billing' },
      booleans: { collect_feedback: true },
    });
    await registry.dispatchCommand(setupRes.interaction);
    expect(setupRes.replies[0]?.embed?.title).toContain('Support Desk Settings Updated');

    // 2. /ticket panel
    const panelRes = createFakeInteraction({
      commandName: 'ticket',
      subcommand: 'panel',
      guildId,
      strings: { style: 'buttons', title: 'Somali Help Desk' },
    });
    await registry.dispatchCommand(panelRes.interaction);
    expect(panelRes.replies[0]?.content).toContain('CARDOSO TICKETS');

    // 3. /ticket open (first succeeds, second blocked by max_open=1)
    const openOne = createFakeInteraction({
      commandName: 'ticket',
      subcommand: 'open',
      guildId,
      channelId: 'ch-ticket-1',
      userId: 'u-member-1',
      strings: { department: 'Technical', subject: 'Audio lag in voice', priority: 'HIGH' },
    });
    await registry.dispatchCommand(openOne.interaction);
    const idMatch = openOne.replies[0]?.content.match(/TKT-[A-F0-9]+/);
    expect(idMatch).not.toBeNull();
    const ticketId = idMatch![0];

    const openTwoBlocked = createFakeInteraction({
      commandName: 'ticket',
      subcommand: 'open',
      guildId,
      userId: 'u-member-1',
      strings: { department: 'General', subject: 'Second ticket spam' },
    });
    await registry.dispatchCommand(openTwoBlocked.interaction);
    expect(openTwoBlocked.replies[0]?.content).toContain('1/1');

    // 4. /ticket claim auto-detects by channelId inside ch-ticket-1
    const claimRes = createFakeInteraction({
      commandName: 'ticket',
      subcommand: 'claim',
      guildId,
      channelId: 'ch-ticket-1',
      userId: 'u-staff-9',
    });
    await registry.dispatchCommand(claimRes.interaction);
    expect(claimRes.replies[0]?.content).toContain(ticketId);
    expect(claimRes.replies[0]?.content).toContain('claimed');

    // 5. /ticket priority -> URGENT
    const prioRes = createFakeInteraction({
      commandName: 'ticket',
      subcommand: 'priority',
      guildId,
      channelId: 'ch-ticket-1',
      strings: { level: 'URGENT' },
    });
    await registry.dispatchCommand(prioRes.interaction);
    expect(prioRes.replies[0]?.content).toContain('Urgent');

    // 6. /ticket close with rating -> /ticket stats -> /ticket reopen
    const closeRes = createFakeInteraction({
      commandName: 'ticket',
      subcommand: 'close',
      guildId,
      channelId: 'ch-ticket-1',
      strings: { reason: 'Fixed cleanly' },
      integers: { rating: 5 },
    });
    await registry.dispatchCommand(closeRes.interaction);
    expect(closeRes.replies[0]?.content).toContain('closed and archived');

    const statsRes = createFakeInteraction({
      commandName: 'ticket',
      subcommand: 'stats',
      guildId,
    });
    await registry.dispatchCommand(statsRes.interaction);
    expect(statsRes.replies[0]?.embed?.title).toContain('Support Desk Metrics');

    const reopenRes = createFakeInteraction({
      commandName: 'ticket',
      subcommand: 'reopen',
      guildId,
      strings: { id: ticketId },
    });
    await registry.dispatchCommand(reopenRes.interaction);
    expect(reopenRes.replies[0]?.content).toContain('reopened');

    // 7. Department styling, Discord.js schema validation (.toJSON()), & XSS-safe HTML transcript
    const depts = parseDepartments('Technical, Reports, Billing, General');
    expect(depts.map((d) => d.emoji)).toEqual(['🛠️', '🚨', '💳', '🎫']);

    // Validates ALL 4 flagship departments + department-specific Discord Modal schemas (<=45 char labels)
    const flagship = parseDepartments(undefined, getDefaultDepartments('en'), 'en');
    expect(flagship.map((d) => d.name)).toEqual([
      'Caawinaad',
      'Report Player',
      'Report Leader',
      'Report Admin',
    ]);
    expect(flagship.map((d) => d.formType)).toEqual([
      'general',
      'report-player',
      'report-leader',
      'report-admin',
    ]);
    for (const dept of flagship) {
      expect(() => buildTicketOpenModal(dept, 'en').toJSON()).not.toThrow();
      expect(() => buildTicketOpenModal(dept, 'so').toJSON()).not.toThrow();
    }
    expect(() => buildTicketOpenModal('Technical').toJSON()).not.toThrow();
    expect(() => buildTicketOpenModal('Very Long Custom Support Department Name').toJSON()).not.toThrow();
    expect(() => buildTicketCloseModal(ticketId).toJSON()).not.toThrow();
    expect(() => buildStaffNoteModal(ticketId).toJSON()).not.toThrow();
    expect(() => buildTicketLauncherComponents(flagship, 'dropdown', 'so').map((r) => r.toJSON())).not.toThrow();
    expect(() => buildTicketLauncherComponents(flagship, 'buttons', 'ar').map((r) => r.toJSON())).not.toThrow();
    expect(() => buildTicketRatingRow(ticketId).toJSON()).not.toThrow();

    // Verify welcome placeholder replacement NEVER leaks literal {ticketId} or {num}
    const formattedWelcome = formatTicketWelcome(
      'Welcome {user} to {department} ({ticketId} / {ticket_id} / {num}) in {server}!',
      {
        user: '<@12345>',
        department: 'Caawinaad',
        ticketId,
        ticketNumber: '#0001',
        serverName: 'Cardoso Guild',
      }
    );
    expect(formattedWelcome).not.toContain('{ticketId}');
    expect(formattedWelcome).not.toContain('{ticket_id}');
    expect(formattedWelcome).not.toContain('{num}');
    expect(formattedWelcome).toContain(ticketId);
    expect(formattedWelcome).toContain('#0001');
    expect(formattedWelcome).toContain('<@12345>');

    // Verify channel naming pattern formatting
    const chanName = formatTicketChannelName('🎫-{dept}-{num}', {
      deptSlug: 'report-admin',
      userSlug: 'halima',
      ticketNumber: 4,
      ticketId,
    });
    expect(chanName).toContain('report-admin');
    expect(chanName).toContain('0004');

    // Verify multilingual locales (EN / SO / AR) and instant FAQ matcher
    expect(getTicketLocale('so').btnClose).toBeTruthy();
    expect(getTicketLocale('ar').btnClose).toBeTruthy();
    const faqMatch = matchTicketFaq('I lost my password and cannot login', [
      { id: 'f1', trigger: 'password, login', question: 'Reset Password', answer: 'Use /account.' },
    ]);
    expect(faqMatch?.id).toBe('f1');

    // Verify advanced staff slash commands: /ticket check, /ticket test, /ticket status PENDING, /ticket assign, /ticket unclaim, /ticket transfer, /ticket note & notes (and non-staff block!)
    const checkCmd = createFakeInteraction({ commandName: 'ticket', subcommand: 'check', guildId });
    await registry.dispatchCommand(checkCmd.interaction);
    expect(checkCmd.replies[0]?.content).toContain('verified');

    const statusPending = createFakeInteraction({
      commandName: 'ticket',
      subcommand: 'status',
      guildId,
      channelId: 'ch-ticket-1',
      strings: { state: 'PENDING' },
    });
    await registry.dispatchCommand(statusPending.interaction);
    expect(statusPending.replies[0]?.content).toContain('PENDING');

    const assignRes = createFakeInteraction({
      commandName: 'ticket',
      subcommand: 'assign',
      guildId,
      channelId: 'ch-ticket-1',
      users: { staff: { id: 'u-lead-2', username: 'SeniorLead' } },
    });
    await registry.dispatchCommand(assignRes.interaction);
    expect(assignRes.replies[0]?.content).toContain('u-lead-2');

    const unclaimRes = createFakeInteraction({
      commandName: 'ticket',
      subcommand: 'unclaim',
      guildId,
      channelId: 'ch-ticket-1',
    });
    await registry.dispatchCommand(unclaimRes.interaction);
    expect(unclaimRes.replies[0]?.content).toContain('unclaimed');

    const transferRes = createFakeInteraction({
      commandName: 'ticket',
      subcommand: 'transfer',
      guildId,
      channelId: 'ch-ticket-1',
      strings: { department: 'Report Leader' },
    });
    await registry.dispatchCommand(transferRes.interaction);
    expect(transferRes.replies[0]?.content).toContain('Report Leader');

    // Non-staff MUST be blocked from adding/reading private staff notes or exporting staff transcripts
    const blockedNote = createFakeInteraction({
      commandName: 'ticket',
      subcommand: 'note',
      guildId,
      channelId: 'ch-ticket-1',
      hasManageGuildPermission: false,
      hasModerateMembersPermission: false,
      strings: { text: 'Unauthorized snooping' },
    });
    await registry.dispatchCommand(blockedNote.interaction);
    expect(blockedNote.replies[0]?.content).toContain('staff');

    const staffNote = createFakeInteraction({
      commandName: 'ticket',
      subcommand: 'note',
      guildId,
      channelId: 'ch-ticket-1',
      strings: { text: 'Internal staff review complete' },
    });
    await registry.dispatchCommand(staffNote.interaction);
    expect(staffNote.replies[0]?.content).toContain('Internal staff note');
    expect(staffNote.replies[0]?.content).toContain('hidden from ticket creator');

    const staffNotesList = createFakeInteraction({
      commandName: 'ticket',
      subcommand: 'notes',
      guildId,
      channelId: 'ch-ticket-1',
    });
    await registry.dispatchCommand(staffNotesList.interaction);
    expect(staffNotesList.replies[0]?.content).toContain('Internal staff review complete');
    expect(staffNotesList.replies[0]?.ephemeral).toBe(true);

    // Control rows privacy guard: AI Assist button appears ONLY when consent+enabled AND general ticket (never on report tickets!)
    const tkt = (await store.getSupportTicket(guildId, ticketId))!;
    expect(() => buildTicketControlButtons(tkt).toJSON()).not.toThrow();
    const generalWithAi = buildTicketControlRows(
      { ...tkt, formType: 'general' },
      { language: 'en', collectFeedback: true, aiAssistEnabled: true, aiAssistConsentAccepted: true }
    );
    expect(JSON.stringify(generalWithAi.map((r) => r.toJSON()))).toContain('cardoso_ticket_ai:');
    const reportWithAiBlocked = buildTicketControlRows(
      { ...tkt, formType: 'report-admin' },
      { language: 'en', collectFeedback: true, aiAssistEnabled: true, aiAssistConsentAccepted: true }
    );
    expect(JSON.stringify(reportWithAiBlocked.map((r) => r.toJSON()))).not.toContain('cardoso_ticket_ai:');

    const html = buildTicketTranscriptHtml(tkt, 'Cardoso Guild', [
      {
        authorId: 'u1',
        authorTag: 'Tester',
        content: '<script>alert("xss")</script> Asc walaal',
        attachments: ['https://cdn.discordapp.com/attachments/1/2/evidence.png'],
        createdAt: new Date().toISOString(),
      },
    ]);
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('evidence.png');
    expect(html).toContain(ticketId);
  });

  it('routes batuulo / @batuulo messages and direct replies to Batuulo persona with Discord display-name memory while preserving cardoso chat', async () => {
    const guildId = 'guild-batuulo-chat';
    await store.upsertGuildModule({
      guildId,
      botId: 'cardoso-ai',
      enabled: true,
      updatedByUserId: 'admin',
    });

    // Trigger parser checks
    expect(extractNaturalChatIntent({ content: 'batuulo asc' })).toEqual({
      mode: 'batuulo',
      prompt: 'asc',
    });
    expect(extractNaturalChatIntent({ content: '@batuulo sidee tahay?' })).toEqual({
      mode: 'batuulo',
      prompt: 'sidee tahay?',
    });
    expect(extractNaturalChatIntent({ content: 'asc batuulo' })).toEqual({
      mode: 'batuulo',
      prompt: 'asc batuulo',
    });
    expect(extractNaturalChatIntent({ content: 'cardoso asc' })).toEqual({
      mode: 'cardoso',
      prompt: 'asc',
    });

    // End-to-end Batuulo turn 1 -> tracks message ID -> user replies directly to Batuulo message ID
    let reply1 = '';
    await registry.dispatchMessage({
      guildId,
      channelId: 'ch-chat',
      authorId: 'u-faarax',
      authorUsername: 'faarax_99',
      authorDisplayName: 'Faarax',
      authorIsBot: false,
      content: '@batuulo asc',
      replyToMessage: async (text) => {
        reply1 = text;
        return 'msg-batuulo-101';
      },
    });
    expect(reply1.length).toBeGreaterThan(0);

    // Direct reply to msg-batuulo-101 routes seamlessly back to Batuulo without typing "batuulo" again
    let reply2 = '';
    await registry.dispatchMessage({
      guildId,
      channelId: 'ch-chat',
      authorId: 'u-faarax',
      authorUsername: 'faarax_99',
      authorDisplayName: 'Faarax',
      authorIsBot: false,
      content: 'Haa aan is baranno',
      repliedToBot: true,
      repliedToMessageId: 'msg-batuulo-101',
      replyToMessage: async (text) => {
        reply2 = text;
        return 'msg-batuulo-102';
      },
    });
    expect(reply2.length).toBeGreaterThan(0);

    // Verify Batuulo persisted the user's relationship state & conversation history in the store
    const storedBatuulo = await store.getBatuuloProfile(guildId, 'u-faarax');
    expect(storedBatuulo).not.toBeNull();
    expect(storedBatuulo?.preferredName).toBe('Faarax');
    expect(storedBatuulo?.gender).toBe('male');
    expect(storedBatuulo?.stage).toBe('acquainted');
    expect(storedBatuulo?.history).toHaveLength(4);

    // Duplicate messageId replay is safely ignored (zero duplicate replies!)
    let dupReplyCount = 0;
    const dupEvent = {
      messageId: 'discord-msg-dup-99',
      guildId,
      channelId: 'ch-chat',
      authorId: 'u-faarax',
      authorUsername: 'faarax_99',
      authorDisplayName: 'Faarax',
      authorIsBot: false,
      content: '@batuulo kwrn',
      replyToMessage: async () => {
        dupReplyCount += 1;
        return 'msg-batuulo-103';
      },
    };
    await registry.dispatchMessage(dupEvent);
    await registry.dispatchMessage(dupEvent);
    expect(dupReplyCount).toBe(1);

    // User memory opt-out erases persisted Batuulo memory and prevents new storage
    const optOutCmd = createFakeInteraction({
      commandName: 'ai',
      subcommand: 'memory',
      guildId,
      userId: 'u-faarax',
      strings: { action: 'opt-out' },
    });
    await registry.dispatchCommand(optOutCmd.interaction);
    expect(await store.getBatuuloProfile(guildId, 'u-faarax')).toBeNull();

    // Even after chatting while opted out, ZERO profile is saved to persistent store
    await registry.dispatchMessage({
      messageId: 'discord-msg-optedout-1',
      guildId,
      channelId: 'ch-chat',
      authorId: 'u-faarax',
      authorUsername: 'faarax_99',
      authorDisplayName: 'Faarax',
      authorIsBot: false,
      content: 'batuulo asc',
      replyToMessage: async () => 'msg-batuulo-104',
    });
    expect(await store.getBatuuloProfile(guildId, 'u-faarax')).toBeNull();

    // Per-server /ai batuulo config can restrict channel or disable Batuulo cleanly
    const disableBatuulo = createFakeInteraction({
      commandName: 'ai',
      subcommand: 'batuulo',
      guildId,
      booleans: { enabled: false },
    });
    await registry.dispatchCommand(disableBatuulo.interaction);
    expect(disableBatuulo.replies[0]?.content).toContain('DISABLED');

    let disabledReply = '';
    await registry.dispatchMessage({
      messageId: 'discord-msg-disabled-1',
      guildId,
      channelId: 'ch-chat',
      authorId: 'u-other-user',
      authorUsername: 'ali_so',
      authorDisplayName: 'Cali',
      authorIsBot: false,
      content: 'batuulo asc',
      replyToMessage: async (text) => {
        disabledReply = text;
      },
    });
    expect(disabledReply).toBe('');

    // Re-enable Batuulo, test "hee batuulo" trigger, /ai feedback, and /ai quality metrics + RBAC
    const reEnableBatuulo = createFakeInteraction({
      commandName: 'ai',
      subcommand: 'batuulo',
      guildId,
      booleans: { enabled: true },
    });
    await registry.dispatchCommand(reEnableBatuulo.interaction);
    expect(reEnableBatuulo.replies[0]?.content).toContain('ENABLED');
    expect(extractNaturalChatIntent({ content: 'hee batuulo' })?.mode).toBe('batuulo');

    const feedbackCmd = createFakeInteraction({
      commandName: 'ai',
      subcommand: 'feedback',
      guildId,
      userId: 'u-faarax',
      integers: { rating: 5 },
      strings: { comment: 'Af-Soomaali qurux badan!' },
    });
    await registry.dispatchCommand(feedbackCmd.interaction);
    expect(feedbackCmd.replies[0]?.content).toContain('5/5');

    const qualityDenied = createFakeInteraction({
      commandName: 'ai',
      subcommand: 'quality',
      guildId,
      hasManageGuildPermission: false,
    });
    await registry.dispatchCommand(qualityDenied.interaction);
    expect(qualityDenied.replies[0]?.content).toContain('Permission denied');

    const qualityAdmin = createFakeInteraction({
      commandName: 'ai',
      subcommand: 'quality',
      guildId,
      hasManageGuildPermission: true,
    });
    await registry.dispatchCommand(qualityAdmin.interaction);
    expect(qualityAdmin.replies[0]?.content).toContain('Batuulo Conversation Quality');
    expect(qualityAdmin.replies[0]?.content).toContain('5/5');
  });
});
