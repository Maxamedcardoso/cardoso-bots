import type { CentralAiEngine } from '@cardoso/ai';
import type { BotConfigStore, StructuredLogger } from '@cardoso/database';
import type {
  ServerBotModuleState,
  TicketDepartmentConfig,
  TicketFaqItem,
  TicketPanelConfig,
  TicketPriority,
  TicketRecordSummary,
  TicketSettingsInput,
  TicketTranscriptMessage,
} from '@cardoso/shared';
import {
  AttachmentBuilder,
  ChannelType,
  EmbedBuilder,
  MessageFlags,
  PermissionFlagsBits,
  type ButtonInteraction,
  type Client,
  type Guild,
  type GuildBasedChannel,
  type ModalSubmitInteraction,
  type StringSelectMenuInteraction,
  type TextBasedChannel,
  type TextChannel,
} from 'discord.js';
import { getDefaultDepartments, getTicketLocale, normalizeTicketLanguage } from './ticketI18n.js';
import {
  buildStaffNoteModal,
  buildTicketCloseModal,
  buildTicketControlEmbed,
  buildTicketControlRows,
  buildTicketLauncherComponents,
  buildTicketLauncherEmbed,
  buildTicketLogEmbed,
  buildTicketOpenModal,
  buildTicketTranscriptHtml,
  findDepartmentByKey,
  formatStars,
  formatTicketChannelName,
  formatTicketNumber,
  getNextPriority,
  getPriorityMeta,
  parseDepartments,
  TICKET_BTN_AI_ASSIST_PREFIX,
  TICKET_BTN_CLAIM_PREFIX,
  TICKET_BTN_CLOSE_PREFIX,
  TICKET_BTN_DELETE_PREFIX,
  TICKET_BTN_NOTE_PREFIX,
  TICKET_BTN_OPEN_PREFIX,
  TICKET_BTN_PENDING_PREFIX,
  TICKET_BTN_PRIORITY_PREFIX,
  TICKET_BTN_RATE_PREFIX,
  TICKET_BTN_REOPEN_PREFIX,
  TICKET_BTN_TRANSCRIPT_PREFIX,
  TICKET_BTN_UNCLAIM_PREFIX,
  TICKET_MODAL_CLOSE_PREFIX,
  TICKET_MODAL_NOTE_PREFIX,
  TICKET_MODAL_OPEN_PREFIX,
  TICKET_SELECT_DEPT_ID,
} from './ticketUi.js';

// In-memory mutex preventing concurrent duplicate ticket creation from double-clicks / mobile submits
const openingUserLocks = new Set<string>();

function safeParseJsonArray<T>(raw: unknown): T[] | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : undefined;
  } catch {
    return undefined;
  }
}

export function extractTicketSettings(mod: ServerBotModuleState | null): TicketSettingsInput {
  const cfg = mod?.config ?? {};
  const language = normalizeTicketLanguage(typeof cfg.language === 'string' ? cfg.language : 'en');
  const rawMax = Number(cfg.maxOpenPerUser ?? 2);
  const maxOpenPerUser = Number.isFinite(rawMax) ? Math.max(1, Math.min(5, Math.round(rawMax))) : 2;
  const rawReminder = Number(cfg.inactivityReminderHours ?? 0);
  const inactivityReminderHours = Number.isFinite(rawReminder)
    ? Math.max(0, Math.min(168, Math.round(rawReminder)))
    : 0;
  const rawAutoClose = Number(cfg.autoCloseHours ?? 0);
  const autoCloseHours = Number.isFinite(rawAutoClose)
    ? Math.max(0, Math.min(336, Math.round(rawAutoClose)))
    : 0;

  const customDepartments = safeParseJsonArray<TicketDepartmentConfig>(cfg.departmentsJson);
  const panels = safeParseJsonArray<TicketPanelConfig>(cfg.panelsJson);
  const faqs = safeParseJsonArray<TicketFaqItem>(cfg.faqsJson);
  const locale = getTicketLocale(language);

  return {
    enabled: Boolean(mod?.enabled),
    language,
    departments:
      typeof cfg.departments === 'string' && cfg.departments.trim()
        ? cfg.departments.trim()
        : 'Caawinaad, Report Player, Report Leader, Report Admin',
    customDepartments:
      customDepartments && customDepartments.length > 0
        ? customDepartments
        : getDefaultDepartments(language),
    panels: panels ?? [],
    faqs: faqs ?? [],
    categoryId: typeof cfg.categoryId === 'string' ? cfg.categoryId.trim() : '',
    staffRoleId: typeof cfg.staffRoleId === 'string' ? cfg.staffRoleId.trim() : '',
    highStaffRoleId: typeof cfg.highStaffRoleId === 'string' ? cfg.highStaffRoleId.trim() : '',
    logChannelId: typeof cfg.logChannelId === 'string' ? cfg.logChannelId.trim() : '',
    maxOpenPerUser,
    channelNamingPattern:
      typeof cfg.channelNamingPattern === 'string' && cfg.channelNamingPattern.trim()
        ? cfg.channelNamingPattern.trim()
        : '🎫-{dept}-{num}',
    panelTitle:
      typeof cfg.panelTitle === 'string' && cfg.panelTitle.trim()
        ? cfg.panelTitle.trim()
        : locale.panelDefaultTitle,
    panelDescription:
      typeof cfg.panelDescription === 'string' && cfg.panelDescription.trim()
        ? cfg.panelDescription.trim()
        : locale.panelDefaultDesc,
    panelColorHex:
      typeof cfg.panelColorHex === 'string' && cfg.panelColorHex.trim()
        ? cfg.panelColorHex.trim()
        : '#7c3aed',
    welcomeMessage:
      typeof cfg.welcomeMessage === 'string' && cfg.welcomeMessage.trim()
        ? cfg.welcomeMessage.trim()
        : 'Welcome {user}! Your **{department}** ticket (`{ticketId}`) is now open. Our staff team has been notified and will assist you shortly.',
    collectFeedback: cfg.collectFeedback !== false,
    inactivityReminderHours,
    autoCloseHours,
    aiAssistEnabled: cfg.aiAssistEnabled === true,
    aiAssistConsentAccepted: cfg.aiAssistConsentAccepted === true,
  };
}

export function isStaffMember(
  memberPermissions: { has(bit: bigint): boolean } | null | undefined,
  memberRoles: { cache: { has(id: string): boolean } } | null | undefined,
  settings: Pick<TicketSettingsInput, 'staffRoleId' | 'highStaffRoleId'>
): boolean {
  if (
    memberPermissions?.has(PermissionFlagsBits.Administrator) ||
    memberPermissions?.has(PermissionFlagsBits.ManageGuild) ||
    memberPermissions?.has(PermissionFlagsBits.ModerateMembers)
  ) {
    return true;
  }
  if (settings.highStaffRoleId && memberRoles?.cache?.has(settings.highStaffRoleId)) {
    return true;
  }
  if (settings.staffRoleId && memberRoles?.cache?.has(settings.staffRoleId)) {
    return true;
  }
  return false;
}

export function matchTicketFaq(text: string, faqs?: TicketFaqItem[]): TicketFaqItem | null {
  if (!Array.isArray(faqs) || faqs.length === 0) return null;
  const normalized = text.trim().toLowerCase();
  if (!normalized) return null;
  for (const faq of faqs) {
    const triggers = faq.trigger
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter((t) => t.length >= 2);
    if (triggers.some((t) => normalized.includes(t))) {
      return faq;
    }
  }
  return null;
}

export interface TicketPermissionAuditResult {
  allPassed: boolean;
  checks: Array<{ label: string; ok: boolean; fixHint: string }>;
}

export async function checkGuildTicketPermissions(
  guild: Guild,
  settings: TicketSettingsInput
): Promise<TicketPermissionAuditResult> {
  const botMember = guild.members.me ?? (await guild.members.fetchMe().catch(() => null));
  const perms = botMember?.permissions;
  const checks: Array<{ label: string; ok: boolean; fixHint: string }> = [
    {
      label: 'Manage Channels (Private Ticket Channels)',
      ok: Boolean(perms?.has(PermissionFlagsBits.ManageChannels)),
      fixHint: 'Server Settings -> Roles -> CARDOSO BOTS -> Enable "Manage Channels"',
    },
    {
      label: 'View Channels & Send Messages',
      ok: Boolean(
        perms?.has(PermissionFlagsBits.ViewChannel) && perms?.has(PermissionFlagsBits.SendMessages)
      ),
      fixHint: 'Enable "View Channels" and "Send Messages" on CARDOSO BOTS role',
    },
    {
      label: 'Embed Links & Attach Files (HTML Transcripts)',
      ok: Boolean(
        perms?.has(PermissionFlagsBits.EmbedLinks) && perms?.has(PermissionFlagsBits.AttachFiles)
      ),
      fixHint: 'Enable "Embed Links" and "Attach Files" on CARDOSO BOTS role',
    },
    {
      label: 'Read Message History (Transcript Capture)',
      ok: Boolean(perms?.has(PermissionFlagsBits.ReadMessageHistory)),
      fixHint: 'Enable "Read Message History" so transcripts archive real messages',
    },
  ];

  if (settings.categoryId) {
    const cat = await guild.channels.fetch(settings.categoryId).catch(() => null);
    checks.push({
      label: `Configured Category (${settings.categoryId})`,
      ok: Boolean(cat && cat.type === ChannelType.GuildCategory),
      fixHint: 'Run /ticket setup and pick a valid Discord Category channel',
    });
  }
  if (settings.staffRoleId) {
    const role = await guild.roles.fetch(settings.staffRoleId).catch(() => null);
    checks.push({
      label: `Staff Role (${settings.staffRoleId})`,
      ok: Boolean(role),
      fixHint: 'Run /ticket setup and select an active Support Staff role',
    });
  }
  if (settings.logChannelId) {
    const logCh = await guild.channels.fetch(settings.logChannelId).catch(() => null);
    checks.push({
      label: `Transcript Log Channel (${settings.logChannelId})`,
      ok: Boolean(logCh && logCh.isTextBased()),
      fixHint: 'Run /ticket setup and pick a valid text channel for closed ticket logs',
    });
  }

  return {
    allPassed: checks.every((c) => c.ok),
    checks,
  };
}

/**
 * Edits the ticket's primary control card live in Discord so Status, Assignee, Priority,
 * Notes Count, Timestamps, and Action Buttons are NEVER stale.
 */
export async function syncTicketControlMessage(
  guild: Guild,
  ticket: TicketRecordSummary,
  settings: TicketSettingsInput
): Promise<void> {
  if (!ticket.channelId || !ticket.controlMessageId) return;
  const ch = await guild.channels.fetch(ticket.channelId).catch(() => null);
  if (!ch || !ch.isTextBased() || !('messages' in ch)) return;
  const msg = await ch.messages.fetch(ticket.controlMessageId).catch(() => null);
  if (!msg) return;

  await msg
    .edit({
      embeds: [
        buildTicketControlEmbed(ticket, {
          welcomeMessageTemplate: settings.welcomeMessage,
          serverName: guild.name,
          language: settings.language,
          panelColorHex: settings.panelColorHex,
        }),
      ],
      components: buildTicketControlRows(ticket, settings),
    })
    .catch(() => undefined);
}

export async function publishTicketPanelToChannel(params: {
  guild: Guild;
  channelId: string;
  settings: TicketSettingsInput;
  titleOverride?: string | null;
  descriptionOverride?: string | null;
  departmentsOverride?: string | null;
  colorHexOverride?: string | null;
  style?: 'dropdown' | 'buttons';
}): Promise<{ channelId: string; messageId: string; departmentsCount: number }> {
  const channel = await params.guild.channels.fetch(params.channelId).catch(() => null);
  if (!channel || !channel.isTextBased() || !('send' in channel)) {
    throw new Error('Target channel could not be found or does not accept messages.');
  }

  const departments = params.departmentsOverride?.trim()
    ? parseDepartments(params.departmentsOverride, undefined, params.settings.language)
    : parseDepartments(
        params.settings.departments,
        params.settings.customDepartments,
        params.settings.language
      );

  const embed = buildTicketLauncherEmbed({
    guildName: params.guild.name,
    guildIconUrl: params.guild.iconURL({ size: 128 }),
    title: params.titleOverride?.trim() || params.settings.panelTitle,
    description: params.descriptionOverride?.trim() || params.settings.panelDescription,
    colorHex: params.colorHexOverride?.trim() || params.settings.panelColorHex,
    departments,
    maxOpenPerUser: params.settings.maxOpenPerUser,
    language: params.settings.language,
  });
  const components = buildTicketLauncherComponents(
    departments,
    params.style ?? 'dropdown',
    params.settings.language
  );

  const sent = await channel.send({
    embeds: [embed],
    components,
  });

  return {
    channelId: channel.id,
    messageId: sent.id,
    departmentsCount: departments.length,
  };
}

export async function openDiscordTicketWithChannel(params: {
  guild: Guild;
  store: BotConfigStore;
  logger?: StructuredLogger;
  creatorId: string;
  creatorUsername: string;
  departmentKey: string;
  subject: string;
  details?: string | null;
  reportedTarget?: string | null;
  reportReason?: string | null;
  evidenceUrl?: string | null;
  priority?: TicketPriority;
  fallbackParentChannel?: TextBasedChannel | null;
}): Promise<{ ticket: TicketRecordSummary; channelId: string | null; fallbackNote?: string }> {
  const lockKey = `${params.guild.id}:${params.creatorId}`;
  if (openingUserLocks.has(lockKey)) {
    throw new Error('Your ticket is already being created — please wait a second.');
  }
  openingUserLocks.add(lockKey);

  try {
    const mod = await params.store.getGuildModule(params.guild.id, 'cardoso-tickets');
    const settings = extractTicketSettings(mod);
    const departments = parseDepartments(
      settings.departments,
      settings.customDepartments,
      settings.language
    );
    const dept = findDepartmentByKey(departments, params.departmentKey);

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

    // Create DB record FIRST so real sequential ticketNumber & real ticket.id exist before channel creation
    let ticket = await params.store.createSupportTicket({
      guildId: params.guild.id,
      guildName: params.guild.name,
      channelId: null,
      department: dept.name,
      departmentId: dept.id,
      formType: dept.formType,
      subject: params.subject,
      details: params.details ?? null,
      reportedTarget: params.reportedTarget ?? null,
      reportReason: params.reportReason ?? null,
      evidenceUrl: params.evidenceUrl ?? null,
      priority: params.priority ?? 'NORMAL',
      creatorDiscordId: params.creatorId,
      creatorUsername: params.creatorUsername,
    });

    const safeUserSlug =
      params.creatorUsername
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 14) || 'member';

    let createdChannel: TextChannel | null = null;
    let fallbackNote: string | undefined;

    const botMember =
      params.guild.members.me ?? (await params.guild.members.fetchMe().catch(() => null));
    const canManageChannels = Boolean(
      botMember?.permissions.has(PermissionFlagsBits.ManageChannels)
    );

    if (canManageChannels) {
      try {
        const targetCategoryId = dept.categoryId?.trim() || settings.categoryId;
        let validCategoryId: string | undefined;
        if (targetCategoryId) {
          const cat = await params.guild.channels.fetch(targetCategoryId).catch(() => null);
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

        // Confidential reports (Report Admin / Report Leader) restrict visibility to High Staff if configured
        const effectiveStaffRoleId = dept.restrictedToHighStaff
          ? dept.staffRoleId?.trim() || settings.highStaffRoleId || settings.staffRoleId
          : dept.staffRoleId?.trim() || settings.staffRoleId;

        if (effectiveStaffRoleId) {
          const role = await params.guild.roles.fetch(effectiveStaffRoleId).catch(() => null);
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

        const channelName = formatTicketChannelName(settings.channelNamingPattern, {
          deptSlug: dept.slug,
          userSlug: safeUserSlug,
          ticketNumber: ticket.ticketNumber ?? 1,
          ticketId: ticket.id,
        });

        createdChannel = await params.guild.channels.create({
          name: channelName,
          type: ChannelType.GuildText,
          ...(validCategoryId ? { parent: validCategoryId } : {}),
          topic: `CARDOSO TICKET ${formatTicketNumber(ticket)} (${ticket.id}) | Dept: ${dept.name} | Creator: ${params.creatorUsername}`.slice(
            0,
            900
          ),
          permissionOverwrites,
        });
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        params.logger?.error('Failed to create private Discord ticket channel', {
          guildId: params.guild.id,
          ticketId: ticket.id,
          reason,
        });
        fallbackNote = `Private channel creation failed (${reason}). Run \`/ticket check\` to inspect missing permissions.`;
      }
    } else {
      fallbackNote =
        'Ticket saved in database, but CARDOSO BOTS is missing **Manage Channels** permission. Run `/ticket check` for fix instructions.';
    }

    if (createdChannel) {
      const effectivePingRole = dept.restrictedToHighStaff
        ? dept.staffRoleId?.trim() || settings.highStaffRoleId || settings.staffRoleId
        : dept.staffRoleId?.trim() || settings.staffRoleId;
      const staffMention = effectivePingRole ? ` · <@&${effectivePingRole}>` : '';
      const embed = buildTicketControlEmbed(ticket, {
        welcomeMessageTemplate: settings.welcomeMessage,
        serverName: params.guild.name,
        language: settings.language,
        panelColorHex: settings.panelColorHex,
      });
      const controlRows = buildTicketControlRows(ticket, settings);

      const posted = await createdChannel
        .send({
          content: `🎫 <@${params.creatorId}>${staffMention}`,
          embeds: [embed],
          components: controlRows,
        })
        .catch(() => null);

      if (posted) {
        const updated = await params.store.setSupportTicketControlMessage({
          guildId: params.guild.id,
          ticketId: ticket.id,
          channelId: createdChannel.id,
          controlMessageId: posted.id,
        });
        if (updated) ticket = updated;
      }

      // Smart Automation: instant FAQ suggestion for non-report general tickets
      if (dept.formType === 'general' && settings.faqs && settings.faqs.length > 0) {
        const matchedFaq = matchTicketFaq(
          `${params.subject} ${params.details ?? ''}`,
          settings.faqs
        );
        if (matchedFaq) {
          const faqEmbed = new EmbedBuilder()
            .setColor(0x06b6d4)
            .setTitle(`💡 Quick FAQ Answer — ${matchedFaq.question}`)
            .setDescription(matchedFaq.answer)
            .setFooter({ text: 'Automated FAQ · A staff member will still assist you if needed' });
          await createdChannel.send({ embeds: [faqEmbed] }).catch(() => undefined);
        }
      }
    }

    return {
      ticket,
      channelId: createdChannel?.id ?? null,
      fallbackNote,
    };
  } finally {
    openingUserLocks.delete(lockKey);
  }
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
      .map((msg) => {
        const attachmentUrls = Array.from(msg.attachments.values()).map((a) => a.url);
        const content =
          msg.content?.trim() ||
          (msg.embeds.length > 0 ? `[Embed: ${msg.embeds[0]?.title ?? 'Card'}]` : '') ||
          (attachmentUrls.length > 0 ? `[${attachmentUrls.length} attachment(s)]` : '(empty)');
        return {
          authorId: msg.author.id,
          authorTag: msg.author.globalName
            ? `${msg.author.globalName} (@${msg.author.username})`
            : msg.author.username,
          isBot: msg.author.bot,
          content,
          ...(attachmentUrls.length > 0 ? { attachments: attachmentUrls } : {}),
          createdAt: msg.createdAt.toISOString(),
        };
      });
  } catch {
    return [];
  }
}

export async function closeDiscordTicketFlow(params: {
  guild: Guild;
  store: BotConfigStore;
  ticketId: string;
  closedByDiscordId: string;
  closedByUsername?: string | null;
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
  const t = getTicketLocale(settings.language);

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
    actorDiscordId: params.closedByDiscordId,
    actorUsername: params.closedByUsername ?? null,
  });
  if (!closed) {
    throw new Error(`Unable to close ticket \`${existing.id}\`.`);
  }

  // Update the original control message in place so stale OPEN/Claim/Close buttons are replaced cleanly!
  await syncTicketControlMessage(params.guild, closed, settings);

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

    const closedEmbed = buildTicketControlEmbed(closed, {
      welcomeMessageTemplate: settings.welcomeMessage,
      serverName: params.guild.name,
      language: settings.language,
      panelColorHex: settings.panelColorHex,
    });
    const rows = buildTicketControlRows(closed, settings);

    await ticketChannel
      .send({
        content:
          settings.collectFeedback && !closed.feedbackRating
            ? `${t.closedNotice(closed.id, params.closedByDiscordId)}\n${t.ratePrompt(closed.creatorDiscordId)}`
            : t.closedNotice(closed.id, params.closedByDiscordId),
        embeds: [closedEmbed],
        components: rows,
      })
      .catch(() => undefined);
  }

  // Post summary + authorized staff HTML transcript into configured log channel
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
  reopenedByUsername?: string | null;
}): Promise<TicketRecordSummary> {
  const reopened = await params.store.reopenSupportTicket(
    params.guild.id,
    params.ticketId,
    params.reopenedByDiscordId,
    params.reopenedByUsername ?? null
  );
  if (!reopened) {
    throw new Error(`Ticket \`${params.ticketId}\` was not found in this server.`);
  }

  const mod = await params.store.getGuildModule(params.guild.id, 'cardoso-tickets');
  const settings = extractTicketSettings(mod);

  await syncTicketControlMessage(params.guild, reopened, settings);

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
          content: `🔓 Ticket **${formatTicketNumber(reopened)} (${reopened.id})** was reopened by <@${params.reopenedByDiscordId}>.`,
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

export async function runTicketInactivityAutomation(
  client: Client,
  store: BotConfigStore,
  logger: StructuredLogger
): Promise<void> {
  if (!client.isReady()) return;
  const activeTickets = await store.listActiveSupportTicketsAllGuilds().catch(() => []);
  if (activeTickets.length === 0) return;

  const settingsCache = new Map<string, TicketSettingsInput>();
  const nowMs = Date.now();

  for (const ticket of activeTickets) {
    let settings = settingsCache.get(ticket.guildId);
    if (!settings) {
      const mod = await store.getGuildModule(ticket.guildId, 'cardoso-tickets').catch(() => null);
      settings = extractTicketSettings(mod);
      settingsCache.set(ticket.guildId, settings);
    }
    if (!settings.enabled) continue;
    const reminderHrs = settings.inactivityReminderHours ?? 0;
    const autoCloseHrs = settings.autoCloseHours ?? 0;
    if (reminderHrs <= 0 && autoCloseHrs <= 0) continue;

    const lastActiveMs = Date.parse(ticket.lastActivityAt || ticket.updatedAt || ticket.createdAt);
    if (!Number.isFinite(lastActiveMs)) continue;
    const idleHours = (nowMs - lastActiveMs) / (1000 * 60 * 60);

    const guild = client.guilds.cache.get(ticket.guildId);
    if (!guild) continue;
    const t = getTicketLocale(settings.language);

    if (autoCloseHrs > 0 && idleHours >= autoCloseHrs) {
      await closeDiscordTicketFlow({
        guild,
        store,
        ticketId: ticket.id,
        closedByDiscordId: client.user?.id ?? 'system',
        closedByUsername: 'CARDOSO Automation',
        reason: t.autoClosedReason(autoCloseHrs),
      }).catch((err) => {
        logger.warn('Auto-close ticket failed', { ticketId: ticket.id, err });
      });
      continue;
    }

    if (reminderHrs > 0 && idleHours >= reminderHrs && !ticket.inactivityRemindedAt && ticket.channelId) {
      const ch = await guild.channels.fetch(ticket.channelId).catch(() => null);
      if (ch && ch.isTextBased() && 'send' in ch) {
        await ch.send(t.inactivityReminder(ticket.creatorDiscordId, reminderHrs)).catch(() => undefined);
        await store.markSupportTicketInactivityReminded(ticket.guildId, ticket.id).catch(() => undefined);
      }
    }
  }
}

export async function handleTicketInteractiveEvent(
  interaction: ButtonInteraction | StringSelectMenuInteraction | ModalSubmitInteraction,
  store: BotConfigStore,
  logger: StructuredLogger,
  aiEngine?: CentralAiEngine
): Promise<boolean> {
  const customId = interaction.customId;
  if (!customId.startsWith('cardoso_ticket_')) {
    return false;
  }

  if (!interaction.guild) {
    await interaction
      .reply({
        content: 'Ticket controls work only inside a Discord server.',
        flags: MessageFlags.Ephemeral,
      })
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
  const t = getTicketLocale(settings.language);
  const departments = parseDepartments(
    settings.departments,
    settings.customDepartments,
    settings.language
  );

  try {
    // 1. Department Select Menu -> Open Department-Specific Modal Form
    if (interaction.isStringSelectMenu() && customId === TICKET_SELECT_DEPT_ID) {
      const selectedKey = interaction.values[0] || 'caawinaad';
      const dept = findDepartmentByKey(departments, selectedKey);
      await interaction.showModal(buildTicketOpenModal(dept, settings.language));
      return true;
    }

    // 2. Department Quick-Open Button -> Open Department-Specific Modal Form
    if (interaction.isButton() && customId.startsWith(TICKET_BTN_OPEN_PREFIX)) {
      const deptKey = customId.slice(TICKET_BTN_OPEN_PREFIX.length) || 'caawinaad';
      const dept = findDepartmentByKey(departments, deptKey);
      await interaction.showModal(buildTicketOpenModal(dept, settings.language));
      return true;
    }

    // 3. Department-Specific Open Modal Submit -> Create Private Ticket Channel + DB Record
    if (interaction.isModalSubmit() && customId.startsWith(TICKET_MODAL_OPEN_PREFIX)) {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const deptKey = customId.slice(TICKET_MODAL_OPEN_PREFIX.length) || 'caawinaad';
      const dept = findDepartmentByKey(departments, deptKey);

      let subject = '';
      let details: string | null = null;
      let reportedTarget: string | null = null;
      let reportReason: string | null = null;
      let evidenceUrl: string | null = null;
      let priority: TicketPriority = 'NORMAL';

      if (
        dept.formType === 'report-player' ||
        dept.formType === 'report-leader' ||
        dept.formType === 'report-admin'
      ) {
        reportedTarget = interaction.fields.getTextInputValue('target').trim();
        reportReason = interaction.fields.getTextInputValue('reason').trim();
        details = interaction.fields.getTextInputValue('details').trim() || null;
        evidenceUrl = interaction.fields.getTextInputValue('evidence').trim() || null;
        subject = `${dept.name}: ${reportedTarget} — ${reportReason}`.slice(0, 180);
        priority = dept.formType === 'report-admin' ? 'URGENT' : 'HIGH';
      } else {
        subject = interaction.fields.getTextInputValue('subject').trim();
        details = interaction.fields.getTextInputValue('details').trim() || null;
        evidenceUrl = interaction.fields.getTextInputValue('evidence').trim() || null;
        const rawPriority = interaction.fields.getTextInputValue('priority').trim();
        priority = getPriorityMeta(rawPriority).value;
      }

      const { ticket, channelId, fallbackNote } = await openDiscordTicketWithChannel({
        guild,
        store,
        logger,
        creatorId: interaction.user.id,
        creatorUsername: interaction.user.username,
        departmentKey: dept.id,
        subject,
        details,
        reportedTarget,
        reportReason,
        evidenceUrl,
        priority,
        fallbackParentChannel: interaction.channel,
      });

      const lines = [
        `🎫 **Ticket ${formatTicketNumber(ticket)} (\`${ticket.id}\`) opened in ${dept.emoji} ${ticket.department}!**`,
        ...(channelId ? [`👉 Go to your private ticket channel: <#${channelId}>`] : []),
        ...(fallbackNote ? [`⚠️ ${fallbackNote}`] : []),
      ];

      await interaction.editReply({ content: lines.join('\n') });
      return true;
    }

    // 4. Claim Ticket Button (Staff only)
    if (interaction.isButton() && customId.startsWith(TICKET_BTN_CLAIM_PREFIX)) {
      const ticketId = customId.slice(TICKET_BTN_CLAIM_PREFIX.length);
      const member = await guild.members.fetch(interaction.user.id).catch(() => null);
      if (!isStaffMember(interaction.memberPermissions, member?.roles, settings)) {
        await interaction.reply({ content: t.staffOnlyError, flags: MessageFlags.Ephemeral });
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

      await syncTicketControlMessage(guild, claimed, settings);
      await interaction.message
        .edit({
          embeds: [
            buildTicketControlEmbed(claimed, {
              welcomeMessageTemplate: settings.welcomeMessage,
              serverName: guild.name,
              language: settings.language,
              panelColorHex: settings.panelColorHex,
            }),
          ],
          components: buildTicketControlRows(claimed, settings),
        })
        .catch(() => undefined);

      if (interaction.channel && 'send' in interaction.channel) {
        await interaction.channel
          .send(`🙋 Ticket **${formatTicketNumber(claimed)}** has been claimed by <@${interaction.user.id}>.`)
          .catch(() => undefined);
      }
      await interaction.editReply({ content: `✅ You claimed ticket **${claimed.id}**.` });
      return true;
    }

    // 5. Unclaim Ticket Button (Staff only)
    if (interaction.isButton() && customId.startsWith(TICKET_BTN_UNCLAIM_PREFIX)) {
      const ticketId = customId.slice(TICKET_BTN_UNCLAIM_PREFIX.length);
      const member = await guild.members.fetch(interaction.user.id).catch(() => null);
      if (!isStaffMember(interaction.memberPermissions, member?.roles, settings)) {
        await interaction.reply({ content: t.staffOnlyError, flags: MessageFlags.Ephemeral });
        return true;
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const unclaimed = await store.unclaimSupportTicket({
        guildId,
        ticketId,
        actorDiscordId: interaction.user.id,
        actorUsername: interaction.user.username,
      });
      if (!unclaimed) {
        await interaction.editReply({
          content: `Ticket \`${ticketId}\` was not found or is already closed.`,
        });
        return true;
      }

      await syncTicketControlMessage(guild, unclaimed, settings);
      if (interaction.channel && 'send' in interaction.channel) {
        await interaction.channel
          .send(`↩️ Ticket **${formatTicketNumber(unclaimed)}** was unclaimed by <@${interaction.user.id}> and returned to OPEN queue.`)
          .catch(() => undefined);
      }
      await interaction.editReply({ content: `↩️ Unclaimed ticket **${unclaimed.id}**.` });
      return true;
    }

    // 6. Toggle Pending Status Button (Staff only)
    if (interaction.isButton() && customId.startsWith(TICKET_BTN_PENDING_PREFIX)) {
      const ticketId = customId.slice(TICKET_BTN_PENDING_PREFIX.length);
      const member = await guild.members.fetch(interaction.user.id).catch(() => null);
      if (!isStaffMember(interaction.memberPermissions, member?.roles, settings)) {
        await interaction.reply({ content: t.staffOnlyError, flags: MessageFlags.Ephemeral });
        return true;
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const existing = await store.getSupportTicket(guildId, ticketId);
      if (!existing || existing.status === 'CLOSED') {
        await interaction.editReply({ content: `Ticket \`${ticketId}\` is not active.` });
        return true;
      }

      const nextStatus =
        existing.status === 'PENDING'
          ? existing.assigneeDiscordId
            ? 'CLAIMED'
            : 'OPEN'
          : 'PENDING';
      const updated = await store.setSupportTicketStatus({
        guildId,
        ticketId: existing.id,
        status: nextStatus,
        actorDiscordId: interaction.user.id,
        actorUsername: interaction.user.username,
      });
      if (updated) {
        await syncTicketControlMessage(guild, updated, settings);
        await interaction.editReply({
          content: `📌 Ticket **${updated.id}** status updated to **${updated.status}**.`,
        });
      }
      return true;
    }

    // 7. Cycle Priority Button (Staff only)
    if (interaction.isButton() && customId.startsWith(TICKET_BTN_PRIORITY_PREFIX)) {
      const ticketId = customId.slice(TICKET_BTN_PRIORITY_PREFIX.length);
      const member = await guild.members.fetch(interaction.user.id).catch(() => null);
      if (!isStaffMember(interaction.memberPermissions, member?.roles, settings)) {
        await interaction.reply({ content: t.staffOnlyError, flags: MessageFlags.Ephemeral });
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
        actorDiscordId: interaction.user.id,
        actorUsername: interaction.user.username,
      });
      if (updated) {
        const meta = getPriorityMeta(updated.priority);
        await syncTicketControlMessage(guild, updated, settings);
        await interaction.editReply({
          content: `⚡ Updated **${updated.id}** priority to ${meta.emoji} **${meta.label}**.`,
        });
      }
      return true;
    }

    // 8. Staff-Only Note Button -> Modal
    if (interaction.isButton() && customId.startsWith(TICKET_BTN_NOTE_PREFIX)) {
      const ticketId = customId.slice(TICKET_BTN_NOTE_PREFIX.length);
      const member = await guild.members.fetch(interaction.user.id).catch(() => null);
      if (!isStaffMember(interaction.memberPermissions, member?.roles, settings)) {
        await interaction.reply({ content: t.staffOnlyError, flags: MessageFlags.Ephemeral });
        return true;
      }
      await interaction.showModal(buildStaffNoteModal(ticketId));
      return true;
    }

    // 9. Staff-Only Note Modal Submit (Strictly ephemeral — hidden from ticket creator!)
    if (interaction.isModalSubmit() && customId.startsWith(TICKET_MODAL_NOTE_PREFIX)) {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const ticketId = customId.slice(TICKET_MODAL_NOTE_PREFIX.length);
      const member = await guild.members.fetch(interaction.user.id).catch(() => null);
      if (!isStaffMember(interaction.memberPermissions, member?.roles, settings)) {
        await interaction.editReply({ content: t.staffOnlyError });
        return true;
      }

      const content = interaction.fields.getTextInputValue('note').trim();
      const result = await store.addSupportTicketNote({
        guildId,
        ticketId,
        authorDiscordId: interaction.user.id,
        authorUsername: interaction.user.username,
        content,
      });
      if (!result) {
        await interaction.editReply({ content: `Ticket \`${ticketId}\` not found.` });
        return true;
      }

      await syncTicketControlMessage(guild, result.ticket, settings);
      await interaction.editReply({
        content: `🔒 Private staff note **${result.note.id}** saved on **${result.ticket.id}** (visible only to staff & dashboard).`,
      });
      return true;
    }

    // 10. Export Live Transcript Button (Strictly Authorized Staff ONLY!)
    if (interaction.isButton() && customId.startsWith(TICKET_BTN_TRANSCRIPT_PREFIX)) {
      const ticketId = customId.slice(TICKET_BTN_TRANSCRIPT_PREFIX.length);
      const member = await guild.members.fetch(interaction.user.id).catch(() => null);
      if (!isStaffMember(interaction.memberPermissions, member?.roles, settings)) {
        await interaction.reply({
          content: '⛔ Transcript access is restricted to authorized support staff.',
          flags: MessageFlags.Ephemeral,
        });
        return true;
      }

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
        content: `📄 Staff transcript exported for **${formatTicketNumber(ticket)} (${ticket.id})** (${finalMessages.length} message(s)).`,
        files: [file],
      });
      return true;
    }

    // 11. Opt-in AI Assist Button (Privacy-gated: ONLY when server owner explicitly enabled + non-report tickets!)
    if (interaction.isButton() && customId.startsWith(TICKET_BTN_AI_ASSIST_PREFIX)) {
      const ticketId = customId.slice(TICKET_BTN_AI_ASSIST_PREFIX.length);
      if (!settings.aiAssistEnabled || !settings.aiAssistConsentAccepted || !aiEngine) {
        await interaction.reply({
          content:
            '🤖 Optional AI support assistance is disabled for this server (privacy-first default). A server admin can enable it in **Tickets Studio**.',
          flags: MessageFlags.Ephemeral,
        });
        return true;
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const ticket = await store.getSupportTicket(guildId, ticketId);
      if (!ticket) {
        await interaction.editReply({ content: `Ticket \`${ticketId}\` not found.` });
        return true;
      }
      if (ticket.formType !== 'general') {
        await interaction.editReply({
          content:
            '🛡️ Privacy Protection: Confidential report tickets are never sent to external AI providers.',
        });
        return true;
      }

      const aiRes = await aiEngine.chat({
        prompt: `Provide a concise, polite, practical support suggestion (max 5 bullet points) for this Discord community ticket. Department: ${ticket.department}. Subject: ${ticket.subject}. Details: ${ticket.details ?? 'None'}.`,
        userId: interaction.user.id,
        guildId,
        personality: 'helpful-global',
      });

      await interaction.editReply({
        content: `🤖 **CARDOSO AI Support Suggestion** _(private preview — only visible to you)_\n\n${aiRes.reply}`,
      });
      return true;
    }

    // 12. Close Button -> Open Reason Modal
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
      if (existing.status === 'CLOSED') {
        await interaction.reply({
          content: `Ticket \`${existing.id}\` is already closed.`,
          flags: MessageFlags.Ephemeral,
        });
        return true;
      }
      const member = await guild.members.fetch(interaction.user.id).catch(() => null);
      const canClose =
        existing.creatorDiscordId === interaction.user.id ||
        isStaffMember(interaction.memberPermissions, member?.roles, settings);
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

    // 13. Close Ticket Modal Submit -> Archive Transcript + Lock + Rating Bar
    if (interaction.isModalSubmit() && customId.startsWith(TICKET_MODAL_CLOSE_PREFIX)) {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const ticketId = customId.slice(TICKET_MODAL_CLOSE_PREFIX.length);
      const reason = interaction.fields.getTextInputValue('reason').trim() || null;

      const result = await closeDiscordTicketFlow({
        guild,
        store,
        ticketId,
        closedByDiscordId: interaction.user.id,
        closedByUsername: interaction.user.username,
        reason,
      });

      await interaction.editReply({
        content: `🔒 Ticket **${formatTicketNumber(result.ticket)} (${result.ticket.id})** closed & archived (${result.messageCount} message(s) saved).`,
      });
      return true;
    }

    // 14. Reopen Ticket Button (Staff only)
    if (interaction.isButton() && customId.startsWith(TICKET_BTN_REOPEN_PREFIX)) {
      const ticketId = customId.slice(TICKET_BTN_REOPEN_PREFIX.length);
      const member = await guild.members.fetch(interaction.user.id).catch(() => null);
      if (!isStaffMember(interaction.memberPermissions, member?.roles, settings)) {
        await interaction.reply({ content: t.staffOnlyError, flags: MessageFlags.Ephemeral });
        return true;
      }
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const reopened = await reopenDiscordTicketFlow({
        guild,
        store,
        ticketId,
        reopenedByDiscordId: interaction.user.id,
        reopenedByUsername: interaction.user.username,
      });
      await interaction.editReply({
        content: `🔓 Ticket **${formatTicketNumber(reopened)} (${reopened.id})** has been reopened.`,
      });
      return true;
    }

    // 15. Delete Ticket Channel Button (Staff only)
    if (interaction.isButton() && customId.startsWith(TICKET_BTN_DELETE_PREFIX)) {
      const ticketId = customId.slice(TICKET_BTN_DELETE_PREFIX.length);
      const member = await guild.members.fetch(interaction.user.id).catch(() => null);
      if (!isStaffMember(interaction.memberPermissions, member?.roles, settings)) {
        await interaction.reply({ content: t.staffOnlyError, flags: MessageFlags.Ephemeral });
        return true;
      }

      const ticket = await store.getSupportTicket(guildId, ticketId);
      await interaction.reply({
        content: `🗑️ Deleting channel for **${ticket ? formatTicketNumber(ticket) : ticketId}** in 4 seconds... (Transcript & audit log remain preserved in PostgreSQL.)`,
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

    // 16. 1-5 Star Rating Button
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
        await syncTicketControlMessage(guild, rated, settings);
        await interaction.message
          .edit({
            embeds: [
              buildTicketControlEmbed(rated, {
                welcomeMessageTemplate: settings.welcomeMessage,
                serverName: guild.name,
                language: settings.language,
                panelColorHex: settings.panelColorHex,
              }),
            ],
            components: buildTicketControlRows(rated, settings),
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
      await interaction
        .reply({ content: `⚠️ ${msg}`, flags: MessageFlags.Ephemeral })
        .catch(() => undefined);
    }
    return true;
  }

  return true;
}
