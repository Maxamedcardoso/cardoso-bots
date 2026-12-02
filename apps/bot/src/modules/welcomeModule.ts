import { getBotBySlug } from '@cardoso/shared';
import { SlashCommandBuilder } from 'discord.js';
import type { BotModulePlugin } from '../registry/types.js';

export function formatWelcomeTemplate(
  template: string,
  vars: { user: string; server: string; memberCount: number }
): string {
  return template
    .replaceAll('{user}', vars.user)
    .replaceAll('{server}', vars.server)
    .replaceAll('{memberCount}', String(vars.memberCount));
}

export function createWelcomeModulePlugin(): BotModulePlugin {
  const definition = getBotBySlug('cardoso-welcome')!;

  const command = new SlashCommandBuilder()
    .setName('welcome')
    .setDescription('CARDOSO WELCOME — Multilingual onboarding, verification & auto-roles')
    .addSubcommand((sub) =>
      sub
        .setName('setup')
        .setDescription('Configure welcome channel and greeting template (Manage Server required)')
        .addChannelOption((opt) =>
          opt.setName('channel').setDescription('Channel for welcome messages').setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName('message')
            .setDescription('Template using {user}, {server}, {memberCount}')
            .setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('verify-panel')
        .setDescription('Deploy a verification button that grants a verified role')
        .addRoleOption((opt) =>
          opt.setName('role').setDescription('Verified member role to assign').setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('test').setDescription('Preview your server welcome greeting safely')
    )
    .toJSON();

  return {
    id: definition.id,
    definition,
    commandNames: ['welcome'],
    commandsJson: [command],
    async handleCommand(interaction, ctx) {
      if (!interaction.hasManageGuildPermission) {
        await interaction.reply({
          content: 'Permission denied: Manage Server permission is required to configure CARDOSO WELCOME.',
          ephemeral: true,
        });
        return;
      }

      const guildId = interaction.guildId!;
      const sub = interaction.getSubcommand();

      if (sub === 'setup') {
        const channelId = interaction.getChannelIdOption('channel') ?? interaction.channelId;
        const message = interaction.getStringOption('message')?.trim() ?? '';
        const saved = await ctx.featureStore.saveWelcomeSettings(guildId, {
          welcomeChannelId: channelId,
          welcomeMessage: message,
        });
        await interaction.reply({
          content: `✅ **CARDOSO WELCOME** configured for <#${saved.welcomeChannelId}>.\nPreview: ${formatWelcomeTemplate(
            saved.welcomeMessage,
            {
              user: `<@${interaction.userId}>`,
              server: interaction.guildName ?? 'this server',
              memberCount: 1,
            }
          )}`,
          ephemeral: true,
        });
        return;
      }

      if (sub === 'verify-panel') {
        const roleId = interaction.getRoleIdOption('role');
        if (!roleId) {
          await interaction.reply({ content: 'Please select a valid Discord role.', ephemeral: true });
          return;
        }
        await ctx.featureStore.saveWelcomeSettings(guildId, { verifyRoleId: roleId });
        await interaction.reply({
          content: `✅ **Member Verification — ${interaction.guildName ?? 'CARDOSO Community'}**\nClick the **Verify Me** button below to unlock the server and receive <@&${roleId}>.`,
          ephemeral: false,
          withVerifyButton: true,
        });
        return;
      }

      if (sub === 'test') {
        const settings = await ctx.featureStore.getWelcomeSettings(guildId);
        const preview = formatWelcomeTemplate(settings.welcomeMessage, {
          user: `<@${interaction.userId}>`,
          server: interaction.guildName ?? 'Your Server',
          memberCount: 42,
        });
        await interaction.reply({
          content: `**Welcome Message Preview:**\n${preview}`,
          ephemeral: true,
        });
        return;
      }

      await interaction.reply({
        content: 'Available `/welcome` subcommands: `setup`, `verify-panel`, `test`.',
        ephemeral: true,
      });
    },
  };
}
