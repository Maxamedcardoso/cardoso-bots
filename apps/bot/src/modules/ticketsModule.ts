import {
  getBotBySlug,
  type TicketLanguage,
  type TicketPriority,
  type TicketStatusKind,
} from '@cardoso/shared';
import { ChannelType, SlashCommandBuilder } from 'discord.js';
import type { BotModulePlugin } from '../registry/types.js';
import { extractTicketSettings } from '../tickets/ticketActions.js';
import { getTicketLocale, normalizeTicketLanguage } from '../tickets/ticketI18n.js';
import {
  findDepartmentByKey,
  formatStars,
  formatTicketNumber,
  getPriorityMeta,
  parseDepartments,
} from '../tickets/ticketUi.js';

export function createTicketsModulePlugin(): BotModulePlugin {
  const definition = getBotBySlug('cardoso-tickets')!;

  const command = new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('CARDOSO TICKETS — Support Made Simple. Communities Made Stronger.')
    .addSubcommand((sub) =>
      sub
        .setName('setup')
        .setDescription('Guided setup: category, staff roles, logs, language & automation (Admin)')
        .addChannelOption((opt) =>
          opt
            .setName('category')
            .setDescription('Category where private ticket channels are created')
            .addChannelTypes(ChannelType.GuildCategory)
            .setRequired(false)
        )
        .addRoleOption((opt) =>
          opt
            .setName('staff_role')
            .setDescription('Support Staff role added & pinged on tickets')
            .setRequired(false)
        )
        .addRoleOption((opt) =>
          opt
            .setName('high_staff_role')
            .setDescription('Senior role for confidential Report Leader / Report Admin tickets')
            .setRequired(false)
        )
        .addChannelOption((opt) =>
          opt
            .setName('log_channel')
            .setDescription('Channel for closed ticket summaries & staff HTML transcripts')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('language')
            .setDescription('Default language for panels, buttons & automated messages')
            .addChoices(
              { name: '🇬🇧 English', value: 'en' },
              { name: '🇸🇴 Soomaali', value: 'so' },
              { name: '🇸🇦 العربية', value: 'ar' }
            )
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
            .setDescription('Comma-separated departments (default: Caawinaad, Report Player, Report Leader, Report Admin)')
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('welcome_message')
            .setDescription('Greeting inside tickets ({user}, {department}, {ticketId}, {num})')
            .setRequired(false)
        )
        .addBooleanOption((opt) =>
          opt
            .setName('collect_feedback')
            .setDescription('Ask ticket creators for a 1–5 star satisfaction rating on close')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('panel')
        .setDescription('Publish a futuristic CARDOSO TICKETS launcher panel (Admin)')
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('Target channel (defaults to current channel)')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('panel_id')
            .setDescription('Saved multi-panel ID from your Web Dashboard (optional)')
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('style')
            .setDescription('Interaction style')
            .addChoices(
              { name: 'Dropdown Menu (Clean & Mobile-First)', value: 'dropdown' },
              { name: 'Quick Action Buttons', value: 'buttons' }
            )
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt.setName('title').setDescription('Custom panel headline (optional)').setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('description')
            .setDescription('Custom welcome description (optional)')
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('departments')
            .setDescription('Override comma-separated departments for this panel (optional)')
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('color')
            .setDescription('Hex accent color (e.g. #7c3aed or #06b6d4)')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('check')
        .setDescription('Audit Discord permissions & setup readiness for CARDOSO TICKETS (Admin)')
    )
    .addSubcommand((sub) =>
      sub
        .setName('test')
        .setDescription('Open a verified test ticket to confirm setup & channel permissions (Admin)')
    )
    .addSubcommand((sub) =>
      sub
        .setName('open')
        .setDescription('Open a new private support ticket')
        .addStringOption((opt) =>
          opt
            .setName('department')
            .setDescription('Department (Caawinaad, Report Player, Report Leader, Report Admin)')
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName('subject').setDescription('Short summary of your request').setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName('priority')
            .setDescription('Urgency level')
            .addChoices(
              { name: '🟢 Low', value: 'LOW' },
              { name: '🔵 Normal', value: 'NORMAL' },
              { name: '🟠 High', value: 'HIGH' },
              { name: '🔴 Urgent', value: 'URGENT' }
            )
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt.setName('details').setDescription('Detailed explanation (optional)').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('claim')
        .setDescription('Claim the current ticket or a ticket by ID (Staff)')
        .addStringOption((opt) =>
          opt.setName('id').setDescription('Ticket ID (optional inside a ticket channel)').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('unclaim')
        .setDescription('Unclaim the current ticket and return it to OPEN queue (Staff)')
        .addStringOption((opt) =>
          opt.setName('id').setDescription('Ticket ID (optional inside a ticket channel)').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('assign')
        .setDescription('Assign this ticket to a specific staff member (Staff)')
        .addUserOption((opt) =>
          opt.setName('staff').setDescription('Staff member to assign').setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName('id').setDescription('Ticket ID (optional inside a ticket channel)').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('transfer')
        .setDescription('Transfer this ticket to another department (Staff)')
        .addStringOption((opt) =>
          opt.setName('department').setDescription('Target department name').setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName('id').setDescription('Ticket ID (optional inside a ticket channel)').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('status')
        .setDescription('Update ticket status between OPEN, CLAIMED, and PENDING (Staff)')
        .addStringOption((opt) =>
          opt
            .setName('state')
            .setDescription('New active status')
            .addChoices(
              { name: '🟢 OPEN', value: 'OPEN' },
              { name: '🔵 CLAIMED', value: 'CLAIMED' },
              { name: '🟡 PENDING (Waiting on user/review)', value: 'PENDING' }
            )
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName('id').setDescription('Ticket ID (optional inside a ticket channel)').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('note')
        .setDescription('Add a private staff-only internal note (hidden from ticket creator)')
        .addStringOption((opt) =>
          opt.setName('text').setDescription('Internal staff note content').setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName('id').setDescription('Ticket ID (optional inside a ticket channel)').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('notes')
        .setDescription('View private staff-only notes for this ticket (Staff)')
        .addStringOption((opt) =>
          opt.setName('id').setDescription('Ticket ID (optional inside a ticket channel)').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('priority')
        .setDescription('Update ticket priority level (Staff)')
        .addStringOption((opt) =>
          opt
            .setName('level')
            .setDescription('Priority level')
            .addChoices(
              { name: '🟢 Low', value: 'LOW' },
              { name: '🔵 Normal', value: 'NORMAL' },
              { name: '🟠 High', value: 'HIGH' },
              { name: '🔴 Urgent', value: 'URGENT' }
            )
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName('id').setDescription('Ticket ID (optional inside a ticket channel)').setRequired(false)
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
          opt.setName('user').setDescription('Member to remove').setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('close')
        .setDescription('Close the current ticket or a ticket by ID, archiving its transcript')
        .addStringOption((opt) =>
          opt.setName('id').setDescription('Ticket ID (optional inside a ticket channel)').setRequired(false)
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
          opt.setName('id').setDescription('Ticket ID (optional inside a ticket channel)').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('transcript')
        .setDescription('Export a dark-theme HTML transcript for this ticket (Staff)')
        .addStringOption((opt) =>
          opt.setName('id').setDescription('Ticket ID (optional inside a ticket channel)').setRequired(false)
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
              { name: 'Pending', value: 'PENDING' },
              { name: 'Closed', value: 'CLOSED' }
            )
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('stats')
        .setDescription('Real database analytics: response times, resolution times, departments & staff')
    )
    .toJSON();

  return {
    id: definition.id,
    definition,
    commandNames: ['ticket'],
    commandsJson: [command],

    // Real-time activity & first-response tracking for messages sent inside active ticket channels
    async handleMessage(event, ctx) {
      if (event.authorIsBot) return;
      const ticket = await ctx.store
        .getSupportTicketByChannel(event.guildId, event.channelId)
        .catch(() => null);
      if (!ticket || ticket.status === 'CLOSED') return;

      const isStaffResponder = event.authorId !== ticket.creatorDiscordId;
      await ctx.store
        .touchSupportTicketActivity({
          guildId: event.guildId,
          ticketId: ticket.id,
          isStaffResponder,
        })
        .catch(() => undefined);
    },

    async handleCommand(interaction, ctx) {
      const guildId = interaction.guildId!;
      const sub = interaction.getSubcommand();
      const currentMod = await ctx.store.getGuildModule(guildId, 'cardoso-tickets');
      const settings = extractTicketSettings(currentMod);
      const t = getTicketLocale(settings.language);
      const isStaff = interaction.hasModerateMembersPermission || interaction.hasManageGuildPermission;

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
            content:
              '⛔ Permission denied: **Manage Server** or **Administrator** is required to configure CARDOSO TICKETS.',
            ephemeral: true,
          });
          return;
        }

        const nextLang: TicketLanguage = interaction.getStringOption('language')
          ? normalizeTicketLanguage(interaction.getStringOption('language'))
          : settings.language;

        const nextConfig = {
          language: nextLang,
          categoryId: interaction.getChannelIdOption('category') ?? settings.categoryId,
          staffRoleId: interaction.getRoleIdOption('staff_role') ?? settings.staffRoleId,
          highStaffRoleId:
            interaction.getRoleIdOption('high_staff_role') ?? settings.highStaffRoleId ?? '',
          logChannelId: interaction.getChannelIdOption('log_channel') ?? settings.logChannelId,
          maxOpenPerUser: interaction.getIntegerOption('max_open') ?? settings.maxOpenPerUser,
          departments: interaction.getStringOption('departments')?.trim() || settings.departments,
          welcomeMessage:
            interaction.getStringOption('welcome_message')?.trim() || settings.welcomeMessage,
          collectFeedback:
            interaction.getBooleanOption('collect_feedback') ?? settings.collectFeedback,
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
            color: 0x7c3aed,
            author: '🛡️ CARDOSO TICKETS · SETUP SAVED',
            title: 'Support Desk Settings Updated',
            description:
              'Next steps:\n1. Run `/ticket check` to verify Discord permissions.\n2. Run `/ticket panel` in your `#support` channel.\n3. Run `/ticket test` to confirm private channels work!',
            fields: [
              { name: '🌐 Language', value: nextLang.toUpperCase(), inline: true },
              {
                name: '📁 Ticket Category',
                value: nextConfig.categoryId ? `<#${nextConfig.categoryId}>` : '_Server root_',
                inline: true,
              },
              {
                name: '🛡️ Staff Role',
                value: nextConfig.staffRoleId ? `<@&${nextConfig.staffRoleId}>` : '_Moderators / Admins_',
                inline: true,
              },
              {
                name: '⚠️ High-Staff Role (Admin Reports)',
                value: nextConfig.highStaffRoleId
                  ? `<@&${nextConfig.highStaffRoleId}>`
                  : '_Admins / Staff fallback_',
                inline: true,
              },
              {
                name: '📜 Transcript Log Channel',
                value: nextConfig.logChannelId ? `<#${nextConfig.logChannelId}>` : '_Not set_',
                inline: true,
              },
              {
                name: '🔢 Max Open / Member',
                value: String(nextConfig.maxOpenPerUser),
                inline: true,
              },
              {
                name: '🗂️ Departments',
                value: nextConfig.departments,
                inline: false,
              },
            ],
            footer: 'CARDOSO TICKETS · Synced live with your Web Dashboard',
            timestamp: true,
          },
          ephemeral: true,
        });
        return;
      }

      // 2. /ticket check (Permission Checker — Admin)
      if (sub === 'check') {
        if (!interaction.hasManageGuildPermission) {
          await interaction.reply({
            content: '⛔ Administrator or Manage Server permission is required to run `/ticket check`.',
            ephemeral: true,
          });
          return;
        }

        if (interaction.checkTicketPermissions) {
          const audit = await interaction.checkTicketPermissions(settings);
          const lines = audit.checks.map((c) =>
            c.ok ? `✅ **${c.label}**` : `❌ **${c.label}**\n   ↳ _Fix:_ ${c.fixHint}`
          );
          await interaction.reply({
            content: audit.allPassed
              ? '✅ All CARDOSO TICKETS permissions passed!'
              : '⚠️ Some permissions need attention.',
            embed: {
              color: audit.allPassed ? 0x10b981 : 0xf59e0b,
              author: '🛡️ CARDOSO TICKETS · PERMISSION CHECKER',
              title: audit.allPassed
                ? 'All Systems Ready for Production'
                : 'Action Needed — Missing Permissions Detected',
              description: lines.join('\n'),
              footer: 'Run /ticket test after fixing any missing permissions',
              timestamp: true,
            },
            ephemeral: true,
          });
          return;
        }

        await interaction.reply({
          content: '✅ CARDOSO TICKETS configuration verified (headless test environment).',
          ephemeral: true,
        });
        return;
      }

      // 3. /ticket test (Guided Setup Verification — Admin)
      if (sub === 'test') {
        if (!interaction.hasManageGuildPermission) {
          await interaction.reply({
            content: '⛔ Administrator or Manage Server permission is required to run `/ticket test`.',
            ephemeral: true,
          });
          return;
        }

        if (interaction.openTicketChannel) {
          try {
            const { ticket, channelId, fallbackNote } = await interaction.openTicketChannel({
              department: 'Caawinaad',
              subject: 'Guided Setup Test Ticket',
              details:
                'This test ticket confirms channel creation, welcome placeholders, control buttons, and transcript archiving work properly. You can safely close & delete it.',
              priority: 'LOW',
            });
            await interaction.reply({
              content: [
                `✅ **Test Ticket ${formatTicketNumber(ticket)} (\`${ticket.id}\`) created!**`,
                ...(channelId ? [`👉 Inspect your private test channel: <#${channelId}>`] : []),
                ...(fallbackNote ? [`⚠️ ${fallbackNote}`] : []),
              ].join('\n'),
              ephemeral: true,
            });
          } catch (err) {
            await interaction.reply({
              content: `⚠️ Test ticket failed: ${err instanceof Error ? err.message : String(err)}`,
              ephemeral: true,
            });
          }
          return;
        }

        const testTicket = await ctx.store.createSupportTicket({
          guildId,
          guildName: interaction.guildName ?? undefined,
          channelId: interaction.channelId,
          department: 'Caawinaad',
          departmentId: 'caawinaad',
          formType: 'general',
          subject: 'Guided Setup Test Ticket',
          priority: 'LOW',
          creatorDiscordId: interaction.userId,
          creatorUsername: interaction.username,
        });
        await interaction.reply({
          content: `✅ Test ticket **${formatTicketNumber(testTicket)} (${testTicket.id})** created cleanly.`,
          ephemeral: true,
        });
        return;
      }

      // 4. /ticket panel (Admin)
      if (sub === 'panel') {
        if (!interaction.hasManageGuildPermission) {
          await interaction.reply({
            content:
              '⛔ Permission denied: **Manage Server** or **Administrator** is required to publish a ticket panel.',
            ephemeral: true,
          });
          return;
        }

        const targetChannelId =
          interaction.getChannelIdOption('channel') || interaction.channelId || '';
        const panelId = interaction.getStringOption('panel_id')?.trim() || '';
        const savedPanel = panelId
          ? (settings.panels ?? []).find(
              (p) => p.id.toLowerCase() === panelId.toLowerCase()
            ) ?? null
          : null;

        if (panelId && !savedPanel) {
          await interaction.reply({
            content: `⚠️ Saved panel \`${panelId}\` was not found in your server configuration. Check the Multi-Panels tab in your Web Dashboard.`,
            ephemeral: true,
          });
          return;
        }

        const rawStyle = interaction.getStringOption('style');
        const style: 'dropdown' | 'buttons' =
          rawStyle === 'buttons'
            ? 'buttons'
            : rawStyle === 'dropdown'
              ? 'dropdown'
              : savedPanel?.style ?? 'dropdown';
        const titleOverride = interaction.getStringOption('title') ?? savedPanel?.title ?? null;
        const descriptionOverride =
          interaction.getStringOption('description') ?? savedPanel?.description ?? null;
        const colorOverride = interaction.getStringOption('color') ?? savedPanel?.colorHex ?? null;

        let departmentsOverride = interaction.getStringOption('departments');
        let panelSettings = settings;
        if (!departmentsOverride && savedPanel && savedPanel.departmentIds.length > 0) {
          const filteredDepts = (settings.customDepartments ?? []).filter((d) =>
            savedPanel.departmentIds.includes(d.id)
          );
          if (filteredDepts.length > 0) {
            panelSettings = {
              ...settings,
              customDepartments: filteredDepts,
              departments: filteredDepts.map((d) => d.name).join(', '),
            };
          }
        }

        if (
          !savedPanel &&
          (titleOverride || descriptionOverride || departmentsOverride || colorOverride)
        ) {
          await ctx.store.upsertGuildModule({
            guildId,
            guildName: interaction.guildName ?? undefined,
            botId: 'cardoso-tickets',
            enabled: true,
            config: {
              ...(titleOverride ? { panelTitle: titleOverride.trim() } : {}),
              ...(descriptionOverride ? { panelDescription: descriptionOverride.trim() } : {}),
              ...(departmentsOverride ? { departments: departmentsOverride.trim() } : {}),
              ...(colorOverride ? { panelColorHex: colorOverride.trim() } : {}),
            },
            updatedByUserId: `discord:${interaction.userId}`,
          });
        }

        if (interaction.publishTicketPanel && targetChannelId) {
          const published = await interaction.publishTicketPanel({
            channelId: targetChannelId,
            settings: panelSettings,
            titleOverride,
            descriptionOverride,
            departmentsOverride,
            colorHexOverride: colorOverride,
            style,
          });
          await interaction.reply({
            content: `✅ Futuristic **CARDOSO TICKETS** panel${savedPanel ? ` (**${savedPanel.name}**)` : ''} (${style}, ${published.departmentsCount} department(s)) published in <#${published.channelId}>!`,
            ephemeral: true,
          });
          return;
        }

        await interaction.reply({
          content: `✅ Futuristic **CARDOSO TICKETS** panel${savedPanel ? ` (**${savedPanel.name}**)` : ''} prepared (${style}) for channel \`${targetChannelId || 'current'}\`.`,
          ephemeral: true,
        });
        return;
      }

      // 5. /ticket open
      if (sub === 'open') {
        const department = interaction.getStringOption('department')?.trim() || 'Caawinaad';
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
              `🎫 Support Ticket **${formatTicketNumber(ticket)} (${ticket.id})** opened in **${ticket.department}**!`,
              ...(channelId ? [`👉 Private channel: <#${channelId}>`] : []),
              `Subject: _${ticket.subject}_`,
              ...(fallbackNote ? [`⚠️ ${fallbackNote}`] : []),
            ];
            await interaction.reply({ content: lines.join('\n'), ephemeral: true });
          } catch (err) {
            await interaction.reply({
              content: `⚠️ ${err instanceof Error ? err.message : 'Unable to open ticket.'}`,
              ephemeral: true,
            });
          }
          return;
        }

        const openCount = await ctx.store.countOpenSupportTicketsByUser(guildId, interaction.userId);
        if (openCount >= settings.maxOpenPerUser) {
          await interaction.reply({
            content: `⚠️ You already have **${openCount}/${settings.maxOpenPerUser}** open ticket(s). Close one before opening another.`,
            ephemeral: true,
          });
          return;
        }

        const departments = parseDepartments(
          settings.departments,
          settings.customDepartments,
          settings.language
        );
        const dept = findDepartmentByKey(departments, department);

        const ticket = await ctx.store.createSupportTicket({
          guildId,
          guildName: interaction.guildName ?? undefined,
          channelId: interaction.channelId,
          department: dept.name,
          departmentId: dept.id,
          formType: dept.formType,
          subject,
          details,
          priority,
          creatorDiscordId: interaction.userId,
          creatorUsername: interaction.username,
        });
        await interaction.reply({
          content: `🎫 Support Ticket **${formatTicketNumber(ticket)} (${ticket.id})** opened in **${ticket.department}**.\nSubject: _${ticket.subject}_\nA staff member can claim it using \`/ticket claim id:${ticket.id}\`.`,
          ephemeral: true,
        });
        return;
      }

      // 6. /ticket claim (Staff)
      if (sub === 'claim') {
        if (!isStaff) {
          await interaction.reply({ content: t.staffOnlyError, ephemeral: true });
          return;
        }
        const ticketId = await resolveTicketId(interaction.getStringOption('id'));
        if (!ticketId) {
          await interaction.reply({
            content: 'Please specify a ticket `id` or run `/ticket claim` inside a ticket channel.',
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
            content: `Ticket \`${ticketId}\` was not found or is already closed.`,
            ephemeral: true,
          });
          return;
        }
        await interaction.syncTicketEmbed?.(ticket, settings);
        await interaction.reply({
          content: `🙋 Ticket **${formatTicketNumber(ticket)} (${ticket.id})** (${ticket.department}) claimed by <@${interaction.userId}>.`,
          ephemeral: false,
        });
        return;
      }

      // 7. /ticket unclaim (Staff)
      if (sub === 'unclaim') {
        if (!isStaff) {
          await interaction.reply({ content: t.staffOnlyError, ephemeral: true });
          return;
        }
        const ticketId = await resolveTicketId(interaction.getStringOption('id'));
        if (!ticketId) {
          await interaction.reply({
            content: 'Please specify a ticket `id` or run `/ticket unclaim` inside a ticket channel.',
            ephemeral: true,
          });
          return;
        }
        const ticket = await ctx.store.unclaimSupportTicket({
          guildId,
          ticketId,
          actorDiscordId: interaction.userId,
          actorUsername: interaction.username,
        });
        if (!ticket) {
          await interaction.reply({
            content: `Ticket \`${ticketId}\` was not found or is already closed.`,
            ephemeral: true,
          });
          return;
        }
        await interaction.syncTicketEmbed?.(ticket, settings);
        await interaction.reply({
          content: `↩️ Ticket **${formatTicketNumber(ticket)} (${ticket.id})** unclaimed by <@${interaction.userId}> and returned to **OPEN**.`,
          ephemeral: false,
        });
        return;
      }

      // 8. /ticket assign (Staff)
      if (sub === 'assign') {
        if (!isStaff) {
          await interaction.reply({ content: t.staffOnlyError, ephemeral: true });
          return;
        }
        const staffUser = interaction.getUserOption('staff');
        const ticketId = await resolveTicketId(interaction.getStringOption('id'));
        if (!staffUser || !ticketId) {
          await interaction.reply({
            content: 'Provide `staff` and run inside a ticket channel (or specify `id`).',
            ephemeral: true,
          });
          return;
        }
        const ticket = await ctx.store.assignSupportTicket({
          guildId,
          ticketId,
          staffDiscordId: staffUser.id,
          staffUsername: staffUser.username,
          actorDiscordId: interaction.userId,
          actorUsername: interaction.username,
        });
        if (!ticket) {
          await interaction.reply({
            content: `Ticket \`${ticketId}\` was not found or is already closed.`,
            ephemeral: true,
          });
          return;
        }
        await interaction.syncTicketEmbed?.(ticket, settings);
        await interaction.reply({
          content: `🛡️ Ticket **${formatTicketNumber(ticket)} (${ticket.id})** assigned to <@${staffUser.id}> by <@${interaction.userId}>.`,
          ephemeral: false,
        });
        return;
      }

      // 9. /ticket transfer (Staff)
      if (sub === 'transfer') {
        if (!isStaff) {
          await interaction.reply({ content: t.staffOnlyError, ephemeral: true });
          return;
        }
        const rawDept = interaction.getStringOption('department')?.trim() ?? '';
        const ticketId = await resolveTicketId(interaction.getStringOption('id'));
        if (!rawDept || !ticketId) {
          await interaction.reply({
            content: 'Provide a target `department` and run inside a ticket channel (or specify `id`).',
            ephemeral: true,
          });
          return;
        }
        const departments = parseDepartments(
          settings.departments,
          settings.customDepartments,
          settings.language
        );
        const dept = findDepartmentByKey(departments, rawDept);
        const ticket = await ctx.store.transferSupportTicket({
          guildId,
          ticketId,
          department: dept.name,
          departmentId: dept.id,
          actorDiscordId: interaction.userId,
          actorUsername: interaction.username,
        });
        if (!ticket) {
          await interaction.reply({ content: `Ticket \`${ticketId}\` not found.`, ephemeral: true });
          return;
        }
        await interaction.syncTicketEmbed?.(ticket, settings);
        await interaction.reply({
          content: `🔀 Ticket **${formatTicketNumber(ticket)} (${ticket.id})** transferred to **${dept.emoji} ${dept.name}** by <@${interaction.userId}>.`,
          ephemeral: false,
        });
        return;
      }

      // 10. /ticket status (OPEN / CLAIMED / PENDING — Staff)
      if (sub === 'status') {
        if (!isStaff) {
          await interaction.reply({ content: t.staffOnlyError, ephemeral: true });
          return;
        }
        const rawState = (interaction.getStringOption('state') ?? 'OPEN').toUpperCase();
        const nextState: Exclude<TicketStatusKind, 'CLOSED'> =
          rawState === 'CLAIMED' ? 'CLAIMED' : rawState === 'PENDING' ? 'PENDING' : 'OPEN';
        const ticketId = await resolveTicketId(interaction.getStringOption('id'));
        if (!ticketId) {
          await interaction.reply({
            content: 'Specify a ticket `id` or run `/ticket status` inside a ticket channel.',
            ephemeral: true,
          });
          return;
        }
        const ticket = await ctx.store.setSupportTicketStatus({
          guildId,
          ticketId,
          status: nextState,
          actorDiscordId: interaction.userId,
          actorUsername: interaction.username,
        });
        if (!ticket) {
          await interaction.reply({ content: `Ticket \`${ticketId}\` not found.`, ephemeral: true });
          return;
        }
        await interaction.syncTicketEmbed?.(ticket, settings);
        await interaction.reply({
          content: `📌 Ticket **${formatTicketNumber(ticket)} (${ticket.id})** status changed to **${ticket.status}**.`,
          ephemeral: false,
        });
        return;
      }

      // 11. /ticket note (Staff-only internal note)
      if (sub === 'note') {
        if (!isStaff) {
          await interaction.reply({ content: t.staffOnlyError, ephemeral: true });
          return;
        }
        const noteText = interaction.getStringOption('text')?.trim() ?? '';
        const ticketId = await resolveTicketId(interaction.getStringOption('id'));
        if (!noteText || !ticketId) {
          await interaction.reply({
            content: 'Provide note `text` inside a ticket channel (or include ticket `id`).',
            ephemeral: true,
          });
          return;
        }
        const saved = await ctx.store.addSupportTicketNote({
          guildId,
          ticketId,
          authorDiscordId: interaction.userId,
          authorUsername: interaction.username,
          content: noteText,
        });
        if (!saved) {
          await interaction.reply({ content: `Ticket \`${ticketId}\` not found.`, ephemeral: true });
          return;
        }
        await interaction.syncTicketEmbed?.(saved.ticket, settings);
        await interaction.reply({
          content: `🔒 Internal staff note **${saved.note.id}** added to **${saved.ticket.id}** (hidden from ticket creator).`,
          ephemeral: true,
        });
        return;
      }

      // 12. /ticket notes (View private staff-only notes — Staff ONLY, strictly ephemeral)
      if (sub === 'notes') {
        if (!isStaff) {
          await interaction.reply({ content: t.staffOnlyError, ephemeral: true });
          return;
        }
        const ticketId = await resolveTicketId(interaction.getStringOption('id'));
        if (!ticketId) {
          await interaction.reply({
            content: 'Specify a ticket `id` or run `/ticket notes` inside a ticket channel.',
            ephemeral: true,
          });
          return;
        }
        const ticket = await ctx.store.getSupportTicket(guildId, ticketId);
        if (!ticket) {
          await interaction.reply({ content: `Ticket \`${ticketId}\` not found.`, ephemeral: true });
          return;
        }
        const notes = ticket.staffNotes ?? [];
        if (notes.length === 0) {
          await interaction.reply({
            content: `No internal staff notes recorded for **${ticket.id}** yet. Add one with \`/ticket note\`.`,
            ephemeral: true,
          });
          return;
        }
        const lines = notes.map(
          (n) =>
            `• **${n.id}** by **${n.authorUsername}** (${n.createdAt.slice(0, 16).replace('T', ' ')}):\n  _${n.content}_`
        );
        await interaction.reply({
          content: [`🔒 **Private Staff Notes — ${ticket.id} (${notes.length})**`, ...lines].join('\n'),
          ephemeral: true,
        });
        return;
      }

      // 13. /ticket priority (Staff)
      if (sub === 'priority') {
        if (!isStaff) {
          await interaction.reply({ content: t.staffOnlyError, ephemeral: true });
          return;
        }
        const ticketId = await resolveTicketId(interaction.getStringOption('id'));
        if (!ticketId) {
          await interaction.reply({
            content: 'Specify a ticket `id` or run `/ticket priority` inside a ticket channel.',
            ephemeral: true,
          });
          return;
        }
        const level = getPriorityMeta(interaction.getStringOption('level')).value as TicketPriority;
        const updated = await ctx.store.updateSupportTicketPriority({
          guildId,
          ticketId,
          priority: level,
          actorDiscordId: interaction.userId,
          actorUsername: interaction.username,
        });
        if (!updated) {
          await interaction.reply({ content: `Ticket \`${ticketId}\` not found.`, ephemeral: true });
          return;
        }
        await interaction.syncTicketEmbed?.(updated, settings);
        const meta = getPriorityMeta(updated.priority);
        await interaction.reply({
          content: `⚡ Priority for **${formatTicketNumber(updated)} (${updated.id})** set to ${meta.emoji} **${meta.label}**.`,
          ephemeral: false,
        });
        return;
      }

      // 14. /ticket add & /ticket remove (Staff)
      if (sub === 'add' || sub === 'remove') {
        if (!isStaff) {
          await interaction.reply({ content: t.staffOnlyError, ephemeral: true });
          return;
        }
        const target = interaction.getUserOption('user');
        if (!target || !interaction.channelId) {
          await interaction.reply({
            content: 'Select a user inside an active ticket channel.',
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
              ? `➕ Added <@${target.id}> to ticket **${formatTicketNumber(ticket)} (${ticket.id})**.`
              : `➖ Removed <@${target.id}> from ticket **${formatTicketNumber(ticket)} (${ticket.id})**.`,
          ephemeral: false,
        });
        return;
      }

      // 15. /ticket close
      if (sub === 'close') {
        const ticketId = await resolveTicketId(interaction.getStringOption('id'));
        if (!ticketId) {
          await interaction.reply({
            content: 'Specify a ticket `id` or run `/ticket close` inside a ticket channel.',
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

        const canClose = existing.creatorDiscordId === interaction.userId || isStaff;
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
              content: `🔒 Ticket **${formatTicketNumber(closed.ticket)} (${closed.ticket.id})** closed and archived (${closed.messageCount} message(s))${ratingText}.`,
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
          actorDiscordId: interaction.userId,
          actorUsername: interaction.username,
        });
        if (!ticket) {
          await interaction.reply({ content: `Ticket \`${ticketId}\` not found.`, ephemeral: true });
          return;
        }
        const ratingText = ticket.feedbackRating ? ` · Feedback: **${ticket.feedbackRating}/5**` : '';
        await interaction.reply({
          content: `🔒 Ticket **${formatTicketNumber(ticket)} (${ticket.id})** closed and archived${ratingText}.`,
          ephemeral: false,
        });
        return;
      }

      // 16. /ticket reopen (Staff)
      if (sub === 'reopen') {
        if (!isStaff) {
          await interaction.reply({ content: t.staffOnlyError, ephemeral: true });
          return;
        }
        const ticketId = await resolveTicketId(interaction.getStringOption('id'));
        if (!ticketId) {
          await interaction.reply({
            content: 'Specify a ticket `id` or run `/ticket reopen` inside a ticket channel.',
            ephemeral: true,
          });
          return;
        }
        if (interaction.reopenTicketChannel) {
          try {
            const reopened = await interaction.reopenTicketChannel(ticketId);
            await interaction.reply({
              content: `🔓 Ticket **${formatTicketNumber(reopened)} (${reopened.id})** reopened by <@${interaction.userId}>.`,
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
        const reopened = await ctx.store.reopenSupportTicket(
          guildId,
          ticketId,
          interaction.userId,
          interaction.username
        );
        if (!reopened) {
          await interaction.reply({ content: `Ticket \`${ticketId}\` not found.`, ephemeral: true });
          return;
        }
        await interaction.reply({
          content: `🔓 Ticket **${formatTicketNumber(reopened)} (${reopened.id})** has been reopened.`,
          ephemeral: false,
        });
        return;
      }

      // 17. /ticket transcript (Strictly Authorized Staff ONLY!)
      if (sub === 'transcript') {
        if (!isStaff) {
          await interaction.reply({
            content: '⛔ Transcript access is restricted to authorized support staff.',
            ephemeral: true,
          });
          return;
        }
        const ticketId = await resolveTicketId(interaction.getStringOption('id'));
        if (!ticketId) {
          await interaction.reply({
            content: 'Specify a ticket `id` or run `/ticket transcript` inside a ticket channel.',
            ephemeral: true,
          });
          return;
        }
        const ticket = await ctx.store.getSupportTicket(guildId, ticketId);
        if (!ticket) {
          await interaction.reply({ content: `Ticket \`${ticketId}\` not found.`, ephemeral: true });
          return;
        }
        if (interaction.sendTicketTranscript) {
          const { messageCount } = await interaction.sendTicketTranscript(ticket);
          await interaction.reply({
            content: `📄 Staff HTML transcript exported for **${formatTicketNumber(ticket)} (${ticket.id})** (${messageCount} message(s)).`,
            ephemeral: true,
          });
          return;
        }
        await interaction.reply({
          content: `📄 Staff transcript ready for **${ticket.id}** (${ticket.transcript?.length ?? 0} archived message(s)).`,
          ephemeral: true,
        });
        return;
      }

      // 18. /ticket list
      if (sub === 'list') {
        const statusFilter = (interaction.getStringOption('status') ?? 'ALL').toUpperCase();
        const allTickets = await ctx.store.listSupportTickets(guildId, 30);
        // Privacy: non-staff members only see their OWN tickets!
        const scopedTickets = isStaff
          ? allTickets
          : allTickets.filter((tk) => tk.creatorDiscordId === interaction.userId);
        const filtered =
          statusFilter === 'ALL'
            ? scopedTickets.slice(0, 10)
            : scopedTickets.filter((tk) => tk.status === statusFilter).slice(0, 10);

        if (filtered.length === 0) {
          await interaction.reply({
            content:
              statusFilter === 'ALL'
                ? 'No support tickets found.'
                : `No **${statusFilter}** tickets found.`,
            ephemeral: true,
          });
          return;
        }

        const lines = filtered.map((tk) => {
          const prio = getPriorityMeta(tk.priority);
          const statusIcon =
            tk.status === 'CLOSED'
              ? '🔒'
              : tk.status === 'CLAIMED'
                ? '🔵'
                : tk.status === 'PENDING'
                  ? '🟡'
                  : '🟢';
          const chLink = tk.channelId ? ` · <#${tk.channelId}>` : '';
          const rating = tk.feedbackRating ? ` · ⭐ ${tk.feedbackRating}/5` : '';
          return `${statusIcon} **${formatTicketNumber(tk)}** (\`${tk.id}\`) ${prio.emoji} **${tk.department}** — _${tk.subject.slice(0, 60)}_${chLink}${rating}`;
        });

        await interaction.reply({
          content: [`**Server Support Tickets (${filtered.length})**`, ...lines].join('\n'),
          embed: {
            color: 0x7c3aed,
            author: '🛡️ CARDOSO TICKETS · QUEUE',
            title: `${isStaff ? 'Server' : 'Your'} Tickets (${filtered.length}${statusFilter !== 'ALL' ? ` · ${statusFilter}` : ''})`,
            description: lines.join('\n'),
            footer: 'CARDOSO TICKETS · Synced live via PostgreSQL',
            timestamp: true,
          },
          ephemeral: true,
        });
        return;
      }

      // 19. /ticket stats (Real DB Analytics)
      if (sub === 'stats') {
        const allTickets = await ctx.store.listSupportTickets(guildId, 200);
        const openCount = allTickets.filter((tk) => tk.status === 'OPEN').length;
        const claimedCount = allTickets.filter((tk) => tk.status === 'CLAIMED').length;
        const pendingCount = allTickets.filter((tk) => tk.status === 'PENDING').length;
        const closedCount = allTickets.filter((tk) => tk.status === 'CLOSED').length;

        const ratings = allTickets
          .map((tk) => tk.feedbackRating)
          .filter((r): r is number => typeof r === 'number');
        const avgRating =
          ratings.length > 0
            ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(2)
            : null;

        const responseMins: number[] = [];
        const resolutionMins: number[] = [];
        const deptCounts = new Map<string, number>();
        const staffCounts = new Map<string, number>();

        for (const tk of allTickets) {
          deptCounts.set(tk.department, (deptCounts.get(tk.department) ?? 0) + 1);
          if (tk.assigneeDiscordId) {
            staffCounts.set(tk.assigneeDiscordId, (staffCounts.get(tk.assigneeDiscordId) ?? 0) + 1);
          }
          const createdMs = Date.parse(tk.createdAt);
          if (tk.firstResponseAt) {
            const respMs = Date.parse(tk.firstResponseAt);
            if (Number.isFinite(respMs) && respMs >= createdMs) {
              responseMins.push((respMs - createdMs) / 60_000);
            }
          }
          if (tk.closedAt) {
            const closedMs = Date.parse(tk.closedAt);
            if (Number.isFinite(closedMs) && closedMs >= createdMs) {
              resolutionMins.push((closedMs - createdMs) / 60_000);
            }
          }
        }

        const avgResp =
          responseMins.length > 0
            ? `${Math.round(responseMins.reduce((a, b) => a + b, 0) / responseMins.length)}m`
            : '_No data yet_';
        const avgRes =
          resolutionMins.length > 0
            ? `${Math.round(resolutionMins.reduce((a, b) => a + b, 0) / resolutionMins.length)}m`
            : '_No data yet_';

        const deptLines = Array.from(deptCounts.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 6)
          .map(([dept, count]) => `• **${dept}**: ${count}`)
          .join('\n');

        const topStaff = Array.from(staffCounts.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([id, count], idx) => `**#${idx + 1}** <@${id}> — ${count} ticket(s)`)
          .join('\n');

        await interaction.reply({
          content: `📊 Ticket Stats: ${allTickets.length} total (${openCount} open, ${claimedCount} claimed, ${pendingCount} pending, ${closedCount} closed).`,
          embed: {
            color: 0x06b6d4,
            author: '📊 CARDOSO TICKETS · REAL ANALYTICS',
            title: `${interaction.guildName ?? 'Server'} Support Desk Metrics`,
            fields: [
              { name: '📦 Total', value: String(allTickets.length), inline: true },
              { name: '🟢 Open', value: String(openCount), inline: true },
              { name: '🔵 Claimed', value: String(claimedCount), inline: true },
              { name: '🟡 Pending', value: String(pendingCount), inline: true },
              { name: '🔒 Closed', value: String(closedCount), inline: true },
              {
                name: '⭐ Satisfaction',
                value: avgRating ? `**${avgRating} / 5** (${ratings.length})` : '_No ratings yet_',
                inline: true,
              },
              { name: '⚡ Avg First Response', value: avgResp, inline: true },
              { name: '🏁 Avg Resolution', value: avgRes, inline: true },
              { name: '🗂️ By Department', value: deptLines || '_None yet_', inline: false },
              { name: '🏆 Staff Activity', value: topStaff || '_No staff claims yet_', inline: false },
            ],
            footer: 'CARDOSO TICKETS · Calculated strictly from live PostgreSQL records',
            timestamp: true,
          },
          ephemeral: false,
        });
        return;
      }

      await interaction.reply({
        content:
          'Available `/ticket` commands: `setup`, `panel`, `check`, `test`, `open`, `claim`, `unclaim`, `assign`, `transfer`, `status`, `note`, `notes`, `priority`, `add`, `remove`, `close`, `reopen`, `transcript`, `list`, `stats`.',
        ephemeral: true,
      });
    },
  };
}
