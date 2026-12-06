import type {
  TicketPriority,
  TicketRecordSummary,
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

export const TICKET_SELECT_DEPT_ID = 'cardoso_ticket_select_dept';
export const TICKET_BTN_OPEN_PREFIX = 'cardoso_ticket_open_dept:';
export const TICKET_MODAL_OPEN_PREFIX = 'cardoso_ticket_modal_open:';
export const TICKET_BTN_CLAIM_PREFIX = 'cardoso_ticket_claim:';
export const TICKET_BTN_PRIORITY_PREFIX = 'cardoso_ticket_priority:';
export const TICKET_BTN_TRANSCRIPT_PREFIX = 'cardoso_ticket_transcript:';
export const TICKET_BTN_CLOSE_PREFIX = 'cardoso_ticket_close:';
export const TICKET_MODAL_CLOSE_PREFIX = 'cardoso_ticket_modal_close:';
export const TICKET_BTN_REOPEN_PREFIX = 'cardoso_ticket_reopen:';
export const TICKET_BTN_DELETE_PREFIX = 'cardoso_ticket_delete:';
export const TICKET_BTN_RATE_PREFIX = 'cardoso_ticket_rate:';

export interface ParsedDepartment {
  name: string;
  slug: string;
  emoji: string;
  description: string;
  buttonStyle: ButtonStyle;
}

export function parseDepartments(raw: string | undefined): ParsedDepartment[] {
  const source = raw?.trim() || 'General, Technical, Reports, Billing';
  const items = source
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
  const finalNames = unique.length > 0 ? unique : ['General', 'Technical', 'Reports', 'Billing'];

  return finalNames.map((name) => {
    const lower = name.toLowerCase();
    const slug =
      lower
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 18) || 'support';

    if (/(tech|bug|farsamo|bot|error|dev|fix)/.test(lower)) {
      return {
        name,
        slug,
        emoji: '🛠️',
        description: 'Technical help, setup issues & troubleshooting',
        buttonStyle: ButtonStyle.Primary,
      };
    }
    if (/(report|abuse|appeal|ban|warbixin|dacwo|mod)/.test(lower)) {
      return {
        name,
        slug,
        emoji: '🚨',
        description: 'Member reports, moderation appeals & safety alerts',
        buttonStyle: ButtonStyle.Danger,
      };
    }
    if (/(bill|pay|vip|shop|order|lacag|donate|store)/.test(lower)) {
      return {
        name,
        slug,
        emoji: '💳',
        description: 'Billing questions, VIP perks & account orders',
        buttonStyle: ButtonStyle.Secondary,
      };
    }
    if (/(partner|collab|biz|business|sponsor|event)/.test(lower)) {
      return {
        name,
        slug,
        emoji: '🤝',
        description: 'Partnerships, sponsorships & community events',
        buttonStyle: ButtonStyle.Primary,
      };
    }
    if (/(general|help|support|caawimaad|guud|question)/.test(lower)) {
      return {
        name,
        slug,
        emoji: '💬',
        description: 'General questions, server roles & everyday support',
        buttonStyle: ButtonStyle.Success,
      };
    }
    return {
      name,
      slug,
      emoji: '🎫',
      description: `Open a private support ticket in ${name}`,
      buttonStyle: ButtonStyle.Secondary,
    };
  });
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

export function formatStars(rating: number): string {
  const clamped = Math.max(1, Math.min(5, Math.round(rating)));
  return `${'★'.repeat(clamped)}${'☆'.repeat(5 - clamped)} (${clamped}/5)`;
}

export function formatTicketWelcome(
  template: string,
  vars: { user: string; department: string; ticketId: string }
): string {
  const base =
    template?.trim() ||
    'Welcome {user}! Thank you for opening a **{department}** ticket (`{ticketId}`). Our staff team will respond shortly.';
  return base
    .replace(/\{user\}/gi, vars.user)
    .replace(/\{department\}/gi, vars.department)
    .replace(/\{ticketId\}/gi, vars.ticketId);
}

export function buildTicketLauncherEmbed(opts: {
  guildName: string;
  guildIconUrl?: string | null;
  title: string;
  description: string;
  departments: ParsedDepartment[];
  maxOpenPerUser: number;
}): EmbedBuilder {
  const deptLines = opts.departments
    .map((d) => `${d.emoji} **${d.name}** — ${d.description}`)
    .join('\n');

  const embed = new EmbedBuilder()
    .setColor(0x06b6d4)
    .setAuthor({
      name: `${opts.guildName} · Support Center`,
      ...(opts.guildIconUrl ? { iconURL: opts.guildIconUrl } : {}),
    })
    .setTitle(`🎫 ${opts.title}`)
    .setDescription(
      [
        opts.description,
        '',
        '**Available Departments**',
        deptLines,
      ].join('\n')
    )
    .addFields(
      {
        name: '🔒 Private & Secure',
        value: 'Only you and verified staff can view your ticket channel.',
        inline: true,
      },
      {
        name: '⚡ Fast Staff Routing',
        value: `Up to **${opts.maxOpenPerUser}** open ticket(s) per member.`,
        inline: true,
      }
    )
    .setFooter({ text: 'CARDOSO TICKETS · Select a department below to begin' })
    .setTimestamp();

  if (opts.guildIconUrl) {
    embed.setThumbnail(opts.guildIconUrl);
  }
  return embed;
}

export function buildTicketLauncherComponents(
  departments: ParsedDepartment[],
  style: 'dropdown' | 'buttons'
): ActionRowBuilder<ButtonBuilder | StringSelectMenuBuilder>[] {
  if (style === 'buttons') {
    const rows: ActionRowBuilder<ButtonBuilder>[] = [];
    const capped = departments.slice(0, 10);
    for (let i = 0; i < capped.length; i += 5) {
      const slice = capped.slice(i, i + 5);
      const row = new ActionRowBuilder<ButtonBuilder>();
      for (const dept of slice) {
        row.addComponents(
          new ButtonBuilder()
            .setCustomId(`${TICKET_BTN_OPEN_PREFIX}${dept.name}`)
            .setLabel(dept.name)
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
    .setPlaceholder('🎫 Choose a support department to open a ticket...')
    .addOptions(
      departments.slice(0, 10).map((d) =>
        new StringSelectMenuOptionBuilder()
          .setLabel(d.name)
          .setValue(d.name)
          .setDescription(d.description.slice(0, 100))
          .setEmoji(d.emoji)
      )
    );

  return [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu)];
}

export function buildTicketOpenModal(department: string): ModalBuilder {
  const safeDept = department.trim().slice(0, 32) || 'General';
  const modal = new ModalBuilder()
    .setCustomId(`${TICKET_MODAL_OPEN_PREFIX}${safeDept}`)
    .setTitle(`🎫 New ${safeDept} Ticket`.slice(0, 45));

  const subjectInput = new TextInputBuilder()
    .setCustomId('subject')
    .setLabel('Subject / Mawduuca')
    .setPlaceholder('Short summary (e.g. Role help, technical issue, appeal)')
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setMinLength(3)
    .setMaxLength(120);

  const detailsInput = new TextInputBuilder()
    .setCustomId('details')
    .setLabel('Details / Faahfaahin (Optional)')
    .setPlaceholder('Describe your issue clearly so staff can help you faster...')
    .setStyle(TextInputStyle.Paragraph)
    .setRequired(false)
    .setMaxLength(1000);

  const priorityInput = new TextInputBuilder()
    .setCustomId('priority')
    .setLabel('Priority: low, normal, high, urgent (Optional)')
    .setPlaceholder('normal')
    .setValue('normal')
    .setStyle(TextInputStyle.Short)
    .setRequired(false)
    .setMaxLength(12);

  modal.addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(subjectInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(detailsInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(priorityInput)
  );
  return modal;
}

export function buildTicketCloseModal(ticketId: string): ModalBuilder {
  const modal = new ModalBuilder()
    .setCustomId(`${TICKET_MODAL_CLOSE_PREFIX}${ticketId}`)
    .setTitle(`🔒 Close Ticket ${ticketId}`.slice(0, 45));

  const reasonInput = new TextInputBuilder()
    .setCustomId('reason')
    .setLabel('Close Reason / Sababta Xiridda (Optional)')
    .setPlaceholder('Issue resolved, answered, duplicate, etc.')
    .setStyle(TextInputStyle.Short)
    .setRequired(false)
    .setMaxLength(200);

  modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(reasonInput));
  return modal;
}

export function buildTicketControlEmbed(
  ticket: TicketRecordSummary,
  welcomeMessageTemplate?: string
): EmbedBuilder {
  const prio = getPriorityMeta(ticket.priority);
  const statusBadge =
    ticket.status === 'CLOSED'
      ? '🔒 CLOSED'
      : ticket.status === 'CLAIMED'
        ? '🔵 CLAIMED'
        : '🟢 OPEN';

  const embedColor =
    ticket.status === 'CLOSED'
      ? 0x64748b
      : prio.value === 'URGENT'
        ? 0xef4444
        : ticket.status === 'CLAIMED'
          ? 0x38bdf8
          : 0x10b981;

  const greeting = formatTicketWelcome(welcomeMessageTemplate ?? '', {
    user: `<@${ticket.creatorDiscordId}>`,
    department: ticket.department,
    ticketId: ticket.id,
  });

  const embed = new EmbedBuilder()
    .setColor(embedColor)
    .setAuthor({ name: `CARDOSO TICKETS · ${ticket.department}` })
    .setTitle(`🎫 Ticket ${ticket.id}`)
    .setDescription(
      ticket.status === 'CLOSED'
        ? `This ticket has been **closed** and archived.${
            ticket.closeReason ? `\n**Reason:** _${ticket.closeReason}_` : ''
          }`
        : greeting
    )
    .addFields(
      { name: '📌 Status', value: statusBadge, inline: true },
      { name: '🗂️ Department', value: ticket.department, inline: true },
      { name: '⚡ Priority', value: `${prio.emoji} ${prio.label}`, inline: true },
      {
        name: '👤 Opened By',
        value: `<@${ticket.creatorDiscordId}>`,
        inline: true,
      },
      {
        name: '🛡️ Assigned Staff',
        value: ticket.assigneeDiscordId ? `<@${ticket.assigneeDiscordId}>` : '_Unassigned_',
        inline: true,
      },
      {
        name: '⭐ Rating',
        value: ticket.feedbackRating ? formatStars(ticket.feedbackRating) : '_Pending_',
        inline: true,
      },
      {
        name: '📝 Subject',
        value: ticket.subject.slice(0, 250),
        inline: false,
      }
    )
    .setFooter({ text: `Ticket ID: ${ticket.id} · CARDOSO BOTS Support System` })
    .setTimestamp(new Date(ticket.createdAt));

  if (ticket.details?.trim()) {
    embed.addFields({
      name: '📋 Details',
      value: ticket.details.slice(0, 1000),
      inline: false,
    });
  }

  return embed;
}

export function buildTicketControlButtons(
  ticket: TicketRecordSummary
): ActionRowBuilder<ButtonBuilder> {
  if (ticket.status === 'CLOSED') {
    return new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(`${TICKET_BTN_REOPEN_PREFIX}${ticket.id}`)
        .setLabel('Reopen')
        .setEmoji('🔓')
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(`${TICKET_BTN_TRANSCRIPT_PREFIX}${ticket.id}`)
        .setLabel('Transcript')
        .setEmoji('📄')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(`${TICKET_BTN_DELETE_PREFIX}${ticket.id}`)
        .setLabel('Delete Channel')
        .setEmoji('🗑️')
        .setStyle(ButtonStyle.Danger)
    );
  }

  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`${TICKET_BTN_CLAIM_PREFIX}${ticket.id}`)
      .setLabel(ticket.status === 'CLAIMED' ? 'Re-Claim' : 'Claim')
      .setEmoji('🙋')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(`${TICKET_BTN_PRIORITY_PREFIX}${ticket.id}`)
      .setLabel('Priority')
      .setEmoji('⚡')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`${TICKET_BTN_TRANSCRIPT_PREFIX}${ticket.id}`)
      .setLabel('Transcript')
      .setEmoji('📄')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`${TICKET_BTN_CLOSE_PREFIX}${ticket.id}`)
      .setLabel('Close')
      .setEmoji('🔒')
      .setStyle(ButtonStyle.Danger)
  );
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
  return new EmbedBuilder()
    .setColor(0x0ea5e9)
    .setAuthor({ name: `${opts.guildName} · Ticket Archive` })
    .setTitle(`📄 Closed Ticket ${opts.ticket.id}`)
    .addFields(
      { name: '🗂️ Department', value: opts.ticket.department, inline: true },
      { name: '⚡ Priority', value: `${prio.emoji} ${prio.label}`, inline: true },
      { name: '💬 Messages', value: String(opts.messageCount), inline: true },
      { name: '👤 Creator', value: `<@${opts.ticket.creatorDiscordId}>`, inline: true },
      {
        name: '🛡️ Staff',
        value: opts.ticket.assigneeDiscordId ? `<@${opts.ticket.assigneeDiscordId}>` : '_Unassigned_',
        inline: true,
      },
      { name: '🔒 Closed By', value: `<@${opts.closedByDiscordId}>`, inline: true },
      { name: '📝 Subject', value: opts.ticket.subject.slice(0, 250), inline: false },
      ...(opts.ticket.closeReason
        ? [{ name: '🗒️ Close Reason', value: opts.ticket.closeReason, inline: false }]
        : []),
      ...(opts.ticket.feedbackRating
        ? [{ name: '⭐ Rating', value: formatStars(opts.ticket.feedbackRating), inline: true }]
        : [])
    )
    .setFooter({ text: 'CARDOSO TICKETS · Transcript attached below' })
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

export function buildTicketTranscriptHtml(
  ticket: TicketRecordSummary,
  guildName: string,
  messages: TicketTranscriptMessage[]
): string {
  const rows =
    messages.length === 0
      ? '<div class="empty">No chat messages were recorded in this ticket channel.</div>'
      : messages
          .map((m) => {
            const initials = (m.authorTag || 'U').slice(0, 2).toUpperCase();
            const badge = m.isBot ? '<span class="bot-tag">BOT</span>' : '';
            const safeBody = escapeHtml(m.content || '(attachment / embed)').replace(/\n/g, '<br/>');
            return `<div class="msg">
  <div class="avatar">${escapeHtml(initials)}</div>
  <div class="body">
    <div class="meta">
      <span class="author">${escapeHtml(m.authorTag)}</span>${badge}
      <span class="time">${escapeHtml(m.createdAt.slice(0, 19).replace('T', ' '))} UTC</span>
    </div>
    <div class="content">${safeBody}</div>
  </div>
</div>`;
          })
          .join('\n');

  const prio = getPriorityMeta(ticket.priority);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Transcript ${escapeHtml(ticket.id)} — ${escapeHtml(guildName)}</title>
<style>
  body { margin:0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background:#090d16; color:#e2e8f0; }
  .wrap { max-width:900px; margin:32px auto; padding:0 18px; }
  .card { background:#111827; border:1px solid #1e293b; border-radius:16px; overflow:hidden; box-shadow:0 20px 50px rgba(0,0,0,0.45); }
  .header { padding:24px 28px; background:linear-gradient(135deg,#083344,#0f172a); border-bottom:1px solid #1e293b; }
  .eyebrow { font-size:11px; text-transform:uppercase; letter-spacing:1.2px; color:#22d3ee; font-weight:700; }
  h1 { margin:6px 0 8px; font-size:22px; color:#fff; }
  .pills { display:flex; flex-wrap:wrap; gap:8px; margin-top:12px; }
  .pill { font-size:12px; padding:4px 10px; border-radius:999px; background:#0f172a; border:1px solid #334155; color:#cbd5e1; }
  .messages { padding:18px 24px; display:flex; flex-direction:column; gap:14px; }
  .msg { display:flex; gap:12px; padding:10px 12px; border-radius:12px; background:#0b1220; border:1px solid #1e293b; }
  .avatar { width:36px; height:36px; border-radius:10px; background:#164e63; color:#67e8f9; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:13px; flex-shrink:0; }
  .body { min-width:0; flex:1; }
  .meta { display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:4px; }
  .author { font-weight:700; color:#f8fafc; font-size:13px; }
  .bot-tag { font-size:10px; font-weight:700; padding:1px 6px; border-radius:4px; background:#4f46e5; color:#fff; }
  .time { font-size:11px; color:#64748b; }
  .content { font-size:14px; line-height:1.55; color:#cbd5e1; word-break:break-word; }
  .empty { text-align:center; padding:32px; color:#94a3b8; font-size:14px; }
  .footer { padding:14px 24px; border-top:1px solid #1e293b; font-size:12px; color:#64748b; display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px; }
</style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <div class="header">
        <div class="eyebrow">CARDOSO TICKETS · Archived Transcript</div>
        <h1>${escapeHtml(ticket.id)} — ${escapeHtml(ticket.subject)}</h1>
        <div class="pills">
          <span class="pill">Server: ${escapeHtml(guildName)}</span>
          <span class="pill">Department: ${escapeHtml(ticket.department)}</span>
          <span class="pill">Status: ${escapeHtml(ticket.status)}</span>
          <span class="pill">Priority: ${escapeHtml(prio.label)}</span>
          <span class="pill">Creator: ${escapeHtml(ticket.creatorUsername || ticket.creatorDiscordId)}</span>
          ${ticket.assigneeUsername || ticket.assigneeDiscordId ? `<span class="pill">Staff: ${escapeHtml(ticket.assigneeUsername || ticket.assigneeDiscordId || '')}</span>` : ''}
          ${ticket.feedbackRating ? `<span class="pill">Rating: ${ticket.feedbackRating}/5 ★</span>` : ''}
          ${ticket.closeReason ? `<span class="pill">Close Reason: ${escapeHtml(ticket.closeReason)}</span>` : ''}
        </div>
      </div>
      <div class="messages">${rows}</div>
      <div class="footer">
        <span>Generated by CARDOSO BOTS</span>
        <span>${messages.length} message(s) archived</span>
      </div>
    </div>
  </div>
</body>
</html>`;
}
