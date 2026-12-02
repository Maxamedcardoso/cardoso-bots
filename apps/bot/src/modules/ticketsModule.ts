import { getBotBySlug } from '@cardoso/shared';
import { SlashCommandBuilder } from 'discord.js';
import type { BotModulePlugin } from '../registry/types.js';

export function createTicketsModulePlugin(): BotModulePlugin {
  const definition = getBotBySlug('cardoso-tickets')!;

  const command = new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('CARDOSO TICKETS — Private support tickets, staff claims & customer feedback')
    .addSubcommand((sub) =>
      sub
        .setName('open')
        .setDescription('Open a new support ticket in a department')
        .addStringOption((opt) =>
          opt
            .setName('department')
            .setDescription('Support department (e.g. General, Technical, Reports)')
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName('subject').setDescription('Short summary of your request').setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('claim')
        .setDescription('Claim an open ticket as handling staff')
        .addStringOption((opt) =>
          opt.setName('id').setDescription('Ticket ID (e.g. TKT-A1B2C3)').setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('close')
        .setDescription('Close a ticket and record optional 1–5 feedback rating')
        .addStringOption((opt) =>
          opt.setName('id').setDescription('Ticket ID (e.g. TKT-A1B2C3)').setRequired(true)
        )
        .addIntegerOption((opt) =>
          opt
            .setName('rating')
            .setDescription('Optional support rating (1–5)')
            .setMinValue(1)
            .setMaxValue(5)
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('list').setDescription('List recent support tickets for this server')
    )
    .toJSON();

  return {
    id: definition.id,
    definition,
    commandNames: ['ticket'],
    commandsJson: [command],
    async handleCommand(interaction, ctx) {
      const guildId = interaction.guildId!;
      const sub = interaction.getSubcommand();

      if (sub === 'open') {
        const department = interaction.getStringOption('department')?.trim() || 'General';
        const subject = interaction.getStringOption('subject')?.trim() || 'Support Request';
        const ticket = await ctx.featureStore.createTicket({
          guildId,
          department,
          subject,
          creatorDiscordId: interaction.userId,
        });
        await interaction.reply({
          content: `🎫 Support Ticket **${ticket.id}** opened in **${ticket.department}**.\nSubject: _${ticket.subject}_\nA staff member can claim it using \`/ticket claim id:${ticket.id}\`.`,
          ephemeral: true,
        });
        return;
      }

      if (sub === 'claim') {
        if (!interaction.hasModerateMembersPermission && !interaction.hasManageGuildPermission) {
          await interaction.reply({
            content: 'Permission denied: Staff permissions are required to claim tickets.',
            ephemeral: true,
          });
          return;
        }
        const id = interaction.getStringOption('id')?.trim() ?? '';
        const ticket = await ctx.featureStore.claimTicket(guildId, id, interaction.userId);
        if (!ticket) {
          await interaction.reply({
            content: `Ticket \`${id}\` was not found or is already closed in this server.`,
            ephemeral: true,
          });
          return;
        }
        await interaction.reply({
          content: `✅ Ticket **${ticket.id}** (${ticket.department}) has been claimed by <@${interaction.userId}>.`,
          ephemeral: false,
        });
        return;
      }

      if (sub === 'close') {
        const id = interaction.getStringOption('id')?.trim() ?? '';
        const rating = interaction.getIntegerOption('rating');
        const ticket = await ctx.featureStore.closeTicket(guildId, id, rating);
        if (!ticket) {
          await interaction.reply({
            content: `Ticket \`${id}\` was not found in this server.`,
            ephemeral: true,
          });
          return;
        }
        const ratingText = ticket.feedbackRating ? ` · Feedback: **${ticket.feedbackRating}/5**` : '';
        await interaction.reply({
          content: `🔒 Ticket **${ticket.id}** closed and archived${ratingText}.`,
          ephemeral: false,
        });
        return;
      }

      if (sub === 'list') {
        const tickets = await ctx.featureStore.listTickets(guildId, 10);
        if (tickets.length === 0) {
          await interaction.reply({
            content: 'No support tickets have been opened in this server yet.',
            ephemeral: true,
          });
          return;
        }
        const lines = tickets.map(
          (t) =>
            `• **${t.id}** [${t.status}] (${t.department}) — ${t.subject}${
              t.feedbackRating ? ` · ⭐ ${t.feedbackRating}/5` : ''
            }`
        );
        await interaction.reply({
          content: [`**Server Support Tickets (${tickets.length})**`, ...lines].join('\n'),
          ephemeral: true,
        });
        return;
      }

      await interaction.reply({
        content: 'Available `/ticket` subcommands: `open`, `claim`, `close`, `list`.',
        ephemeral: true,
      });
    },
  };
}
