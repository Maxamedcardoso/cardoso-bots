import type {
  TicketDepartmentConfig,
  TicketFormType,
  TicketLanguage,
  TicketPriority,
  TicketRecordSummary,
  TicketSettingsInput,
  TicketTranscriptMessage,
} from '@cardoso/shared';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  ModalBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { getDefaultDepartments, getTicketLocale } from './ticketI18n.js';

export const TICKET_SELECT_DEPT_ID = 'cardoso_ticket_select_dept';
export const TICKET_BTN_OPEN_PREFIX = 'cardoso_ticket_open_dept:';
export const TICKET_MODAL_OPEN_PREFIX = 'cardoso_ticket_modal_open:';
export const TICKET_BTN_CLAIM_PREFIX = 'cardoso_ticket_claim:';
export const TICKET_BTN_UNCLAIM_PREFIX = 'cardoso_ticket_unclaim:';
export const TICKET_BTN_PENDING_PREFIX = 'cardoso_ticket_pending:';
export const TICKET_BTN_PRIORITY_PREFIX = 'cardoso_ticket_priority:';
export const TICKET_BTN_NOTE_PREFIX = 'cardoso_ticket_note:';
export const TICKET_MODAL_NOTE_PREFIX = 'cardoso_ticket_modal_note:';
export const TICKET_BTN_TRANSCRIPT_PREFIX = 'cardoso_ticket_transcript:';
export const TICKET_BTN_AI_ASSIST_PREFIX = 'cardoso_ticket_ai:';
export const TICKET_BTN_CLOSE_PREFIX = 'cardoso_ticket_close:';
export const TICKET_MODAL_CLOSE_PREFIX = 'cardoso_ticket_modal_close:';
export const TICKET_BTN_REOPEN_PREFIX = 'cardoso_ticket_reopen:';
export const TICKET_BTN_DELETE_PREFIX = 'cardoso_ticket_delete:';
export const TICKET_BTN_RATE_PREFIX = 'cardoso_ticket_rate:';

export interface ResolvedDepartment extends TicketDepartmentConfig {
  slug: string;
  buttonStyle: ButtonStyle;
}

export function parseHexColor(hex?: string | null, fallback = 0x7c3aed): number {
  const clean = (hex ?? '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return parseInt(clean, 16);
  }
  return fallback;
}

export function inferDepartmentMeta(name: string): {
  emoji: string;
  description: string;
  formType: TicketFormType;
  buttonStyle: ButtonStyle;
  restrictedToHighStaff: boolean;
} {
  const lower = name.toLowerCase();
  if (/(report.*admin|admin.*report|maamule)/.test(lower)) {
    return {
      emoji: '⚠️',
      description: 'Report an administrator',
      formType: 'report-admin',
      buttonStyle: ButtonStyle.Danger,
      restrictedToHighStaff: true,
    };
  }
  if (/(report.*leader|leader.*report|hoggaamiye|lead)/.test(lower)) {
    return {
      emoji: '🛡️',
      description: 'Report a server leader',
      formType: 'report-leader',
      buttonStyle: ButtonStyle.Danger,
      restrictedToHighStaff: true,
    };
  }
  if (/(report.*player|player.*report|ciyaaryahan|report|abuse|appeal|ban|dacwo)/.test(lower)) {
    return {
      emoji: '🚨',
      description: 'Report a player',
      formType: 'report-player',
      buttonStyle: ButtonStyle.Danger,
      restrictedToHighStaff: false,
    };
  }
  if (/(caawinaad|caawimaad|general|help|support|guud|question)/.test(lower)) {
    return {
      emoji: '🎫',
      description: 'General support and questions',
      formType: 'general',
      buttonStyle: ButtonStyle.Primary,
      restrictedToHighStaff: false,
    };
  }
  if (/(tech|bug|farsamo|bot|error|dev|fix)/.test(lower)) {
    return {
      emoji: '🛠️',
      description: 'Technical help & troubleshooting',
      formType: 'general',
      buttonStyle: ButtonStyle.Primary,
      restrictedToHighStaff: false,
    };
  }
  if (/(bill|pay|vip|shop|order|lacag|donate|store)/.test(lower)) {
    return {
      emoji: '💳',
      description: 'Billing, VIP perks & orders',
      formType: 'general',
      buttonStyle: ButtonStyle.Secondary,
      restrictedToHighStaff: false,
    };
  }
  if (/(partner|collab|biz|business|sponsor|event)/.test(lower)) {
    return {
      emoji: '🤝',
      description: 'Partnerships & community events',
      formType: 'general',
      buttonStyle: ButtonStyle.Success,
      restrictedToHighStaff: false,
    };
  }
  return {
    emoji: '🎫',
    description: `Open a private ${name} support ticket`,
    formType: 'general',
    buttonStyle: ButtonStyle.Secondary,
    restrictedToHighStaff: false,
  };
}

function slugify(value: string, maxLen = 20): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, maxLen) || 'support'
  );
}

export function parseDepartments(
  raw: string | undefined,
  customDepartments?: TicketDepartmentConfig[],
  lang?: TicketLanguage
): ResolvedDepartment[] {
  if (Array.isArray(customDepartments) && customDepartments.length > 0) {
    return customDepartments.slice(0, 10).map((d) => {
      const inferred = inferDepartmentMeta(d.name);
      const formType = d.formType || inferred.formType;
      const style =
        formType === 'report-admin' || formType === 'report-leader' || formType === 'report-player'
          ? ButtonStyle.Danger
          : inferred.buttonStyle;
      return {
        ...d,
        id: slugify(d.id || d.name, 24),
        name: d.name.trim().slice(0, 32) || 'Caawinaad',
        emoji: d.emoji?.trim() || inferred.emoji,
        description: d.description?.trim().slice(0, 100) || inferred.description,
        formType,
        slug: slugify(d.channelPrefix || d.id || d.name, 18),
        buttonStyle: style,
        restrictedToHighStaff: d.restrictedToHighStaff ?? inferred.restrictedToHighStaff,
      };
    });
  }

  const trimmed = raw?.trim();
  if (!trimmed) {
    return parseDepartments(undefined, getDefaultDepartments(lang), lang);
  }

  const items = trimmed
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 10);

  const unique: string[] = [];
  for (const item of items) {
    if (!unique.some((u) => u.toLowerCase() === item.toLowerCase())) {
      unique.push(item.slice(0, 32));
    }
  }

  if (unique.length === 0) {
    return parseDepartments(undefined, getDefaultDepartments(lang), lang);
  }

  return unique.map((name) => {
    const inferred = inferDepartmentMeta(name);
    const id = slugify(name, 24);
    return {
      id,
      name,
      emoji: inferred.emoji,
      description: inferred.description,
      formType: inferred.formType,
      slug: slugify(name, 18),
      channelPrefix: slugify(name, 18),
      buttonStyle: inferred.buttonStyle,
      restrictedToHighStaff: inferred.restrictedToHighStaff,
    };
  });
}

export function findDepartmentByKey(
  departments: ResolvedDepartment[],
  key: string
): ResolvedDepartment {
  const clean = key.trim().toLowerCase();
  const exact = departments.find(
    (d) => d.id.toLowerCase() === clean || d.name.toLowerCase() === clean || d.slug === clean
  );
  if (exact) return exact;

  const inferred = inferDepartmentMeta(key);
  const name = key.trim().slice(0, 32) || 'Caawinaad';
  return {
    id: slugify(name, 24),
    name,
    emoji: inferred.emoji,
    description: inferred.description,
    formType: inferred.formType,
    slug: slugify(name, 18),
    channelPrefix: slugify(name, 18),
    buttonStyle: inferred.buttonStyle,
    restrictedToHighStaff: inferred.restrictedToHighStaff,
  };
}

export function getPriorityMeta(priority?: TicketPriority | string | null): {
  value: TicketPriority;
  label: string;
  emoji: string;
  color: number;
} {
  const upper = (priority ?? 'NORMAL').toUpperCase();
  if (upper === 'URGENT') {
    return { value: 'URGENT', label: 'Urgent', emoji: '🔴', color: 0xef4444 };
  }
  if (upper === 'HIGH') {
    return { value: 'HIGH', label: 'High', emoji: '🟠', color: 0xf97316 };
  }
  if (upper === 'LOW') {
    return { value: 'LOW', label: 'Low', emoji: '🟢', color: 0x22c55e };
  }
  return { value: 'NORMAL', label: 'Normal', emoji: '🔵', color: 0x06b6d4 };
}

export function getNextPriority(current?: TicketPriority | string | null): TicketPriority {
  const cur = getPriorityMeta(current).value;
  if (cur === 'NORMAL') return 'HIGH';
  if (cur === 'HIGH') return 'URGENT';
  if (cur === 'URGENT') return 'LOW';
  return 'NORMAL';
}

export function formatTicketNumber(ticket: Pick<TicketRecordSummary, 'id' | 'ticketNumber'>): string {
  if (typeof ticket.ticketNumber === 'number' && ticket.ticketNumber > 0) {
    return `#${String(ticket.ticketNumber).padStart(4, '0')}`;
  }
  return ticket.id;
}

export function formatStars(rating: number): string {
  const clamped = Math.max(1, Math.min(5, Math.round(rating)));
  return `${'★'.repeat(clamped)}${'☆'.repeat(5 - clamped)} (${clamped}/5)`;
}

/**
 * Replaces ALL supported welcome placeholders reliably so literal "{ticketId}" can never leak.
 */
export function formatTicketWelcome(
  template: string,
  vars: {
    user: string;
    department: string;
    ticketId: string;
    ticketNumber?: string;
    serverName?: string;
  }
): string {
  const base =
    template?.trim() ||
    'Welcome {user}! Your **{department}** ticket (`{ticketId}`) is now open. Our staff team will assist you shortly.';
  const numLabel = vars.ticketNumber || vars.ticketId;
  const serverLabel = vars.serverName || 'this server';

  return base
    .replace(/\{(user|creator|member)\}/gi, vars.user)
    .replace(/\{(department|dept)\}/gi, vars.department)
    .replace(/\{(ticketId|ticket_id|ticket|id)\}/gi, vars.ticketId)
    .replace(/\{(num|number|ticketNumber|ticket_number)\}/gi, numLabel)
    .replace(/\{(server|guild)\}/gi, serverLabel);
}

export function formatTicketChannelName(
  pattern: string | undefined,
  vars: { deptSlug: string; userSlug: string; ticketNumber: number; ticketId: string }
): string {
  const rawPattern = pattern?.trim() || '🎫-{dept}-{num}';
  const paddedNum = String(Math.max(1, vars.ticketNumber || 1)).padStart(4, '0');
  const shortId = String(vars.ticketId ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(-6);
  const replaced = rawPattern
    .replace(/\{(dept|department)\}/gi, vars.deptSlug || 'support')
    .replace(/\{(user|creator|member)\}/gi, vars.userSlug || 'member')
    .replace(/\{(num|number)\}/gi, paddedNum)
    .replace(/\{(id|ticketId)\}/gi, shortId);

  const sanitized = replaced
    .toLowerCase()
    .replace(/[^\p{Emoji_Presentation}\p{Extended_Pictographic}a-z0-9-_]+/gu, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90);

  return sanitized || `🎫-${vars.deptSlug}-${paddedNum}`;
}

export function buildTicketLauncherEmbed(opts: {
  guildName: string;
  guildIconUrl?: string | null;
  title: string;
  description: string;
  colorHex?: string;
  departments: ResolvedDepartment[];
  maxOpenPerUser: number;
  language?: TicketLanguage;
}): EmbedBuilder {
  const t = getTicketLocale(opts.language);
  const deptLines = opts.departments
    .map((d, idx) => `**${idx + 1}.** ${d.emoji} **${d.name}** — ${d.description}`)
    .join('\n');

  const embed = new EmbedBuilder()
    .setColor(parseHexColor(opts.colorHex, 0x7c3aed))
    .setAuthor({
      name: `${opts.guildName} · ${t.brandHeader}`,
      ...(opts.guildIconUrl ? { iconURL: opts.guildIconUrl } : {}),
    })
    .setTitle(`🛡️ ${opts.title}`)
    .setDescription(
      [
        opts.description,
        '',
        `✨ **${t.availableDepartments}**`,
        deptLines,
      ].join('\n')
    )
    .addFields(
      {
        name: t.privateNoticeTitle,
        value: t.privateNoticeBody,
        inline: true,
      },
      {
        name: t.routingNoticeTitle,
        value: t.routingNoticeBody(opts.maxOpenPerUser),
        inline: true,
      }
    )
    .setFooter({ text: `${t.panelFooter} · ${t.tagline}` })
    .setTimestamp();

  if (opts.guildIconUrl) {
    embed.setThumbnail(opts.guildIconUrl);
  }
  return embed;
}

export function buildTicketLauncherComponents(
  departments: ResolvedDepartment[],
  style: 'dropdown' | 'buttons',
  language?: TicketLanguage
): ActionRowBuilder<ButtonBuilder | StringSelectMenuBuilder>[] {
  const t = getTicketLocale(language);

  if (style === 'buttons') {
    const rows: ActionRowBuilder<ButtonBuilder>[] = [];
    const capped = departments.slice(0, 10);
    for (let i = 0; i < capped.length; i += 5) {
      const slice = capped.slice(i, i + 5);
      const row = new ActionRowBuilder<ButtonBuilder>();
      for (const dept of slice) {
        row.addComponents(
          new ButtonBuilder()
            .setCustomId(`${TICKET_BTN_OPEN_PREFIX}${dept.id}`)
            .setLabel(dept.name.slice(0, 75))
            .setEmoji(dept.emoji)
            .setStyle(dept.buttonStyle)
        );
      }
      rows.push(row);
    }
    return rows;
  }

  const menu = new StringSelectMenuBuilder()
    .setCustomId(TICKET_SELECT_DEPT_ID)
    .setPlaceholder(t.selectPlaceholder.slice(0, 145))
    .addOptions(
      departments.slice(0, 10).map((d) =>
        new StringSelectMenuOptionBuilder()
          .setLabel(d.name.slice(0, 95))
          .setValue(d.id)
          .setDescription(d.description.slice(0, 98))
          .setEmoji(d.emoji)
      )
    );

  return [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu)];
}

/**
 * Department-specific native Discord Modal forms.
 * Every label is strictly <= 45 chars to satisfy Discord's API constraints.
 */
export function buildTicketOpenModal(
  department: ResolvedDepartment | string,
  _language?: TicketLanguage
): ModalBuilder {
  const dept: ResolvedDepartment =
    typeof department === 'string'
      ? findDepartmentByKey(getDefaultDepartments('en').map((d) => ({ ...d, slug: d.id, buttonStyle: ButtonStyle.Primary })), department)
      : department;

  const safeId = dept.id.slice(0, 32) || 'caawinaad';
  const modal = new ModalBuilder()
    .setCustomId(`${TICKET_MODAL_OPEN_PREFIX}${safeId}`)
    .setTitle(`${dept.emoji} ${dept.name}`.slice(0, 45));

  if (
    dept.formType === 'report-player' ||
    dept.formType === 'report-leader' ||
    dept.formType === 'report-admin'
  ) {
    const targetLabel =
      dept.formType === 'report-admin'
        ? 'Reported Admin (Username or ID)'
        : dept.formType === 'report-leader'
          ? 'Reported Leader (Username or ID)'
          : 'Reported Player (Username or ID)';

    const targetInput = new TextInputBuilder()
      .setCustomId('target')
      .setLabel(targetLabel)
      .setPlaceholder('Example: @username or 123456789012345678')
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
      .setMinLength(2)
      .setMaxLength(100);

    const reasonInput = new TextInputBuilder()
      .setCustomId('reason')
      .setLabel('Reason / Sababta Warbixinta')
      .setPlaceholder('Harassment, abuse of power, rule violation, scam, etc.')
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
      .setMinLength(3)
      .setMaxLength(150);

    const detailsInput = new TextInputBuilder()
      .setCustomId('details')
      .setLabel('Detailed Explanation / Faahfaahin')
      .setPlaceholder('Explain what happened, when it happened, and who witnessed it...')
      .setStyle(TextInputStyle.Paragraph)
      .setRequired(true)
      .setMinLength(5)
      .setMaxLength(1000);

    const evidenceInput = new TextInputBuilder()
      .setCustomId('evidence')
      .setLabel('Evidence / Screenshot Link (Optional)')
      .setPlaceholder('Paste screenshot URL, message link, or clip URL')
      .setStyle(TextInputStyle.Short)
      .setRequired(false)
      .setMaxLength(300);

    modal.addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(targetInput),
      new ActionRowBuilder<TextInputBuilder>().addComponents(reasonInput),
      new ActionRowBuilder<TextInputBuilder>().addComponents(detailsInput),
      new ActionRowBuilder<TextInputBuilder>().addComponents(evidenceInput)
    );
    return modal;
  }

  // General / Caawinaad form
  const subjectInput = new TextInputBuilder()
    .setCustomId('subject')
    .setLabel('Subject / Mawduuca')
    .setPlaceholder('Short summary (e.g. Role help, question, account issue)')
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setMinLength(3)
    .setMaxLength(120);

  const detailsInput = new TextInputBuilder()
    .setCustomId('details')
    .setLabel('Description / Faahfaahin')
    .setPlaceholder('Describe your question or issue clearly so staff can help...')
    .setStyle(TextInputStyle.Paragraph)
    .setRequired(true)
    .setMinLength(4)
    .setMaxLength(1000);

  const evidenceInput = new TextInputBuilder()
    .setCustomId('evidence')
    .setLabel('Evidence or Link / Caddeyn (Optional)')
    .setPlaceholder('Optional screenshot URL or link (you can also upload in chat)')
    .setStyle(TextInputStyle.Short)
    .setRequired(false)
    .setMaxLength(300);

  const priorityInput = new TextInputBuilder()
    .setCustomId('priority')
    .setLabel('Priority (low / normal / high / urgent)')
    .setPlaceholder('normal')
    .setValue('normal')
    .setStyle(TextInputStyle.Short)
    .setRequired(false)
    .setMaxLength(12);

  modal.addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(subjectInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(detailsInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(evidenceInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(priorityInput)
  );
  return modal;
}

export function buildTicketCloseModal(ticketId: string): ModalBuilder {
  const modal = new ModalBuilder()
    .setCustomId(`${TICKET_MODAL_CLOSE_PREFIX}${ticketId}`)
    .setTitle(`🔒 Close ${ticketId}`.slice(0, 45));

  const reasonInput = new TextInputBuilder()
    .setCustomId('reason')
    .setLabel('Close Reason / Sababta Xiridda')
    .setPlaceholder('Issue resolved, answered, duplicate, etc.')
    .setStyle(TextInputStyle.Short)
    .setRequired(false)
    .setMaxLength(200);

  modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(reasonInput));
  return modal;
}

export function buildStaffNoteModal(ticketId: string): ModalBuilder {
  const modal = new ModalBuilder()
    .setCustomId(`${TICKET_MODAL_NOTE_PREFIX}${ticketId}`)
    .setTitle(`📝 Staff Note — ${ticketId}`.slice(0, 45));

  const noteInput = new TextInputBuilder()
    .setCustomId('note')
    .setLabel('Internal Staff Note (Hidden from Creator)')
    .setPlaceholder('Write private staff context, investigation notes, or follow-up steps...')
    .setStyle(TextInputStyle.Paragraph)
    .setRequired(true)
    .setMinLength(2)
    .setMaxLength(800);

  modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(noteInput));
  return modal;
}

function toDiscordUnix(iso?: string | null): number {
  const ms = iso ? Date.parse(iso) : Date.now();
  return Math.floor((Number.isFinite(ms) ? ms : Date.now()) / 1000);
}

export function buildTicketControlEmbed(
  ticket: TicketRecordSummary,
  opts?: {
    welcomeMessageTemplate?: string;
    serverName?: string;
    language?: TicketLanguage;
    panelColorHex?: string;
  }
): EmbedBuilder {
  const t = getTicketLocale(opts?.language);
  const prio = getPriorityMeta(ticket.priority);
  const numTag = formatTicketNumber(ticket);

  const statusBadge =
    ticket.status === 'CLOSED'
      ? t.statusClosed
      : ticket.status === 'CLAIMED'
        ? t.statusClaimed
        : ticket.status === 'PENDING'
          ? t.statusPending
          : t.statusOpen;

  const isConfidentialReport =
    ticket.formType === 'report-leader' || ticket.formType === 'report-admin';

  const embedColor =
    ticket.status === 'CLOSED'
      ? 0x475569
      : prio.value === 'URGENT'
        ? 0xef4444
        : ticket.status === 'PENDING'
          ? 0xf59e0b
          : ticket.status === 'CLAIMED'
            ? 0x06b6d4
            : isConfidentialReport
              ? 0x9333ea
              : parseHexColor(opts?.panelColorHex, 0x7c3aed);

  const greeting = formatTicketWelcome(opts?.welcomeMessageTemplate ?? '', {
    user: `<@${ticket.creatorDiscordId}>`,
    department: ticket.department,
    ticketId: ticket.id,
    ticketNumber: numTag,
    serverName: opts?.serverName,
  });

  const createdUnix = toDiscordUnix(ticket.createdAt);
  const updatedUnix = toDiscordUnix(ticket.updatedAt || ticket.lastActivityAt || ticket.createdAt);

  const embed = new EmbedBuilder()
    .setColor(embedColor)
    .setAuthor({
      name: `CARDOSO TICKETS · ${ticket.department}${isConfidentialReport ? ' · CONFIDENTIAL' : ''}`,
    })
    .setTitle(`🎫 Ticket ${numTag} (${ticket.id})`)
    .setDescription(
      ticket.status === 'CLOSED'
        ? `This ticket has been **closed** and archived.${
            ticket.closeReason ? `\n**Reason:** _${ticket.closeReason}_` : ''
          }`
        : greeting
    )
    .addFields(
      { name: t.fieldStatus, value: statusBadge, inline: true },
      { name: t.fieldDepartment, value: ticket.department, inline: true },
      { name: t.fieldPriority, value: `${prio.emoji} ${prio.label}`, inline: true },
      {
        name: t.fieldOpenedBy,
        value: `<@${ticket.creatorDiscordId}>`,
        inline: true,
      },
      {
        name: t.fieldAssignedStaff,
        value: ticket.assigneeDiscordId ? `<@${ticket.assigneeDiscordId}>` : t.unassigned,
        inline: true,
      },
      {
        name: t.fieldRating,
        value: ticket.feedbackRating ? formatStars(ticket.feedbackRating) : t.pendingRating,
        inline: true,
      },
      {
        name: t.fieldCreated,
        value: `<t:${createdUnix}:f> (<t:${createdUnix}:R>)`,
        inline: true,
      },
      {
        name: t.fieldUpdated,
        value: `<t:${updatedUnix}:R>`,
        inline: true,
      },
      {
        name: t.fieldStaffNotes,
        value: `${ticket.staffNotes?.length ?? 0} private note(s)`,
        inline: true,
      }
    )
    .setFooter({ text: `CARDOSO TICKETS · ${ticket.id} · ${t.tagline}` })
    .setTimestamp(new Date(ticket.updatedAt || ticket.createdAt));

  if (ticket.reportedTarget?.trim()) {
    embed.addFields({
      name: t.fieldReportedTarget,
      value: ticket.reportedTarget.slice(0, 150),
      inline: true,
    });
  }
  if (ticket.reportReason?.trim()) {
    embed.addFields({
      name: t.fieldReportReason,
      value: ticket.reportReason.slice(0, 200),
      inline: true,
    });
  }

  embed.addFields({
    name: t.fieldSubject,
    value: ticket.subject.slice(0, 250),
    inline: false,
  });

  if (ticket.details?.trim()) {
    embed.addFields({
      name: t.fieldDetails,
      value: ticket.details.slice(0, 1000),
      inline: false,
    });
  }

  if (ticket.evidenceUrl?.trim()) {
    embed.addFields({
      name: t.fieldEvidence,
      value: ticket.evidenceUrl.slice(0, 400),
      inline: false,
    });
  }

  return embed;
}

export function buildTicketControlRows(
  ticket: TicketRecordSummary,
  settings?: Pick<TicketSettingsInput, 'language' | 'collectFeedback' | 'aiAssistEnabled' | 'aiAssistConsentAccepted'>
): ActionRowBuilder<ButtonBuilder>[] {
  const t = getTicketLocale(settings?.language);

  if (ticket.status === 'CLOSED') {
    const rows: ActionRowBuilder<ButtonBuilder>[] = [
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId(`${TICKET_BTN_REOPEN_PREFIX}${ticket.id}`)
          .setLabel(t.btnReopen)
          .setEmoji('🔓')
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId(`${TICKET_BTN_TRANSCRIPT_PREFIX}${ticket.id}`)
          .setLabel(t.btnTranscript)
          .setEmoji('📄')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId(`${TICKET_BTN_DELETE_PREFIX}${ticket.id}`)
          .setLabel(t.btnDelete)
          .setEmoji('🗑️')
          .setStyle(ButtonStyle.Danger)
      ),
    ];

    if (settings?.collectFeedback !== false && !ticket.feedbackRating) {
      rows.push(buildTicketRatingRow(ticket.id));
    }
    return rows;
  }

  const row1 = new ActionRowBuilder<ButtonBuilder>().addComponents(
    ticket.assigneeDiscordId
      ? new ButtonBuilder()
          .setCustomId(`${TICKET_BTN_UNCLAIM_PREFIX}${ticket.id}`)
          .setLabel(t.btnUnclaim)
          .setEmoji('↩️')
          .setStyle(ButtonStyle.Secondary)
      : new ButtonBuilder()
          .setCustomId(`${TICKET_BTN_CLAIM_PREFIX}${ticket.id}`)
          .setLabel(t.btnClaim)
          .setEmoji('🙋')
          .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(`${TICKET_BTN_PENDING_PREFIX}${ticket.id}`)
      .setLabel(ticket.status === 'PENDING' ? t.btnResumeOpen : t.btnPending)
      .setEmoji(ticket.status === 'PENDING' ? '▶️' : '🟡')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`${TICKET_BTN_PRIORITY_PREFIX}${ticket.id}`)
      .setLabel(t.btnPriority)
      .setEmoji('⚡')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`${TICKET_BTN_NOTE_PREFIX}${ticket.id}`)
      .setLabel(t.btnNote)
      .setEmoji('📝')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`${TICKET_BTN_CLOSE_PREFIX}${ticket.id}`)
      .setLabel(t.btnClose)
      .setEmoji('🔒')
      .setStyle(ButtonStyle.Danger)
  );

  const row2 = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`${TICKET_BTN_TRANSCRIPT_PREFIX}${ticket.id}`)
      .setLabel(t.btnTranscript)
      .setEmoji('📄')
      .setStyle(ButtonStyle.Secondary)
  );

  // Privacy guard: AI Assist button is ONLY shown when explicitly opted in AND never on private staff/admin reports
  if (
    settings?.aiAssistEnabled &&
    settings?.aiAssistConsentAccepted &&
    ticket.formType === 'general'
  ) {
    row2.addComponents(
      new ButtonBuilder()
        .setCustomId(`${TICKET_BTN_AI_ASSIST_PREFIX}${ticket.id}`)
        .setLabel(t.btnAiAssist)
        .setEmoji('🤖')
        .setStyle(ButtonStyle.Primary)
    );
  }

  return [row1, row2];
}

// Backwards-compatible helper export
export function buildTicketControlButtons(
  ticket: TicketRecordSummary
): ActionRowBuilder<ButtonBuilder> {
  return buildTicketControlRows(ticket)[0]!;
}

export function buildTicketRatingRow(ticketId: string): ActionRowBuilder<ButtonBuilder> {
  const row = new ActionRowBuilder<ButtonBuilder>();
  for (let stars = 1; stars <= 5; stars++) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`${TICKET_BTN_RATE_PREFIX}${ticketId}:${stars}`)
        .setLabel(`${stars}`)
        .setEmoji('⭐')
        .setStyle(stars >= 4 ? ButtonStyle.Success : ButtonStyle.Secondary)
    );
  }
  return row;
}

export function buildTicketLogEmbed(opts: {
  ticket: TicketRecordSummary;
  guildName: string;
  closedByDiscordId: string;
  messageCount: number;
}): EmbedBuilder {
  const prio = getPriorityMeta(opts.ticket.priority);
  const numTag = formatTicketNumber(opts.ticket);
  return new EmbedBuilder()
    .setColor(0x06b6d4)
    .setAuthor({ name: `${opts.guildName} · CARDOSO TICKETS Archive` })
    .setTitle(`📄 Closed Ticket ${numTag} (${opts.ticket.id})`)
    .addFields(
      { name: '🗂️ Department', value: opts.ticket.department, inline: true },
      { name: '⚡ Priority', value: `${prio.emoji} ${prio.label}`, inline: true },
      { name: '💬 Messages', value: String(opts.messageCount), inline: true },
      { name: '👤 Creator', value: `<@${opts.ticket.creatorDiscordId}>`, inline: true },
      {
        name: '🛡️ Assigned Staff',
        value: opts.ticket.assigneeDiscordId ? `<@${opts.ticket.assigneeDiscordId}>` : '_Unassigned_',
        inline: true,
      },
      { name: '🔒 Closed By', value: `<@${opts.closedByDiscordId}>`, inline: true },
      ...(opts.ticket.reportedTarget
        ? [{ name: '🎯 Reported User', value: opts.ticket.reportedTarget, inline: true }]
        : []),
      ...(opts.ticket.reportReason
        ? [{ name: '⚖️ Reason', value: opts.ticket.reportReason, inline: true }]
        : []),
      { name: '📝 Subject', value: opts.ticket.subject.slice(0, 250), inline: false },
      ...(opts.ticket.closeReason
        ? [{ name: '🗒️ Close Reason', value: opts.ticket.closeReason, inline: false }]
        : []),
      ...(opts.ticket.feedbackRating
        ? [{ name: '⭐ Feedback', value: formatStars(opts.ticket.feedbackRating), inline: true }]
        : [])
    )
    .setFooter({ text: 'CARDOSO TICKETS · Authorized staff transcript attached below' })
    .setTimestamp();
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function buildTicketTranscriptHtml(
  ticket: TicketRecordSummary,
  guildName: string,
  messages: TicketTranscriptMessage[]
): string {
  const numTag = formatTicketNumber(ticket);
  const rows =
    messages.length === 0
      ? '<div class="empty">No chat messages were recorded in this ticket channel.</div>'
      : messages
          .map((m) => {
            const initials = (m.authorTag || 'U').slice(0, 2).toUpperCase();
            const badge = m.isBot ? '<span class="bot-tag">APP</span>' : '';
            const safeBody = escapeHtml(m.content || '(attachment / embed)').replace(/\n/g, '<br/>');
            const attHtml =
              Array.isArray(m.attachments) && m.attachments.length > 0
                ? `<div class="atts">${m.attachments
                    .filter(isSafeHttpUrl)
                    .map(
                      (url, idx) =>
                        `<a class="att-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">📎 Attachment #${idx + 1}</a>`
                    )
                    .join(' ')}</div>`
                : '';
            return `<div class="msg">
  <div class="avatar">${escapeHtml(initials)}</div>
  <div class="body">
    <div class="meta">
      <span class="author">${escapeHtml(m.authorTag)}</span>${badge}
      <span class="time">${escapeHtml(m.createdAt.slice(0, 19).replace('T', ' '))} UTC</span>
    </div>
    <div class="content">${safeBody}</div>
    ${attHtml}
  </div>
</div>`;
          })
          .join('\n');

  const activityRows =
    Array.isArray(ticket.activityLog) && ticket.activityLog.length > 0
      ? `<div class="section">
  <h2>Audit Timeline</h2>
  <div class="timeline">${ticket.activityLog
    .map(
      (ev) =>
        `<div class="event"><span class="ev-action">${escapeHtml(ev.action)}</span> — ${escapeHtml(ev.detail)} <span class="time">(${escapeHtml(ev.createdAt.slice(0, 19).replace('T', ' '))} UTC)</span></div>`
    )
    .join('')}</div>
</div>`
      : '';

  const prio = getPriorityMeta(ticket.priority);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>CARDOSO TICKETS Transcript ${escapeHtml(numTag)} — ${escapeHtml(guildName)}</title>
<style>
  body { margin:0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background:#050814; color:#e2e8f0; }
  .wrap { max-width:920px; margin:32px auto; padding:0 18px; }
  .card { background:#0c1224; border:1px solid #1e293b; border-radius:18px; overflow:hidden; box-shadow:0 24px 64px rgba(124,58,237,0.18); }
  .header { padding:26px 28px; background:linear-gradient(135deg,#1e1145 0%,#0b1930 55%,#072638 100%); border-bottom:1px solid rgba(124,58,237,0.35); }
  .eyebrow { font-size:11px; text-transform:uppercase; letter-spacing:1.5px; color:#22d3ee; font-weight:800; }
  h1 { margin:8px 0 6px; font-size:22px; color:#fff; }
  .sub { font-size:12px; color:#94a3b8; }
  .pills { display:flex; flex-wrap:wrap; gap:8px; margin-top:14px; }
  .pill { font-size:12px; padding:4px 10px; border-radius:999px; background:rgba(15,23,42,0.85); border:1px solid rgba(139,92,246,0.35); color:#e2e8f0; }
  .messages { padding:20px 24px; display:flex; flex-direction:column; gap:12px; }
  .msg { display:flex; gap:12px; padding:12px 14px; border-radius:12px; background:#090f1f; border:1px solid #1e293b; }
  .avatar { width:36px; height:36px; border-radius:10px; background:linear-gradient(135deg,#7c3aed,#06b6d4); color:#fff; display:flex; align-items:center; justify-content:center; font-weight:800; font-size:13px; flex-shrink:0; }
  .body { min-width:0; flex:1; }
  .meta { display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:4px; }
  .author { font-weight:700; color:#f8fafc; font-size:13px; }
  .bot-tag { font-size:10px; font-weight:700; padding:1px 6px; border-radius:4px; background:#7c3aed; color:#fff; }
  .time { font-size:11px; color:#64748b; }
  .content { font-size:14px; line-height:1.55; color:#cbd5e1; word-break:break-word; }
  .atts { margin-top:8px; display:flex; flex-wrap:wrap; gap:8px; }
  .att-link { font-size:12px; color:#22d3ee; text-decoration:none; padding:3px 9px; border-radius:8px; background:rgba(6,182,212,0.12); border:1px solid rgba(6,182,212,0.35); }
  .section { padding:16px 24px; border-top:1px solid #1e293b; background:#070c1a; }
  .section h2 { margin:0 0 10px; font-size:13px; text-transform:uppercase; letter-spacing:1px; color:#a78bfa; }
  .timeline { display:flex; flex-direction:column; gap:6px; font-size:12px; color:#cbd5e1; }
  .ev-action { font-family:monospace; color:#22d3ee; font-weight:700; }
  .empty { text-align:center; padding:32px; color:#94a3b8; font-size:14px; }
  .footer { padding:14px 24px; border-top:1px solid #1e293b; font-size:12px; color:#64748b; display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px; }
</style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <div class="header">
        <div class="eyebrow">🛡️ CARDOSO TICKETS · Authorized Staff Transcript</div>
        <h1>${escapeHtml(numTag)} (${escapeHtml(ticket.id)}) — ${escapeHtml(ticket.subject)}</h1>
        <div class="sub">Support Made Simple. Communities Made Stronger.</div>
        <div class="pills">
          <span class="pill">Server: ${escapeHtml(guildName)}</span>
          <span class="pill">Department: ${escapeHtml(ticket.department)}</span>
          <span class="pill">Status: ${escapeHtml(ticket.status)}</span>
          <span class="pill">Priority: ${escapeHtml(prio.label)}</span>
          <span class="pill">Creator: ${escapeHtml(ticket.creatorUsername || ticket.creatorDiscordId)}</span>
          ${ticket.assigneeUsername || ticket.assigneeDiscordId ? `<span class="pill">Staff: ${escapeHtml(ticket.assigneeUsername || ticket.assigneeDiscordId || '')}</span>` : ''}
          ${ticket.reportedTarget ? `<span class="pill">Reported: ${escapeHtml(ticket.reportedTarget)}</span>` : ''}
          ${ticket.reportReason ? `<span class="pill">Reason: ${escapeHtml(ticket.reportReason)}</span>` : ''}
          ${ticket.feedbackRating ? `<span class="pill">Rating: ${ticket.feedbackRating}/5 ★</span>` : ''}
          ${ticket.closeReason ? `<span class="pill">Close Reason: ${escapeHtml(ticket.closeReason)}</span>` : ''}
          <span class="pill">Opened: ${escapeHtml(ticket.createdAt.slice(0, 19).replace('T', ' '))} UTC</span>
          ${ticket.closedAt ? `<span class="pill">Closed: ${escapeHtml(ticket.closedAt.slice(0, 19).replace('T', ' '))} UTC</span>` : ''}
        </div>
      </div>
      <div class="messages">${rows}</div>
      ${activityRows}
      <div class="footer">
        <span>CARDOSO TICKETS · Powered by CARDOSO BOTS</span>
        <span>${messages.length} message(s) archived</span>
      </div>
    </div>
  </div>
</body>
</html>`;
}
