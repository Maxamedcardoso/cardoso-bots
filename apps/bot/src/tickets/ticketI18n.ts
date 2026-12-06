import type { TicketDepartmentConfig, TicketLanguage } from '@cardoso/shared';

export interface TicketLocaleStrings {
  brandHeader: string;
  tagline: string;
  panelDefaultTitle: string;
  panelDefaultDesc: string;
  availableDepartments: string;
  selectPlaceholder: string;
  privateNoticeTitle: string;
  privateNoticeBody: string;
  routingNoticeTitle: string;
  routingNoticeBody: (maxOpen: number) => string;
  panelFooter: string;
  statusOpen: string;
  statusClaimed: string;
  statusPending: string;
  statusClosed: string;
  btnClaim: string;
  btnUnclaim: string;
  btnPending: string;
  btnResumeOpen: string;
  btnPriority: string;
  btnNote: string;
  btnTranscript: string;
  btnClose: string;
  btnReopen: string;
  btnDelete: string;
  btnAiAssist: string;
  fieldStatus: string;
  fieldDepartment: string;
  fieldPriority: string;
  fieldOpenedBy: string;
  fieldAssignedStaff: string;
  fieldCreated: string;
  fieldUpdated: string;
  fieldSubject: string;
  fieldDetails: string;
  fieldReportedTarget: string;
  fieldReportReason: string;
  fieldEvidence: string;
  fieldRating: string;
  fieldStaffNotes: string;
  unassigned: string;
  pendingRating: string;
  staffOnlyError: string;
  closedNotice: (ticketId: string, actorId: string) => string;
  ratePrompt: (creatorId: string) => string;
  inactivityReminder: (creatorId: string, hours: number) => string;
  autoClosedReason: (hours: number) => string;
}

const EN_STRINGS: TicketLocaleStrings = {
  brandHeader: 'CARDOSO TICKETS · Professional Support System',
  tagline: 'Support Made Simple. Communities Made Stronger.',
  panelDefaultTitle: 'CARDOSO TICKETS — Professional Support System',
  panelDefaultDesc:
    'Support Made Simple. Communities Made Stronger.\nSelect a department below to open a private, encrypted-access support ticket with our team.',
  availableDepartments: 'Select a Department',
  selectPlaceholder: '🎫 Choose a support department...',
  privateNoticeTitle: '🛡️ Private & Confidential',
  privateNoticeBody: 'Only you and authorized staff can view your ticket.',
  routingNoticeTitle: '⚡ Fast Staff Routing',
  routingNoticeBody: (max) => `Up to **${max}** active ticket(s) per member.`,
  panelFooter: 'CARDOSO TICKETS · Powered by CARDOSO BOTS',
  statusOpen: '🟢 OPEN',
  statusClaimed: '🔵 CLAIMED',
  statusPending: '🟡 PENDING',
  statusClosed: '🔒 CLOSED',
  btnClaim: 'Claim',
  btnUnclaim: 'Unclaim',
  btnPending: 'Pending',
  btnResumeOpen: 'Resume',
  btnPriority: 'Priority',
  btnNote: 'Staff Note',
  btnTranscript: 'Transcript',
  btnClose: 'Close',
  btnReopen: 'Reopen',
  btnDelete: 'Delete Channel',
  btnAiAssist: 'AI Assist',
  fieldStatus: '📌 Status',
  fieldDepartment: '🗂️ Department',
  fieldPriority: '⚡ Priority',
  fieldOpenedBy: '👤 Opened By',
  fieldAssignedStaff: '🛡️ Assigned Staff',
  fieldCreated: '🕒 Created',
  fieldUpdated: '🔄 Last Updated',
  fieldSubject: '📝 Subject',
  fieldDetails: '📋 Details',
  fieldReportedTarget: '🎯 Reported User',
  fieldReportReason: '⚖️ Report Reason',
  fieldEvidence: '📎 Evidence / Link',
  fieldRating: '⭐ Feedback',
  fieldStaffNotes: '🔒 Staff Notes',
  unassigned: '_Unassigned_',
  pendingRating: '_Pending_',
  staffOnlyError: '⛔ Only authorized support staff can perform this action.',
  closedNotice: (id, actor) => `🔒 Ticket **${id}** has been closed by <@${actor}>.`,
  ratePrompt: (creator) => `<@${creator}>, how was our support? Tap a star (**1–5 ⭐**) below:`,
  inactivityReminder: (creator, hrs) =>
    `⏰ Gentle reminder for <@${creator}>: this ticket has been inactive for **${hrs}h**. Please reply if you still need assistance.`,
  autoClosedReason: (hrs) => `Automatically closed after ${hrs}h of inactivity`,
};

const SO_STRINGS: TicketLocaleStrings = {
  brandHeader: 'CARDOSO TICKETS · Nidaamka Caawimaadda Casriga ah',
  tagline: 'Caawimaad Fudud. Bulsho Xooggan.',
  panelDefaultTitle: 'CARDOSO TICKETS — Xarunta Caawimaadda',
  panelDefaultDesc:
    'Caawimaad Fudud. Bulsho Xooggan.\nHoos ka dooro qaybta ku habboon codsigaaga si laguu furo channel gaar ah oo adiga iyo maamulka keliya arkaan.',
  availableDepartments: 'Dooro Qaybta (Department)',
  selectPlaceholder: '🎫 Dooro qaybta aad u baahan tahay...',
  privateNoticeTitle: '🛡️ Qarsoodi & Ammaan',
  privateNoticeBody: 'Adiga iyo shaqaalaha la oggol yahay keliya ayaa arka.',
  routingNoticeTitle: '⚡ Jawaab Degdeg ah',
  routingNoticeBody: (max) => `Ilaa **${max}** ticket oo furan qofkiiba.`,
  panelFooter: 'CARDOSO TICKETS · Waxaa dhisay CARDOSO BOTS',
  statusOpen: '🟢 FURAN (OPEN)',
  statusClaimed: '🔵 LA QABTAY (CLAIMED)',
  statusPending: '🟡 SUGAYA (PENDING)',
  statusClosed: '🔒 XIRAN (CLOSED)',
  btnClaim: 'Qabo (Claim)',
  btnUnclaim: 'Sii daa',
  btnPending: 'Sugaya',
  btnResumeOpen: 'Sii wad',
  btnPriority: 'Degdeg',
  btnNote: 'Qoraal Staff',
  btnTranscript: 'Transcript',
  btnClose: 'Xir (Close)',
  btnReopen: 'Dib u fur',
  btnDelete: 'Tirtir Channel',
  btnAiAssist: 'Caawiye AI',
  fieldStatus: '📌 Xaaladda',
  fieldDepartment: '🗂️ Qaybta',
  fieldPriority: '⚡ Degdegga',
  fieldOpenedBy: '👤 Fure',
  fieldAssignedStaff: '🛡️ Shaqaalaha',
  fieldCreated: '🕒 La Furay',
  fieldUpdated: '🔄 Cusboonaysiin',
  fieldSubject: '📝 Mawduuca',
  fieldDetails: '📋 Faahfaahin',
  fieldReportedTarget: '🎯 Qofka la Warbixiyay',
  fieldReportReason: '⚖️ Sababta Warbixinta',
  fieldEvidence: '📎 Caddeyn / Link',
  fieldRating: '⭐ Qiimayn',
  fieldStaffNotes: '🔒 Qoraallada Staff-ka',
  unassigned: '_Lama qaban weli_',
  pendingRating: '_Sugaya_',
  staffOnlyError: '⛔ Shaqaalaha la oggol yahay keliya ayaa samayn kara falkan.',
  closedNotice: (id, actor) => `🔒 Ticket **${id}** waxaa xiray <@${actor}>.`,
  ratePrompt: (creator) => `<@${creator}>, sidee u aragtay adeeggeenna? Riix xiddig (**1–5 ⭐**) hoos:`,
  inactivityReminder: (creator, hrs) =>
    `⏰ Xasuusin <@${creator}>: ticket-kan wuxuu aamusnaa **${hrs} saac**. Fadlan jawaab haddii aad weli caawimaad u baahan tahay.`,
  autoClosedReason: (hrs) => `Si toos ah ayaa loo xiray kadib ${hrs} saac oo aamusnaan ah`,
};

const AR_STRINGS: TicketLocaleStrings = {
  brandHeader: 'CARDOSO TICKETS · نظام الدعم الاحترافي',
  tagline: 'دعم بسيط. مجتمعات أقوى.',
  panelDefaultTitle: 'CARDOSO TICKETS — مركز الدعم الفني',
  panelDefaultDesc:
    'دعم بسيط. مجتمعات أقوى.\nاختر القسم المناسب أدناه لفتح تذكرة خاصة وآمنة مع فريق الإدارة.',
  availableDepartments: 'الأقسام المتاحة',
  selectPlaceholder: '🎫 اختر قسم الدعم لفتح تذكرة...',
  privateNoticeTitle: '🛡️ خاص وسري',
  privateNoticeBody: 'أنت وفريق الإدارة المصرح لهم فقط يمكنهم رؤية التذكرة.',
  routingNoticeTitle: '⚡ استجابة سريعة',
  routingNoticeBody: (max) => `حتى **${max}** تذكرة نشطة لكل عضو.`,
  panelFooter: 'CARDOSO TICKETS · مدعوم من CARDOSO BOTS',
  statusOpen: '🟢 مفتوحة',
  statusClaimed: '🔵 مستلمة',
  statusPending: '🟡 قيد الانتظار',
  statusClosed: '🔒 مغلقة',
  btnClaim: 'استلام',
  btnUnclaim: 'إلغاء الاستلام',
  btnPending: 'انتظار',
  btnResumeOpen: 'استئناف',
  btnPriority: 'الأولوية',
  btnNote: 'ملاحظة',
  btnTranscript: 'السجل',
  btnClose: 'إغلاق',
  btnReopen: 'إعادة فتح',
  btnDelete: 'حذف القناة',
  btnAiAssist: 'مساعد AI',
  fieldStatus: '📌 الحالة',
  fieldDepartment: '🗂️ القسم',
  fieldPriority: '⚡ الأولوية',
  fieldOpenedBy: '👤 صاحب التذكرة',
  fieldAssignedStaff: '🛡️ المشرف المسؤول',
  fieldCreated: '🕒 وقت الفتح',
  fieldUpdated: '🔄 آخر تحديث',
  fieldSubject: '📝 الموضوع',
  fieldDetails: '📋 التفاصيل',
  fieldReportedTarget: '🎯 المبلغ عنه',
  fieldReportReason: '⚖️ سبب البلاغ',
  fieldEvidence: '📎 الدليل / الرابط',
  fieldRating: '⭐ التقييم',
  fieldStaffNotes: '🔒 ملاحظات الإدارة',
  unassigned: '_غير مستلمة_',
  pendingRating: '_بانتظار التقييم_',
  staffOnlyError: '⛔ هذا الإجراء متاح فقط لفريق الإدارة والدعم.',
  closedNotice: (id, actor) => `🔒 تم إغلاق التذكرة **${id}** بواسطة <@${actor}>.`,
  ratePrompt: (creator) => `<@${creator}>، كيف كان مستوى الدعم؟ اختر تقييمك (**1–5 ⭐**) أدناه:`,
  inactivityReminder: (creator, hrs) =>
    `⏰ تذكير لـ <@${creator}>: هذه التذكرة غير نشطة منذ **${hrs} ساعة**. يرجى الرد إذا كنت لا تزال بحاجة إلى مساعدة.`,
  autoClosedReason: (hrs) => `تم الإغلاق تلقائياً بعد ${hrs} ساعة من عدم النشاط`,
};

export function normalizeTicketLanguage(raw?: string | null): TicketLanguage {
  const lower = (raw ?? 'en').trim().toLowerCase();
  if (lower === 'so' || lower === 'ar') return lower;
  return 'en';
}

export function getTicketLocale(lang?: TicketLanguage | string | null): TicketLocaleStrings {
  const normalized = normalizeTicketLanguage(lang);
  if (normalized === 'so') return SO_STRINGS;
  if (normalized === 'ar') return AR_STRINGS;
  return EN_STRINGS;
}

export function getDefaultDepartments(lang?: TicketLanguage | string | null): TicketDepartmentConfig[] {
  const l = normalizeTicketLanguage(lang);
  if (l === 'so') {
    return [
      {
        id: 'caawinaad',
        name: 'Caawinaad',
        emoji: '🎫',
        description: 'Caawimaad guud iyo su’aalo',
        formType: 'general',
        channelPrefix: 'caawinaad',
      },
      {
        id: 'report-player',
        name: 'Report Player',
        emoji: '🚨',
        description: 'Warbixi ciyaaryahan jabiyay sharciga',
        formType: 'report-player',
        channelPrefix: 'report-player',
      },
      {
        id: 'report-leader',
        name: 'Report Leader',
        emoji: '🛡️',
        description: 'Warbixi hoggaamiye server (sir)',
        formType: 'report-leader',
        channelPrefix: 'report-leader',
        restrictedToHighStaff: true,
      },
      {
        id: 'report-admin',
        name: 'Report Admin',
        emoji: '⚠️',
        description: 'Warbixi maamule / admin (sir sare)',
        formType: 'report-admin',
        channelPrefix: 'report-admin',
        restrictedToHighStaff: true,
      },
    ];
  }

  if (l === 'ar') {
    return [
      {
        id: 'caawinaad',
        name: 'Caawinaad',
        emoji: '🎫',
        description: 'الدعم العام والأسئلة والمساعدة',
        formType: 'general',
        channelPrefix: 'support',
      },
      {
        id: 'report-player',
        name: 'Report Player',
        emoji: '🚨',
        description: 'الإبلاغ عن لاعب مخالف',
        formType: 'report-player',
        channelPrefix: 'report-player',
      },
      {
        id: 'report-leader',
        name: 'Report Leader',
        emoji: '🛡️',
        description: 'الإبلاغ عن قائد في السيرفر (سري)',
        formType: 'report-leader',
        channelPrefix: 'report-leader',
        restrictedToHighStaff: true,
      },
      {
        id: 'report-admin',
        name: 'Report Admin',
        emoji: '⚠️',
        description: 'الإبلاغ عن مشرف أو إداري (سري جداً)',
        formType: 'report-admin',
        channelPrefix: 'report-admin',
        restrictedToHighStaff: true,
      },
    ];
  }

  return [
    {
      id: 'caawinaad',
      name: 'Caawinaad',
      emoji: '🎫',
      description: 'General support and questions',
      formType: 'general',
      channelPrefix: 'caawinaad',
    },
    {
      id: 'report-player',
      name: 'Report Player',
      emoji: '🚨',
      description: 'Report a player',
      formType: 'report-player',
      channelPrefix: 'report-player',
    },
    {
      id: 'report-leader',
      name: 'Report Leader',
      emoji: '🛡️',
      description: 'Report a server leader',
      formType: 'report-leader',
      channelPrefix: 'report-leader',
      restrictedToHighStaff: true,
    },
    {
      id: 'report-admin',
      name: 'Report Admin',
      emoji: '⚠️',
      description: 'Report an administrator',
      formType: 'report-admin',
      channelPrefix: 'report-admin',
      restrictedToHighStaff: true,
    },
  ];
}
