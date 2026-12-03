import { getBotBySlug } from '@cardoso/shared';
import {
  formatDuration,
  RADIO_PRESETS,
  resolveMusicInput,
  searchAuthorizedMusic,
  type GuildMusicState,
  type MusicLoopMode,
  type MusicTrack,
  type RadioPresetKey,
} from '@cardoso/voice';
import { SlashCommandBuilder } from 'discord.js';
import type { BotModulePlugin, DiscordRichEmbedSpec } from '../registry/types.js';

function sourceLabel(source?: string): string {
  switch (source) {
    case 'audius':
      return 'Audius Music';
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

  // Emerald for Qur'an, Neon Cyan for Music, Warm Amber when Paused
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

  const fields = [
    {
      name: isQuran ? '🎙️ Reciter' : '🎤 Artist',
      value: track.artist || track.sourceHost,
      inline: true,
    },
    {
      name: '📡 Source',
      value: sourceLabel(track.source),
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
  ];

  return {
    color,
    author,
    title: track.title,
    description: bar,
    fields,
    footer: `Requested by ${track.requestedBy} · CARDOSO BOTS`,
    timestamp: true,
  };
}

export function formatNowPlayingCard(track: MusicTrack, state: GuildMusicState, voiceChannelId?: string): string {
  const isQuran = track.source === 'quran';
  const dur = formatDuration(track.durationSeconds, track.isLiveStream);
  const artistPart = track.artist ? ` — *${track.artist}*` : '';
  const channelPart = voiceChannelId ? ` · <#${voiceChannelId}>` : '';
  const loopBadge = state.loopMode === 'off' ? 'Off' : state.loopMode === 'track' ? 'Track 🔂' : 'Queue 🔁';
  const statusIcon = state.status === 'paused' ? '⏸️ Paused' : '▶️ Now Playing';
  const brand = isQuran ? '📖 **CARDOSO QURAN' : '🎵 **CARDOSO MUSIC';

  return [
    `${brand} — ${statusIcon}**${channelPart}`,
    `**${track.title}**${artistPart}`,
    `⏱️ \`${dur}\` · 📡 \`${sourceLabel(track.source)}\` · 🔊 \`${state.volume}%\` · 🔁 \`${loopBadge}\` · 📋 Queue: \`${state.queue.length}\``,
    `_Requested by ${track.requestedBy}_`,
  ].join('\n');
}

export function createMusicModulePlugin(): BotModulePlugin {
  const definition = getBotBySlug('cardoso-music')!;

  const command = new SlashCommandBuilder()
    .setName('music')
    .setDescription('CARDOSO MUSIC — Search songs, 24/7 radio, and live Discord voice playback')
    .addSubcommand((sub) =>
      sub
        .setName('play')
        .setDescription('Search by song/artist/radio name OR play a direct authorized HTTPS audio URL')
        .addStringOption((opt) =>
          opt
            .setName('query')
            .setDescription('Song name, artist, radio (e.g. lofi, quran, somali), or direct HTTPS audio URL')
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName('title').setDescription('Optional display title for this track').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('search')
        .setDescription('Search songs & live radio stations and pick from 5 playable results')
        .addStringOption((opt) =>
          opt
            .setName('query')
            .setDescription('Song title, artist, genre, quran, or radio name')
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
    .addSubcommand((sub) => sub.setName('nowplaying').setDescription('Show the active track and playback controls'))
    .addSubcommand((sub) => sub.setName('queue').setDescription('View active track and upcoming queue'))
    .addSubcommand((sub) => sub.setName('pause').setDescription('Pause current audio playback'))
    .addSubcommand((sub) => sub.setName('resume').setDescription('Resume paused audio playback'))
    .addSubcommand((sub) => sub.setName('skip').setDescription('Skip to the next queued track'))
    .addSubcommand((sub) =>
      sub
        .setName('loop')
        .setDescription('Set repeat mode (off, track, or queue)')
        .addStringOption((opt) =>
          opt
            .setName('mode')
            .setDescription('Loop mode')
            .setRequired(true)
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
        .setDescription('Adjust playback volume (10% - 150%)')
        .addIntegerOption((opt) =>
          opt
            .setName('percent')
            .setDescription('Volume percentage (10 to 150)')
            .setMinValue(10)
            .setMaxValue(150)
            .setRequired(true)
        )
    )
    .addSubcommand((sub) => sub.setName('stop').setDescription('Stop playback, clear queue, and leave voice'))
    .toJSON();

  return {
    id: definition.id,
    definition,
    commandNames: ['music'],
    commandsJson: [command],
    async handleCommand(interaction, ctx) {
      const guildId = interaction.guildId!;
      const sub = interaction.getSubcommand();

      if (sub === 'play') {
        const rawQuery = (
          interaction.getStringOption('query') ??
          interaction.getStringOption('url') ??
          ''
        ).trim();
        const customTitle = interaction.getStringOption('title')?.trim() || undefined;
        const extraHosts = (process.env.MUSIC_ALLOWED_HOSTS ?? '')
          .split(',')
          .map((h) => h.trim())
          .filter(Boolean);

        try {
          const { result, trustedVerifiedStream } = await resolveMusicInput(rawQuery, extraHosts);
          const enqueued = ctx.musicManager.enqueue({
            guildId,
            url: result.url,
            title: customTitle ?? result.title,
            artist: result.artist,
            source: result.source,
            durationSeconds: result.durationSeconds,
            isLiveStream: result.isLiveStream,
            trustedVerifiedStream,
            requestedBy: interaction.username,
          });

          let voiceChannelId: string | undefined;
          if (enqueued.startedImmediately && interaction.playMusicInCurrentVoiceChannel) {
            try {
              const joined = await interaction.playMusicInCurrentVoiceChannel(
                ctx.musicPlayer,
                enqueued.track
              );
              voiceChannelId = joined.voiceChannelId;
            } catch (voiceErr) {
              ctx.musicManager.stop(guildId);
              throw voiceErr;
            }
          }

          await interaction.reply({
            content: enqueued.startedImmediately
              ? formatNowPlayingCard(enqueued.track, enqueued.state, voiceChannelId)
              : `➕ Added to queue (#${enqueued.state.queue.length}): **${enqueued.track.title}**`,
            embed: enqueued.startedImmediately
              ? buildNowPlayingEmbed(enqueued.track, enqueued.state, voiceChannelId)
              : {
                  color: 0x8b5cf6,
                  author: '🎵 CARDOSO MUSIC · ADDED TO QUEUE',
                  title: enqueued.track.title,
                  fields: [
                    { name: '🎤 Artist', value: enqueued.track.artist || enqueued.track.sourceHost, inline: true },
                    { name: '⏱️ Duration', value: `\`${formatDuration(enqueued.track.durationSeconds, enqueued.track.isLiveStream)}\``, inline: true },
                    { name: '📋 Position', value: `#${enqueued.state.queue.length}`, inline: true },
                  ],
                  footer: `Requested by ${interaction.username} · CARDOSO BOTS`,
                  timestamp: true,
                },
            ephemeral: false,
            withMusicControls: enqueued.startedImmediately,
          });
        } catch (error) {
          await interaction.reply({
            content: error instanceof Error ? error.message : 'Unable to play that audio source.',
            ephemeral: true,
          });
        }
        return;
      }

      if (sub === 'search') {
        const query = interaction.getStringOption('query')?.trim() ?? '';
        if (!query) {
          await interaction.reply({ content: 'Fadlan qor magaca heesta ama idaacadda!', ephemeral: true });
          return;
        }

        const results = await searchAuthorizedMusic(query, 5);
        if (results.length === 0) {
          await interaction.reply({
            content: `Wax natiijo ah lagama helin **"${query}"**. Isku day magac kale ama isticmaal \`/music radio\`!`,
            ephemeral: true,
          });
          return;
        }

        ctx.musicPlayer.cacheSearchResults(guildId, interaction.userId, results);
        const lines = results.map(
          (r, i) =>
            `**${i + 1}.** **${r.title}** — *${r.artist}* \`[${formatDuration(r.durationSeconds, r.isLiveStream)} · ${sourceLabel(r.source)}]\``
        );

        await interaction.reply({
          content: `🔎 Results for "${query}"`,
          embed: {
            color: 0x8b5cf6,
            author: '🔎 CARDOSO MUSIC · SEARCH RESULTS',
            title: `Top Matches for "${query}"`,
            description: lines.join('\n\n'),
            footer: 'Click a Play button below to start immediately · CARDOSO BOTS',
            timestamp: true,
          },
          ephemeral: false,
          musicSearchPickCount: results.length,
        });
        return;
      }

      if (sub === 'radio') {
        const stationKey = (interaction.getStringOption('station') ?? 'lofi') as RadioPresetKey;
        const preset = RADIO_PRESETS[stationKey] ?? RADIO_PRESETS.lofi;

        try {
          const enqueued = ctx.musicManager.enqueue({
            guildId,
            url: preset.url,
            title: preset.title,
            artist: preset.artist,
            source: 'radio',
            isLiveStream: true,
            trustedVerifiedStream: true,
            requestedBy: interaction.username,
          });

          let voiceChannelId: string | undefined;
          if (enqueued.startedImmediately && interaction.playMusicInCurrentVoiceChannel) {
            try {
              const joined = await interaction.playMusicInCurrentVoiceChannel(
                ctx.musicPlayer,
                enqueued.track
              );
              voiceChannelId = joined.voiceChannelId;
            } catch (voiceErr) {
              ctx.musicManager.stop(guildId);
              throw voiceErr;
            }
          }

          await interaction.reply({
            content: enqueued.startedImmediately
              ? formatNowPlayingCard(enqueued.track, enqueued.state, voiceChannelId)
              : `📻 Added live station to queue (#${enqueued.state.queue.length}): **${enqueued.track.title}**`,
            embed: enqueued.startedImmediately
              ? buildNowPlayingEmbed(enqueued.track, enqueued.state, voiceChannelId)
              : undefined,
            ephemeral: false,
            withMusicControls: enqueued.startedImmediately,
          });
        } catch (error) {
          await interaction.reply({
            content: error instanceof Error ? error.message : 'Unable to start radio station.',
            ephemeral: true,
          });
        }
        return;
      }

      if (sub === 'nowplaying') {
        const state = ctx.musicManager.getState(guildId);
        if (!state.currentTrack) {
          await interaction.reply({
            content: '🎵 Waxba hadda ma shidna. Isticmaal `/music play query:<magac>` ama `/music radio`!',
            ephemeral: true,
          });
          return;
        }
        await interaction.reply({
          content: formatNowPlayingCard(state.currentTrack, state),
          embed: buildNowPlayingEmbed(state.currentTrack, state),
          ephemeral: false,
          withMusicControls: true,
        });
        return;
      }

      if (sub === 'queue') {
        const state = ctx.musicManager.getState(guildId);
        if (!state.currentTrack) {
          await interaction.reply({
            content: '🎵 Music queue is empty. Use `/music play query:lofi` or `/music radio` to start.',
            ephemeral: true,
          });
          return;
        }
        const upcoming = state.queue
          .slice(0, 10)
          .map(
            (t, i) =>
              `${i + 1}. **${t.title}**${t.artist ? ` — *${t.artist}*` : ''} (\`${formatDuration(
                t.durationSeconds,
                t.isLiveStream
              )}\`, by ${t.requestedBy})`
          );
        await interaction.reply({
          content: [
            `🎵 **Now ${state.status === 'paused' ? 'Paused' : 'Playing'}:** ${state.currentTrack.title} (\`${formatDuration(state.currentTrack.durationSeconds, state.currentTrack.isLiveStream)}\`)`,
            `🔊 Volume: \`${state.volume}%\` · 🔁 Loop: \`${state.loopMode}\``,
            ...(upcoming.length > 0
              ? ['**Up Next:**', ...upcoming]
              : ['_No additional tracks queued._']),
          ].join('\n'),
          ephemeral: true,
        });
        return;
      }

      if (sub === 'pause') {
        try {
          const state = ctx.musicManager.pause(guildId);
          ctx.musicPlayer.pauseGuild(guildId);
          await interaction.reply({
            content: `⏸️ Paused **${state.currentTrack?.title ?? 'playback'}**.`,
            ephemeral: false,
            withMusicControls: true,
          });
        } catch (error) {
          await interaction.reply({
            content: error instanceof Error ? error.message : 'Nothing to pause.',
            ephemeral: true,
          });
        }
        return;
      }

      if (sub === 'resume') {
        try {
          const state = ctx.musicManager.resume(guildId);
          ctx.musicPlayer.resumeGuild(guildId);
          await interaction.reply({
            content: `▶️ Resumed **${state.currentTrack?.title ?? 'playback'}**.`,
            ephemeral: false,
            withMusicControls: true,
          });
        } catch (error) {
          await interaction.reply({
            content: error instanceof Error ? error.message : 'Nothing to resume.',
            ephemeral: true,
          });
        }
        return;
      }

      if (sub === 'skip') {
        const res = ctx.musicManager.skip(guildId);
        if (!res.skipped) {
          await interaction.reply({ content: 'No active track to skip.', ephemeral: true });
          return;
        }
        ctx.musicPlayer.skipGuild(guildId, res.next);
        await interaction.reply({
          content: res.next
            ? `⏭️ Skipped **${res.skipped.title}**.\n${formatNowPlayingCard(res.next, res.state)}`
            : `⏭️ Skipped **${res.skipped.title}**. Queue is now empty.`,
          embed: res.next ? buildNowPlayingEmbed(res.next, res.state) : undefined,
          ephemeral: false,
          withMusicControls: Boolean(res.next),
        });
        return;
      }

      if (sub === 'loop') {
        const mode = (interaction.getStringOption('mode') ?? 'off') as MusicLoopMode;
        const state = ctx.musicManager.setLoopMode(guildId, mode);
        await interaction.reply({
          content: `🔁 Loop mode set to **${state.loopMode.toUpperCase()}**.`,
          ephemeral: false,
        });
        return;
      }

      if (sub === 'volume') {
        const percent = interaction.getIntegerOption('percent') ?? 85;
        const state = ctx.musicManager.setVolume(guildId, percent);
        ctx.musicPlayer.applyVolume(guildId, state.volume);
        await interaction.reply({
          content: `🔊 Volume set to **${state.volume}%**.`,
          ephemeral: false,
        });
        return;
      }

      if (sub === 'stop') {
        ctx.musicPlayer.stopAndDisconnect(guildId);
        await interaction.reply({
          content: '⏹️ **CARDOSO MUSIC** stopped playback, cleared the queue, and left the voice channel.',
          ephemeral: false,
        });
      }
    },
  };
}
