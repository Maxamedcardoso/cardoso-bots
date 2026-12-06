import type { BotConfigStore, StructuredLogger } from '@cardoso/database';
import type {
  ServerBotModuleState,
  TicketPriority,
  TicketRecordSummary,
  TicketSettingsInput,
  TicketTranscriptMessage,
} from '@cardoso/shared';
import {
  AttachmentBuilder,
  ChannelType,
  MessageFlags,
  PermissionFlagsBits,
  type ButtonInteraction,
  type Guild,
  type GuildBasedChannel,
  type ModalSubmitInteraction,
  type StringSelectMenuInteraction,
  type TextBasedChannel,
  type TextChannel,
} from 'discord.js';
import {
  buildTicketCloseModal,
  buildTicketControlButtons,
  buildTicketControlEmbed,
  buildTicketLauncherComponents,
  buildTicketLauncherEmbed,
  buildTicketLogEmbed,
  buildTicketOpenModal,
  buildTicketRatingRow,
  buildTicketTranscriptHtml,
  formatStars,
  getNextPriority,
  getPriorityMeta,
  parseDepartments,
  TICKET_BTN_CLAIM_PREFIX,
  TICKET_BTN_CLOSE_PREFIX,
  TICKET_BTN_DELETE_PREFIX,
  TICKET_BTN_OPEN_PREFIX,
  TICKET_BTN_PRIORITY_PREFIX,
  TICKET_BTN_RATE_PREFIX,
  TICKET_BTN_REOPEN_PREFIX,
  TICKET_BTN_TRANSCRIPT_PREFIX,
  TICKET_MODAL_CLOSE_PREFIX,
  TICKET_MODAL_OPEN_PREFIX,
  TICKET_SELECT_DEPT_ID,
} from './ticketUi.js';

export function extractTicketSettings(mod: ServerBotModuleState | null): TicketSettingsInput {
  const cfg = mod?.config ?? {};
  const rawMax = Number(cfg.maxOpenPerUser ?? 2);
  const maxOpenPerUser = Number.isFinite(rawMax) ? Math.max(1, Math.min(5, Math.round(rawMax))) : 2;
  return {
    enabled: Boolean(mod?.enabled),
    departments:
      typeof cfg.departments === 'string' && cfg.departments.trim()
        ? cfg.departments.trim()
        : 'General, Technical, Reports, Billing',
    categoryId: typeof cfg.categoryId === 'string' ? cfg.categoryId.trim() : '',
    staffRoleId: typeof cfg.staffRoleId === 'string' ? cfg.staffRoleId.trim() : '',
    logChannelId: typeof cfg.logChannelId === 'string' ? cfg.logChannelId.trim() : '',
    maxOpenPerUser,
    panelTitle:
      typeof cfg.panelTitle === 'string' && cfg.panelTitle.trim()
        ? cfg.panelTitle.trim()
        : 'CARDOSO Support Desk',
    panelDescription:
      typeof cfg.panelDescription === 'string' && cfg.panelDescription.trim()
        ? cfg.panelDescription.trim()
        : 'Choose a department below to open a private support channel with our staff team.',
    welcomeMessage:
      typeof cfg.welcomeMessage === 'string' && cfg.welcomeMessage.trim()
        ? cfg.welcomeMessage.trim()
        : 'Welcome {user}! Thank you for opening a **{department}** ticket (`{ticketId}`). Staff will reply shortly.',
    collectFeedback: cfg.collectFeedback !== false,
  };
}

function isStaffMember(
  memberPermissions: { has(bit: bigint): boolean } | null | undefined,
  memberRoles: { cache: { has(id: string): boolean } } | null | undefined,
  staffRoleId: string
): boolean {
  if (
    memberPermissions?.has(PermissionFlagsBits.Administrator) ||
    memberPermissions?.has(PermissionFlagsBits.ManageGuild) ||
    memberPermissions?.has(PermissionFlagsBits.ModerateMembers)
  ) {
    return true;
  }
  if (staffRoleId && memberRoles?.cache?.has(staffRoleId)) {
    return true;
  }
  return false;
}

export async function publishTicketPanelToChannel(params: {
  guild: Guild;
  channelId: string;
  settings: TicketSettingsInput;
  titleOverride?: string | null;
  descriptionOverride?: string | null;
  departmentsOverride?: string | null;
  style?: 'dropdown' | 'buttons';
}): Promise<{ channelId: string; departmentsCount: number }> {
  const channel = await params.guild.channels.fetch(params.channelId).catch(() => null);
  if (!channel || !channel.isTextBased() || !('send' in channel)) {
    throw new Error('Target channel could not be found or does not accept messages.');
  }

  const departments = parseDepartments(params.departmentsOverride || params.settings.departments);
  const embed = buildTicketLauncherEmbed({
    guildName: params.guild.name,
    guildIconUrl: params.guild.iconURL({ size: 128 }),
    title: params.titleOverride?.trim() || params.settings.panelTitle,
    description: params.descriptionOverride?.trim() || params.settings.panelDescription,
    departments,
    maxOpenPerUser: params.settings.maxOpenPerUser,
  });
  const components = buildTicketLauncherComponents(departments, params.style ?? 'dropdown');

  await channel.send({
    embeds: [embed],
    components,
  });

  return {
    channelId: channel.id,
    departmentsCount: departments.length,
  };
}

export async function openDiscordTicketWithChannel(params: {
  guild: Guild;
  store: BotConfigStore;
  creatorId: string;
  creatorUsername: string;
  department: string;
  subject: string;
  details?: string | null;
  priority?: TicketPriority;
  fallbackParentChannel?: TextBasedChannel | null;
}): Promise<{ ticket: TicketRecordSummary; channelId: string | null; fallbackNote?: string }> {
  const mod = await params.store.getGuildModule(params.guild.id, 'cardoso-tickets');
  const settings = extractTicketSettings(mod);

  const openCount = await params.store.countOpenSupportTicketsByUser(
    params.guild.id,
    params.creatorId
  );
  if (openCount >= settings.maxOpenPerUser) {
    const existing = (await params.store.listSupportTickets(params.guild.id, 25)).find(
      (t) => t.creatorDiscordId === params.creatorId && t.status !== 'CLOSED'
    );
    const channelRef = existing?.channelId ? ` (<#${existing.channelId}>)` : '';
    throw new Error(
      `You already have **${openCount}/${settings.maxOpenPerUser}** open ticket(s)${channelRef}. Please close an existing ticket before opening another.`
    );
  }

  const safeDeptSlug =
    params.department
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 14) || 'ticket';
  const safeUserSlug =
    params.creatorUsername
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 14) || 'member';

  let createdChannel: TextChannel | null = null;
  let fallbackNote: string | undefined;

  const botMember = params.guild.members.me;
  const canManageChannels = Boolean(
    botMember?.permissions.has(PermissionFlagsBits.ManageChannels)
  );

  if (canManageChannels) {
    try {
      let validCategoryId: string | undefined;
      if (settings.categoryId) {
        const cat = await params.guild.channels.fetch(settings.categoryId).catch(() => null);
        if (cat && cat.type === ChannelType.GuildCategory) {
          validCategoryId = cat.id;
        }
      }

      const permissionOverwrites = [
        {
          id: params.guild.roles.everyone.id,
          deny: [PermissionFlagsBits.ViewChannel],
        },
        {
          id: params.creatorId,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.AttachFiles,
            PermissionFlagsBits.EmbedLinks,
          ],
        },
      ];

      if (botMember) {
        permissionOverwrites.push({
          id: botMember.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ManageChannels,
            PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.AttachFiles,
            PermissionFlagsBits.EmbedLinks,
          ],
        });
      }

      if (settings.staffRoleId) {
        const role = await params.guild.roles.fetch(settings.staffRoleId).catch(() => null);
        if (role) {
          permissionOverwrites.push({
            id: role.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory,
              PermissionFlagsBits.AttachFiles,
              PermissionFlagsBits.EmbedLinks,
            ],
          });
        }
      }

      const channelName = `🎫-${safeDeptSlug}-${safeUserSlug}`.slice(0, 90);
      createdChannel = await params.guild.channels.create({
        name: channelName,
        type: ChannelType.GuildText,
        ...(validCategoryId ? { parent: validCategoryId } : {}),
        topic: `CARDOSO TICKET | Dept: ${params.department} | Subject: ${params.subject}`.slice(
          0,
          900
        ),
        permissionOverwrites,
      });
    } catch {
      fallbackNote =
        'Private channel creation was skipped due to Discord channel permissions. Grant **Manage Channels** to CARDOSO BOTS for automatic private channels.';
    }
  } else {
    fallbackNote =
      'Ticket saved! Grant **Manage Channels** permission to CARDOSO BOTS so it can automatically open private ticket channels.';
  }

  const ticket = await params.store.createSupportTicket({
    guildId: params.guild.id,
    guildName: params.guild.name,
    channelId: createdChannel?.id ?? null,
    department: params.department,
    subject: params.subject,
    details: params.details ?? null,
    priority: params.priority ?? 'NORMAL',
    creatorDiscordId: params.creatorId,
    creatorUsername: params.creatorUsername,
  });

  if (createdChannel) {
    const staffMention = settings.staffRoleId ? ` · <@&${settings.staffRoleId}>` : '';
    const embed = buildTicketControlEmbed(ticket, settings.welcomeMessage);
    const controls = buildTicketControlButtons(ticket);

    await createdChannel
      .send({
        content: `🎫 <@${params.creatorId}>${staffMention}`,
        embeds: [embed],
        components: [controls],
      })
      .catch(() => undefined);
  } else if (params.fallbackParentChannel && 'send' in params.fallbackParentChannel) {
    // Keep silent in public channel; caller returns ephemeral ticket confirmation
  }

  return {
    ticket,
    channelId: createdChannel?.id ?? null,
    fallbackNote,
  };
}

export async function captureChannelMessages(
  channel: GuildBasedChannel | null,
  limit = 100
): Promise<TicketTranscriptMessage[]> {
  if (!channel || !channel.isTextBased() || !('messages' in channel)) {
    return [];
  }
  try {
    const fetched = await channel.messages.fetch({ limit: Math.max(1, Math.min(100, limit)) });
    return Array.from(fetched.values())
      .reverse()
      .map((msg) => ({
        authorId: msg.author.id,
        authorTag: msg.author.globalName
          ? `${msg.author.globalName} (@${msg.author.username})`
          : msg.author.username,
        isBot: msg.author.bot,
        content:
          msg.content?.trim() ||
          (msg.embeds.length > 0 ? `[Embed: ${msg.embeds[0]?.title ?? 'Card'}]` : '') ||
          (msg.attachments.size > 0
            ? `[Attachment: ${Array.from(msg.attachments.values())
                .map((a) => a.name)
                .join(', ')}]`
            : '(empty)'),
        createdAt: msg.createdAt.toISOString(),
      }));
  } catch {
    return [];
  }
}

export async function closeDiscordTicketFlow(params: {
  guild: Guild;
  store: BotConfigStore;
  ticketId: string;
  closedByDiscordId: string;
  reason?: string | null;
  rating?: number | null;
}): Promise<{
  ticket: TicketRecordSummary;
  transcriptAttachment: AttachmentBuilder;
  messageCount: number;
}> {
  const existing = await params.store.getSupportTicket(params.guild.id, params.ticketId);
  if (!existing) {
    throw new Error(`Ticket \`${params.ticketId}\` was not found in this server.`);
  }

  const mod = await params.store.getGuildModule(params.guild.id, 'cardoso-tickets');
  const settings = extractTicketSettings(mod);

  const ticketChannel = existing.channelId
    ? await params.guild.channels.fetch(existing.channelId).catch(() => null)
    : null;

  const messages = await captureChannelMessages(ticketChannel, 100);
  const closed = await params.store.closeSupportTicket({
    guildId: params.guild.id,
    ticketId: existing.id,
    reason: params.reason ?? null,
    rating: params.rating ?? null,
    transcript: messages,
  });
  if (!closed) {
    throw new Error(`Unable to close ticket \`${existing.id}\`.`);
  }

  const html = buildTicketTranscriptHtml(closed, params.guild.name, messages);
  const transcriptAttachment = new AttachmentBuilder(Buffer.from(html, 'utf8'), {
    name: `transcript-${closed.id.toLowerCase()}.html`,
  });

  // Lock creator's SendMessages permission on the ticket channel
  if (ticketChannel && ticketChannel.type === ChannelType.GuildText) {
    await ticketChannel.permissionOverwrites
      .edit(closed.creatorDiscordId, {
        ViewChannel: true,
        SendMessages: false,
      })
      .catch(() => undefined);

    const closedEmbed = buildTicketControlEmbed(closed, settings.welcomeMessage);
    const closedButtons = buildTicketControlButtons(closed);
    const components = settings.collectFeedback && !closed.feedbackRating
      ? [closedButtons, buildTicketRatingRow(closed.id)]
      : [closedButtons];

    await ticketChannel
      .send({
        content:
          settings.collectFeedback && !closed.feedbackRating
            ? `🔒 Ticket **${closed.id}** closed by <@${params.closedByDiscordId}>. <@${closed.creatorDiscordId}>, please rate our support (1–5 ⭐) below!`
            : `🔒 Ticket **${closed.id}** closed by <@${params.closedByDiscordId}>.`,
        embeds: [closedEmbed],
        components,
        files: [transcriptAttachment],
      })
      .catch(() => undefined);
  }

  // Post summary + transcript into configured log channel
  if (settings.logChannelId) {
    const logCh = await params.guild.channels.fetch(settings.logChannelId).catch(() => null);
    if (logCh && logCh.isTextBased() && 'send' in logCh) {
      const logAttachment = new AttachmentBuilder(Buffer.from(html, 'utf8'), {
        name: `transcript-${closed.id.toLowerCase()}.html`,
      });
      await logCh
        .send({
          embeds: [
            buildTicketLogEmbed({
              ticket: closed,
              guildName: params.guild.name,
              closedByDiscordId: params.closedByDiscordId,
              messageCount: messages.length,
            }),
          ],
          files: [logAttachment],
        })
        .catch(() => undefined);
    }
  }

  return {
    ticket: closed,
    transcriptAttachment,
    messageCount: messages.length,
  };
}

export async function reopenDiscordTicketFlow(params: {
  guild: Guild;
  store: BotConfigStore;
  ticketId: string;
  reopenedByDiscordId: string;
}): Promise<TicketRecordSummary> {
  const reopened = await params.store.reopenSupportTicket(params.guild.id, params.ticketId);
  if (!reopened) {
    throw new Error(`Ticket \`${params.ticketId}\` was not found in this server.`);
  }

  const mod = await params.store.getGuildModule(params.guild.id, 'cardoso-tickets');
  const settings = extractTicketSettings(mod);

  if (reopened.channelId) {
    const ch = await params.guild.channels.fetch(reopened.channelId).catch(() => null);
    if (ch && ch.type === ChannelType.GuildText) {
      await ch.permissionOverwrites
        .edit(reopened.creatorDiscordId, {
          ViewChannel: true,
          SendMessages: true,
          ReadMessageHistory: true,
        })
        .catch(() => undefined);

      await ch
        .send({
          content: `🔓 Ticket **${reopened.id}** was reopened by <@${params.reopenedByDiscordId}>.`,
          embeds: [buildTicketControlEmbed(reopened, settings.welcomeMessage)],
          components: [buildTicketControlButtons(reopened)],
        })
        .catch(() => undefined);
    }
  }

  return reopened;
}

export async function manageTicketChannelMember(params: {
  guild: Guild;
  channelId: string;
  targetUserId: string;
  mode: 'add' | 'remove';
}): Promise<void> {
  const ch = await params.guild.channels.fetch(params.channelId).catch(() => null);
  if (!ch || ch.type !== ChannelType.GuildText) {
    throw new Error('This command must be used inside an active private ticket channel.');
  }

  if (params.mode === 'add') {
    await ch.permissionOverwrites.edit(params.targetUserId, {
      ViewChannel: true,
      SendMessages: true,
      ReadMessageHistory: true,
      AttachFiles: true,
    });
  } else {
    await ch.permissionOverwrites.delete(params.targetUserId).catch(async () => {
      await ch.permissionOverwrites.edit(params.targetUserId, {
        ViewChannel: false,
        SendMessages: false,
      });
    });
  }
}

export async function handleTicketInteractiveEvent(
  interaction: ButtonInteraction | StringSelectMenuInteraction | ModalSubmitInteraction,
  store: BotConfigStore,
  logger: StructuredLogger
): Promise<boolean> {
  const customId = interaction.customId;
  if (!customId.startsWith('cardoso_ticket_')) {
    return false;
  }

  if (!interaction.guild) {
    await interaction
      .reply({ content: 'Ticket controls work only inside a Discord server.', flags: MessageFlags.Ephemeral })
      .catch(() => undefined);
    return true;
  }

  const guild = interaction.guild;
  const guildId = guild.id;

  const suspension = await store.getServerSuspension(guildId);
  if (suspension.suspended) {
    await interaction
      .reply({
        content: '⛔ CARDOSO BOTS is currently suspended for this server by platform administration.',
        flags: MessageFlags.Ephemeral,
      })
      .catch(() => undefined);
    return true;
  }

  const mod = await store.getGuildModule(guildId, 'cardoso-tickets');
  if (!mod?.enabled) {
    await interaction
      .reply({
        content:
          'CARDOSO TICKETS is currently disabled for this server. Ask an admin to enable it via `/cardoso toggle bot:cardoso-tickets enabled:true`.',
        flags: MessageFlags.Ephemeral,
      })
      .catch(() => undefined);
    return true;
  }

  const settings = extractTicketSettings(mod);

  try {
    // 1. Department Select Menu -> Show Modal Form
    if (interaction.isStringSelectMenu() && customId === TICKET_SELECT_DEPT_ID) {
      const selectedDept = interaction.values[0] || 'General';
      await interaction.showModal(buildTicketOpenModal(selectedDept));
      return true;
    }

    // 2. Department Quick-Open Button -> Show Modal Form
    if (interaction.isButton() && customId.startsWith(TICKET_BTN_OPEN_PREFIX)) {
      const dept = customId.slice(TICKET_BTN_OPEN_PREFIX.length) || 'General';
      await interaction.showModal(buildTicketOpenModal(dept));
      return true;
    }

    // 3. Open Ticket Modal Submit -> Create Private Ticket Channel + DB Record
    if (interaction.isModalSubmit() && customId.startsWith(TICKET_MODAL_OPEN_PREFIX)) {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const department = customId.slice(TICKET_MODAL_OPEN_PREFIX.length) || 'General';
      const subject = interaction.fields.getTextInputValue('subject').trim();
      const details = interaction.fields.getTextInputValue('details').trim() || null;
      const rawPriority = interaction.fields.getTextInputValue('priority').trim();
      const priority = getPriorityMeta(rawPriority).value;

      const { ticket, channelId, fallbackNote } = await openDiscordTicketWithChannel({
        guild,
        store,
        creatorId: interaction.user.id,
        creatorUsername: interaction.user.username,
        department,
        subject,
        details,
        priority,
        fallbackParentChannel: interaction.channel,
      });

      const lines = [
        `🎫 **Ticket \`${ticket.id}\` created in ${ticket.department}!**`,
        ...(channelId ? [`👉 Open your private ticket channel here: <#${channelId}>`] : []),
        ...(fallbackNote ? [`⚠️ ${fallbackNote}`] : []),
      ];

      await interaction.editReply({ content: lines.join('\n') });
      return true;
    }

    // 4. Claim Ticket Button (Staff only)
    if (interaction.isButton() && customId.startsWith(TICKET_BTN_CLAIM_PREFIX)) {
      const ticketId = customId.slice(TICKET_BTN_CLAIM_PREFIX.length);
      const member = await guild.members.fetch(interaction.user.id).catch(() => null);
      if (!isStaffMember(interaction.memberPermissions, member?.roles, settings.staffRoleId)) {
        await interaction.reply({
          content: '⛔ Only support staff or moderators can claim tickets.',
          flags: MessageFlags.Ephemeral,
        });
        return true;
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const claimed = await store.claimSupportTicket({
        guildId,
        ticketId,
        staffDiscordId: interaction.user.id,
        staffUsername: interaction.user.username,
      });
      if (!claimed) {
        await interaction.editReply({
          content: `Ticket \`${ticketId}\` was not found or is already closed.`,
        });
        return true;
      }

      await interaction.message
        .edit({
          embeds: [buildTicketControlEmbed(claimed, settings.welcomeMessage)],
          components: [buildTicketControlButtons(claimed)],
        })
        .catch(() => undefined);

      if (interaction.channel && 'send' in interaction.channel) {
        await interaction.channel
          .send(`🙋 Ticket **${claimed.id}** has been claimed by <@${interaction.user.id}>.`)
          .catch(() => undefined);
      }
      await interaction.editReply({ content: `✅ You claimed ticket **${claimed.id}**.` });
      return true;
    }

    // 5. Cycle Priority Button (Staff only)
    if (interaction.isButton() && customId.startsWith(TICKET_BTN_PRIORITY_PREFIX)) {
      const ticketId = customId.slice(TICKET_BTN_PRIORITY_PREFIX.length);
      const member = await guild.members.fetch(interaction.user.id).catch(() => null);
      if (!isStaffMember(interaction.memberPermissions, member?.roles, settings.staffRoleId)) {
        await interaction.reply({
          content: '⛔ Only support staff or moderators can change ticket priority.',
          flags: MessageFlags.Ephemeral,
        });
        return true;
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const existing = await store.getSupportTicket(guildId, ticketId);
      if (!existing) {
        await interaction.editReply({ content: `Ticket \`${ticketId}\` not found.` });
        return true;
      }

      const nextPrio = getNextPriority(existing.priority);
      const updated = await store.updateSupportTicketPriority({
        guildId,
        ticketId: existing.id,
        priority: nextPrio,
      });
      if (updated) {
        const meta = getPriorityMeta(updated.priority);
        await interaction.message
          .edit({
            embeds: [buildTicketControlEmbed(updated, settings.welcomeMessage)],
            components: [buildTicketControlButtons(updated)],
          })
          .catch(() => undefined);
        await interaction.editReply({
          content: `⚡ Updated **${updated.id}** priority to ${meta.emoji} **${meta.label}**.`,
        });
      }
      return true;
    }

    // 6. Export Live Transcript Button
    if (interaction.isButton() && customId.startsWith(TICKET_BTN_TRANSCRIPT_PREFIX)) {
      const ticketId = customId.slice(TICKET_BTN_TRANSCRIPT_PREFIX.length);
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const ticket = await store.getSupportTicket(guildId, ticketId);
      if (!ticket) {
        await interaction.editReply({ content: `Ticket \`${ticketId}\` not found.` });
        return true;
      }

      const targetChannel = ticket.channelId
        ? await guild.channels.fetch(ticket.channelId).catch(() => null)
        : null;
      const liveMessages = await captureChannelMessages(targetChannel, 100);
      const finalMessages =
        liveMessages.length > 0 ? liveMessages : ticket.transcript ?? [];
      const html = buildTicketTranscriptHtml(ticket, guild.name, finalMessages);
      const file = new AttachmentBuilder(Buffer.from(html, 'utf8'), {
        name: `transcript-${ticket.id.toLowerCase()}.html`,
      });

      await interaction.editReply({
        content: `📄 Transcript generated for **${ticket.id}** (${finalMessages.length} message(s)). Open the HTML file in any browser.`,
        files: [file],
      });
      return true;
    }

    // 7. Close Button -> Open Reason Modal
    if (interaction.isButton() && customId.startsWith(TICKET_BTN_CLOSE_PREFIX)) {
      const ticketId = customId.slice(TICKET_BTN_CLOSE_PREFIX.length);
      const existing = await store.getSupportTicket(guildId, ticketId);
      if (!existing) {
        await interaction.reply({
          content: `Ticket \`${ticketId}\` not found.`,
          flags: MessageFlags.Ephemeral,
        });
        return true;
      }
      const member = await guild.members.fetch(interaction.user.id).catch(() => null);
      const canClose =
        existing.creatorDiscordId === interaction.user.id ||
        isStaffMember(interaction.memberPermissions, member?.roles, settings.staffRoleId);
      if (!canClose) {
        await interaction.reply({
          content: '⛔ Only the ticket creator or staff can close this ticket.',
          flags: MessageFlags.Ephemeral,
        });
        return true;
      }
      await interaction.showModal(buildTicketCloseModal(existing.id));
      return true;
    }

    // 8. Close Ticket Modal Submit -> Archive Transcript + Lock + Rating Bar
    if (interaction.isModalSubmit() && customId.startsWith(TICKET_MODAL_CLOSE_PREFIX)) {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const ticketId = customId.slice(TICKET_MODAL_CLOSE_PREFIX.length);
      const reason = interaction.fields.getTextInputValue('reason').trim() || null;

      const result = await closeDiscordTicketFlow({
        guild,
        store,
        ticketId,
        closedByDiscordId: interaction.user.id,
        reason,
      });

      await interaction.editReply({
        content: `🔒 Ticket **${result.ticket.id}** closed & archived (${result.messageCount} message(s) saved).`,
      });
      return true;
    }

    // 9. Reopen Ticket Button (Staff only)
    if (interaction.isButton() && customId.startsWith(TICKET_BTN_REOPEN_PREFIX)) {
      const ticketId = customId.slice(TICKET_BTN_REOPEN_PREFIX.length);
      const member = await guild.members.fetch(interaction.user.id).catch(() => null);
      if (!isStaffMember(interaction.memberPermissions, member?.roles, settings.staffRoleId)) {
        await interaction.reply({
          content: '⛔ Only support staff or moderators can reopen tickets.',
          flags: MessageFlags.Ephemeral,
        });
        return true;
      }
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const reopened = await reopenDiscordTicketFlow({
        guild,
        store,
        ticketId,
        reopenedByDiscordId: interaction.user.id,
      });
      await interaction.editReply({
        content: `🔓 Ticket **${reopened.id}** has been reopened.`,
      });
      return true;
    }

    // 10. Delete Ticket Channel Button (Staff only)
    if (interaction.isButton() && customId.startsWith(TICKET_BTN_DELETE_PREFIX)) {
      const ticketId = customId.slice(TICKET_BTN_DELETE_PREFIX.length);
      const member = await guild.members.fetch(interaction.user.id).catch(() => null);
      if (!isStaffMember(interaction.memberPermissions, member?.roles, settings.staffRoleId)) {
        await interaction.reply({
          content: '⛔ Only support staff or moderators can delete ticket channels.',
          flags: MessageFlags.Ephemeral,
        });
        return true;
      }

      const ticket = await store.getSupportTicket(guildId, ticketId);
      await interaction.reply({
        content: `🗑️ Deleting channel for **${ticket?.id ?? ticketId}** in 4 seconds... (Transcript remains archived in database & logs.)`,
      });

      const targetChannelId = ticket?.channelId || interaction.channelId;
      setTimeout(() => {
        void (async () => {
          const ch = await guild.channels.fetch(targetChannelId).catch(() => null);
          if (ch && 'delete' in ch) {
            await ch.delete(`Closed ticket ${ticketId}`).catch(() => undefined);
          }
        })();
      }, 4000);
      return true;
    }

    // 11. 1-5 Star Rating Button
    if (interaction.isButton() && customId.startsWith(TICKET_BTN_RATE_PREFIX)) {
      const rest = customId.slice(TICKET_BTN_RATE_PREFIX.length);
      const [ticketId, rawStars] = rest.split(':');
      const stars = Number(rawStars);
      if (!ticketId || !Number.isFinite(stars) || stars < 1 || stars > 5) {
        return true;
      }

      const existing = await store.getSupportTicket(guildId, ticketId);
      if (!existing) {
        await interaction.reply({
          content: `Ticket \`${ticketId}\` not found.`,
          flags: MessageFlags.Ephemeral,
        });
        return true;
      }

      if (existing.creatorDiscordId !== interaction.user.id) {
        await interaction.reply({
          content: 'Only the member who opened this ticket can submit the satisfaction rating.',
          flags: MessageFlags.Ephemeral,
        });
        return true;
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const rated = await store.rateSupportTicket({
        guildId,
        ticketId: existing.id,
        rating: stars,
      });
      if (rated) {
        await interaction.message
          .edit({
            embeds: [buildTicketControlEmbed(rated, settings.welcomeMessage)],
            components: [buildTicketControlButtons(rated)],
          })
          .catch(() => undefined);
        await interaction.editReply({
          content: `Thank you! Your rating **${formatStars(stars)}** has been saved for ticket **${rated.id}**.`,
        });
      }
      return true;
    }
  } catch (err) {
    logger.error('Error in CARDOSO TICKETS interactive control', { customId, guildId, err });
    const msg = err instanceof Error ? err.message : 'Ticket action failed. Please try again.';
    if (interaction.deferred || interaction.replied) {
      await interaction.editReply({ content: `⚠️ ${msg}` }).catch(() => undefined);
    } else {
      await interaction.reply({ content: `⚠️ ${msg}`, flags: MessageFlags.Ephemeral }).catch(() => undefined);
    }
    return true;
  }

  return true;
}
