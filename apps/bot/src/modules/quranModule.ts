import { getBotBySlug } from '@cardoso/shared';
import {
  buildSurahAudioUrl,
  fetchQuranAyah,
  findQuranSurah,
  QURAN_LIVE_RADIOS,
  QURAN_RECITERS,
  QURAN_SURAHS,
  resolveReciterKey,
  type QuranLiveRadioKey,
} from '@cardoso/voice';
import { SlashCommandBuilder } from 'discord.js';
import type { BotModulePlugin } from '../registry/types.js';
import { buildNowPlayingEmbed, formatNowPlayingCard } from './musicModule.js';

export function createQuranModulePlugin(): BotModulePlugin {
  const definition = getBotBySlug('cardoso-quran')!;

  const command = new SlashCommandBuilder()
    .setName('quran')
    .setDescription('CARDOSO QURAN — 114 Surahs, 8 famous Sheikhs, 24/7 Quran Radio & Somali/English Ayah')
    .addSubcommand((sub) =>
      sub
        .setName('play')
        .setDescription('Play any of the 114 Surahs in your Voice Channel')
        .addStringOption((opt) =>
          opt
            .setName('surah')
            .setDescription('Surah number (1-114) or name (e.g. Al-Baqarah, Ya-Sin, Al-Kahf, Al-Mulk)')
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName('reciter')
            .setDescription('Choose a Sheikh reciter (optional — uses server default)')
            .setRequired(false)
            .addChoices(
              { name: 'Sheikh Mishary Rashid Alafasy', value: 'alafasy' },
              { name: 'Sheikh Abdulbasit Abdulsamad', value: 'abdulbasit' },
              { name: 'Sheikh Abdulrahman Al-Sudais', value: 'sudais' },
              { name: 'Sheikh Maher Al-Muaiqly', value: 'maher' },
              { name: 'Sheikh Saad Al-Ghamdi', value: 'ghamdi' },
              { name: 'Sheikh Yasser Al-Dosari', value: 'dosari' },
              { name: 'Sheikh Muhammad Al-Minshawi', value: 'minshawi' },
              { name: 'Sheikh Mahmoud Al-Husary', value: 'husary' }
            )
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('radio')
        .setDescription('Start a 24/7 live Holy Quran recitation or Somali translation radio')
        .addStringOption((opt) =>
          opt
            .setName('station')
            .setDescription('Choose a 24/7 Quran station')
            .setRequired(true)
            .addChoices(
              { name: 'Sheikh Abdulbasit (24/7 Live)', value: 'abdulbasit' },
              { name: 'Sheikh Al-Sudais (24/7 Live)', value: 'sudais' },
              { name: 'Sheikh Maher Al-Muaiqly (24/7 Live)', value: 'maher' },
              { name: 'Sheikh Al-Minshawi (24/7 Live)', value: 'minshawi' },
              { name: 'Somali Quran Translation (24/7 Live)', value: 'somali' }
            )
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('ayah')
        .setDescription('Display a Holy Quran Ayah in Arabic with Somali & English translations')
        .addStringOption((opt) =>
          opt
            .setName('reference')
            .setDescription('Surah:Ayah (e.g. 2:255 for Ayat al-Kursi, 1:1, 36:1) or "random"')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('reciters').setDescription('View all 8 world-renowned Quran reciters available')
    )
    .addSubcommand((sub) =>
      sub.setName('stop').setDescription('Stop Quran recitation and leave the voice channel')
    )
    .toJSON();

  return {
    id: definition.id,
    definition,
    commandNames: ['quran'],
    commandsJson: [command],
    async handleCommand(interaction, ctx) {
      const guildId = interaction.guildId!;
      const sub = interaction.getSubcommand();

      if (sub === 'reciters') {
        const list = Object.values(QURAN_RECITERS).map(
          (r, i) => `**${i + 1}.** ${r.name} — *${r.arabicName}* (\`${r.key}\`)`
        );
        await interaction.reply({
          content: '8 World-Renowned Reciters',
          embed: {
            color: 0x10b981,
            author: '📖 CARDOSO QURAN · 8 SHEIKHS (114 SURAHS)',
            title: 'World-Renowned Qur’an Reciters',
            description: list.join('\n'),
            footer: 'Use /quran play surah:Ya-Sin reciter:alafasy · CARDOSO BOTS',
            timestamp: true,
          },
          ephemeral: true,
        });
        return;
      }

      if (sub === 'ayah') {
        const ref = interaction.getStringOption('reference')?.trim() || 'random';
        try {
          const ayah = await fetchQuranAyah(ref);
          await interaction.reply({
            content: `Surah ${ayah.surahName} (${ayah.verseKey})`,
            embed: {
              color: 0x10b981,
              author: `📖 CARDOSO QURAN · AYAH ${ayah.verseKey}`,
              title: `Surah ${ayah.surahName} (${ayah.surahArabic})`,
              description: `### ${ayah.arabicUthmani}`,
              fields: [
                ...(ayah.somaliTranslation
                  ? [{ name: '🇸🇴 Tarjumaadda Af-Soomaaliga', value: ayah.somaliTranslation, inline: false }]
                  : []),
                ...(ayah.englishTranslation
                  ? [{ name: '🇬🇧 English Translation', value: ayah.englishTranslation, inline: false }]
                  : []),
              ],
              footer: 'Quran.com Official API · CARDOSO QURAN',
              timestamp: true,
            },
            ephemeral: false,
          });
        } catch (error) {
          await interaction.reply({
            content: error instanceof Error ? error.message : 'Unable to fetch Ayah right now.',
            ephemeral: true,
          });
        }
        return;
      }

      if (sub === 'play') {
        const surahInput = interaction.getStringOption('surah')?.trim() ?? '';
        const surah = findQuranSurah(surahInput);
        if (!surah) {
          await interaction.reply({
            content: `Suuradda **"${surahInput}"** lama helin. Geli lambar \`1–114\` ama magac sida \`Al-Fatihah\`, \`Al-Baqarah\`, \`Al-Kahf\`, \`Ya-Sin\`, \`Ar-Rahman\`, ama \`Al-Mulk\`.`,
            ephemeral: true,
          });
          return;
        }

        const modState = await ctx.store.getGuildModule(guildId, 'cardoso-quran');
        const configuredReciter =
          typeof modState?.config?.defaultReciter === 'string'
            ? modState.config.defaultReciter
            : 'alafasy';
        const configuredVolume =
          typeof modState?.config?.defaultVolume === 'number'
            ? modState.config.defaultVolume
            : 85;
        const autoNextSurah = modState?.config?.autoNextSurah !== false;

        const reciterKey = resolveReciterKey(
          interaction.getStringOption('reciter') ?? configuredReciter
        );
        const reciter = QURAN_RECITERS[reciterKey];
        const audioUrl = buildSurahAudioUrl(reciterKey, surah.number);

        try {
          ctx.musicManager.setVolume(guildId, configuredVolume);
          const enqueued = ctx.musicManager.enqueue({
            guildId,
            url: audioUrl,
            title: `Surah ${surah.number}. ${surah.name} (${surah.arabicName})`,
            artist: `${reciter.name} · ${surah.ayahs} Ayahs`,
            source: 'quran',
            isLiveStream: false,
            trustedVerifiedStream: true,
            requestedBy: interaction.username,
          });

          // Automatically queue the next Surah for uninterrupted recitation if queue was empty
          if (enqueued.startedImmediately && autoNextSurah && surah.number < 114) {
            const nextSurah = QURAN_SURAHS[surah.number]!;
            ctx.musicManager.enqueue({
              guildId,
              url: buildSurahAudioUrl(reciterKey, nextSurah.number),
              title: `Surah ${nextSurah.number}. ${nextSurah.name} (${nextSurah.arabicName})`,
              artist: `${reciter.name} · ${nextSurah.ayahs} Ayahs`,
              source: 'quran',
              isLiveStream: false,
              trustedVerifiedStream: true,
              requestedBy: interaction.username,
            });
          }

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

          const latestState = ctx.musicManager.getState(guildId);
          await interaction.reply({
            content: enqueued.startedImmediately
              ? formatNowPlayingCard(enqueued.track, latestState, voiceChannelId)
              : `📖 Added to recitation queue (#${latestState.queue.length}): **${enqueued.track.title}**`,
            embed: enqueued.startedImmediately
              ? buildNowPlayingEmbed(enqueued.track, latestState, voiceChannelId)
              : {
                  color: 0x10b981,
                  author: '📖 CARDOSO QURAN · ADDED TO QUEUE',
                  title: enqueued.track.title,
                  fields: [
                    { name: '🎙️ Reciter', value: reciter.name, inline: true },
                    { name: '📋 Queue Position', value: `#${latestState.queue.length}`, inline: true },
                  ],
                  footer: `Requested by ${interaction.username} · CARDOSO QURAN`,
                  timestamp: true,
                },
            ephemeral: false,
            withMusicControls: enqueued.startedImmediately,
          });
        } catch (error) {
          await interaction.reply({
            content: error instanceof Error ? error.message : 'Unable to start Quran recitation.',
            ephemeral: true,
          });
        }
        return;
      }

      if (sub === 'radio') {
        const stationKey = (interaction.getStringOption('station') ??
          'abdulbasit') as QuranLiveRadioKey;
        const station = QURAN_LIVE_RADIOS[stationKey] ?? QURAN_LIVE_RADIOS.abdulbasit;

        try {
          const enqueued = ctx.musicManager.enqueue({
            guildId,
            url: station.url,
            title: station.title,
            artist: station.reciter,
            source: 'quran',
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
              : `📻 Added live Quran radio (#${enqueued.state.queue.length}): **${enqueued.track.title}**`,
            embed: enqueued.startedImmediately
              ? buildNowPlayingEmbed(enqueued.track, enqueued.state, voiceChannelId)
              : undefined,
            ephemeral: false,
            withMusicControls: enqueued.startedImmediately,
          });
        } catch (error) {
          await interaction.reply({
            content: error instanceof Error ? error.message : 'Unable to start Quran radio.',
            ephemeral: true,
          });
        }
        return;
      }

      if (sub === 'stop') {
        ctx.musicPlayer.stopAndDisconnect(guildId);
        await interaction.reply({
          content: '⏹️ **CARDOSO QURAN** stopped recitation cleanly and left the voice channel.',
          ephemeral: false,
        });
      }
    },
  };
}
