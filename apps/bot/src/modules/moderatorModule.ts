import { getBotBySlug } from '@cardoso/shared';
import { SlashCommandBuilder } from 'discord.js';
import type { BotModulePlugin } from '../registry/types.js';

const PHISHING_PATTERNS: RegExp[] = [
  /free[-_. ]?nitro/i,
  /disc[o0]rd[-_. ]?gift.*\.(ru|tk|xyz|top|click)/i,
  /steamcomm[u]nity[-_. ]?gift/i,
  /claim[-_. ]?your[-_. ]?nitro/i,
];

export function detectPhishingLink(content: string): boolean {
  return PHISHING_PATTERNS.some((pattern) => pattern.test(content));
}

export function createModeratorModulePlugin(): BotModulePlugin {
  const definition = getBotBySlug('cardoso-moderator')!;
  const recentMessageTimestamps = new Map<string, number[]>();

  const command = new SlashCommandBuilder()
    .setName('mod')
    .setDescription('CARDOSO MODERATOR — Warnings, timeouts, kicks, bans, raid shield & audit logs')
    .addSubcommand((sub) =>
      sub
        .setName('warn')
        .setDescription('Issue a logged warning to a member')
        .addUserOption((opt) => opt.setName('user').setDescription('Target member').setRequired(true))
        .addStringOption((opt) => opt.setName('reason').setDescription('Reason').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('timeout')
        .setDescription('Timeout a member for a specified number of minutes')
        .addUserOption((opt) => opt.setName('user').setDescription('Target member').setRequired(true))
        .addIntegerOption((opt) =>
          opt
            .setName('minutes')
            .setDescription('Duration in minutes (1–10080)')
            .setMinValue(1)
            .setMaxValue(10080)
            .setRequired(true)
        )
        .addStringOption((opt) => opt.setName('reason').setDescription('Reason').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('kick')
        .setDescription('Kick a member from this server')
        .addUserOption((opt) => opt.setName('user').setDescription('Target member').setRequired(true))
        .addStringOption((opt) => opt.setName('reason').setDescription('Reason').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('ban')
        .setDescription('Ban a member from this server')
        .addUserOption((opt) => opt.setName('user').setDescription('Target member').setRequired(true))
        .addStringOption((opt) => opt.setName('reason').setDescription('Reason').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('history')
        .setDescription('View per-server moderation history for a member')
        .addUserOption((opt) => opt.setName('user').setDescription('Target member').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('raid-shield')
        .setDescription('Toggle elevated anti-raid protection for this server')
        .addBooleanOption((opt) =>
          opt.setName('enabled').setDescription('Turn anti-raid shield ON or OFF').setRequired(true)
        )
    )
    .toJSON();

  return {
    id: definition.id,
    definition,
    commandNames: ['mod'],
    commandsJson: [command],

    async handleMessage(event, ctx) {
      const modState = await ctx.store.getGuildModule(event.guildId, definition.id);
      const antiPhishingEnabled = modState?.config.antiPhishingEnabled !== false;
      const antiSpamThreshold = Math.max(2, Number(modState?.config.antiSpamThreshold ?? 5));

      // 1. Anti-phishing scanner
      if (antiPhishingEnabled && detectPhishingLink(event.content)) {
        await event.deleteMessage?.().catch(() => undefined);
        await ctx.featureStore.addModerationLog({
          guildId: event.guildId,
          action: 'ANTI_PHISHING',
          targetDiscordId: event.authorId,
          actorDiscordId: 'cardoso-moderator',
          reason: 'Blocked suspected phishing/scam link automatically.',
        });
        await event.sendChannelNotice?.(
          `🛡️ **CARDOSO MODERATOR** removed a suspected phishing link from <@${event.authorId}>.`
        );
        return;
      }

      // 2. Anti-spam flood detector (messages within 5 seconds)
      const bucketKey = `${event.guildId}:${event.authorId}`;
      const now = Date.now();
      const recent = (recentMessageTimestamps.get(bucketKey) ?? []).filter((t) => now - t <= 5000);
      recent.push(now);
      recentMessageTimestamps.set(bucketKey, recent);

      if (recent.length >= antiSpamThreshold) {
        recentMessageTimestamps.set(bucketKey, []);
        await ctx.featureStore.addModerationLog({
          guildId: event.guildId,
          action: 'ANTI_SPAM',
          targetDiscordId: event.authorId,
          actorDiscordId: 'cardoso-moderator',
          reason: `Triggered anti-spam flood threshold (${antiSpamThreshold} messages in 5s).`,
        });
        await event.sendChannelNotice?.(
          `⚠️ <@${event.authorId}> please slow down — **CARDOSO MODERATOR** logged an anti-spam warning.`
        );
      }
    },

    async handleCommand(interaction, ctx) {
      if (!interaction.hasModerateMembersPermission && !interaction.hasManageGuildPermission) {
        await interaction.reply({
          content: 'Permission denied: Moderate Members or Manage Server permission is required.',
          ephemeral: true,
        });
        return;
      }

      const guildId = interaction.guildId!;
      const sub = interaction.getSubcommand();

      if (sub === 'raid-shield') {
        const enabled = interaction.getBooleanOption('enabled') ?? false;
        await ctx.featureStore.setRaidShield(guildId, enabled);
        await ctx.featureStore.addModerationLog({
          guildId,
          action: 'ANTI_RAID',
          targetDiscordId: guildId,
          actorDiscordId: interaction.userId,
          reason: `Anti-raid shield switched ${enabled ? 'ON' : 'OFF'}.`,
        });
        await interaction.reply({
          content: `🛡️ Anti-Raid Shield is now **${enabled ? 'ACTIVE' : 'OFF'}** for this server.`,
          ephemeral: true,
        });
        return;
      }

      const target = interaction.getUserOption('user');
      if (!target) {
        await interaction.reply({ content: 'Please specify a target Discord user.', ephemeral: true });
        return;
      }

      if (sub === 'history') {
        const logs = await ctx.featureStore.listModerationLogs(guildId, target.id, 10);
        if (logs.length === 0) {
          await interaction.reply({
            content: `No moderation history recorded for **${target.username}** in this server.`,
            ephemeral: true,
          });
          return;
        }
        const lines = logs.map(
          (l) => `• \`${l.action}\` — ${l.reason} (${l.createdAt.slice(0, 10)})`
        );
        await interaction.reply({
          content: [`**Moderation History for ${target.username} (${logs.length})**`, ...lines].join(
            '\n'
          ),
          ephemeral: true,
        });
        return;
      }

      const reason = interaction.getStringOption('reason')?.trim() || 'No reason provided';

      if (sub === 'warn') {
        const entry = await ctx.featureStore.addModerationLog({
          guildId,
          action: 'WARN',
          targetDiscordId: target.id,
          actorDiscordId: interaction.userId,
          reason,
        });
        await interaction.reply({
          content: `⚠️ Warned **${target.username}** (\`${entry.id}\`): ${reason}`,
          ephemeral: false,
        });
        return;
      }

      if (sub === 'timeout' || sub === 'kick' || sub === 'ban') {
        const action = sub.toUpperCase() as 'TIMEOUT' | 'KICK' | 'BAN';
        const durationMinutes =
          sub === 'timeout' ? interaction.getIntegerOption('minutes') ?? 10 : undefined;

        let discordSummary = 'Logged in server moderation audit trail.';
        if (interaction.executeGuildModeration) {
          try {
            discordSummary = await interaction.executeGuildModeration({
              action,
              targetUserId: target.id,
              reason,
              durationMinutes,
            });
          } catch (error) {
            await interaction.reply({
              content:
                error instanceof Error
                  ? `Could not execute ${action}: ${error.message}`
                  : `Could not execute ${action}. Check bot role hierarchy and permissions.`,
              ephemeral: true,
            });
            return;
          }
        }

        const entry = await ctx.featureStore.addModerationLog({
          guildId,
          action,
          targetDiscordId: target.id,
          actorDiscordId: interaction.userId,
          reason: durationMinutes ? `${reason} (${durationMinutes}m)` : reason,
        });

        await interaction.reply({
          content: `🛡️ **${action}** applied to **${target.username}** (\`${entry.id}\`) — ${discordSummary}`,
          ephemeral: false,
        });
        return;
      }

      await interaction.reply({
        content: 'Available `/mod` subcommands: `warn`, `timeout`, `kick`, `ban`, `history`, `raid-shield`.',
        ephemeral: true,
      });
    },
  };
}
