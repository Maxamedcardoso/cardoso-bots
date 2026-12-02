import { getBotBySlug } from '@cardoso/shared';
import { probeVoiceToolchain } from '@cardoso/voice';
import { ChannelType, SlashCommandBuilder } from 'discord.js';
import type { BotModulePlugin } from '../registry/types.js';

export function createVoiceModulePlugin(): BotModulePlugin {
  const definition = getBotBySlug('cardoso-voice-ai')!;

  const command = new SlashCommandBuilder()
    .setName('voice')
    .setDescription('CARDOSO VOICE AI — Consent-first Voice AI assistant (Single-Speaker MVP)')
    .addSubcommand((sub) =>
      sub
        .setName('join')
        .setDescription('Join an authorized voice channel and display the visible consent notice')
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('Voice channel to join (defaults to your current voice channel)')
            .addChannelTypes(ChannelType.GuildVoice, ChannelType.GuildStageVoice)
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('listen')
        .setDescription('Explicitly enable or disable permitted speech listening (Moderator required)')
        .addBooleanOption((opt) =>
          opt.setName('enabled').setDescription('Permit listening (true) or pause (false)').setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('mute').setDescription('Immediately pause/mute Voice AI listening')
    )
    .addSubcommand((sub) =>
      sub.setName('stop').setDescription('Immediately stop CARDOSO VOICE AI from speaking')
    )
    .addSubcommand((sub) =>
      sub
        .setName('ask')
        .setDescription('Ask CARDOSO VOICE AI a question and speak the answer in the voice channel')
        .addStringOption((opt) =>
          opt.setName('prompt').setDescription('Question in Somali, English, or Arabic').setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('status').setDescription('Show active voice consent state and Whisper/Piper readiness')
    )
    .addSubcommand((sub) =>
      sub.setName('leave').setDescription('Disconnect cleanly from the voice channel and clear buffers')
    )
    .toJSON();

  const joinCommand = new SlashCommandBuilder()
    .setName('join')
    .setDescription('Join your voice call so everyone can talk live with CARDOSO VOICE AI')
    .addChannelOption((opt) =>
      opt
        .setName('channel')
        .setDescription('Optional voice channel (defaults to your current voice call)')
        .addChannelTypes(ChannelType.GuildVoice, ChannelType.GuildStageVoice)
        .setRequired(false)
    )
    .toJSON();

  const leaveCommand = new SlashCommandBuilder()
    .setName('leave')
    .setDescription('Disconnect CARDOSO VOICE AI from the voice call cleanly')
    .toJSON();

  return {
    id: definition.id,
    definition,
    commandNames: ['voice', 'join', 'leave'],
    commandsJson: [command, joinCommand, leaveCommand],
    async handleCommand(interaction, ctx) {
      const guildId = interaction.guildId!;
      const cmd = interaction.commandName.toLowerCase();
      const sub = interaction.getSubcommand();

      // Anyone in a voice call can invite CARDOSO directly via /join (with visible consent notice & zero recording storage)
      if (cmd === 'join') {
        const requestedChannelId = interaction.getChannelIdOption('channel');
        if (interaction.joinCurrentVoiceChannel) {
          try {
            const joined = await interaction.joinCurrentVoiceChannel(
              ctx.voiceBridge,
              requestedChannelId,
              true
            );
            await interaction.reply({
              content: joined.consentNotice,
              ephemeral: false,
            });
          } catch (error) {
            await interaction.reply({
              content:
                error instanceof Error
                  ? error.message
                  : 'Gal Voice Channel marka hore kadibna qor `/join`!',
              ephemeral: true,
            });
          }
          return;
        }

        const channelId = requestedChannelId ?? 'voice-channel-default';
        const { consentNotice } = ctx.voiceManager.joinSession({
          guildId,
          voiceChannelId: channelId,
          textChannelId: interaction.channelId ?? 'text-default',
          autoListen: true,
        });
        await interaction.reply({ content: consentNotice, ephemeral: false });
        return;
      }

      if (cmd === 'leave') {
        const left = ctx.voiceManager.leaveSession(guildId);
        await interaction.reply({
          content: left
            ? '👋 **CARDOSO VOICE AI** wuu ka baxay call-ka!'
            : 'CARDOSO VOICE AI hadda call kuma jiro.',
          ephemeral: false,
        });
        return;
      }

      if (sub === 'status') {
        const session = ctx.voiceManager.getSession(guildId);
        const diag = await probeVoiceToolchain();
        const binLines = diag.binaries.map(
          (b) => `• **${b.name}**: ${b.available ? '🟢 Ready' : '⚪ Not installed locally'}`
        );

        await interaction.reply({
          content: [
            `**CARDOSO VOICE AI — Single-Speaker MVP Status**`,
            session
              ? `• Voice Channel: <#${session.voiceChannelId}> | Listening: **${
                  session.listeningPermitted ? 'PERMITTED' : 'OFF'
                }** | Muted: **${session.muted ? 'YES' : 'NO'}**`
              : `• Voice Channel: _Not connected_ (use \`/voice join\`)`,
            `• Privacy: **Zero Secret Recording · Recordings NOT stored by default**`,
            ...binLines,
          ].join('\n'),
          ephemeral: true,
        });
        return;
      }

      if (sub === 'stop') {
        const stopped = ctx.voiceManager.stopSpeaking(guildId);
        await interaction.reply({
          content: stopped
            ? '⏹️ **CARDOSO VOICE AI** stopped speaking immediately.'
            : 'CARDOSO VOICE AI is not currently connected to a voice channel.',
          ephemeral: false,
        });
        return;
      }

      if (sub === 'mute') {
        if (!ctx.voiceManager.hasActiveSession(guildId)) {
          await interaction.reply({
            content: 'CARDOSO VOICE AI is not currently in a voice channel.',
            ephemeral: true,
          });
          return;
        }
        ctx.voiceManager.setMuted(guildId, true);
        await interaction.reply({
          content: '🔇 **CARDOSO VOICE AI** listening is now **MUTED / PAUSED**.',
          ephemeral: false,
        });
        return;
      }

      if (sub === 'leave') {
        const left = ctx.voiceManager.leaveSession(guildId);
        await interaction.reply({
          content: left
            ? '👋 **CARDOSO VOICE AI** disconnected cleanly and cleared all transient audio buffers.'
            : 'CARDOSO VOICE AI was not in a voice channel.',
          ephemeral: false,
        });
        return;
      }

      if (sub === 'join') {
        if (!interaction.hasModerateMembersPermission && !interaction.hasManageGuildPermission) {
          await interaction.reply({
            content: 'Permission denied: Moderator or Manage Server permission is required to invite Voice AI into a voice channel.',
            ephemeral: true,
          });
          return;
        }

        const requestedChannelId = interaction.getChannelIdOption('channel');
        if (interaction.joinCurrentVoiceChannel) {
          try {
            const joined = await interaction.joinCurrentVoiceChannel(
              ctx.voiceBridge,
              requestedChannelId
            );
            await interaction.reply({
              content: joined.consentNotice,
              ephemeral: false,
            });
          } catch (error) {
            await interaction.reply({
              content:
                error instanceof Error
                  ? error.message
                  : 'Join a voice channel first or select a channel option.',
              ephemeral: true,
            });
          }
          return;
        }

        // Fallback for unit-tested interactions without live Discord UDP socket
        const channelId = requestedChannelId ?? 'voice-channel-default';
        const { consentNotice } = ctx.voiceManager.joinSession({
          guildId,
          voiceChannelId: channelId,
          textChannelId: interaction.channelId ?? 'text-default',
        });
        await interaction.reply({ content: consentNotice, ephemeral: false });
        return;
      }

      if (sub === 'listen') {
        if (!interaction.hasModerateMembersPermission && !interaction.hasManageGuildPermission) {
          await interaction.reply({
            content: 'Permission denied: Moderator or Manage Server permission is required to toggle voice listening.',
            ephemeral: true,
          });
          return;
        }
        const enabled = interaction.getBooleanOption('enabled') ?? false;
        try {
          const state = ctx.voiceManager.setListening(guildId, enabled);
          await interaction.reply({
            content: state.listeningPermitted
              ? `🟢 **CARDOSO VOICE AI Listening ENABLED** in <#${state.voiceChannelId}> (Single-Speaker MVP). Audio is processed transiently and **never stored**. Use \`/voice mute\` or \`/voice leave\` anytime.`
              : `🔇 **CARDOSO VOICE AI Listening DISABLED** in <#${state.voiceChannelId}>.`,
            ephemeral: false,
          });
        } catch (error) {
          await interaction.reply({
            content: error instanceof Error ? error.message : 'Unable to update listening state.',
            ephemeral: true,
          });
        }
        return;
      }

      if (sub === 'ask') {
        const prompt = interaction.getStringOption('prompt')?.trim() ?? '';
        await interaction.deferReply(false);
        try {
          const turn = await ctx.voiceManager.speakTextTurn({
            guildId,
            userId: interaction.userId,
            prompt,
          });
          await interaction.reply({
            content: [
              `🎙️ **CARDOSO VOICE AI** (\`${turn.detectedLanguage}\` · AI: \`${turn.providerName}\` · TTS: \`${turn.ttsEngine}\`)`,
              turn.reply,
            ].join('\n'),
            ephemeral: false,
          });
        } catch (error) {
          await interaction.reply({
            content: error instanceof Error ? error.message : 'Unable to answer via Voice AI.',
            ephemeral: true,
          });
        }
      }
    },
  };
}
