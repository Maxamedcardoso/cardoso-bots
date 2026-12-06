import { getBotBySlug, type TicketPriority } from '@cardoso/shared';
import { ChannelType, SlashCommandBuilder } from 'discord.js';
import type { BotModulePlugin } from '../registry/types.js';
import { extractTicketSettings } from '../tickets/ticketActions.js';
import { formatStars, getPriorityMeta } from '../tickets/ticketUi.js';

export function createTicketsModulePlugin(): BotModulePlugin {
  const definition = getBotBySlug('cardoso-tickets')!;

  const command = new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('CARDOSO TICKETS — Modern Support Panels, Private Channels, Transcripts & Ratings')
    .addSubcommand((sub) =>
      sub
        .setName('setup')
        .setDescription('Configure ticket category, staff role, logs channel & limits (Admin)')
        .addChannelOption((opt) =>
          opt
            .setName('category')
            .setDescription('Discord Category where private ticket channels are created')
            .addChannelTypes(ChannelType.GuildCategory)
            .setRequired(false)
        )
        .addRoleOption((opt) =>
          opt
            .setName('staff_role')
            .setDescription('Support Staff role automatically added & pinged on new tickets')
            .setRequired(false)
        )
        .addChannelOption((opt) =>
          opt
            .setName('log_channel')
            .setDescription('Channel where closed ticket summaries & HTML transcripts are posted')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(false)
        )
        .addIntegerOption((opt) =>
          opt
            .setName('max_open')
            .setDescription('Max open tickets per member (1–5)')
            .setMinValue(1)
            .setMaxValue(5)
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('departments')
            .setDescription('Comma-separated departments (e.g. General, Technical, Reports, Billing)')
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('welcome_message')
            .setDescription('Greeting inside tickets. Supports {user}, {department}, {ticketId}')
            .setRequired(false)
        )
        .addBooleanOption((opt) =>
          opt
            .setName('collect_feedback')
            .setDescription('Show 1–5 star rating bar when closing tickets')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('panel')
        .setDescription('Publish an interactive Support Ticket Launcher Panel (Admin)')
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('Channel to publish the ticket launcher in (defaults to current channel)')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('style')
            .setDescription('Launcher interface style')
            .addChoices(
              { name: 'Dropdown Menu (Modern)', value: 'dropdown' },
              { name: 'Quick Action Buttons', value: 'buttons' }
            )
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('title')
            .setDescription('Custom panel headline (optional)')
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('description')
            .setDescription('Custom panel welcome text (optional)')
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('departments')
            .setDescription('Override comma-separated departments for this panel (optional)')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('open')
        .setDescription('Open a new private support ticket')
        .addStringOption((opt) =>
          opt
            .setName('department')
            .setDescription('Support department (e.g. General, Technical, Reports, Billing)')
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName('subject').setDescription('Short summary of your request').setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName('priority')
            .setDescription('Ticket urgency level')
            .addChoices(
              { name: '🟢 Low', value: 'LOW' },
              { name: '🔵 Normal', value: 'NORMAL' },
              { name: '🟠 High', value: 'HIGH' },
              { name: '🔴 Urgent', value: 'URGENT' }
            )
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('details')
            .setDescription('Optional detailed explanation')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('claim')
        .setDescription('Claim the current ticket channel or a ticket by ID (Staff)')
        .addStringOption((opt) =>
          opt
            .setName('id')
            .setDescription('Ticket ID (optional inside a ticket channel)')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('close')
        .setDescription('Close the current ticket or a ticket by ID, archiving its transcript')
        .addStringOption((opt) =>
          opt
            .setName('id')
            .setDescription('Ticket ID (optional inside a ticket channel)')
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt.setName('reason').setDescription('Optional close reason').setRequired(false)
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
      sub
        .setName('reopen')
        .setDescription('Reopen a closed ticket (Staff)')
        .addStringOption((opt) =>
          opt
            .setName('id')
            .setDescription('Ticket ID (optional inside a ticket channel)')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('priority')
        .setDescription('Update priority for the current ticket or a ticket by ID (Staff)')
        .addStringOption((opt) =>
          opt
            .setName('level')
            .setDescription('New priority level')
            .addChoices(
              { name: '🟢 Low', value: 'LOW' },
              { name: '🔵 Normal', value: 'NORMAL' },
              { name: '🟠 High', value: 'HIGH' },
              { name: '🔴 Urgent', value: 'URGENT' }
            )
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName('id')
            .setDescription('Ticket ID (optional inside a ticket channel)')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('Add a Discord member to the current private ticket channel (Staff)')
        .addUserOption((opt) =>
          opt.setName('user').setDescription('Member to grant access').setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Remove a Discord member from the current private ticket channel (Staff)')
        .addUserOption((opt) =>
          opt.setName('user').setDescription('Member to remove access').setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('transcript')
        .setDescription('Export a dark-theme HTML transcript for this ticket')
        .addStringOption((opt) =>
          opt
            .setName('id')
            .setDescription('Ticket ID (optional inside a ticket channel)')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('list')
        .setDescription('List recent support tickets for this server')
        .addStringOption((opt) =>
          opt
            .setName('status')
            .setDescription('Filter tickets by status')
            .addChoices(
              { name: 'All', value: 'ALL' },
              { name: 'Open', value: 'OPEN' },
              { name: 'Claimed', value: 'CLAIMED' },
              { name: 'Closed', value: 'CLOSED' }
            )
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('stats')
        .setDescription('View support desk analytics, satisfaction rating & top staff')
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

      const resolveTicketId = async (explicitId: string | null): Promise<string | null> => {
        if (explicitId?.trim()) return explicitId.trim();
        if (interaction.channelId) {
          const byChannel = await ctx.store.getSupportTicketByChannel(guildId, interaction.channelId);
          if (byChannel) return byChannel.id;
        }
        return null;
      };

      // 1. /ticket setup (Admin)
      if (sub === 'setup') {
        if (!interaction.hasManageGuildPermission) {
          await interaction.reply({
            content: '⛔ Permission denied: **Manage Server** or **Administrator** is required to configure CARDOSO TICKETS.',
            ephemeral: true,
          });
          return;
        }

        const currentMod = await ctx.store.getGuildModule(guildId, 'cardoso-tickets');
        const current = extractTicketSettings(currentMod);

        const nextConfig = {
          categoryId: interaction.getChannelIdOption('category') ?? current.categoryId,
          staffRoleId: interaction.getRoleIdOption('staff_role') ?? current.staffRoleId,
          logChannelId: interaction.getChannelIdOption('log_channel') ?? current.logChannelId,
          maxOpenPerUser: interaction.getIntegerOption('max_open') ?? current.maxOpenPerUser,
          departments: interaction.getStringOption('departments')?.trim() || current.departments,
          welcomeMessage:
            interaction.getStringOption('welcome_message')?.trim() || current.welcomeMessage,
          collectFeedback:
            interaction.getBooleanOption('collect_feedback') ?? current.collectFeedback,
        };

        await ctx.store.upsertGuildModule({
          guildId,
          guildName: interaction.guildName ?? undefined,
          botId: 'cardoso-tickets',
          enabled: true,
          config: nextConfig,
          updatedByUserId: `discord:${interaction.userId}`,
        });

        await interaction.reply({
          content: '✅ CARDOSO TICKETS configuration saved!',
          embed: {
            color: 0x10b981,
            author: '🎫 CARDOSO TICKETS · SETUP SAVED',
            title: 'Support Desk Settings Updated',
            description:
              'Run `/ticket panel` in your `#support` channel to publish the interactive ticket launcher.',
            fields: [
              {
                name: '📁 Ticket Category',
                value: nextConfig.categoryId ? `<#${nextConfig.categoryId}>` : '_Server default_',
                inline: true,
              },
              {
                name: '🛡️ Staff Role',
                value: nextConfig.staffRoleId ? `<@&${nextConfig.staffRoleId}>` : '_Moderators / Admins_',
                inline: true,
              },
              {
                name: '📜 Transcript Log Channel',
                value: nextConfig.logChannelId ? `<#${nextConfig.logChannelId}>` : '_Not set_',
                inline: true,
              },
              {
                name: '🗂️ Departments',
                value: nextConfig.departments,
                inline: false,
              },
              {
                name: '🔢 Max Open / Member',
                value: String(nextConfig.maxOpenPerUser),
                inline: true,
              },
              {
                name: '⭐ 1–5 Star Feedback',
                value: nextConfig.collectFeedback ? 'Enabled' : 'Disabled',
                inline: true,
              },
            ],
            footer: 'Synced live with your CARDOSO Web Dashboard',
            timestamp: true,
          },
          ephemeral: true,
        });
        return;
      }

      // 2. /ticket panel (Admin)
      if (sub === 'panel') {
        if (!interaction.hasManageGuildPermission) {
          await interaction.reply({
            content: '⛔ Permission denied: **Manage Server** or **Administrator** is required to publish a ticket panel.',
            ephemeral: true,
          });
          return;
        }

        const targetChannelId =
          interaction.getChannelIdOption('channel') || interaction.channelId || '';
        const rawStyle = interaction.getStringOption('style');
        const style: 'dropdown' | 'buttons' = rawStyle === 'buttons' ? 'buttons' : 'dropdown';
        const titleOverride = interaction.getStringOption('title');
        const descriptionOverride = interaction.getStringOption('description');
        const departmentsOverride = interaction.getStringOption('departments');

        const mod = await ctx.store.getGuildModule(guildId, 'cardoso-tickets');
        const settings = extractTicketSettings(mod);

        if (titleOverride || descriptionOverride || departmentsOverride) {
          await ctx.store.upsertGuildModule({
            guildId,
            guildName: interaction.guildName ?? undefined,
            botId: 'cardoso-tickets',
            enabled: true,
            config: {
              ...(titleOverride ? { panelTitle: titleOverride.trim() } : {}),
              ...(descriptionOverride ? { panelDescription: descriptionOverride.trim() } : {}),
              ...(departmentsOverride ? { departments: departmentsOverride.trim() } : {}),
            },
            updatedByUserId: `discord:${interaction.userId}`,
          });
        }

        if (interaction.publishTicketPanel && targetChannelId) {
          const published = await interaction.publishTicketPanel({
            channelId: targetChannelId,
            settings,
            titleOverride,
            descriptionOverride,
            departmentsOverride,
            style,
          });
          await interaction.reply({
            content: `✅ Interactive **CARDOSO TICKETS** launcher (${style}, ${published.departmentsCount} department(s)) published in <#${published.channelId}>!`,
            ephemeral: true,
          });
          return;
        }

        await interaction.reply({
          content: `✅ Interactive **CARDOSO TICKETS** panel prepared (${style}) for channel \`${targetChannelId || 'current'}\`.`,
          ephemeral: true,
        });
        return;
      }

      // 3. /ticket open
      if (sub === 'open') {
        const department = interaction.getStringOption('department')?.trim() || 'General';
        const subject = interaction.getStringOption('subject')?.trim() || 'Support Request';
        const details = interaction.getStringOption('details')?.trim() || null;
        const priority = getPriorityMeta(interaction.getStringOption('priority')).value;

        if (interaction.openTicketChannel) {
          try {
            const { ticket, channelId, fallbackNote } = await interaction.openTicketChannel({
              department,
              subject,
              details,
              priority,
            });
            const lines = [
              `🎫 Support Ticket **${ticket.id}** opened in **${ticket.department}**!`,
              ...(channelId ? [`👉 Private channel: <#${channelId}>`] : []),
              `Subject: _${ticket.subject}_`,
              ...(fallbackNote ? [`⚠️ ${fallbackNote}`] : []),
            ];
            await interaction.reply({
              content: lines.join('\n'),
              ephemeral: true,
            });
          } catch (err) {
            await interaction.reply({
              content: `⚠️ ${err instanceof Error ? err.message : 'Unable to open ticket.'}`,
              ephemeral: true,
            });
          }
          return;
        }

        // Test / headless fallback (persists directly in shared store)
        const mod = await ctx.store.getGuildModule(guildId, 'cardoso-tickets');
        const settings = extractTicketSettings(mod);
        const openCount = await ctx.store.countOpenSupportTicketsByUser(guildId, interaction.userId);
        if (openCount >= settings.maxOpenPerUser) {
          await interaction.reply({
            content: `⚠️ You already have **${openCount}/${settings.maxOpenPerUser}** open ticket(s). Close one before opening another.`,
            ephemeral: true,
          });
          return;
        }

        const ticket = await ctx.store.createSupportTicket({
          guildId,
          guildName: interaction.guildName ?? undefined,
          channelId: interaction.channelId,
          department,
          subject,
          details,
          priority,
          creatorDiscordId: interaction.userId,
          creatorUsername: interaction.username,
        });
        await interaction.reply({
          content: `🎫 Support Ticket **${ticket.id}** opened in **${ticket.department}**.\nSubject: _${ticket.subject}_\nA staff member can claim it using \`/ticket claim id:${ticket.id}\`.`,
          ephemeral: true,
        });
        return;
      }

      // 4. /ticket claim (Staff)
      if (sub === 'claim') {
        if (!interaction.hasModerateMembersPermission && !interaction.hasManageGuildPermission) {
          await interaction.reply({
            content: '⛔ Permission denied: Staff permissions are required to claim tickets.',
            ephemeral: true,
          });
          return;
        }
        const ticketId = await resolveTicketId(interaction.getStringOption('id'));
        if (!ticketId) {
          await interaction.reply({
            content: 'Please specify a ticket `id` (e.g. `TKT-A1B2C3`) or run `/ticket claim` inside a ticket channel.',
            ephemeral: true,
          });
          return;
        }
        const ticket = await ctx.store.claimSupportTicket({
          guildId,
          ticketId,
          staffDiscordId: interaction.userId,
          staffUsername: interaction.username,
        });
        if (!ticket) {
          await interaction.reply({
            content: `Ticket \`${ticketId}\` was not found or is already closed in this server.`,
            ephemeral: true,
          });
          return;
        }
        await interaction.reply({
          content: `🙋 Ticket **${ticket.id}** (${ticket.department}) has been claimed by <@${interaction.userId}>.`,
          ephemeral: false,
        });
        return;
      }

      // 5. /ticket close
      if (sub === 'close') {
        const ticketId = await resolveTicketId(interaction.getStringOption('id'));
        if (!ticketId) {
          await interaction.reply({
            content: 'Please specify a ticket `id` (e.g. `TKT-A1B2C3`) or run `/ticket close` inside a ticket channel.',
            ephemeral: true,
          });
          return;
        }
        const reason = interaction.getStringOption('reason')?.trim() || null;
        const rating = interaction.getIntegerOption('rating');

        const existing = await ctx.store.getSupportTicket(guildId, ticketId);
        if (!existing) {
          await interaction.reply({
            content: `Ticket \`${ticketId}\` was not found in this server.`,
            ephemeral: true,
          });
          return;
        }

        const canClose =
          existing.creatorDiscordId === interaction.userId ||
          interaction.hasModerateMembersPermission ||
          interaction.hasManageGuildPermission;
        if (!canClose) {
          await interaction.reply({
            content: '⛔ Only the ticket creator or staff can close this ticket.',
            ephemeral: true,
          });
          return;
        }

        if (interaction.closeTicketChannel) {
          try {
            const closed = await interaction.closeTicketChannel({
              ticketId: existing.id,
              reason,
              rating,
            });
            const ratingText = closed.ticket.feedbackRating
              ? ` · Feedback: **${formatStars(closed.ticket.feedbackRating)}**`
              : '';
            await interaction.reply({
              content: `🔒 Ticket **${closed.ticket.id}** closed and archived (${closed.messageCount} message(s))${ratingText}.`,
              ephemeral: false,
            });
          } catch (err) {
            await interaction.reply({
              content: `⚠️ ${err instanceof Error ? err.message : 'Unable to close ticket.'}`,
              ephemeral: true,
            });
          }
          return;
        }

        const ticket = await ctx.store.closeSupportTicket({
          guildId,
          ticketId: existing.id,
          reason,
          rating,
        });
        if (!ticket) {
          await interaction.reply({
            content: `Ticket \`${ticketId}\` was not found in this server.`,
            ephemeral: true,
          });
          return;
        }
        const ratingText = ticket.feedbackRating
          ? ` · Feedback: **${ticket.feedbackRating}/5**`
          : '';
        await interaction.reply({
          content: `🔒 Ticket **${ticket.id}** closed and archived${ratingText}.`,
          ephemeral: false,
        });
        return;
      }

      // 6. /ticket reopen (Staff)
      if (sub === 'reopen') {
        if (!interaction.hasModerateMembersPermission && !interaction.hasManageGuildPermission) {
          await interaction.reply({
            content: '⛔ Permission denied: Staff permissions are required to reopen tickets.',
            ephemeral: true,
          });
          return;
        }
        const ticketId = await resolveTicketId(interaction.getStringOption('id'));
        if (!ticketId) {
          await interaction.reply({
            content: 'Please specify a ticket `id` or run `/ticket reopen` inside a ticket channel.',
            ephemeral: true,
          });
          return;
        }
        if (interaction.reopenTicketChannel) {
          try {
            const reopened = await interaction.reopenTicketChannel(ticketId);
            await interaction.reply({
              content: `🔓 Ticket **${reopened.id}** has been reopened by <@${interaction.userId}>.`,
              ephemeral: false,
            });
          } catch (err) {
            await interaction.reply({
              content: `⚠️ ${err instanceof Error ? err.message : 'Unable to reopen ticket.'}`,
              ephemeral: true,
            });
          }
          return;
        }
        const reopened = await ctx.store.reopenSupportTicket(guildId, ticketId);
        if (!reopened) {
          await interaction.reply({
            content: `Ticket \`${ticketId}\` was not found in this server.`,
            ephemeral: true,
          });
          return;
        }
        await interaction.reply({
          content: `🔓 Ticket **${reopened.id}** has been reopened.`,
          ephemeral: false,
        });
        return;
      }

      // 7. /ticket priority (Staff)
      if (sub === 'priority') {
        if (!interaction.hasModerateMembersPermission && !interaction.hasManageGuildPermission) {
          await interaction.reply({
            content: '⛔ Permission denied: Staff permissions are required to change ticket priority.',
            ephemeral: true,
          });
          return;
        }
        const ticketId = await resolveTicketId(interaction.getStringOption('id'));
        if (!ticketId) {
          await interaction.reply({
            content: 'Please specify a ticket `id` or run `/ticket priority` inside a ticket channel.',
            ephemeral: true,
          });
          return;
        }
        const level = getPriorityMeta(interaction.getStringOption('level')).value as TicketPriority;
        const updated = await ctx.store.updateSupportTicketPriority({
          guildId,
          ticketId,
          priority: level,
        });
        if (!updated) {
          await interaction.reply({
            content: `Ticket \`${ticketId}\` was not found in this server.`,
            ephemeral: true,
          });
          return;
        }
        const meta = getPriorityMeta(updated.priority);
        await interaction.reply({
          content: `⚡ Priority for **${updated.id}** set to ${meta.emoji} **${meta.label}**.`,
          ephemeral: false,
        });
        return;
      }

      // 8. /ticket add & /ticket remove (Staff)
      if (sub === 'add' || sub === 'remove') {
        if (!interaction.hasModerateMembersPermission && !interaction.hasManageGuildPermission) {
          await interaction.reply({
            content: '⛔ Permission denied: Staff permissions are required to manage ticket members.',
            ephemeral: true,
          });
          return;
        }
        const target = interaction.getUserOption('user');
        if (!target || !interaction.channelId) {
          await interaction.reply({
            content: 'Please select a user inside an active ticket channel.',
            ephemeral: true,
          });
          return;
        }
        const ticket = await ctx.store.getSupportTicketByChannel(guildId, interaction.channelId);
        if (!ticket) {
          await interaction.reply({
            content: 'Run `/ticket add` or `/ticket remove` inside a CARDOSO private ticket channel.',
            ephemeral: true,
          });
          return;
        }
        if (interaction.manageTicketMember) {
          try {
            await interaction.manageTicketMember({
              channelId: interaction.channelId,
              targetUserId: target.id,
              mode: sub,
            });
          } catch (err) {
            await interaction.reply({
              content: `⚠️ ${err instanceof Error ? err.message : 'Unable to update channel access.'}`,
              ephemeral: true,
            });
            return;
          }
        }
        await interaction.reply({
          content:
            sub === 'add'
              ? `➕ Added <@${target.id}> to ticket **${ticket.id}**.`
              : `➖ Removed <@${target.id}> from ticket **${ticket.id}**.`,
          ephemeral: false,
        });
        return;
      }

      // 9. /ticket transcript
      if (sub === 'transcript') {
        const ticketId = await resolveTicketId(interaction.getStringOption('id'));
        if (!ticketId) {
          await interaction.reply({
            content: 'Please specify a ticket `id` or run `/ticket transcript` inside a ticket channel.',
            ephemeral: true,
          });
          return;
        }
        const ticket = await ctx.store.getSupportTicket(guildId, ticketId);
        if (!ticket) {
          await interaction.reply({
            content: `Ticket \`${ticketId}\` was not found in this server.`,
            ephemeral: true,
          });
          return;
        }
        if (interaction.sendTicketTranscript) {
          const { messageCount } = await interaction.sendTicketTranscript(ticket);
          await interaction.reply({
            content: `📄 Exported HTML transcript for **${ticket.id}** (${messageCount} message(s)).`,
            ephemeral: true,
          });
          return;
        }
        await interaction.reply({
          content: `📄 Transcript ready for **${ticket.id}** (${ticket.transcript?.length ?? 0} archived message(s)).`,
          ephemeral: true,
        });
        return;
      }

      // 10. /ticket list
      if (sub === 'list') {
        const statusFilter = (interaction.getStringOption('status') ?? 'ALL').toUpperCase();
        const allTickets = await ctx.store.listSupportTickets(guildId, 25);
        const filtered =
          statusFilter === 'ALL'
            ? allTickets.slice(0, 10)
            : allTickets.filter((t) => t.status === statusFilter).slice(0, 10);

        if (filtered.length === 0) {
          await interaction.reply({
            content:
              statusFilter === 'ALL'
                ? 'No support tickets have been opened in this server yet.'
                : `No **${statusFilter}** tickets found in this server.`,
            ephemeral: true,
          });
          return;
        }

        const lines = filtered.map((t) => {
          const prio = getPriorityMeta(t.priority);
          const statusIcon =
            t.status === 'CLOSED' ? '🔒' : t.status === 'CLAIMED' ? '🔵' : '🟢';
          const chLink = t.channelId ? ` · <#${t.channelId}>` : '';
          const rating = t.feedbackRating ? ` · ⭐ ${t.feedbackRating}/5` : '';
          return `${statusIcon} **${t.id}** ${prio.emoji} (${t.department}) — _${t.subject.slice(0, 65)}_${chLink}${rating}`;
        });

        await interaction.reply({
          content: [`**Server Support Tickets (${filtered.length})**`, ...lines].join('\n'),
          embed: {
            color: 0x06b6d4,
            author: '🎫 CARDOSO TICKETS · QUEUE',
            title: `Server Tickets (${filtered.length}${statusFilter !== 'ALL' ? ` · ${statusFilter}` : ''})`,
            description: lines.join('\n'),
            footer: 'Manage full transcripts & settings in your CARDOSO Dashboard',
            timestamp: true,
          },
          ephemeral: true,
        });
        return;
      }

      // 11. /ticket stats
      if (sub === 'stats') {
        const allTickets = await ctx.store.listSupportTickets(guildId, 200);
        const openCount = allTickets.filter((t) => t.status === 'OPEN').length;
        const claimedCount = allTickets.filter((t) => t.status === 'CLAIMED').length;
        const closedCount = allTickets.filter((t) => t.status === 'CLOSED').length;
        const ratings = allTickets
          .map((t) => t.feedbackRating)
          .filter((r): r is number => typeof r === 'number');
        const avgRating =
          ratings.length > 0
            ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(2)
            : null;

        const staffCounts = new Map<string, number>();
        for (const t of allTickets) {
          if (t.assigneeDiscordId) {
            staffCounts.set(t.assigneeDiscordId, (staffCounts.get(t.assigneeDiscordId) ?? 0) + 1);
          }
        }
        const topStaff = Array.from(staffCounts.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([id, count], idx) => `**#${idx + 1}** <@${id}> — ${count} ticket(s)`)
          .join('\n');

        await interaction.reply({
          content: `📊 Ticket Stats: ${allTickets.length} total (${openCount} open, ${claimedCount} claimed, ${closedCount} closed).`,
          embed: {
            color: 0x10b981,
            author: '📊 CARDOSO TICKETS · ANALYTICS',
            title: `${interaction.guildName ?? 'Server'} Support Desk Metrics`,
            fields: [
              { name: '📦 Total Tickets', value: String(allTickets.length), inline: true },
              { name: '🟢 Open', value: String(openCount), inline: true },
              { name: '🔵 Claimed', value: String(claimedCount), inline: true },
              { name: '🔒 Closed', value: String(closedCount), inline: true },
              {
                name: '⭐ Satisfaction',
                value: avgRating ? `**${avgRating} / 5** (${ratings.length} ratings)` : '_No ratings yet_',
                inline: true,
              },
              {
                name: '🏆 Top Staff Responders',
                value: topStaff || '_No staff claims yet_',
                inline: false,
              },
            ],
            footer: 'CARDOSO TICKETS · Synced via PostgreSQL',
            timestamp: true,
          },
          ephemeral: false,
        });
        return;
      }

      await interaction.reply({
        content:
          'Available `/ticket` commands: `setup`, `panel`, `open`, `claim`, `close`, `reopen`, `priority`, `add`, `remove`, `transcript`, `list`, `stats`.',
        ephemeral: true,
      });
    },
  };
}
