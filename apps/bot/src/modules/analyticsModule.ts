import { getBotBySlug } from '@cardoso/shared';
import { SlashCommandBuilder } from 'discord.js';
import type { BotModulePlugin } from '../registry/types.js';

export function createAnalyticsModulePlugin(): BotModulePlugin {
  const definition = getBotBySlug('cardoso-analytics')!;

  const command = new SlashCommandBuilder()
    .setName('analytics')
    .setDescription('CARDOSO ANALYTICS — Privacy-conscious server engagement & moderation reports')
    .addSubcommand((sub) =>
      sub
        .setName('overview')
        .setDescription('Generate an aggregate server growth & engagement summary (Manage Server required)')
        .addStringOption((opt) =>
          opt
            .setName('period')
            .setDescription('Reporting window')
            .setRequired(false)
            .addChoices(
              { name: 'Last 7 Days', value: '7d' },
              { name: 'Last 30 Days', value: '30d' }
            )
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('moderation')
        .setDescription('Summarize moderation volume and ticket resolution stats (Moderator required)')
        .addStringOption((opt) =>
          opt
            .setName('period')
            .setDescription('Reporting window')
            .setRequired(false)
            .addChoices(
              { name: 'Last 7 Days', value: '7d' },
              { name: 'Last 30 Days', value: '30d' }
            )
        )
    )
    .toJSON();

  return {
    id: definition.id,
    definition,
    commandNames: ['analytics'],
    commandsJson: [command],
    async handleCommand(interaction, ctx) {
      if (!interaction.hasModerateMembersPermission && !interaction.hasManageGuildPermission) {
        await interaction.reply({
          content:
            'Permission denied: Moderator or Manage Server permission is required to view CARDOSO ANALYTICS.',
          ephemeral: true,
        });
        return;
      }

      const guildId = interaction.guildId!;
      const sub = interaction.getSubcommand();
      const periodRaw = interaction.getStringOption('period') ?? '7d';
      const periodDays = periodRaw === '30d' ? 30 : 7;

      const [modules, usage, modLogs, tickets, leaderboard, workflows] = await Promise.all([
        ctx.store.listGuildModules(guildId),
        ctx.featureStore.listCommandUsage(guildId, periodDays),
        ctx.featureStore.listModerationLogs(guildId, undefined, 250),
        ctx.featureStore.listTickets(guildId, 250),
        ctx.featureStore.getLeaderboard(guildId, 5),
        ctx.featureStore.listWorkflows(guildId),
      ]);

      const cutoffMs = Date.now() - periodDays * 24 * 60 * 60 * 1000;
      const periodModLogs = modLogs.filter((l) => Date.parse(l.createdAt) >= cutoffMs);

      if (sub === 'moderation') {
        const counts = new Map<string, number>();
        for (const entry of periodModLogs) {
          counts.set(entry.action, (counts.get(entry.action) ?? 0) + 1);
        }
        const openTickets = tickets.filter((t) => t.status !== 'CLOSED').length;
        const closedTickets = tickets.filter((t) => t.status === 'CLOSED').length;
        const ratings = tickets
          .map((t) => t.feedbackRating)
          .filter((r): r is number => typeof r === 'number');
        const avgRating =
          ratings.length > 0
            ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1)
            : 'N/A';

        const breakdown =
          counts.size > 0
            ? Array.from(counts.entries())
                .map(([action, count]) => `• \`${action}\`: **${count}**`)
                .join('\n')
            : '• No moderation actions logged in this period.';

        await interaction.reply({
          content: [
            `📊 **CARDOSO ANALYTICS — Moderation & Support (${periodDays}d)**`,
            breakdown,
            `• Tickets: **${openTickets}** open · **${closedTickets}** closed · Avg Rating: **${avgRating}/5**`,
            `_Privacy-conscious aggregate counts only · Tenant isolated to this server._`,
          ].join('\n'),
          ephemeral: true,
        });
        return;
      }

      // Overview subcommand
      const enabledCount = modules.filter((m) => m.enabled).length;
      const activeWorkflows = workflows.filter((w) => w.enabled).length;
      const topMember = leaderboard[0]
        ? `${leaderboard[0].username} (Lv ${leaderboard[0].level} · ${leaderboard[0].xp} XP)`
        : 'No XP recorded yet';

      await interaction.reply({
        content: [
          `📊 **CARDOSO ANALYTICS — Server Overview (${periodDays}d)**`,
          `• Server: **${interaction.guildName ?? guildId}**`,
          `• Active Modules: **${enabledCount} / ${modules.length}**`,
          `• Commands Executed (${periodDays}d): **${usage.length}**`,
          `• Moderation Actions (${periodDays}d): **${periodModLogs.length}**`,
          `• Active Automation Workflows: **${activeWorkflows}**`,
          `• Top Engaged Member: **${topMember}**`,
          `_Aggregate metrics only — private message transcripts are never archived._`,
        ].join('\n'),
        ephemeral: true,
      });
    },
  };
}
