import { getBotBySlug } from '@cardoso/shared';
import {
  formatDuration,
  getMusicProvidersHealth,
  MusicPlaybackUnavailableError,
  RADIO_PRESETS,
  resolveMusicInput,
  searchMusicEngine,
  searchMusicLyrics,
  type GuildMusicState,
  type MusicLoopMode,
  type MusicSearchResult,
  type MusicTrack,
  type RadioPresetKey,
  type TrackAvailabilityStatus,
} from '@cardoso/voice';
import { SlashCommandBuilder, type RESTPostAPIChatInputApplicationCommandsJSONBody } from 'discord.js';
import type {
  BotModuleContext,
  BotModulePlugin,
  CommandReplyPayload,
  DiscordRichEmbedSpec,
} from '../registry/types.js';

function sourceLabel(source?: string): string {
  switch (source) {
    case 'youtube':
      return 'YouTube Data API v3';
    case 'soundcloud':
      return 'SoundCloud Official API';
    case 'audius':
      return 'Audius Music';
    case 'itunes':
      return 'Apple Music / iTunes';
    case 'deezer':
      return 'Deezer';
    case 'jamendo':
      return 'Jamendo (Creative Commons)';
    case 'radio':
      return 'Live Radio';
    case 'archive':
      return 'Internet Archive';
    case 'quran':
      return 'Holy Qur’an';
    default:
      return 'Direct Audio';
  }
}

export function availabilityBadge(availability?: TrackAvailabilityStatus, isLive?: boolean): string {
  if (isLive || availability === 'live') return '🔴 Live Radio Stream';
  switch (availability) {
    case 'full':
      return '✅ Playable (Full Track)';
    case 'preview':
      return '🎧 Playable (30s Official Preview)';
    case 'metadata_only':
      return '⚠️ Metadata Only (Playback Unavailable)';
    default:
      return '✅ Playable Stream';
  }
}

function getExtraAllowedHosts(): string[] {
  return (process.env.MUSIC_ALLOWED_HOSTS ?? '')
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean);
}

export function buildNowPlayingEmbed(
  track: MusicTrack,
  state: GuildMusicState,
  voiceChannelId?: string
): DiscordRichEmbedSpec {
  const isQuran = track.source === 'quran';
  const isPaused = state.status === 'paused';
  const dur = formatDuration(track.durationSeconds, track.isLiveStream);
  const loopBadge =
    state.loopMode === 'off' ? 'Off' : state.loopMode === 'track' ? 'Track 🔂' : 'Queue 🔁';

  const color = isPaused ? 0xf59e0b : isQuran ? 0x10b981 : 0x06b6d4;
  const author = isQuran
    ? isPaused
      ? '📖 CARDOSO QURAN · PAUSED'
      : '📖 CARDOSO QURAN · NOW RECITING'
    : isPaused
      ? '🎵 CARDOSO MUSIC · PAUSED'
      : '🎵 CARDOSO MUSIC · NOW PLAYING';

  const bar = track.isLiveStream
    ? isPaused
      ? '⏸️ `▬▬▬▬▬▬▬▬▬▬○`  **PAUSED**'
      : '🔴 `▬▬▬▬▬▬▬▬▬▬●`  **LIVE 24/7**'
    : isPaused
      ? `⏸️ \`▬▬▬▬○▬▬▬▬▬▬\`  **${dur}**`
      : `▶️ \`▬▬▬●▬▬▬▬▬▬▬\`  **${dur}**`;

  const sourceHref = track.sourceUrl ?? track.url;
  const providerDisplay = track.providerLabel ?? sourceLabel(track.source);

  const fields = [
    {
      name: isQuran ? '🎙️ Reciter' : '🎤 Artist / Channel',
      value: track.artist || track.sourceHost,
      inline: true,
    },
    {
      name: '📡 Provider',
      value: providerDisplay,
      inline: true,
    },
    {
      name: '⏱️ Duration',
      value: `\`${dur}\``,
      inline: true,
    },
    {
      name: '✅ Status',
      value: availabilityBadge(track.availability, track.isLiveStream),
      inline: true,
    },
    ...(voiceChannelId
      ? [
          {
            name: '🔊 Voice Channel',
            value: `<#${voiceChannelId}>`,
            inline: true,
          },
        ]
      : []),
    {
      name: '🎚️ Volume',
      value: `\`${state.volume}%\``,
      inline: true,
    },
    {
      name: '🔁 Loop',
      value: `\`${loopBadge}\``,
      inline: true,
    },
    {
      name: '📋 Up Next',
      value: `\`${state.queue.length} track(s)\``,
      inline: true,
    },
    {
      name: '🔗 Source Link',
      value: `[Open Original Source](${sourceHref})`,
      inline: false,
    },
  ];

  return {
    color,
    author,
    title: track.title,
    url: sourceHref,
    thumbnailUrl: track.thumbnailUrl,
    description: bar,
    fields,
    footer: `Requested by ${track.requestedBy} · CARDOSO BOTS`,
    timestamp: true,
  };
}

export function formatNowPlayingCard(
  track: MusicTrack,
  state: GuildMusicState,
  voiceChannelId?: string
): string {
  const isQuran = track.source === 'quran';
  const dur = formatDuration(track.durationSeconds, track.isLiveStream);
  const artistPart = track.artist ? ` — *${track.artist}*` : '';
  const channelPart = voiceChannelId ? ` · <#${voiceChannelId}>` : '';
  const loopBadge = state.loopMode === 'off' ? 'Off' : state.loopMode === 'track' ? 'Track 🔂' : 'Queue 🔁';
  const statusIcon = state.status === 'paused' ? '⏸️ Paused' : '▶️ Now Playing';
  const brand = isQuran ? '📖 **CARDOSO QURAN' : '🎵 **CARDOSO MUSIC';
  const providerDisplay = track.providerLabel ?? sourceLabel(track.source);

  return [
    `${brand} — ${statusIcon}**${channelPart}`,
    `**${track.title}**${artistPart}`,
    `⏱️ \`${dur}\` · 📡 \`${providerDisplay}\` · ${availabilityBadge(track.availability, track.isLiveStream)} · 🔊 \`${state.volume}%\` · 🔁 \`${loopBadge}\` · 📋 Queue: \`${state.queue.length}\``,
    `_Requested by ${track.requestedBy}_`,
  ].join('\n');
}

function buildQueuedEmbed(
  track: MusicTrack,
  queuePosition: number,
  username: string
): DiscordRichEmbedSpec {
  const sourceHref = track.sourceUrl ?? track.url;
  return {
    color: 0x8b5cf6,
    author: '🎵 CARDOSO MUSIC · ADDED TO QUEUE',
    title: track.title,
    url: sourceHref,
    thumbnailUrl: track.thumbnailUrl,
    fields: [
      { name: '🎤 Artist / Channel', value: track.artist || track.sourceHost, inline: true },
      { name: '📡 Provider', value: track.providerLabel ?? sourceLabel(track.source), inline: true },
      {
        name: '⏱️ Duration',
        value: `\`${formatDuration(track.durationSeconds, track.isLiveStream)}\``,
        inline: true,
      },
      {
        name: '✅ Status',
        value: availabilityBadge(track.availability, track.isLiveStream),
        inline: true,
      },
      { name: '📋 Position', value: `#${queuePosition}`, inline: true },
      { name: '🔗 Source Link', value: `[Open Original Source](${sourceHref})`, inline: false },
    ],
    footer: `Requested by ${username} · CARDOSO BOTS`,
    timestamp: true,
  };
}

function buildUnavailableEmbed(
  match: MusicSearchResult,
  reason: string,
  username: string
): DiscordRichEmbedSpec {
  const sourceHref = match.sourceUrl || match.url || 'https://www.youtube.com';
  return {
    color: 0xf59e0b,
    author: 'ℹ️ CARDOSO MUSIC · PLAYBACK UNAVAILABLE',
    title: match.title,
    url: sourceHref,
    thumbnailUrl: match.thumbnailUrl,
    description: `${reason}\n\nClick the source link below to listen directly on the official platform.`,
    fields: [
      { name: '🎤 Artist / Channel', value: match.artist, inline: true },
      { name: '📡 Provider', value: match.providerLabel ?? sourceLabel(match.source), inline: true },
      {
        name: '⏱️ Duration',
        value: `\`${formatDuration(match.durationSeconds, match.isLiveStream)}\``,
        inline: true,
      },
      {
        name: '⚠️ Availability',
        value: availabilityBadge(match.availability, match.isLiveStream),
        inline: true,
      },
      { name: '🔗 Source Link', value: `[Open Official Source](${sourceHref})`, inline: false },
    ],
    footer: `Requested by ${username} · CARDOSO BOTS`,
    timestamp: true,
  };
}

interface MusicActionResponder {
  guildId: string;
  userId: string;
  username: string;
  reply: (payload: CommandReplyPayload) => Promise<void>;
  sendTyping?: () => Promise<void>;
  playMusicInCurrentVoiceChannel?: (
    player: BotModuleContext['musicPlayer'],
    track: MusicTrack
  ) => Promise<{ voiceChannelId: string }>;
}

async function executePlay(
  rawQuery: string,
  customTitle: string | undefined,
  responder: MusicActionResponder,
  ctx: BotModuleContext
): Promise<void> {
  const query = rawQuery.trim();
  if (!query) {
    await responder.reply({
      content: 'Please provide a song name, artist, genre, or authorized HTTPS URL (e.g. `!play Nimco Dareen`).',
      ephemeral: true,
    });
    return;
  }

  const rate = ctx.musicManager.checkRateLimit(responder.guildId, responder.userId);
  if (!rate.allowed) {
    await responder.reply({
      content: `⏳ Please slow down — wait ${rate.retryAfterSeconds ?? 3}s before queuing more tracks.`,
      ephemeral: true,
    });
    return;
  }

  void responder.sendTyping?.().catch(() => undefined);

  try {
    const { result, trustedVerifiedStream } = await resolveMusicInput(
      query,
      getExtraAllowedHosts()
    );
    const enqueued = ctx.musicManager.enqueue({
      guildId: responder.guildId,
      url: result.url,
      sourceUrl: result.sourceUrl,
      thumbnailUrl: result.thumbnailUrl,
      album: result.album,
      title: customTitle ?? result.title,
      artist: result.artist,
      source: result.source,
      providerLabel: result.providerLabel,
      availability: result.availability,
      durationSeconds: result.durationSeconds,
      isLiveStream: result.isLiveStream,
      streamHeaders: result.streamHeaders,
      fallbackUrls: result.fallbackUrls,
      trustedVerifiedStream,
      requestedBy: responder.username,
    });

    let voiceChannelId: string | undefined;
    if (enqueued.startedImmediately && responder.playMusicInCurrentVoiceChannel) {
      try {
        // Never announce Now Playing until audio player confirms playback has started
        const joined = await responder.playMusicInCurrentVoiceChannel(
          ctx.musicPlayer,
          enqueued.track
        );
        voiceChannelId = joined.voiceChannelId;
      } catch (voiceErr) {
        ctx.musicPlayer.stopAndDisconnect(responder.guildId);
        throw voiceErr;
      }
    }

    const latestState = ctx.musicManager.getState(responder.guildId);
    await responder.reply({
      content: enqueued.startedImmediately
        ? formatNowPlayingCard(enqueued.track, latestState, voiceChannelId)
        : `➕ Added to queue (#${latestState.queue.length}): **${enqueued.track.title}**`,
      embed: enqueued.startedImmediately
        ? buildNowPlayingEmbed(enqueued.track, latestState, voiceChannelId)
        : buildQueuedEmbed(enqueued.track, latestState.queue.length, responder.username),
      ephemeral: false,
      withMusicControls: enqueued.startedImmediately,
    });
  } catch (error) {
    if (error instanceof MusicPlaybackUnavailableError) {
      const playableAlts = error.alternatives.filter(
        (a) => a.availability !== 'metadata_only' && Boolean(a.url)
      );
      if (playableAlts.length > 0) {
        ctx.musicPlayer.cacheSearchResults(responder.guildId, responder.userId, playableAlts);
      }
      await responder.reply({
        content: `ℹ️ Playback unavailable for **${error.match.title}**: ${error.message}\n🔗 ${
          error.match.sourceUrl ?? ''
        }`,
        embed: buildUnavailableEmbed(error.match, error.message, responder.username),
        ephemeral: false,
        musicSearchPickCount: playableAlts.length > 0 ? playableAlts.length : undefined,
      });
      return;
    }

    await responder.reply({
      content: error instanceof Error ? error.message : 'Unable to play that audio source.',
      ephemeral: true,
    });
  }
}

async function executeSearch(
  rawQuery: string,
  responder: MusicActionResponder,
  ctx: BotModuleContext
): Promise<void> {
  const query = rawQuery.trim();
  if (!query) {
    await responder.reply({
      content: 'Please enter a song title, artist, or genre (e.g. `!search Xasan Aadan Samatar`).',
      ephemeral: true,
    });
    return;
  }

  const rate = ctx.musicManager.checkRateLimit(responder.guildId, responder.userId);
  if (!rate.allowed) {
    await responder.reply({
      content: `⏳ Please wait ${rate.retryAfterSeconds ?? 3}s before searching again.`,
      ephemeral: true,
    });
    return;
  }

  void responder.sendTyping?.().catch(() => undefined);

  const searchRes = await searchMusicEngine(query, {
    limit: 5,
    includeMetadataOnly: true,
  });

  if (searchRes.results.length === 0) {
    await responder.reply({
      content: `No matching tracks or live stations found for **"${query}"**. Try another spelling, artist name, or \`/music radio\`.`,
      ephemeral: true,
    });
    return;
  }

  ctx.musicPlayer.cacheSearchResults(responder.guildId, responder.userId, searchRes.results);
  const lines = searchRes.results.map((r, i) => {
    const dur = formatDuration(r.durationSeconds, r.isLiveStream);
    const prov = r.providerLabel ?? sourceLabel(r.source);
    const badge = availabilityBadge(r.availability, r.isLiveStream);
    const linkPart = r.sourceUrl ? ` · [Source](${r.sourceUrl})` : '';
    return `**${i + 1}.** **${r.title}** — *${r.artist}*\n\`${dur}\` · \`${prov}\` · ${badge}${linkPart}`;
  });

  await responder.reply({
    content: `🔎 Search results for "${query}"`,
    embed: {
      color: 0x8b5cf6,
      author: `🔎 CARDOSO MUSIC · SEARCH RESULTS (${searchRes.language.toUpperCase()})`,
      title: `Top Matches for "${query}"`,
      thumbnailUrl: searchRes.results.find((r) => r.thumbnailUrl)?.thumbnailUrl,
      description: lines.join('\n\n'),
      footer: 'Click a Play button below to start · CARDOSO BOTS',
      timestamp: true,
    },
    ephemeral: false,
    musicSearchPickCount: searchRes.results.length,
  });
}

async function executeLyrics(
  rawQuery: string | null,
  responder: MusicActionResponder,
  ctx: BotModuleContext
): Promise<void> {
  const state = ctx.musicManager.getState(responder.guildId);
  const explicitQuery = rawQuery?.trim() ?? '';
  const query =
    explicitQuery ||
    (state.currentTrack
      ? `${state.currentTrack.artist ?? ''} ${state.currentTrack.title}`.trim()
      : '');

  if (!query) {
    await responder.reply({
      content: 'Provide a song name (e.g. `!lyrics Shape of You`) or start a song first!',
      ephemeral: true,
    });
    return;
  }

  void responder.sendTyping?.().catch(() => undefined);

  const hints =
    !explicitQuery && state.currentTrack
      ? { artist: state.currentTrack.artist, title: state.currentTrack.title }
      : {};
  const result = await searchMusicLyrics(query, hints);

  if (!result) {
    await responder.reply({
      content: `No lyrics information found for **"${query}"**.`,
      ephemeral: true,
    });
    return;
  }

  const rawText = result.lyrics?.trim() ?? '';
  const body =
    rawText.length > 3600
      ? `${rawText.slice(0, 3597)}...`
      : rawText || result.note || 'Lyrics preview unavailable.';

  await responder.reply({
    content: `📝 Lyrics for **${result.title}** — *${result.artist}*`,
    embed: {
      color: 0x06b6d4,
      author: `📝 CARDOSO MUSIC · LYRICS (${result.sourceName})`,
      title: `${result.title} — ${result.artist}`,
      url: result.sourceUrl,
      thumbnailUrl: result.thumbnailUrl,
      description: body,
      fields: result.sourceUrl
        ? [{ name: '🔗 Official Link', value: `[View Lyrics Source](${result.sourceUrl})`, inline: false }]
        : undefined,
      footer: `Source: ${result.sourceName} · CARDOSO BOTS`,
      timestamp: true,
    },
    ephemeral: false,
  });
}

async function executeVolume(
  rawPercent: number | null,
  responder: MusicActionResponder,
  ctx: BotModuleContext,
  bounds: { min: number; max: number }
): Promise<void> {
  if (rawPercent === null || !Number.isFinite(rawPercent)) {
    const cur = ctx.musicManager.getState(responder.guildId).volume;
    await responder.reply({
      content: `🔊 Current volume is **${cur}%**. Use \`!volume [0-100]\` or \`/volume\` to adjust.`,
      ephemeral: true,
    });
    return;
  }
  const state = ctx.musicManager.setVolume(responder.guildId, rawPercent, bounds);
  ctx.musicPlayer.applyVolume(responder.guildId, state.volume);
  await responder.reply({
    content:
      state.volume === 0
        ? '🔇 Volume muted (**0%**).'
        : `🔊 Volume set to **${state.volume}%**.`,
    ephemeral: false,
  });
}

async function executeQueueView(
  responder: MusicActionResponder,
  ctx: BotModuleContext
): Promise<void> {
  const state = ctx.musicManager.getState(responder.guildId);
  if (!state.currentTrack) {
    await responder.reply({
      content: '🎵 Music queue is empty. Use `!play <song>` or `/play` to start!',
      ephemeral: true,
    });
    return;
  }
  const upcoming = state.queue
    .slice(0, 10)
    .map(
      (t, i) =>
        `**${i + 1}.** **${t.title}**${t.artist ? ` — *${t.artist}*` : ''} (\`${formatDuration(
          t.durationSeconds,
          t.isLiveStream
        )}\`, ${t.providerLabel ?? sourceLabel(t.source)}, by ${t.requestedBy})`
    );
  const extraCount = state.queue.length > 10 ? `\n_...and ${state.queue.length - 10} more track(s)._` : '';

  await responder.reply({
    content: [
      `🎵 **Now ${state.status === 'paused' ? 'Paused' : 'Playing'}:** **${state.currentTrack.title}** (\`${formatDuration(state.currentTrack.durationSeconds, state.currentTrack.isLiveStream)}\`)`,
      `🔊 Volume: \`${state.volume}%\` · 🔁 Loop: \`${state.loopMode}\` · 📋 Queued: \`${state.queue.length}\``,
      ...(upcoming.length > 0 ? ['**Up Next:**', ...upcoming] : ['_No additional tracks queued._']),
    ].join('\n') + extraCount,
    ephemeral: false,
  });
}

async function executeSkip(responder: MusicActionResponder, ctx: BotModuleContext): Promise<void> {
  const res = ctx.musicManager.skip(responder.guildId);
  if (!res.skipped) {
    await responder.reply({ content: 'No active track to skip.', ephemeral: true });
    return;
  }
  try {
    await ctx.musicPlayer.skipGuild(responder.guildId, res.next);
    const state = ctx.musicManager.getState(responder.guildId);
    await responder.reply({
      content: res.next
        ? `⏭️ Skipped **${res.skipped.title}**.\n${formatNowPlayingCard(res.next, state)}`
        : `⏭️ Skipped **${res.skipped.title}**. Queue is now empty.`,
      embed: res.next ? buildNowPlayingEmbed(res.next, state) : undefined,
      ephemeral: false,
      withMusicControls: Boolean(res.next),
    });
  } catch (err) {
    if (res.next) {
      ctx.musicManager.rollbackTrackIfCurrent(responder.guildId, res.next.id);
    }
    await responder.reply({
      content: `⏭️ Skipped **${res.skipped.title}**, but failed starting next track: ${
        err instanceof Error ? err.message : 'stream error'
      }`,
      ephemeral: true,
    });
  }
}

async function executeLoop(
  rawMode: string | null,
  responder: MusicActionResponder,
  ctx: BotModuleContext
): Promise<void> {
  let state: GuildMusicState;
  if (rawMode && ['off', 'track', 'queue'].includes(rawMode.toLowerCase())) {
    state = ctx.musicManager.setLoopMode(
      responder.guildId,
      rawMode.toLowerCase() as MusicLoopMode
    );
  } else {
    state = ctx.musicManager.cycleLoopMode(responder.guildId);
  }
  await responder.reply({
    content: `🔁 Loop mode set to **${state.loopMode.toUpperCase()}**.`,
    ephemeral: false,
  });
}

export function parsePrefixMusicCommand(
  rawContent: string
): { command: string; args: string } | null {
  const trimmed = rawContent.trim();
  if (!trimmed.startsWith('!') || trimmed.startsWith('!!')) return null;

  const spaceIdx = trimmed.search(/\s/);
  const head = (spaceIdx === -1 ? trimmed.slice(1) : trimmed.slice(1, spaceIdx)).toLowerCase();
  const args = spaceIdx === -1 ? '' : trimmed.slice(spaceIdx + 1).trim();

  const aliases: Record<string, string> = {
    play: 'play',
    p: 'play',
    search: 'search',
    s: 'search',
    pause: 'pause',
    resume: 'resume',
    skip: 'skip',
    next: 'skip',
    stop: 'stop',
    queue: 'queue',
    q: 'queue',
    nowplaying: 'nowplaying',
    np: 'nowplaying',
    volume: 'volume',
    vol: 'volume',
    remove: 'remove',
    rm: 'remove',
    clear: 'clear',
    loop: 'loop',
    shuffle: 'shuffle',
    lyrics: 'lyrics',
    musichealth: 'health',
  };

  const canonical = aliases[head];
  if (!canonical) return null;
  return { command: canonical, args };
}

export function createMusicModulePlugin(): BotModulePlugin {
  const definition = getBotBySlug('cardoso-music')!;

  const musicCommand = new SlashCommandBuilder()
    .setName('music')
    .setDescription('CARDOSO MUSIC — Multilingual universal search, 24/7 radio & voice playback')
    .addSubcommand((sub) =>
      sub
        .setName('play')
        .setDescription('Search any song/artist/language OR play a direct authorized HTTPS URL')
        .addStringOption((opt) =>
          opt
            .setName('query')
            .setDescription('Song name, artist (e.g. Nimco Dareen, Xasan Aadan Samatar, Shape of You), or URL')
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName('title').setDescription('Optional display title for this track').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('search')
        .setDescription('Search across multiple music providers and pick from 5 ranked results')
        .addStringOption((opt) =>
          opt
            .setName('query')
            .setDescription('Song title, artist, Somali/Arabic/Turkish/Hindi music, or radio')
            .setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('radio')
        .setDescription('Play a curated 24/7 live radio station immediately')
        .addStringOption((opt) =>
          opt
            .setName('station')
            .setDescription('Choose a 24/7 live station')
            .setRequired(true)
            .addChoices(
              { name: 'Quran Radio (24/7 Live)', value: 'quran' },
              { name: 'Somali Quran & Audio (24/7 Live)', value: 'somali' },
              { name: 'Lo-Fi Chill Beats (24/7 Live)', value: 'lofi' },
              { name: 'SomaFM Groove Salad — Chill/Ambient', value: 'chill' },
              { name: 'Radio Paradise — HD Music Mix', value: 'pop' },
              { name: 'SomaFM Sonic Universe — Nu-Jazz', value: 'jazz' }
            )
        )
    )
    .addSubcommand((sub) => sub.setName('nowplaying').setDescription('Show the active track and controls'))
    .addSubcommand((sub) => sub.setName('queue').setDescription('View active track and upcoming queue'))
    .addSubcommand((sub) => sub.setName('pause').setDescription('Pause current audio playback'))
    .addSubcommand((sub) => sub.setName('resume').setDescription('Resume paused audio playback'))
    .addSubcommand((sub) => sub.setName('skip').setDescription('Skip to the next queued track'))
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Remove a queued track by its queue number')
        .addIntegerOption((opt) =>
          opt.setName('number').setDescription('Queue track number (1+)').setMinValue(1).setRequired(true)
        )
    )
    .addSubcommand((sub) => sub.setName('clear').setDescription('Clear all upcoming tracks from the queue'))
    .addSubcommand((sub) => sub.setName('shuffle').setDescription('Shuffle the upcoming queue'))
    .addSubcommand((sub) =>
      sub
        .setName('lyrics')
        .setDescription('Search authorized lyrics sources or link for a song')
        .addStringOption((opt) =>
          opt.setName('song').setDescription('Song title/artist (defaults to active track)').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('loop')
        .setDescription('Toggle or set repeat mode (off, track, or queue)')
        .addStringOption((opt) =>
          opt
            .setName('mode')
            .setDescription('Loop mode')
            .setRequired(false)
            .addChoices(
              { name: 'Off', value: 'off' },
              { name: 'Repeat Current Track', value: 'track' },
              { name: 'Repeat Entire Queue', value: 'queue' }
            )
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('volume')
        .setDescription('Adjust playback volume (0% - 150%)')
        .addIntegerOption((opt) =>
          opt
            .setName('percent')
            .setDescription('Volume percentage (0 to 150)')
            .setMinValue(0)
            .setMaxValue(150)
            .setRequired(true)
        )
    )
    .addSubcommand((sub) => sub.setName('health').setDescription('Check status of music search providers'))
    .addSubcommand((sub) => sub.setName('stop').setDescription('Stop playback, clear queue, and leave voice'))
    .toJSON();

  const topLevelCommands: RESTPostAPIChatInputApplicationCommandsJSONBody[] = [
    new SlashCommandBuilder()
      .setName('play')
      .setDescription('Search any song/artist in Somali, English, Arabic, Turkish, Hindi & play in voice')
      .addStringOption((opt) =>
        opt.setName('song').setDescription('Song name, artist, genre, or HTTPS audio URL').setRequired(true)
      )
      .toJSON(),
    new SlashCommandBuilder()
      .setName('search')
      .setDescription('Search across multiple music providers and choose from playable results')
      .addStringOption((opt) =>
        opt.setName('song').setDescription('Song name, artist, or music query').setRequired(true)
      )
      .toJSON(),
    new SlashCommandBuilder().setName('pause').setDescription('Pause music playback').toJSON(),
    new SlashCommandBuilder().setName('resume').setDescription('Resume paused music playback').toJSON(),
    new SlashCommandBuilder().setName('skip').setDescription('Skip the current track').toJSON(),
    new SlashCommandBuilder().setName('stop').setDescription('Stop playback and leave the voice channel').toJSON(),
    new SlashCommandBuilder().setName('queue').setDescription('Display the current music queue').toJSON(),
    new SlashCommandBuilder().setName('nowplaying').setDescription('Show the currently playing song').toJSON(),
    new SlashCommandBuilder()
      .setName('volume')
      .setDescription('Adjust music playback volume (0 - 100)')
      .addIntegerOption((opt) =>
        opt.setName('level').setDescription('Volume percentage (0 to 100)').setMinValue(0).setMaxValue(100).setRequired(false)
      )
      .toJSON(),
    new SlashCommandBuilder()
      .setName('remove')
      .setDescription('Remove a queued track by number')
      .addIntegerOption((opt) =>
        opt.setName('number').setDescription('Queue track number (1+)').setMinValue(1).setRequired(true)
      )
      .toJSON(),
    new SlashCommandBuilder().setName('clear').setDescription('Clear all upcoming tracks in the queue').toJSON(),
    new SlashCommandBuilder()
      .setName('loop')
      .setDescription('Toggle repeat mode (off / track / queue)')
      .addStringOption((opt) =>
        opt
          .setName('mode')
          .setDescription('Optional explicit repeat mode')
          .setRequired(false)
          .addChoices(
            { name: 'Off', value: 'off' },
            { name: 'Track', value: 'track' },
            { name: 'Queue', value: 'queue' }
          )
      )
      .toJSON(),
    new SlashCommandBuilder().setName('shuffle').setDescription('Shuffle the upcoming queue').toJSON(),
    new SlashCommandBuilder()
      .setName('lyrics')
      .setDescription('Search authorized lyrics sources or link for a song')
      .addStringOption((opt) =>
        opt.setName('song').setDescription('Song title / artist (optional if playing)').setRequired(false)
      )
      .toJSON(),
  ];

  async function runNamedMusicAction(
    action: string,
    responder: MusicActionResponder,
    ctx: BotModuleContext,
    params: {
      query?: string | null;
      title?: string;
      station?: string | null;
      number?: number | null;
      percent?: number | null;
      mode?: string | null;
      volumeBounds?: { min: number; max: number };
    } = {}
  ): Promise<void> {
    const guildId = responder.guildId;

    if (action === 'play') {
      await executePlay(params.query ?? '', params.title, responder, ctx);
      return;
    }
    if (action === 'search') {
      await executeSearch(params.query ?? '', responder, ctx);
      return;
    }
    if (action === 'radio') {
      const stationKey = (params.station ?? 'lofi') as RadioPresetKey;
      const preset = RADIO_PRESETS[stationKey] ?? RADIO_PRESETS.lofi;
      try {
        const enqueued = ctx.musicManager.enqueue({
          guildId,
          url: preset.url,
          sourceUrl: preset.sourceUrl,
          title: preset.title,
          artist: preset.artist,
          source: 'radio',
          providerLabel: preset.providerLabel,
          availability: 'live',
          isLiveStream: true,
          trustedVerifiedStream: true,
          requestedBy: responder.username,
        });
        let voiceChannelId: string | undefined;
        if (enqueued.startedImmediately && responder.playMusicInCurrentVoiceChannel) {
          try {
            const joined = await responder.playMusicInCurrentVoiceChannel(
              ctx.musicPlayer,
              enqueued.track
            );
            voiceChannelId = joined.voiceChannelId;
          } catch (voiceErr) {
            ctx.musicPlayer.stopAndDisconnect(guildId);
            throw voiceErr;
          }
        }
        const latestState = ctx.musicManager.getState(guildId);
        await responder.reply({
          content: enqueued.startedImmediately
            ? formatNowPlayingCard(enqueued.track, latestState, voiceChannelId)
            : `📻 Added live station to queue (#${latestState.queue.length}): **${enqueued.track.title}**`,
          embed: enqueued.startedImmediately
            ? buildNowPlayingEmbed(enqueued.track, latestState, voiceChannelId)
            : undefined,
          ephemeral: false,
          withMusicControls: enqueued.startedImmediately,
        });
      } catch (error) {
        await responder.reply({
          content: error instanceof Error ? error.message : 'Unable to start radio station.',
          ephemeral: true,
        });
      }
      return;
    }
    if (action === 'nowplaying') {
      const state = ctx.musicManager.getState(guildId);
      if (!state.currentTrack) {
        await responder.reply({
          content: '🎵 Nothing is currently playing. Use `!play <song>` or `/play`!',
          ephemeral: true,
        });
        return;
      }
      await responder.reply({
        content: formatNowPlayingCard(state.currentTrack, state),
        embed: buildNowPlayingEmbed(state.currentTrack, state),
        ephemeral: false,
        withMusicControls: true,
      });
      return;
    }
    if (action === 'queue') {
      await executeQueueView(responder, ctx);
      return;
    }
    if (action === 'pause') {
      try {
        const state = ctx.musicManager.pause(guildId);
        ctx.musicPlayer.pauseGuild(guildId);
        await responder.reply({
          content: `⏸️ Paused **${state.currentTrack?.title ?? 'playback'}**.`,
          ephemeral: false,
          withMusicControls: true,
        });
      } catch (error) {
        await responder.reply({
          content: error instanceof Error ? error.message : 'Nothing to pause.',
          ephemeral: true,
        });
      }
      return;
    }
    if (action === 'resume') {
      try {
        const state = ctx.musicManager.resume(guildId);
        ctx.musicPlayer.resumeGuild(guildId);
        await responder.reply({
          content: `▶️ Resumed **${state.currentTrack?.title ?? 'playback'}**.`,
          ephemeral: false,
          withMusicControls: true,
        });
      } catch (error) {
        await responder.reply({
          content: error instanceof Error ? error.message : 'Nothing to resume.',
          ephemeral: true,
        });
      }
      return;
    }
    if (action === 'skip') {
      await executeSkip(responder, ctx);
      return;
    }
    if (action === 'remove') {
      try {
        const num = params.number ?? NaN;
        const removed = ctx.musicManager.removeAt(guildId, num);
        await responder.reply({
          content: `🗑️ Removed **${removed.removed.title}** from queue (#${num}).`,
          ephemeral: false,
        });
      } catch (error) {
        await responder.reply({
          content: error instanceof Error ? error.message : 'Unable to remove that track.',
          ephemeral: true,
        });
      }
      return;
    }
    if (action === 'clear') {
      const { clearedCount } = ctx.musicManager.clearUpcoming(guildId);
      await responder.reply({
        content:
          clearedCount > 0
            ? `🧹 Cleared **${clearedCount}** upcoming track(s) from the queue.`
            : 'The upcoming queue is already empty.',
        ephemeral: false,
      });
      return;
    }
    if (action === 'shuffle') {
      const { count } = ctx.musicManager.shuffleQueue(guildId);
      await responder.reply({
        content:
          count >= 2
            ? `🔀 Shuffled **${count}** upcoming tracks in the queue.`
            : 'Need at least 2 upcoming tracks in the queue to shuffle.',
        ephemeral: false,
      });
      return;
    }
    if (action === 'loop') {
      await executeLoop(params.mode ?? null, responder, ctx);
      return;
    }
    if (action === 'volume') {
      await executeVolume(
        params.percent ?? null,
        responder,
        ctx,
        params.volumeBounds ?? { min: 0, max: 100 }
      );
      return;
    }
    if (action === 'lyrics') {
      await executeLyrics(params.query ?? null, responder, ctx);
      return;
    }
    if (action === 'health') {
      const statuses = await getMusicProvidersHealth();
      const lines = statuses.map(
        (s) =>
          `${s.healthy ? '🟢' : s.configured ? '🟡' : '⚪'} **${s.name}** (${
            s.supportsPlayback ? 'Playable' : 'Metadata Only'
          })${s.latencyMs !== null ? ` · \`${s.latencyMs}ms\`` : ''} — ${s.note}`
      );
      await responder.reply({
        content: `**CARDOSO MUSIC — Provider Health Status**\n${lines.join('\n')}`,
        ephemeral: true,
      });
      return;
    }
    if (action === 'stop') {
      ctx.musicPlayer.stopAndDisconnect(guildId);
      await responder.reply({
        content: '⏹️ **CARDOSO MUSIC** stopped playback, cleared the queue, and left the voice channel.',
        ephemeral: false,
      });
    }
  }

  return {
    id: definition.id,
    definition,
    commandNames: [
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
    ],
    commandsJson: [musicCommand, ...topLevelCommands],

    async handleMessage(event, ctx) {
      const parsed = parsePrefixMusicCommand(event.content);
      if (!parsed) return;
      const startedAt = Date.now();

      const responder: MusicActionResponder = {
        guildId: event.guildId,
        userId: event.authorId,
        username: event.authorUsername,
        sendTyping: event.sendTyping,
        playMusicInCurrentVoiceChannel: event.playMusicInCurrentVoiceChannel,
        reply: async (payload) => {
          if (event.sendRichReply) {
            await event.sendRichReply(payload);
          } else if (event.replyToMessage) {
            await event.replyToMessage(payload.content);
          } else if (event.sendChannelNotice) {
            await event.sendChannelNotice(payload.content);
          }
        },
      };

      const numArg = parsed.args ? Number(parsed.args.replace('%', '').trim()) : null;
      await runNamedMusicAction(parsed.command, responder, ctx, {
        query: parsed.args || null,
        number: numArg !== null && Number.isFinite(numArg) ? numArg : null,
        percent: numArg !== null && Number.isFinite(numArg) ? numArg : null,
        mode: parsed.args || null,
        volumeBounds: { min: 0, max: 100 },
      });

      await ctx.featureStore
        .recordCommandUsage({
          guildId: event.guildId,
          botId: definition.id,
          commandName: `!${parsed.command}`,
          latencyMs: Date.now() - startedAt,
        })
        .catch(() => undefined);
    },

    async handleCommand(interaction, ctx) {
      const cmd = interaction.commandName.toLowerCase();
      const sub = interaction.getSubcommand();
      const action = cmd === 'music' ? (sub ?? 'nowplaying') : cmd;

      const responder: MusicActionResponder = {
        guildId: interaction.guildId!,
        userId: interaction.userId,
        username: interaction.username,
        reply: (payload) => interaction.reply(payload),
        playMusicInCurrentVoiceChannel: interaction.playMusicInCurrentVoiceChannel,
      };

      const query =
        interaction.getStringOption('song') ??
        interaction.getStringOption('query') ??
        interaction.getStringOption('url');

      await runNamedMusicAction(action, responder, ctx, {
        query,
        title: interaction.getStringOption('title')?.trim() || undefined,
        station: interaction.getStringOption('station'),
        number: interaction.getIntegerOption('number'),
        percent: interaction.getIntegerOption('level') ?? interaction.getIntegerOption('percent'),
        mode: interaction.getStringOption('mode'),
        volumeBounds: cmd === 'music' ? { min: 0, max: 150 } : { min: 0, max: 100 },
      });
    },
  };
}
