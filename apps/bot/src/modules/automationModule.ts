import { getBotBySlug } from '@cardoso/shared';
import { SlashCommandBuilder } from 'discord.js';
import type { BotModulePlugin } from '../registry/types.js';

export function createAutomationModulePlugin(): BotModulePlugin {
  const definition = getBotBySlug('cardoso-automation')!;

  const command = new SlashCommandBuilder()
    .setName('auto')
    .setDescription('CARDOSO AUTOMATION — Scheduled announcements and server workflows')
    .addSubcommand((sub) =>
      sub
        .setName('schedule')
        .setDescription('Schedule a recurring server announcement (Manage Server required)')
        .addChannelOption((opt) =>
          opt.setName('channel').setDescription('Target announcement channel').setRequired(true)
        )
        .addIntegerOption((opt) =>
          opt
            .setName('interval_minutes')
            .setDescription('Repeat interval in minutes (5–10080)')
            .setMinValue(5)
            .setMaxValue(10080)
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName('message').setDescription('Announcement message text').setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('workflow-list').setDescription('List all scheduled workflows for this server')
    )
    .addSubcommand((sub) =>
      sub
        .setName('toggle')
        .setDescription('Enable or pause a scheduled workflow')
        .addStringOption((opt) =>
          opt.setName('id').setDescription('Workflow ID (e.g. wf_a1b2c3)').setRequired(true)
        )
        .addBooleanOption((opt) =>
          opt.setName('enabled').setDescription('Enable (true) or Pause (false)').setRequired(true)
        )
    )
    .toJSON();

  return {
    id: definition.id,
    definition,
    commandNames: ['auto'],
    commandsJson: [command],
    async handleCommand(interaction, ctx) {
      if (!interaction.hasManageGuildPermission) {
        await interaction.reply({
          content: 'Permission denied: Manage Server permission is required for CARDOSO AUTOMATION.',
          ephemeral: true,
        });
        return;
      }

      const guildId = interaction.guildId!;
      const sub = interaction.getSubcommand();

      if (sub === 'schedule') {
        const channelId = interaction.getChannelIdOption('channel') ?? interaction.channelId ?? '';
        const intervalMinutes = interaction.getIntegerOption('interval_minutes') ?? 60;
        const message = interaction.getStringOption('message')?.trim() ?? '';
        const modState = await ctx.store.getGuildModule(guildId, definition.id);
        const maxActiveWorkflows = Number(modState?.config.maxActiveWorkflows ?? 25);

        try {
          const wf = await ctx.featureStore.createWorkflow({
            guildId,
            channelId,
            intervalMinutes,
            message,
            createdBy: interaction.userId,
            maxActiveWorkflows,
          });
          await interaction.reply({
            content: `⚙️ Scheduled workflow **${wf.id}** created! Posts to <#${wf.channelId}> every **${wf.intervalMinutes} minutes**.`,
            ephemeral: true,
          });
        } catch (error) {
          await interaction.reply({
            content: error instanceof Error ? error.message : 'Unable to create workflow.',
            ephemeral: true,
          });
        }
        return;
      }

      if (sub === 'workflow-list') {
        const list = await ctx.featureStore.listWorkflows(guildId);
        if (list.length === 0) {
          await interaction.reply({
            content: 'No automation workflows configured in this server yet.',
            ephemeral: true,
          });
          return;
        }
        const lines = list.map(
          (w) =>
            `${w.enabled ? '🟢' : '⏸️'} **${w.id}** -> <#${w.channelId}> every ${w.intervalMinutes}m (runs: ${w.runCount})`
        );
        await interaction.reply({
          content: [`⚙️ **Automation Workflows (${list.length})**`, ...lines].join('\n'),
          ephemeral: true,
        });
        return;
      }

      if (sub === 'toggle') {
        const id = interaction.getStringOption('id')?.trim() ?? '';
        const enabled = interaction.getBooleanOption('enabled') ?? false;
        const updated = await ctx.featureStore.toggleWorkflow(guildId, id, enabled);
        if (!updated) {
          await interaction.reply({
            content: `Workflow \`${id}\` was not found in this server.`,
            ephemeral: true,
          });
          return;
        }
        await interaction.reply({
          content: `⚙️ Workflow **${updated.id}** is now **${updated.enabled ? 'ACTIVE' : 'PAUSED'}**.`,
          ephemeral: true,
        });
      }
    },
  };
}
