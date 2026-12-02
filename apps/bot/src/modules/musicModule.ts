import { getBotBySlug } from '@cardoso/shared';
import { SlashCommandBuilder } from 'discord.js';
import type { BotModulePlugin } from '../registry/types.js';

export function createMusicModulePlugin(): BotModulePlugin {
  const definition = getBotBySlug('cardoso-music')!;

  const command = new SlashCommandBuilder()
    .setName('music')
    .setDescription('CARDOSO MUSIC — Copyright-compliant authorized audio playback & queue')
    .addSubcommand((sub) =>
      sub
        .setName('play')
        .setDescription('Queue an authorized HTTPS audio stream (.mp3, .ogg, .wav, Wikimedia, Archive.org, radio)')
        .addStringOption((opt) =>
          opt.setName('url').setDescription('Direct authorized HTTPS audio URL').setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName('title').setDescription('Optional display title for this track').setRequired(false)
        )
    )
    .addSubcommand((sub) => sub.setName('queue').setDescription('View active track and upcoming queue'))
    .addSubcommand((sub) => sub.setName('pause').setDescription('Pause current audio playback'))
    .addSubcommand((sub) => sub.setName('resume').setDescription('Resume paused audio playback'))
    .addSubcommand((sub) => sub.setName('skip').setDescription('Skip to the next queued track'))
    .addSubcommand((sub) => sub.setName('stop').setDescription('Stop playback and clear the server queue'))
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
        const url = interaction.getStringOption('url')?.trim() ?? '';
        const title = interaction.getStringOption('title') ?? undefined;
        try {
          const result = ctx.musicManager.enqueue({
            guildId,
            url,
            title,
            requestedBy: interaction.username,
          });
          await interaction.reply({
            content: result.startedImmediately
              ? `🎵 **Now Playing:** **${result.track.title}** (\`${result.track.sourceHost}\`)\n_Playback-only mode · Copyright-compliant authorized audio source._`
              : `➕ Added to queue (#${result.state.queue.length}): **${result.track.title}** (\`${result.track.sourceHost}\`)`,
            ephemeral: false,
          });
        } catch (error) {
          await interaction.reply({
            content: error instanceof Error ? error.message : 'Unable to queue audio source.',
            ephemeral: true,
          });
        }
        return;
      }

      if (sub === 'queue') {
        const state = ctx.musicManager.getState(guildId);
        if (!state.currentTrack) {
          await interaction.reply({
            content: '🎵 Music queue is empty. Use `/music play url:<authorized-https-audio>` to start.',
            ephemeral: true,
          });
          return;
        }
        const upcoming = state.queue.map(
          (t, i) => `${i + 1}. **${t.title}** (requested by ${t.requestedBy})`
        );
        await interaction.reply({
          content: [
            `🎵 **Now ${state.status === 'paused' ? 'Paused' : 'Playing'}:** ${state.currentTrack.title}`,
            ...(upcoming.length > 0 ? ['**Up Next:**', ...upcoming] : ['_No additional tracks queued._']),
          ].join('\n'),
          ephemeral: true,
        });
        return;
      }

      if (sub === 'pause') {
        try {
          const state = ctx.musicManager.pause(guildId);
          await interaction.reply({
            content: `⏸️ Paused **${state.currentTrack?.title ?? 'playback'}**.`,
            ephemeral: false,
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
          await interaction.reply({
            content: `▶️ Resumed **${state.currentTrack?.title ?? 'playback'}**.`,
            ephemeral: false,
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
        await interaction.reply({
          content: res.next
            ? `⏭️ Skipped **${res.skipped.title}**. Now playing: **${res.next.title}**.`
            : `⏭️ Skipped **${res.skipped.title}**. Queue is now empty.`,
          ephemeral: false,
        });
        return;
      }

      if (sub === 'stop') {
        ctx.musicManager.stop(guildId);
        await interaction.reply({
          content: '⏹️ **CARDOSO MUSIC** stopped playback and cleared the queue.',
          ephemeral: false,
        });
      }
    },
  };
}
