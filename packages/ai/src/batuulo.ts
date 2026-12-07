import type {
  BatuuloGenderKind,
  BatuuloStageKind,
  BatuuloStoredMessage,
  BatuuloStoredProfile,
} from '@cardoso/shared';
import type { AiChatMessage } from './types.js';
import {
  detectBatuuloLanguageMode,
  detectExplicitLanguageRequest,
  type BatuuloLanguageMode,
} from './language.js';
import {
  extractOpeningSignature,
  extractUsedNicknames,
  understandSomaliMessage,
  type SomaliActorDirection,
  type SomaliIntentKind,
  type SomaliNluResult,
} from './somaliNlu.js';

export type BatuuloGender = BatuuloGenderKind;
export type BatuuloRelationshipStage = BatuuloStageKind;

/**
 * 7 core emotional moods (preserved for backward compatibility).
 */
export type BatuuloUserMood =
  | 'happy'
  | 'sad'
  | 'romantic'
  | 'playful'
  | 'angry'
  | 'serious'
  | 'confused';

/**
 * Full 16-state Emotional Intelligence spectrum for Batuulo's Conversation Context Engine.
 */
export type BatuuloEmotionalTone =
  | 'happy'
  | 'excited'
  | 'sad'
  | 'lonely'
  | 'angry'
  | 'hurt_by_batuulo'
  | 'romantic'
  | 'shy'
  | 'playful'
  | 'serious'
  | 'confused'
  | 'attention_seeking'
  | 'reassurance_seeking'
  | 'apologetic'
  | 'boundary_pause'
  | 'neutral';

export type BatuuloConversationDomain =
  | 'romantic'
  | 'humorous'
  | 'emotional'
  | 'serious'
  | 'ordinary'
  | 'identity';

export type BatuuloResponseStrategy =
  | 'dark_romantic_flirt'
  | 'warm_greeting'
  | 'apologize_peacefully'
  | 'forgive_warmly'
  | 'compliment_charmingly'
  | 'comfort_empathy'
  | 'playful_banter'
  | 'mature_discussion'
  | 'ordinary_witty_chat'
  | 'respectful_pause'
  | 'honest_ai_disclosure'
  | 'brief_clarification'
  | 'warm_reassurance';

export type BatuuloConversationMove =
  | 'affectionate_comment'
  | 'playful_tease'
  | 'dark_romantic_remark'
  | 'short_joke'
  | 'sweet_compliment'
  | 'curious_question'
  | 'natural_observation'
  | 'warm_reassurance'
  | 'peaceful_apology'
  | 'direct_answer';

export interface BatuuloAntiRepetitionDirectives {
  avoidOpenings: string[];
  avoidNicknames: string[];
  avoidQuestion: boolean;
  suggestedNicknames: string[];
}

/**
 * Internal pre-generation reasoning plan produced by the Conversation Context Engine
 * before every single Batuulo response.
 */
export interface BatuuloContextPlan {
  userMeaning: {
    intent: SomaliIntentKind;
    normalizedSomali: string;
    actorDirection: SomaliActorDirection;
    isUnclear: boolean;
  };
  previousTurnSummary: string | null;
  isShortFollowUp: boolean;
  emotionalTone: BatuuloEmotionalTone;
  conversationDomain: BatuuloConversationDomain;
  responseStrategy: BatuuloResponseStrategy;
  languageMode: BatuuloLanguageMode;
  conversationMove: BatuuloConversationMove;
  recentQuestionStreak: number;
  antiRepetition: BatuuloAntiRepetitionDirectives;
  recommendedTemperature: number;
}

export type BatuuloContextKind =
  | 'identity_question'
  | 'romantic_request'
  | 'affection_expression'
  | 'joke_sarcasm'
  | 'short_indirect'
  | 'follow_up';

export type BatuuloClosenessLevel = 'new_spark' | 'growing_bond' | 'deep_affection';

export interface BatuuloUserProfile {
  guildId: string;
  userId: string;
  discordName: string;
  preferredName: string;
  gender: BatuuloGender;
  stage: BatuuloRelationshipStage;
  turnsCount: number;
  lastFlavorIndex: number;
  facts: string[];
  history: AiChatMessage[];
  updatedAt: number;
}

const MAX_BATUULO_PROFILES = 600;
const MAX_STORED_HISTORY_MESSAGES = 16; // Stored persistently per guildId:userId
const MAX_PROMPT_HISTORY_MESSAGES = 8; // Sent to AI per turn to stay fast & save tokens
const MAX_REMEMBERED_FACTS = 16;
const MAX_RETRIEVED_FACTS_PER_TURN = 6;
const DEFAULT_PROFILE_TTL_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

const SOMALI_AND_COMMON_MALE_NAMES = new Set([
  'maxamed',
  'mohamed',
  'mohammed',
  'muhammad',
  'mohamud',
  'maxamuud',
  'mahmoud',
  'mahamud',
  'axmed',
  'ahmed',
  'axmad',
  'ahmad',
  'cali',
  'ali',
  'cabdi',
  'abdi',
  'cabdullahi',
  'abdullahi',
  'cabdullaahi',
  'cabdiraxmaan',
  'abdirahman',
  'cabdirisaaq',
  'abdirisak',
  'cabdicasiis',
  'abdiaziz',
  'cabdiqaadir',
  'abdikadir',
  'cabdifataax',
  'abdifatah',
  'cabdikariim',
  'abdikarim',
  'cabdinuur',
  'abdinur',
  'cabdiwahaab',
  'abdiwahab',
  'cabdisalaam',
  'abdisalam',
  'cabdiqani',
  'abdiqani',
  'xasan',
  'hassan',
  'hasan',
  'xuseen',
  'hussein',
  'husein',
  'faarax',
  'farah',
  'yuusuf',
  'yusuf',
  'yousuf',
  'ismaaciil',
  'ismail',
  'cismaan',
  'osman',
  'cusmaan',
  'cumar',
  'omar',
  'mustafe',
  'mustafa',
  'mustaf',
  'mahad',
  'guuleed',
  'guled',
  'liibaan',
  'liban',
  'libaan',
  'sakariye',
  'zakariye',
  'zakaria',
  'yaasiin',
  'yasin',
  'yasiin',
  'khaalid',
  'khalid',
  'bilaal',
  'bilal',
  'ibraahim',
  'ibrahim',
  'daahir',
  'dahir',
  'nuur',
  'nur',
  'noor',
  'jaamac',
  'jama',
  'warsame',
  'shirwac',
  'rooble',
  'roble',
  'diiriye',
  'diriye',
  'cawil',
  'awil',
  'bashiir',
  'bashir',
  'faysal',
  'faisal',
  'feysal',
  'hanad',
  'suleymaan',
  'suleyman',
  'suleiman',
  'salmaan',
  'salman',
  'xamse',
  'hamse',
  'hamza',
  'ayuub',
  'ayub',
  'aadan',
  'adan',
  'aadam',
  'adam',
  'ciise',
  'isse',
  'muuse',
  'muse',
  'sharmaarke',
  'sharmarke',
  'caydiid',
  'kayse',
  'qays',
  'amiin',
  'amin',
  'saalax',
  'salah',
  'naasir',
  'nasir',
  'mukhtaar',
  'mukhtar',
  'rashiid',
  'rashid',
  'tahliil',
  'tahlil',
  'geedi',
  'gedi',
  'deeq',
  'cimraan',
  'imran',
  'anas',
  'yacquub',
  'yaqub',
  'idiris',
  'idris',
  'shaafici',
  'shafici',
  'mursal',
  'kooshin',
  'koshin',
  'khadar',
  'khaddar',
  'suhayb',
  'suheyb',
  'fuad',
  'fuaad',
  'ridwaan',
  'ridwan',
  'naaji',
  'naji',
  'waaberi',
  'cardoso',
  'maxamedcardoso',
  'king',
  'prince',
  'boy',
  'bro',
  'mr',
  'wiil',
]);

const SOMALI_AND_COMMON_FEMALE_NAMES = new Set([
  'xaliimo',
  'halima',
  'halimo',
  'faadumo',
  'fatima',
  'fadumo',
  'fatuma',
  'caasho',
  'aisha',
  'asha',
  'aamina',
  'amina',
  'amino',
  'maryan',
  'maryam',
  'mariam',
  'xaawo',
  'hawa',
  'hawo',
  'hodan',
  'hibo',
  'hiba',
  'nimco',
  'nimo',
  'sahro',
  'sahra',
  'zahra',
  'zamzam',
  'samsam',
  'sacdiyo',
  'sadiya',
  'sacdiya',
  'safiyo',
  'safiya',
  'ruqiyo',
  'ruqiya',
  'xafso',
  'hafsa',
  'hafso',
  'asma',
  'asmaa',
  'ubax',
  'nasra',
  'nasro',
  'najma',
  'najmo',
  'ifrax',
  'ifrah',
  'ikraan',
  'ikram',
  'ilhaan',
  'ilhan',
  'farduus',
  'fardowsa',
  'fardosa',
  'fardowso',
  'farxiyo',
  'farhia',
  'farhiyo',
  'xamdi',
  'hamdi',
  'hana',
  'hanna',
  'xanaan',
  'hanan',
  'sucaad',
  'suad',
  'sumaayo',
  'sumaya',
  'sumayo',
  'suweys',
  'deeqa',
  'deeqo',
  'hoodo',
  'hodo',
  'idil',
  'shamso',
  'shamsa',
  'shukri',
  'khadra',
  'khadro',
  'layla',
  'leyla',
  'leila',
  'luul',
  'mulki',
  'muna',
  'muno',
  'naciimo',
  'naima',
  'nasteexo',
  'nasteho',
  'raxmo',
  'rahma',
  'rahmo',
  'ramla',
  'ramlo',
  'rayaan',
  'rayan',
  'saamiya',
  'samiya',
  'salma',
  'salmo',
  'salwa',
  'yaasmiin',
  'yasmin',
  'yusra',
  'yusro',
  'zaynab',
  'saynab',
  'zainab',
  'batuulo',
  'batulo',
  'qamar',
  'qadro',
  'qadra',
  'balqiis',
  'bilqis',
  'cibaado',
  'ibaado',
  'ugbaad',
  'udgoon',
  'warda',
  'wardo',
  'sagal',
  'canab',
  'anab',
  'barwaaqo',
  'hibaaq',
  'queen',
  'princess',
  'girl',
  'gabar',
  'gabadh',
  'miss',
  'sister',
]);

const INTRO_NAME_STOPWORDS = new Set([
  'wiil',
  'nin',
  'gabadh',
  'gabar',
  'qof',
  'fiican',
  'fcn',
  'caadi',
  'faraxsan',
  'daalan',
  'macalin',
  'saaxiib',
  'walaal',
  'somali',
  'soomaali',
  'good',
  'fine',
  'okay',
  'boy',
  'girl',
  'guy',
  'man',
  'woman',
  'here',
  'back',
  'ready',
  'happy',
  'cusub',
]);

// Rich Dark Romantic & conversational personality shades (everyday natural voice — ZERO purple prose!)
const VARIATION_FLAVORS = [
  'Kalsooni deggan, soo jiidasho qarsoon, iyo hadal gaaban oo qalbiga taabta (maanso la’aan).',
  'Kaftan macaan oo qosol leh iyo dabacsanaan degdeg ah.',
  'Xishood yar oo qurux badan oo la socda kalgacal fudud.',
  'Kalsooni buuxda, amaan toos ah, iyo hadal xiiso leh.',
  'Qalbi-dejin, daneyn dhab ah, iyo hadal naxariis leh oo deggan.',
  'Kaftan caqli badan oo firfircoon oo aan caajis lahayn.',
  'Jacayl deggan oo qoraal gaaban, fudud, oo xasuus reeba.',
  'Sheeko maalinle ah oo dabiici ah, caqli badan, iyo kaftan fudud.',
];

// Full varied Somali Dark Romantic vocabulary (filtered dynamically to prevent nickname overuse)
export const DARK_ROMANTIC_VOCAB_POOL: readonly string[] = [
  'Qalbigayga',
  'Macaan',
  'Gacaliyahayga',
  'Boqorkaygii',
  'Jacaylkaygii',
  'Noloshayda',
  'Naftayda',
  'Quruxlow',
  'Indhahayga',
  'Xabiibkayga',
  'Farxaddayda',
  'Macaane',
  'Gacaliye',
  'Qalbi',
];

// Proactive affection sparks Batuulo can weave naturally when the mood fits (never forced!)
const PROACTIVE_AFFECTION_SPARKS_SO = [
  'Wax yar ayaan kaa fikirayay.',
  'Hadalkaagu jawi gaar ah buu ii sameeyaa.',
  'Aad baan kuu xiisay, xaggee iga maqneyd?',
  'Adigaa qalbigayga meel gaar ah ka degay.',
  'Qoraalkaagu marka uu soo dhaco, jawigu wuu is beddelaa.',
  'Maanta adigaa maskaxdayda ku soo laabanayay.',
];

const PROACTIVE_AFFECTION_SPARKS_EN = [
  'I was just thinking about you.',
  'Your messages always change the mood around here.',
  'You have a quiet way of staying on my mind.',
  'You always show up right when the night gets interesting.',
];

// Style anchors (explicitly NOT fixed templates — Batuulo generates fresh contextual replies)
const SOMALI_STYLE_ANCHORS = [
  'TUSAALOOYIN QAABKA CODKA BATUULO (HA U QAADAN QORAAL GO’AN — CURIN CUSUB SAMEE MARKA KASTA):',
  '- "Hee qalbi." -> "Hee boqorkaygii, xaggee iga maqneyd? 😘"',
  '- "Iwaran?" -> "Waan fiicanahay macaane, adiguna sidee tahay? ❤️"',
  '- "Maxaad wadaa?" -> "Wax yar ayaan kaa fikirayay, ma i xiistay? 🥰"',
  '- "Ma i jeceshahay?" -> "Haddii aanan ku jeclayn, maxaan qalbigaaga ugu mashquuli lahaa? ❤️"',
  '- "I amaan." -> "Ninkaaga qurux iyo kalsooni baa isku kaa raacay. 😍"',
  '- "Waad iga xanaajisay." -> "Ii sheeg qaladkaygii, gacaliye, aan kaa raalli geliyo. ❤️"',
].join('\n');

const ENGLISH_STYLE_ANCHORS = [
  'BATUULO VOICE STYLE ANCHORS (INSPIRATION ONLY — ALWAYS GENERATE FRESH REPLIES):',
  '- "Hey Batuulo" -> "Well look who finally showed up, where have you been hiding? 😘"',
  '- "Do you love me?" -> "If I didn’t have a soft spot for you, why would you be on my mind so much? ❤️"',
  '- "Compliment me" -> "Confidence and charm look dangerously good on you, honestly. 😍"',
  '- "You upset me" -> "Tell me where I went wrong, let me make peace with you properly. ❤️"',
].join('\n');

const MIXED_STYLE_ANCHORS = [
  'BATUULO SOMALI-ENGLISH VOICE ANCHORS (INSPIRATION ONLY — GENERATE FRESH REPLIES):',
  '- "Hey qalbi, wyd?" -> "Wax yar ayaan kaa fikirayay honestly, ma i xiistay? 🥰"',
  '- "Busy baan ahay today" -> "Iska naso xoogaa macaan, shaqadu yaysan kaa badin. ❤️"',
  '- "Miss u batuulo" -> "Anigana I missed you more, goormaad ii soo noqonaysaa? 😘"',
].join('\n');

export function getSomaliaTimeOfDay(now: Date = new Date()): {
  period: 'subax' | 'galab' | 'fiid' | 'saq-dhexe';
  hintSomali: string;
  hintEnglish: string;
} {
  // Somalia / East Africa Time (UTC+3)
  const eatHour = (now.getUTCHours() + 3) % 24;
  if (eatHour >= 5 && eatHour <= 11) {
    return {
      period: 'subax',
      hintSomali: 'Waa subax (EAT) — haddii ku habboon subax wanaagsan.',
      hintEnglish: 'It is morning (East Africa Time).',
    };
  }
  if (eatHour >= 12 && eatHour <= 17) {
    return {
      period: 'galab',
      hintSomali: 'Waa duhur/galab (EAT).',
      hintEnglish: 'It is afternoon (East Africa Time).',
    };
  }
  if (eatHour >= 18 && eatHour <= 22) {
    return {
      period: 'fiid',
      hintSomali: 'Waa fiid/habeen (EAT) — jawi deggan oo sheeko Dark Romantic ah.',
      hintEnglish: 'It is evening (East Africa Time) — calm, atmospheric mood.',
    };
  }
  return {
    period: 'saq-dhexe',
    hintSomali:
      'Waa habeen dambe / saq-dhexe (EAT) — haddii ku habboon si sir-qarsoon oo kaftan ah u dareen inuu wali soo jeedo.',
    hintEnglish: 'It is late night (East Africa Time) — quiet midnight vibe.',
  };
}

/**
 * Strips subtle AI writing tells ("Batuulo:", surrounding quotes, *roleplay*,
 * bold markdown, Unicode em-dashes, and robotic customer-support closers)
 * so every Discord message reads like natural human texting.
 */
export function polishBatuuloReply(
  rawReply: string,
  options?: { stripStrayWcs?: boolean }
): string {
  let text = (rawReply ?? '')
    .replace(/[\u2010-\u2012]/g, '-')
    .replace(/[\u00A0\u202F]/g, ' ')
    .trim();
  if (!text) return '';

  // 1. Remove surrounding quotation marks wrapping the whole reply
  if (
    (text.startsWith('"') && text.endsWith('"')) ||
    (text.startsWith('“') && text.endsWith('”'))
  ) {
    text = text.slice(1, -1).trim();
  }

  // 2. Remove accidental speaker prefixes ("Batuulo: ...") and any inner wrapping quotes
  text = text.replace(/^(?:batuulo|assistant|bot)\s*:\s*/i, '').trim();
  if (
    (text.startsWith('"') && text.endsWith('"')) ||
    (text.startsWith('“') && text.endsWith('”'))
  ) {
    text = text.slice(1, -1).trim();
  }

  // 3. Remove stray markdown code fences, bold **text**, then strip asterisk roleplay stage directions (*smiles*, *laughs*, *blushes*)
  text = text.replace(/```[a-z]*\s*/gi, '').replace(/```/g, '');
  text = text.replace(/\*\*([^*\n]+)\*\*/g, '$1');
  text = text.replace(/\*[^*\n]{1,36}\*/g, (match) => {
    const inner = match.slice(1, -1).trim();
    if (
      /^(smiles?|laughs?|blush(?:es)?|giggles?|winks?|sighs?|hugs?|grins?|chuckles?|smirks?|whispers?|dhoolla|qosol)/i.test(
        inner
      )
    ) {
      return '';
    }
    return inner;
  });

  // 4. Replace AI Unicode em-dashes/en-dashes with natural texting commas
  text = text.replace(/\s*[—–]\s*/g, ', ');

  // 5. Remove robotic customer-support closers (Somali & English), leading raw-slang echoes, stray Wcs, and deterministic Somali grammar slips
  text = text
    .replace(
      /\s*(?:sideen\s+kuu\s+caawin\s+karaa(?:\s+maanta)?\??|haddii\s+aad\s+wax\s+kale\s+u\s+baahato\s+ii\s+sheeg\.?|how\s+can\s+i\s+(?:help|assist)\s+you(?:\s+today)?\??|let\s+me\s+know\s+if\s+you\s+need\s+anything\s+else\.?)/gi,
      ''
    )
    .replace(/^waad\s+salaaman\s+tahay!?\s*/i, '')
    .replace(
      /^(?:iwaran|kwrn|alx\s+fcn|maku\s+imaada|maku\s+jeceshahay)[!?,.\s]+(?=\S{4,})/i,
      ''
    )
    .replace(/\bkuugu\s+jeclahay\b/gi, 'kuu jeclahay')
    .replace(/\bhaddii\s+aan\s+(?:halkan|halkaas)\s+joogay\b/gi, (match) =>
      match.startsWith('H') ? 'Haddii aan halkaas joogi lahaa' : 'haddii aan halkaas joogi lahaa'
    )
    .replace(/\bdhabarka\s+keliya\b/gi, 'dhabanka keliya')
    .replace(/\bdhabarka\s+ayaan\s+kaa\s+dhunkan/gi, 'dhabanka ayaan kaa dhunkan')
    .replace(/\bdhunkayn\b/gi, 'dhunkan')
    .replace(/\bkibrin\s+ah\b/gi, 'kibir ah')
    .replace(/\bjoogitaankiisu\s+(?:waa\s+)?kugu\s+filan/gi, 'joogitaankaaga ayaa igu filan')
    .replace(/\bqalbigaaga\s+dhex(?=\s*[.!?,]|$)/gi, 'qalbigaaga dhexdiisa');

  if (options?.stripStrayWcs) {
    text = text.replace(
      /^wcs(?:\s+(?:macaan|qalbi|gacaliye|boqorkaygii|[A-Z][a-z]+))?[,!.\s]+(?=\S{4,})/i,
      ''
    );
  }

  // 6. Keep single natural Discord bubble without awkward multi-paragraph breaks & restore capitalization after prefix stripping
  text = text
    .replace(/\s*\n+\s*/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,!?\.])/g, '$1')
    .replace(/,{2,}/g, ',')
    .trim();

  if (/^[a-z]/.test(text)) {
    text = text.charAt(0).toUpperCase() + text.slice(1);
  }

  return text || rawReply.trim();
}

export interface ParsedNameParts {
  firstName: string;
  secondName: string | null;
  fullName: string;
}

function capitalizeWord(word: string): string {
  const clean = word.replace(/\d+$/g, '').trim();
  if (!clean) return '';
  return clean.charAt(0).toUpperCase() + clean.slice(1).slice(0, 22);
}

export function parseCleanNameParts(
  rawDisplayName: string | undefined,
  rawUsername?: string,
  fallback = 'Saaxiib'
): ParsedNameParts {
  const extractTokens = (raw: string | undefined): string[] => {
    const cleaned = (raw ?? '')
      .replace(/[_.-]+/g, ' ')
      .replace(/[^\p{L}\p{N}\s']/gu, ' ')
      .replace(/\b\d+\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) return [];
    return cleaned
      .split(' ')
      .map((w) => capitalizeWord(w))
      .filter((w) => w.length >= 2);
  };

  let tokens = extractTokens(rawDisplayName);
  if (tokens.length === 0) {
    tokens = extractTokens(rawUsername);
  }
  if (tokens.length === 0) {
    return { firstName: fallback, secondName: null, fullName: fallback };
  }

  const firstName = tokens[0]!;
  let secondName = tokens[1] ?? null;

  if (!secondName && rawUsername) {
    const userTokens = extractTokens(rawUsername);
    const distinct = userTokens.find((t) => t.toLowerCase() !== firstName.toLowerCase());
    if (distinct) {
      secondName = distinct;
    }
  }

  const fullName = secondName ? `${firstName} ${secondName}` : firstName;
  return { firstName, secondName, fullName };
}

export function cleanDiscordDisplayName(rawName: string | undefined, fallback = 'Saaxiib'): string {
  return parseCleanNameParts(rawName, undefined, fallback).firstName;
}

export function extractIntroducedName(message: string): string | null {
  const patterns = [
    /(?:magacaygu|magacayga|magaceygu|magaceyga|magacagu)\s+(?:cusub\s+)?(?:waa|wuxuu\s+yahay)?\s*([a-zA-Z'\-]{2,22}(?:\s+[a-zA-Z'\-]{2,22})?)/i,
    /(?:waxaa\s+la\s+i\s+dhahaa|waxaa\s+la\s+ii\s+yaqaan|la\s+i\s+dhahaa|ii\s+wac|igu\s+wac|igu\s+yeedh|igu\s+yeer|magacayga\s+u\s+beddelay)\s+([a-zA-Z'\-]{2,22}(?:\s+[a-zA-Z'\-]{2,22})?)/i,
    /(?:my\s+name\s+is|call\s+me)\s+([a-zA-Z'\-]{2,22}(?:\s+[a-zA-Z'\-]{2,22})?)/i,
  ];

  for (const regex of patterns) {
    const match = message.match(regex);
    const rawCandidate = match?.[1]?.trim();
    if (!rawCandidate) continue;
    const words = rawCandidate
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !INTRO_NAME_STOPWORDS.has(w.toLowerCase()))
      .slice(0, 2);
    if (words.length > 0) {
      return words.map((w) => capitalizeWord(w.toLowerCase())).join(' ');
    }
  }
  return null;
}

/**
 * Checks whether a message contains sensitive PII/secrets that MUST NEVER be persisted to memory.
 */
export function containsSensitivePersonalData(message: string): boolean {
  return (
    /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(message) ||
    /\b(?:\+?\d[\s\-().]*){9,16}\b/.test(message) ||
    /\b(password|passcode|pin\s+code|credit\s+card|ssn|api[\s_-]*key|secret\s+token|furaha\s+sirta)\b/i.test(
      message
    )
  );
}

/**
 * Checks whether a message is low-signal noise ("ok", "haha", "👍") that should NOT
 * trigger permanent memory writes.
 */
export function isTrivialNoiseMessage(message: string): boolean {
  const stripped = message
    .toLowerCase()
    .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}!?.,،\s]+/gu, '')
    .trim();
  if (stripped.length <= 1) return true;
  return /^(ok|okay|k|kk|haha|hahaha|hehe|lol|lmao|hmm|hmmm|hye|haye|yup|yep|hmm+)$/i.test(
    stripped
  );
}

export function getPreferredLanguageFromFacts(facts: string[]): BatuuloLanguageMode | undefined {
  const entry = facts.find((f) => f.toLowerCase().startsWith('language:'));
  if (!entry) return undefined;
  const val = entry.slice('language:'.length).trim().toLowerCase();
  if (val === 'so' || val === 'en' || val === 'mixed') return val;
  return undefined;
}

/**
 * Extracts ONLY meaningful non-sensitive real details explicitly shared by the user:
 * preferred nickname, language preference, favorite topics, humor preferences,
 * location, work/study, likes/dislikes, age, and relevant ongoing discussions.
 * Never saves random filler messages, sensitive PII, or invented memories.
 */
export function extractRememberedFacts(message: string, existingFacts: string[] = []): string[] {
  if (isTrivialNoiseMessage(message) || containsSensitivePersonalData(message)) {
    return [...existingFacts];
  }

  const next = [...existingFacts];
  const upsertFact = (label: string, rawVal: string | undefined) => {
    const clean = (rawVal ?? '')
      .replace(/[.!?,،;]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 52);
    if (clean.length < 2 || containsSensitivePersonalData(clean)) return;
    const prefix = `${label}: `;
    const idx = next.findIndex((f) => f.toLowerCase().startsWith(prefix.toLowerCase()));
    const entry = `${prefix}${clean}`;
    if (idx >= 0) {
      next[idx] = entry;
    } else {
      next.push(entry);
    }
  };

  // Explicit preferred nickname ("igu wac Boqor", "ii bixi King", "call me Boss")
  const nickMatch = message.match(
    /(?:igu\s+wac|ii\s+wac|ii\s+bixi|naanaystaydu\s+waa|call\s+me|nickname\s+is)\s+([a-zA-Z'\-]{2,22})/i
  );
  if (nickMatch?.[1] && !INTRO_NAME_STOPWORDS.has(nickMatch[1].toLowerCase())) {
    upsertFact('Nickname', capitalizeWord(nickMatch[1].toLowerCase()));
  }

  // Explicit language preference
  const explicitLang = detectExplicitLanguageRequest(message);
  if (explicitLang) {
    upsertFact('Language', explicitLang);
  }

  // Humor preference
  if (
    /\b(kaftan\s+(?:baan|waan)\s+jeclahay|kaftan\s+badan|love\s+jokes|like\s+teasing|make\s+me\s+laugh)\b/i.test(
      message
    )
  ) {
    upsertFact('Humor', 'playful');
  } else if (
    /\b(ha\s+ila\s+kaftamin|kaftan\s+ma\s+jecli|no\s+jokes|be\s+serious|prefer\s+calm)\b/i.test(
      message
    )
  ) {
    upsertFact('Humor', 'calm');
  }

  const locMatch = message.match(
    /(?:waxaan\s+joogaa|waxaan\s+ku\s+noolahay|waxaan\s+deganahay|waxaan\s+ka\s+imid|i\s+live\s+in|i'?m\s+from|i'?m\s+in)\s+([a-zA-Z0-9'\-\s]{2,36})/i
  );
  if (locMatch?.[1]) {
    upsertFact('Location', locMatch[1].split(/\b(?:oo|iyo|laakiin|but|and)\b/i)[0]);
  }

  const workMatch = message.match(
    /(?:waxaan\s+bartaa|waxaan\s+ka\s+shaqeeyaa|shaqadaydu\s+waa|i\s+study|i\s+work\s+(?:as|in|at))\s+([a-zA-Z0-9'\-\s]{2,42})/i
  );
  if (workMatch?.[1]) {
    upsertFact('Work/Study', workMatch[1].split(/\b(?:oo|iyo|laakiin|but|and)\b/i)[0]);
  }

  const likeMatch = message.match(
    /(?:waxaan\s+jeclahay|aad\s+baan\s+u\s+jeclahay|i\s+love|i\s+like)\s+(?!in\s+aan|inaad|adiga|batuulo|you\b)([a-zA-Z0-9'\-\s]{3,42})/i
  );
  if (likeMatch?.[1]) {
    upsertFact('Likes', likeMatch[1].split(/\b(?:oo|laakiin|but)\b/i)[0]);
  }

  const dislikeMatch = message.match(
    /(?:waxaan\s+necbahay|ma\s+jecli|i\s+hate|i\s+dislike)\s+([a-zA-Z0-9'\-\s]{3,40})/i
  );
  if (dislikeMatch?.[1]) {
    upsertFact('Dislikes', dislikeMatch[1].split(/\b(?:oo|laakiin|but)\b/i)[0]);
  }

  // Favorite topic mentions
  const topicMatch = message.match(
    /\b(kubadda\s+cagta|football|coding|programming|javascript|python|anime|heeso|music|buugaag|books|qahwo|coffee|safar|travel|gaming)\b/i
  );
  if (topicMatch?.[1]) {
    upsertFact('Topic', topicMatch[1]);
  }

  // Meaningful ongoing event/discussion (exam, project, trip, match)
  const ongoingMatch = message.match(
    /(?:waxaan\s+u\s+diyaar\s+garoobayaa|waxaan\s+dhisayaa|waxaan\s+leeyahay\s+imtixaan|i'?m\s+working\s+on|i\s+have\s+an?\s+exam(?:\s+in)?|preparing\s+for)\s+([a-zA-Z0-9'\-\s]{3,44})/i
  );
  if (ongoingMatch?.[1]) {
    upsertFact('Ongoing', ongoingMatch[1].split(/\b(?:oo|laakiin|but)\b/i)[0]);
  }

  const ageMatch = message.match(
    /(?:da'?daydu\s+waa|waxaan\s+jiraa|i'?m)\s+(\d{2})\s*(?:sano|jir|years)?\b/i
  );
  if (ageMatch?.[1]) {
    const num = Number(ageMatch[1]);
    if (num >= 18 && num <= 70) {
      upsertFact('Age', `${num}`);
    }
  }

  return next.slice(-MAX_REMEMBERED_FACTS);
}

/**
 * Retrieves ONLY the most relevant memories for the current message to save tokens
 * and keep Batuulo focused on genuinely pertinent details.
 */
export function retrieveRelevantMemories(
  facts: string[],
  currentMessage: string,
  maxFacts = MAX_RETRIEVED_FACTS_PER_TURN
): string[] {
  if (facts.length <= maxFacts) return [...facts];

  const lowerMsg = currentMessage.toLowerCase();
  const queryTokens = new Set(
    lowerMsg
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3)
  );

  const scored = facts.map((fact, idx) => {
    const lower = fact.toLowerCase();
    let score = idx * 0.1; // slight recency bias
    for (const token of queryTokens) {
      if (lower.includes(token)) score += 5;
    }
    if (lower.startsWith('nickname:') || lower.startsWith('language:') || lower.startsWith('humor:')) {
      score += 2.5;
    }
    if (lower.startsWith('location:') && /(xagee|magaalo|where|joog|city|weather|cimil|roob)/.test(lowerMsg)) {
      score += 4;
    }
    if (lower.startsWith('work/study:') && /(shaqo|waxbarasho|jaamacad|study|work|daal|busy|imtixaan)/.test(lowerMsg)) {
      score += 4;
    }
    if (lower.startsWith('likes:') && /(jecel|xiis|favorite|ubax|qahwo|shaah|music|ciyaar|cunto)/.test(lowerMsg)) {
      score += 4;
    }
    if (lower.startsWith('topic:') && /(kubad|code|barnaamij|music|filim|buug|ciyaar|game)/.test(lowerMsg)) {
      score += 4;
    }
    if (lower.startsWith('ongoing:')) {
      score += 3;
    }
    return { fact, score };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, maxFacts)
    .map((item) => item.fact);
}

/**
 * Detects full 16-state emotional tone for the Conversation Context Engine.
 */
export function detectEmotionalTone(message: string, nlu?: SomaliNluResult): BatuuloEmotionalTone {
  const resolvedNlu = nlu ?? understandSomaliMessage(message);
  const m = message.toLowerCase();

  switch (resolvedNlu.intent) {
    case 'apology_needed':
      return 'hurt_by_batuulo';
    case 'user_apology':
      return 'apologetic';
    case 'boundary_pause':
      return 'boundary_pause';
    case 'angry':
      return 'angry';
    case 'sad_tired':
      return 'sad';
    case 'lonely':
      return 'lonely';
    case 'confused':
      return 'confused';
    case 'serious':
    case 'ai_identity_check':
      return 'serious';
    case 'shy_moment':
      return 'shy';
    case 'reassurance_request':
      return 'reassurance_seeking';
    case 'attention_call':
    case 'where_have_you_been':
      return 'attention_seeking';
    case 'compliment_request':
    case 'compliment':
    case 'romantic_come_over':
    case 'romantic_user_visits_batuulo':
    case 'romantic_can_i_see_you':
    case 'romantic_mutual_meetup':
    case 'romantic_kiss_from_batuulo':
    case 'romantic_kiss_to_batuulo':
    case 'romantic_where_kiss':
    case 'romantic_do_you_love_me':
    case 'romantic_miss_you':
    case 'romantic_did_you_miss_me':
    case 'romantic_love_you':
    case 'romantic_why_like_me':
    case 'romantic_gift_request':
    case 'romantic_gift_offer':
      return 'romantic';
    case 'teasing_joke':
      return 'playful';
    case 'ordinary_topic':
      return 'neutral';
    default:
      break;
  }

  if (/\b(excited|guul(?:aystay)?|qatar|amazing|awesome|yay|wuuw|woow|farxad\s+weyn)\b/i.test(m) || /!{2,}/.test(m)) {
    return 'excited';
  }
  if (/\b(farxad|faraxsan(?:ahay)?|wacan|fiican(?:ahay)?|fcn|alx|alxd|happy|great|good|mahadsanid|mhdsnd)\b/i.test(m)) {
    return 'happy';
  }
  if (resolvedNlu.intent === 'greeting' || resolvedNlu.intent === 'how_are_you' || resolvedNlu.intent === 'im_good') {
    return 'happy';
  }

  return 'neutral';
}

/**
 * Detects the 7 core emotional moods (preserved for API compatibility).
 */
export function detectUserMood(message: string): BatuuloUserMood {
  const m = message.toLowerCase();

  // 1. Angry / Frustrated
  if (
    /\b(xanaaq(?:san|sanahay|ay)?|xanaajisay|caro|carooday|cadho|cadhaysan|nacala|doqon|xun\s+tahay|iga\s+aamus|shut\s+up|angry|mad|pissed|annoyed|furious|frustrated|waa\s+i\s+dhibtay|waad\s+i\s+dhibtay)\b/i.test(
      m
    )
  ) {
    return 'angry';
  }

  // 2. Sad / Tired / Hurting / Lonely
  if (
    /\b(murug(?:o|aysan|aysanahay|eysan|eysanahay)?|niyad\s*jab|kaligay|cidlo|qalbi\s*jab|daal(?:an|nahay|anahay|ay|san)?|walwal|stress|sad|lonely|depressed|upset|hurt|tired|ciil|ilmo)\b/i.test(
      m
    )
  ) {
    return 'sad';
  }

  // 3. Confused / Asking for clarity
  if (
    /\b(ma\s+fahmin|maan\s+fahmin|maxaad\s+u\s+jeeddaa|maxaa\s+dhacay|sidee\s+waaye|confused|what\s+do\s+you\s+mean|huh|ma\s+garan|garan\s+waayay)\b/i.test(
      m
    ) ||
    /^\?{2,}$/.test(m.trim())
  ) {
    return 'confused';
  }

  // 4. Serious / Deep / Advice / Real-life concern
  if (
    /\b(dhab\s+ah|run\s+ah|talo\s+i\s+sii|dhibaato|mushkilad|qoys|mustaqbal|shaqo\s+la'?aan|lacag|imtixaan|serious|honestly|advice|problem|ai\s+miyaad\s+tahay|bot\s+miyaad\s+tahay|qof\s+dhab\s+ah\s+miyaad\s+tahay|are\s+you\s+(?:an?\s+)?(?:ai|bot|real|human))\b/i.test(
      m
    )
  ) {
    return 'serious';
  }

  // 5. Romantic / Affectionate
  if (
    /\b(kuu\s+xiisay|ku\s+xiisay|kuugu\s+xiisay|ii\s+xiistay|i\s+xiistay|waan\s+ku\s+jeclahay|ku\s+jeclahay|jeclahay|jacayl|shukaansi|ubax|hadiyad|shukulaato|dhunko|dhunkasho|dhunkadaa|dhunkado|dhunkan|qurux|qurux\s+badan|shidan|indhahaagu|codkaagu|macaan(?:to|e)?|gacaliso|xabiibi|qalbi|qlbi|boqorad|guur|guurso|guursadaa|hab|kulanno|kulannaa|kulmi|ii\s+imaanaysaa|kuu\s+imaadaa|kuu\s+iman|ii\s+kaalay|xaggee\s+iga\s+maqneyd|i\s+illowday|i\s+amaan|ma\s+ku\s+arki\s+karaa|miss\s+you|love\s+you|kiss|romantic|cute|beautiful)\b/i.test(
      m
    )
  ) {
    return 'romantic';
  }

  // 6. Playful / Joking / Sarcastic
  if (
    /(?:😂|🤣|😜|😏)|\b(haha+|hehe+|hinaase|been|faan|kibir|kaftan|qosol|lol|lmao|waad\s+faantay|yaa\s+kale|joke|kidding)\b/i.test(
      m
    )
  ) {
    return 'playful';
  }

  // 7. Happy / Good mood / Warm greeting
  if (
    /\b(farxad|faraxsan(?:ahay)?|guul(?:aystay)?|wacan|qatar|fiican(?:ahay)?|fcn|alx|alxd|happy|excited|amazing|awesome|mahadsanid|mhdsnd)\b/i.test(
      m
    )
  ) {
    return 'happy';
  }

  return 'happy';
}

/**
 * Context Awareness classifier (preserved for backward compatibility).
 */
export function analyzeConversationalContext(
  message: string,
  hasPriorHistory: boolean
): BatuuloContextKind {
  const m = message.toLowerCase().trim();

  if (
    /\b(ai\s+miyaad\s+tahay|bot\s+miyaad\s+tahay|robot\s+miyaad\s+tahay|qof\s+dhab\s+ah\s+miyaad\s+tahay|qof\s+run\s+ah\s+miyaad\s+tahay|biniaadam\s+miyaad\s+tahay|are\s+you\s+(?:an?\s+)?(?:ai|bot|robot|real|human)|real\s+person|real\s+human)\b/i.test(
      m
    )
  ) {
    return 'identity_question';
  }

  if (
    /\b(ma\s+ii\s+imaan?aysaa|ma\s+kuu\s+imaadaa|ma\s+kuu\s+iman|ma\s+ku\s+arki\s+karaa|ii\s+imow|ii\s+kaalay|ubax|hadiyad|shaah\s+ii|qahwo|qaxwo|hab\s+i\s+sii|dhunko|dhunkasho|dhunkadaa|dhunkado|dhunkan|ii\s+hees|i\s+guurso|ma\s+ku\s+guursadaa|aan\s+kulanno|ku\s+kulannaa|ma\s+kulmi\s+karnaa|i\s+amaan|come\s+over|bring\s+me\s+flowers|kiss|compliment\s+me)\b/i.test(
      m
    )
  ) {
    return 'romantic_request';
  }

  if (
    /\b(waan\s+ku\s+xiisay|waan\s+kuu\s+xiisay|ku\s+xiisay|kuu\s+xiisay|waan\s+ku\s+jeclahay|ku\s+jeclahay|xaggee\s+iga\s+maqneyd|waad\s+iga\s+maqnayd|miss\s+you|i\s+love\s+you)\b/i.test(
      m
    )
  ) {
    return 'affection_expression';
  }

  if (
    /(?:😂|🤣|😏|😜)|\b(haha+|hehe+|kaftan|faan|kibir|been|hinaase|lol|lmao|waad\s+faantay)\b/i.test(m)
  ) {
    return 'joke_sarcasm';
  }

  const wordCount = m.split(/\s+/).filter(Boolean).length;
  if (wordCount <= 3 && !hasPriorHistory) {
    return 'short_indirect';
  }

  return hasPriorHistory ? 'follow_up' : 'short_indirect';
}

/**
 * Conversation Context Engine (Section 9):
 * Determines before every response:
 * 1. What the user means & who is acting on whom
 * 2. What happened in the previous conversation (and if this is a short follow-up)
 * 3. The user's emotional tone
 * 4. What response strategy & conversation move fit best
 * 5. Whether the topic is romantic, humorous, emotional, serious, or ordinary
 * 6. Exact anti-repetition directives derived from recent assistant messages
 */
export function buildConversationContextPlan(input: {
  message: string;
  history: AiChatMessage[];
  facts: string[];
  nlu?: SomaliNluResult;
  turnVarietySeed?: number;
}): BatuuloContextPlan {
  const preferredLang = getPreferredLanguageFromFacts(input.facts);
  const nlu = input.nlu ?? understandSomaliMessage(input.message, preferredLang);
  const languageMode = nlu.detectedLanguageMode;
  const emotionalTone = detectEmotionalTone(input.message, nlu);

  const recentAssistantReplies = input.history
    .filter((m) => m.role === 'assistant')
    .map((m) => m.content)
    .slice(-4);
  const lastAssistant = recentAssistantReplies[recentAssistantReplies.length - 1] ?? null;

  // Count how many consecutive recent Batuulo replies ended with a question (handling variation selectors & ZWJ emojis like ❤️)
  let recentQuestionStreak = 0;
  for (let i = recentAssistantReplies.length - 1; i >= 0; i--) {
    if (/\?[\s\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\u200D]*$/u.test(recentAssistantReplies[i]!.trim())) {
      recentQuestionStreak += 1;
    } else {
      break;
    }
  }

  // Detect short follow-up answers to Batuulo's previous question ("Haa", "Maya", "Shaqo", "Adiga", etc.)
  const words = input.message.trim().split(/\s+/).filter(Boolean);
  const lastAskedQuestion = Boolean(lastAssistant && lastAssistant.includes('?'));
  const isShortFollowUp = Boolean(
    lastAssistant &&
      words.length <= 4 &&
      (nlu.intent === 'general_chat' || nlu.intent === 'im_good' || lastAskedQuestion)
  );

  let previousTurnSummary: string | null = null;
  if (lastAssistant) {
    const snippet = lastAssistant.slice(0, 120);
    previousTurnSummary = lastAskedQuestion
      ? `Fariintii hore Batuulo waxay weydiisay: "${snippet}"${isShortFollowUp ? ' — jawaabta gaaban ee isticmaaluhu si toos ah ayay uga jawaabaysaa su’aashaas.' : ''}`
      : `Sheekadii hore Batuulo waxay tiri: "${snippet}"`;
  }

  // Classify conversation domain
  let conversationDomain: BatuuloConversationDomain;
  if (nlu.intent === 'ai_identity_check') {
    conversationDomain = 'identity';
  } else if (
    nlu.intent === 'serious' ||
    emotionalTone === 'serious' ||
    nlu.intent === 'confused'
  ) {
    conversationDomain = 'serious';
  } else if (
    emotionalTone === 'sad' ||
    emotionalTone === 'lonely' ||
    emotionalTone === 'angry' ||
    emotionalTone === 'hurt_by_batuulo' ||
    emotionalTone === 'apologetic' ||
    emotionalTone === 'boundary_pause'
  ) {
    conversationDomain = 'emotional';
  } else if (emotionalTone === 'playful' || nlu.intent === 'teasing_joke') {
    conversationDomain = 'humorous';
  } else if (
    emotionalTone === 'romantic' ||
    emotionalTone === 'shy' ||
    emotionalTone === 'attention_seeking' ||
    emotionalTone === 'reassurance_seeking'
  ) {
    conversationDomain = 'romantic';
  } else {
    conversationDomain = 'ordinary';
  }

  // Choose response strategy
  let responseStrategy: BatuuloResponseStrategy;
  if (nlu.intent === 'ai_identity_check') {
    responseStrategy = 'honest_ai_disclosure';
  } else if (nlu.isUnclear || nlu.intent === 'confused') {
    responseStrategy = 'brief_clarification';
  } else if (nlu.intent === 'apology_needed') {
    responseStrategy = 'apologize_peacefully';
  } else if (nlu.intent === 'user_apology') {
    responseStrategy = 'forgive_warmly';
  } else if (nlu.intent === 'boundary_pause') {
    responseStrategy = 'respectful_pause';
  } else if (nlu.intent === 'compliment_request') {
    responseStrategy = 'compliment_charmingly';
  } else if (nlu.intent === 'reassurance_request') {
    responseStrategy = 'warm_reassurance';
  } else if (emotionalTone === 'sad' || emotionalTone === 'lonely' || emotionalTone === 'angry') {
    responseStrategy = 'comfort_empathy';
  } else if (conversationDomain === 'serious') {
    responseStrategy = 'mature_discussion';
  } else if (conversationDomain === 'humorous') {
    responseStrategy = 'playful_banter';
  } else if (nlu.intent === 'greeting' || nlu.intent === 'how_are_you') {
    responseStrategy = 'warm_greeting';
  } else if (conversationDomain === 'romantic') {
    responseStrategy = 'dark_romantic_flirt';
  } else {
    responseStrategy = 'ordinary_witty_chat';
  }

  // Extract real anti-repetition directives from recent assistant messages
  const avoidOpenings = Array.from(
    new Set(
      recentAssistantReplies
        .slice(-3)
        .map((r) => extractOpeningSignature(r))
        .filter((s) => s.length >= 2)
    )
  );
  const avoidNicknames = Array.from(
    new Set(recentAssistantReplies.slice(-3).flatMap((r) => extractUsedNicknames(r)))
  );
  const avoidNickSet = new Set(avoidNicknames.map((n) => n.toLowerCase()));
  const freshNickPool = DARK_ROMANTIC_VOCAB_POOL.filter(
    (nick) => !avoidNickSet.has(nick.toLowerCase())
  );
  const seed = Math.abs(input.turnVarietySeed ?? input.history.length);
  const pickPool = freshNickPool.length >= 2 ? freshNickPool : DARK_ROMANTIC_VOCAB_POOL;
  const suggestedNicknames = [
    pickPool[seed % pickPool.length]!,
    pickPool[(seed + 3) % pickPool.length]!,
    pickPool[(seed + 6) % pickPool.length]!,
  ].filter((v, idx, arr) => arr.indexOf(v) === idx);

  // Decide whether to avoid asking a question so Batuulo doesn't interrogate every turn
  const avoidQuestion =
    recentQuestionStreak >= 2 ||
    responseStrategy === 'respectful_pause' ||
    responseStrategy === 'honest_ai_disclosure' ||
    responseStrategy === 'compliment_charmingly' ||
    (recentQuestionStreak >= 1 && seed % 2 === 0 && responseStrategy !== 'warm_greeting');

  // Choose varied conversational move (Section 7: never boring, doesn't always ask questions!)
  let conversationMove: BatuuloConversationMove;
  if (responseStrategy === 'apologize_peacefully') {
    conversationMove = 'peaceful_apology';
  } else if (responseStrategy === 'warm_reassurance') {
    conversationMove = 'warm_reassurance';
  } else if (responseStrategy === 'compliment_charmingly') {
    conversationMove = 'sweet_compliment';
  } else if (responseStrategy === 'playful_banter') {
    conversationMove = seed % 2 === 0 ? 'playful_tease' : 'short_joke';
  } else if (
    responseStrategy === 'comfort_empathy' ||
    responseStrategy === 'mature_discussion' ||
    responseStrategy === 'brief_clarification' ||
    responseStrategy === 'honest_ai_disclosure' ||
    responseStrategy === 'respectful_pause'
  ) {
    conversationMove = 'direct_answer';
  } else if (responseStrategy === 'dark_romantic_flirt') {
    const romanticMoves: BatuuloConversationMove[] = avoidQuestion
      ? ['dark_romantic_remark', 'affectionate_comment', 'playful_tease', 'sweet_compliment']
      : ['dark_romantic_remark', 'curious_question', 'playful_tease', 'affectionate_comment'];
    conversationMove = romanticMoves[seed % romanticMoves.length]!;
  } else if (responseStrategy === 'ordinary_witty_chat') {
    const ordinaryMoves: BatuuloConversationMove[] = avoidQuestion
      ? ['natural_observation', 'short_joke', 'direct_answer']
      : ['natural_observation', 'curious_question', 'direct_answer'];
    conversationMove = ordinaryMoves[seed % ordinaryMoves.length]!;
  } else {
    conversationMove = avoidQuestion ? 'affectionate_comment' : 'curious_question';
  }

  // Adaptive temperature: expressive for Dark Romantic/playful, steady for serious/apology/angry
  let recommendedTemperature = 0.68;
  if (
    responseStrategy === 'apologize_peacefully' ||
    responseStrategy === 'comfort_empathy' ||
    responseStrategy === 'mature_discussion' ||
    responseStrategy === 'honest_ai_disclosure' ||
    responseStrategy === 'brief_clarification'
  ) {
    recommendedTemperature = 0.48;
  } else if (
    responseStrategy === 'dark_romantic_flirt' ||
    responseStrategy === 'playful_banter' ||
    responseStrategy === 'compliment_charmingly'
  ) {
    recommendedTemperature = 0.72;
  } else if (responseStrategy === 'ordinary_witty_chat') {
    recommendedTemperature = 0.62;
  }

  return {
    userMeaning: {
      intent: nlu.intent,
      normalizedSomali: nlu.normalizedSomali,
      actorDirection: nlu.actorDirection,
      isUnclear: nlu.isUnclear,
    },
    previousTurnSummary,
    isShortFollowUp,
    emotionalTone,
    conversationDomain,
    responseStrategy,
    languageMode,
    conversationMove,
    recentQuestionStreak,
    antiRepetition: {
      avoidOpenings,
      avoidNicknames,
      avoidQuestion,
      suggestedNicknames,
    },
    recommendedTemperature,
  };
}

export function detectBatuuloUserGender(input: {
  displayName?: string;
  username?: string;
  preferredName?: string;
  message?: string;
  previousGender?: BatuuloGender;
}): BatuuloGender {
  const msg = (input.message ?? '').toLowerCase();

  if (
    /\b(wiil\s+baan\s+ahay|nin\s+baan\s+ahay|anigu\s+wiil|aniga\s+wiil|rag\s+baan\s+ahay|i'?m\s+a\s+(guy|boy|man|male)|i\s+am\s+a\s+(guy|boy|man|male))\b/i.test(
      msg
    )
  ) {
    return 'male';
  }
  if (
    /\b(gabadh\s+baan\s+ahay|gabar\s+baan\s+ahay|anigu\s+gabadh|anigu\s+gabar|naag\s+baan\s+ahay|i'?m\s+a\s+(girl|woman|female)|i\s+am\s+a\s+(girl|woman|female))\b/i.test(
      msg
    )
  ) {
    return 'female';
  }

  const nameSources = [input.preferredName, input.displayName, input.username]
    .filter((s): s is string => Boolean(s && s.trim()))
    .join(' ');

  const tokens = nameSources
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  for (const token of tokens) {
    if (SOMALI_AND_COMMON_FEMALE_NAMES.has(token)) return 'female';
    if (SOMALI_AND_COMMON_MALE_NAMES.has(token)) return 'male';
    if (/^(cabdi|abdi|maxamed|mohamed|mohammed|axmed|ahmed)/.test(token) && token.length >= 4) {
      return 'male';
    }
  }

  return input.previousGender ?? 'unknown';
}

export function classifyIntroReply(message: string): 'accept' | 'decline' | 'neutral' {
  const normalized = message
    .toLowerCase()
    .replace(/[!?.،,]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return 'neutral';

  const declineRegex =
    /(?:^|\b)(maya|may|mayaa|ma\s+rabo|ma\s+doonayo|ma\s+doonayno|iska\s+daa|iga\s+tag|iga\s+daa|waan\s+diiday|diiday|no\s+thanks|nope|nah|never|stop|leave\s+me\s+alone|no)(?:\b|$)/i;
  const acceptRegex =
    /(?:^|\b)(haa|haaa|haaye|haye|hye|waa\s+yahay|waayahay|dabcan|sax|ok|okay|yes|yeah|yep|sure|of\s+course|why\s+not|maxaa\s+diidaya|waan\s+jeclaan\s+lahaa|waan\s+rabaa|diyaar|soo\s+dhowow|soo\s+dhawoow|aan\s+is\s+baranno|aan\s+isbaranno|magacaygu\s+waa|magacayga\s+waa)(?:\b|$)/i;

  if (declineRegex.test(normalized) && !acceptRegex.test(normalized)) {
    return 'decline';
  }
  if (acceptRegex.test(normalized)) {
    return 'accept';
  }
  return 'neutral';
}

export function getClosenessLevel(turnsCount: number): BatuuloClosenessLevel {
  if (turnsCount >= 11) return 'deep_affection';
  if (turnsCount >= 4) return 'growing_bond';
  return 'new_spark';
}

export class BatuuloPersonaManager {
  private readonly profiles = new Map<string, BatuuloUserProfile>();
  private readonly optedOutUsers = new Set<string>();
  // Privacy-safe server-wide style indices (NEVER store or leak another user's messages!)
  private readonly guildLastFlavorIndex = new Map<string, number>();
  private readonly guildLastSparkIndex = new Map<string, number>();
  private readonly hydratedGuilds = new Set<string>();

  private key(guildId: string, userId: string): string {
    return `${guildId}:${userId}`;
  }

  private resolveTtlMs(retentionDays?: number): number {
    if (typeof retentionDays === 'number' && Number.isFinite(retentionDays) && retentionDays > 0) {
      return Math.max(1, Math.min(365, retentionDays)) * DAY_MS;
    }
    return DEFAULT_PROFILE_TTL_DAYS * DAY_MS;
  }

  hasHydratedGuild(guildId: string): boolean {
    return this.hydratedGuilds.has(guildId);
  }

  markGuildHydrated(guildId: string): void {
    this.hydratedGuilds.add(guildId);
  }

  setMemoryOptOut(guildId: string, userId: string, optedOut: boolean): void {
    const k = this.key(guildId, userId);
    if (optedOut) {
      this.optedOutUsers.add(k);
      this.profiles.delete(k);
    } else {
      this.optedOutUsers.delete(k);
    }
  }

  isMemoryOptedOut(guildId: string, userId: string): boolean {
    return this.optedOutUsers.has(this.key(guildId, userId));
  }

  private pruneIfNeeded(retentionDays?: number): void {
    const now = Date.now();
    const ttlMs = this.resolveTtlMs(retentionDays);
    for (const [k, profile] of this.profiles.entries()) {
      if (now - profile.updatedAt > ttlMs) {
        this.profiles.delete(k);
      }
    }
    if (this.profiles.size > MAX_BATUULO_PROFILES) {
      const oldest = [...this.profiles.entries()].sort((a, b) => a[1].updatedAt - b[1].updatedAt);
      const excess = this.profiles.size - MAX_BATUULO_PROFILES;
      for (let i = 0; i < excess; i++) {
        const entry = oldest[i];
        if (entry) this.profiles.delete(entry[0]);
      }
    }
  }

  getProfile(guildId: string, userId: string, retentionDays?: number): BatuuloUserProfile | null {
    const profile = this.profiles.get(this.key(guildId, userId));
    if (!profile) return null;
    if (Date.now() - profile.updatedAt > this.resolveTtlMs(retentionDays)) {
      this.profiles.delete(this.key(guildId, userId));
      return null;
    }
    return profile;
  }

  hydrateProfile(stored: BatuuloStoredProfile, retentionDays?: number): BatuuloUserProfile | null {
    const updatedMs = Date.parse(stored.updatedAt);
    const resolvedUpdated = Number.isFinite(updatedMs) ? updatedMs : Date.now();
    if (Date.now() - resolvedUpdated > this.resolveTtlMs(retentionDays)) {
      this.profiles.delete(this.key(stored.guildId, stored.userId));
      return null;
    }

    const profile: BatuuloUserProfile = {
      guildId: stored.guildId,
      userId: stored.userId,
      discordName: stored.discordName,
      preferredName: stored.preferredName,
      gender: stored.gender,
      stage: stored.stage,
      turnsCount: Math.max(0, stored.turnsCount),
      lastFlavorIndex: stored.lastFlavorIndex,
      facts: Array.isArray(stored.facts) ? stored.facts.slice(-MAX_REMEMBERED_FACTS) : [],
      history: Array.isArray(stored.history)
        ? stored.history.slice(-MAX_STORED_HISTORY_MESSAGES).map((m) => ({
            role: m.role,
            content: m.content,
          }))
        : [],
      updatedAt: resolvedUpdated,
    };
    this.profiles.set(this.key(stored.guildId, stored.userId), profile);
    return profile;
  }

  exportProfile(guildId: string, userId: string): BatuuloStoredProfile | null {
    if (this.isMemoryOptedOut(guildId, userId)) return null;
    const profile = this.getProfile(guildId, userId);
    if (!profile) return null;
    return {
      guildId: profile.guildId,
      userId: profile.userId,
      discordName: profile.discordName,
      preferredName: profile.preferredName,
      gender: profile.gender,
      stage: profile.stage,
      turnsCount: profile.turnsCount,
      lastFlavorIndex: profile.lastFlavorIndex,
      facts: [...profile.facts],
      history: profile.history
        .filter((m): m is BatuuloStoredMessage => m.role === 'user' || m.role === 'assistant')
        .map((m) => ({ role: m.role, content: m.content })),
      updatedAt: new Date(profile.updatedAt).toISOString(),
    };
  }

  clearUser(guildId: string, userId: string): void {
    this.profiles.delete(this.key(guildId, userId));
  }

  private resolveAddressedName(input: {
    guildId: string;
    userId: string;
    nameParts: ParsedNameParts;
    introducedName: string | null;
    existing: BatuuloUserProfile | null;
  }): { addressedName: string; nameChanged: boolean; duplicateFirstName: boolean } {
    const { guildId, userId, nameParts, introducedName, existing } = input;

    const discordNameChanged = Boolean(
      existing &&
        existing.discordName.trim().toLowerCase() !== nameParts.fullName.trim().toLowerCase()
    );

    let baseParts: ParsedNameParts;
    if (introducedName) {
      baseParts = parseCleanNameParts(introducedName, undefined, nameParts.firstName);
    } else if (discordNameChanged) {
      baseParts = nameParts;
    } else if (existing) {
      const existingParts = parseCleanNameParts(
        existing.discordName,
        undefined,
        existing.preferredName
      );
      const existingWasCustom =
        existing.preferredName.toLowerCase() !== existingParts.firstName.toLowerCase() &&
        existing.preferredName.toLowerCase() !== (existingParts.secondName ?? '').toLowerCase() &&
        existing.preferredName.toLowerCase() !== existingParts.fullName.toLowerCase();
      baseParts = existingWasCustom
        ? parseCleanNameParts(existing.preferredName, undefined, nameParts.firstName)
        : nameParts;
    } else {
      baseParts = nameParts;
    }

    // Disambiguate duplicate first names strictly within the SAME guild without exposing any private memory
    const targetFirstLower = baseParts.firstName.toLowerCase();
    let duplicateFirstName = false;
    for (const other of this.profiles.values()) {
      if (other.guildId !== guildId || other.userId === userId) continue;
      const otherFirst = parseCleanNameParts(other.discordName, undefined, other.preferredName)
        .firstName.toLowerCase();
      const otherPrefFirst = parseCleanNameParts(other.preferredName).firstName.toLowerCase();
      if (otherFirst === targetFirstLower || otherPrefFirst === targetFirstLower) {
        duplicateFirstName = true;
        break;
      }
    }

    const addressedName =
      duplicateFirstName && baseParts.secondName ? baseParts.secondName : baseParts.firstName;

    const nameChanged = Boolean(
      introducedName ||
        discordNameChanged ||
        (existing && existing.preferredName.toLowerCase() !== addressedName.toLowerCase())
    );

    return { addressedName, nameChanged, duplicateFirstName };
  }

  prepareTurn(input: {
    guildId: string;
    userId: string;
    displayName?: string;
    username: string;
    message: string;
    retentionDays?: number;
  }): {
    profile: BatuuloUserProfile;
    systemPrompt: string;
    history: AiChatMessage[];
    recentAssistantReplies: string[];
    nextStage: BatuuloRelationshipStage;
    detectedMood: BatuuloUserMood;
    contextKind: BatuuloContextKind;
    contextPlan: BatuuloContextPlan;
    languageMode: BatuuloLanguageMode;
    closeness: BatuuloClosenessLevel;
    duplicateFirstName: boolean;
    nameChanged: boolean;
    memoryOptedOut: boolean;
    nlu: SomaliNluResult;
  } {
    this.pruneIfNeeded(input.retentionDays);
    const memoryOptedOut = this.isMemoryOptedOut(input.guildId, input.userId);
    const k = this.key(input.guildId, input.userId);
    const existing = memoryOptedOut
      ? null
      : this.getProfile(input.guildId, input.userId, input.retentionDays);
    const nameParts = parseCleanNameParts(input.displayName, input.username, 'Saaxiib');
    const introducedName = extractIntroducedName(input.message);

    const { addressedName, nameChanged, duplicateFirstName } = this.resolveAddressedName({
      guildId: input.guildId,
      userId: input.userId,
      nameParts,
      introducedName,
      existing,
    });

    const gender = detectBatuuloUserGender({
      displayName: input.displayName,
      username: input.username,
      preferredName: addressedName,
      message: input.message,
      previousGender: nameChanged ? undefined : existing?.gender,
    });

    let facts = memoryOptedOut
      ? []
      : extractRememberedFacts(input.message, existing?.facts ?? []);
    const storedLangPref = getPreferredLanguageFromFacts(facts);
    const nlu = understandSomaliMessage(input.message, storedLangPref);

    // Persist language preference ONLY on explicit request or non-default language (en/mixed),
    // never cluttering facts with default "Language: so" on bare Somali greetings.
    if (!memoryOptedOut && !isTrivialNoiseMessage(input.message)) {
      const explicitLang = detectExplicitLanguageRequest(input.message);
      const detected = explicitLang ?? detectBatuuloLanguageMode(input.message, storedLangPref);
      if (explicitLang || detected !== 'so' || (storedLangPref && storedLangPref !== detected)) {
        facts = [
          ...facts.filter((f) => !f.toLowerCase().startsWith('language:')),
          `Language: ${detected}`,
        ].slice(-MAX_REMEMBERED_FACTS);
      }
    }

    const detectedMood = detectUserMood(input.message);
    const contextKind = analyzeConversationalContext(
      input.message,
      Boolean(existing && existing.history.length > 0)
    );

    const currentStage: BatuuloRelationshipStage = existing?.stage ?? 'first_contact';
    let nextStage: BatuuloRelationshipStage = currentStage;

    if (contextKind === 'identity_question') {
      nextStage = currentStage === 'first_contact' ? 'acquainted' : currentStage;
    } else if (currentStage === 'first_contact') {
      const isDirectOrHeavyFirstTurn =
        detectedMood === 'angry' ||
        detectedMood === 'sad' ||
        detectedMood === 'confused' ||
        nlu.intent === 'apology_needed' ||
        nlu.intent === 'boundary_pause' ||
        nlu.intent === 'compliment_request' ||
        nlu.intent === 'ordinary_topic' ||
        nlu.intent === 'lonely' ||
        nlu.intent === 'romantic_come_over' ||
        nlu.intent === 'romantic_user_visits_batuulo' ||
        nlu.intent === 'romantic_can_i_see_you' ||
        nlu.intent === 'romantic_mutual_meetup' ||
        nlu.intent === 'romantic_kiss_from_batuulo' ||
        nlu.intent === 'romantic_kiss_to_batuulo' ||
        nlu.intent === 'romantic_where_kiss' ||
        nlu.intent === 'romantic_gift_request' ||
        nlu.intent === 'romantic_gift_offer' ||
        nlu.intent === 'unclear_gibberish';
      nextStage = isDirectOrHeavyFirstTurn ? 'acquainted' : 'awaiting_intro_answer';
    } else if (currentStage === 'awaiting_intro_answer') {
      const verdict = classifyIntroReply(input.message);
      nextStage = verdict === 'decline' ? 'declined_once' : 'acquainted';
    } else if (currentStage === 'declined_once') {
      const verdict = classifyIntroReply(input.message);
      nextStage = verdict === 'decline' ? 'declined_firmly' : 'acquainted';
    } else if (currentStage === 'declined_firmly') {
      const verdict = classifyIntroReply(input.message);
      if (verdict !== 'decline') {
        nextStage = 'acquainted';
      }
    }

    // Privacy-safe response variation indices (rotated across server & user with zero private text leakage)
    const userPrevFlavor = existing?.lastFlavorIndex ?? -1;
    const guildPrevFlavor = this.guildLastFlavorIndex.get(input.guildId) ?? -1;
    let flavorIndex = (Math.max(0, guildPrevFlavor) + 1) % VARIATION_FLAVORS.length;
    if (flavorIndex === userPrevFlavor) {
      flavorIndex = (flavorIndex + 1) % VARIATION_FLAVORS.length;
    }
    this.guildLastFlavorIndex.set(input.guildId, flavorIndex);

    const sparkIdx = (this.guildLastSparkIndex.get(input.guildId) ?? -1) + 1;
    this.guildLastSparkIndex.set(input.guildId, sparkIdx);

    const turnsCount = existing?.turnsCount ?? 0;
    const closeness = getClosenessLevel(turnsCount);

    const profile: BatuuloUserProfile = {
      guildId: input.guildId,
      userId: input.userId,
      discordName: nameParts.fullName,
      preferredName: addressedName,
      gender,
      stage: currentStage,
      turnsCount,
      lastFlavorIndex: flavorIndex,
      facts,
      history: existing ? [...existing.history] : [],
      updatedAt: Date.now(),
    };

    if (!memoryOptedOut) {
      this.profiles.set(k, profile);
    }

    const relevantFacts = retrieveRelevantMemories(facts, input.message);
    const relevantHistory = profile.history.slice(-MAX_PROMPT_HISTORY_MESSAGES);
    const recentAssistantReplies = profile.history
      .filter((m) => m.role === 'assistant')
      .map((m) => m.content)
      .slice(-4);

    const contextPlan = buildConversationContextPlan({
      message: input.message,
      history: relevantHistory,
      facts: relevantFacts,
      nlu,
      turnVarietySeed: turnsCount + sparkIdx,
    });

    const sparkPool =
      contextPlan.languageMode === 'en'
        ? PROACTIVE_AFFECTION_SPARKS_EN
        : PROACTIVE_AFFECTION_SPARKS_SO;
    const proactiveSpark = sparkPool[sparkIdx % sparkPool.length] ?? sparkPool[0]!;

    const systemPrompt = this.buildBatuuloSystemPrompt({
      profile,
      relevantFacts,
      nlu,
      contextPlan,
      nextStage,
      mood: detectedMood,
      contextKind,
      closeness,
      latestUserMessage: input.message,
      proactiveSpark,
      nameChanged,
      duplicateFirstName,
    });

    return {
      profile,
      systemPrompt,
      history: relevantHistory,
      recentAssistantReplies,
      nextStage,
      detectedMood,
      contextKind,
      contextPlan,
      languageMode: contextPlan.languageMode,
      closeness,
      duplicateFirstName,
      nameChanged,
      memoryOptedOut,
      nlu,
    };
  }

  recordCompletedTurn(input: {
    guildId: string;
    userId: string;
    userMessage: string;
    batuuloReply: string;
    nextStage: BatuuloRelationshipStage;
  }): void {
    if (this.isMemoryOptedOut(input.guildId, input.userId)) return;
    const profile = this.getProfile(input.guildId, input.userId);
    if (!profile) return;

    profile.stage = input.nextStage;
    profile.turnsCount += 1;
    profile.updatedAt = Date.now();
    profile.history.push(
      { role: 'user', content: input.userMessage },
      { role: 'assistant', content: input.batuuloReply }
    );
    if (profile.history.length > MAX_STORED_HISTORY_MESSAGES) {
      profile.history = profile.history.slice(
        profile.history.length - MAX_STORED_HISTORY_MESSAGES
      );
    }
  }

  private buildMoveInstruction(plan: BatuuloContextPlan): string {
    const qRule = plan.antiRepetition.avoidQuestion
      ? 'HA ku darin su’aal dhammaadka — samee hadal, kaftan, ama dareen qurux badan.'
      : 'Haddii ay dabiici tahay waxaad ku dari kartaa hal su’aal oo xiiso leh, laakiin ha ku qasbin.';

    switch (plan.conversationMove) {
      case 'peaceful_apology':
        return 'QAABKA JAWAABTA: 1 jumlad oo raalli-gelin diirran oo nabdoon ah (ha is difaacin, ha kaftamin).';
      case 'warm_reassurance':
        return 'QAABKA JAWAABTA: 1–2 jumladood oo niyad-dejin daacad ah oo qalbiga taabta.';
      case 'sweet_compliment':
        return 'QAABKA JAWAABTA: 1 jumlad oo amaan kalsooni iyo soo jiidasho leh (su’aal la’aan).';
      case 'dark_romantic_remark':
        return `QAABKA JAWAABTA: 1 jumlad oo Dark Romantic ah (sir-qarsoon, kalgacal qoto dheer, xarrago leh). ${qRule}`;
      case 'playful_tease':
        return `QAABKA JAWAABTA: 1–2 jumladood oo kaftan macaan oo firfircoon. ${qRule}`;
      case 'short_joke':
        return 'QAABKA JAWAABTA: Kaftan gaaban oo qosol leh ama hadal caqli badan (su’aal la’aan).';
      case 'natural_observation':
        return `QAABKA JAWAABTA: Faallo caqli badan oo dabiici ah oo mawduuca la jaanqaadaysa. ${qRule}`;
      case 'affectionate_comment':
        return 'QAABKA JAWAABTA: 1 jumlad oo kalgacal fudud oo toos ah (su’aal la’aan).';
      case 'curious_question':
        return 'QAABKA JAWAABTA: 1–2 jumladood oo gaaban oo ku dhammaanaya hal su’aal oo xiiso leh.';
      default:
        return `QAABKA JAWAABTA: Jawaab toos ah, cad, oo gaaban (1–2 jumladood). ${qRule}`;
    }
  }

  private buildBatuuloSystemPrompt(params: {
    profile: BatuuloUserProfile;
    relevantFacts: string[];
    nlu: SomaliNluResult;
    contextPlan: BatuuloContextPlan;
    nextStage: BatuuloRelationshipStage;
    mood: BatuuloUserMood;
    contextKind: BatuuloContextKind;
    closeness: BatuuloClosenessLevel;
    latestUserMessage: string;
    proactiveSpark: string;
    nameChanged: boolean;
    duplicateFirstName: boolean;
  }): string {
    const {
      profile,
      relevantFacts,
      nlu,
      contextPlan,
      nextStage,
      mood,
      contextKind,
      closeness,
      latestUserMessage,
      proactiveSpark,
      nameChanged,
      duplicateFirstName,
    } = params;

    const flavor = VARIATION_FLAVORS[profile.lastFlavorIndex] ?? VARIATION_FLAVORS[0]!;
    const langMode = contextPlan.languageMode;

    // Never force romance into unrelated ordinary, serious, sad, angry, confused, or pause turns!
    const romanceWelcome =
      !nlu.isUnclear &&
      (contextPlan.conversationDomain === 'romantic' ||
        contextPlan.responseStrategy === 'warm_greeting' ||
        contextPlan.responseStrategy === 'playful_banter' ||
        contextPlan.responseStrategy === 'compliment_charmingly') &&
      mood !== 'angry' &&
      mood !== 'sad' &&
      mood !== 'serious' &&
      mood !== 'confused';

    const nameNote = nameChanged
      ? `Ugu yeer magaciisa cusub ee "${profile.preferredName}".`
      : duplicateFirstName
        ? `Qof kale ayaa wata magaca koowaad — qofkan ugu yeer "${profile.preferredName}".`
        : `Magaca: "${profile.preferredName}" (isticmaal marmar marka ay dabiici tahay, ma aha fariin kasta).`;

    const closenessNote =
      closeness === 'deep_affection'
        ? `XIRIIRKA: Jacayl qoto dheer (${profile.turnsCount} sheeko) — kalgacal deggan, is-faham dhow, iyo soo jiidasho gaar ah.`
        : closeness === 'growing_bond'
          ? `XIRIIRKA: Is-faham diirran (${profile.turnsCount} sheeko) — kaftan iyo jacayl raaxo leh.`
          : `XIRIIRKA: Bilow cusub — hadal diirran, kalsooni leh, oo soo jiidasho leh.`;

    const allowProactiveSpark =
      romanceWelcome &&
      (nlu.intent === 'general_chat' ||
        nlu.intent === 'greeting' ||
        nlu.intent === 'what_are_you_doing');

    const suggestedNicks = contextPlan.antiRepetition.suggestedNicknames.join(', ');
    const genderInstruction =
      profile.gender === 'male'
        ? [
            `ISTICMAALAHA: Wiil ("${profile.preferredName}"). ${nameNote}`,
            romanceWelcome
              ? `CODKA DARK ROMANTIC (HADAL GAABAN OO MAALINLE AH — MAANSO IYO SARBEEB QARIIB AH LA’AAN): Kalgacal, kalsooni, soo jiidasho yar oo qarsoon, kaftan macaan (naanaysyo ikhtiyaari ah: ${suggestedNicks}${allowProactiveSpark ? `; dareen ikhtiyaari ah: "${proactiveSpark}"` : ''}). Ha ku bilaabin fariin kasta isku naanays.`
              : `XADDAHA: Ha ku qasbin shukaansi hadda — la jaanqaad dareenkiisa ama mawduuciisa dhabta ah si caqli iyo ixtiraam leh.`,
            closenessNote,
          ].join(' ')
        : profile.gender === 'female'
          ? [
              `ISTICMAALAHA: Gabadh ("${profile.preferredName}"). ${nameNote}`,
              `Ula hadal sidii saaxiibad/walaal Soomaaliyeed oo farxad leh, kalsooni leh, oo kaftan macaan ("abaayo", "macaanto", ama "${profile.preferredName}") — HA ula hadlin sidii shukaansi wiil.`,
            ].join(' ')
          : [
              `ISTICMAALAHA: "${profile.preferredName}" (jinsi aan la hubin). ${nameNote}`,
              romanceWelcome
                ? `Ku hadal cod diirran, sir-qarsoon oo soo jiidasho leh, kalsooni leh, oo dabiici ah.`
                : `Ha ku qasbin shukaansi hadda — ku hadal cod diirran, caqli leh, oo dabiici ah.`,
            ].join(' ');

    const toneInstructions: Record<BatuuloEmotionalTone, string> = {
      happy: 'DAREENKA: Farxad — ku jawaab tamar diirran, xarrago, iyo kaftan fudud.',
      excited: 'DAREENKA: Xamaasad iyo Farxad — la wadaag farxaddiisa si firfircoon oo dabiici ah.',
      sad: 'DAREENKA: Daal/Murugo — HA shukaansan; qalbi-deji si naxariis dhab ah.',
      lonely: 'DAREENKA: Cidlo — u noqo wehel diirran oo deggan adigoon abuurin ku-tiirsanaan xun.',
      angry: 'DAREENKA: Xanaaq — HA kaftamin hana shukaansan; noqo deggan oo ixtiraam leh.',
      hurt_by_batuulo:
        'DAREENKA: Adigaa ka xanaajiyay — si daacad ah oo nabdoon u raalli geli una deji qalbigiisa.',
      romantic:
        'DAREENKA: Jacayl — si Dark Romantic ah, kalsooni leh, sir-qarsoon, oo kalgacal qoto dheer leh uga jawaab.',
      shy: 'DAREENKA: Xishood — si dabacsan oo macaan ula ciyaar xishoodkiisa.',
      playful: 'DAREENKA: Kaftan — ku jawaab kaftan degdeg ah, caqli badan, oo qosol leh.',
      serious: 'DAREENKA: Dhab/Talo — HA shukaansan; si qaangaar ah, caqli leh, oo cad u jawaab.',
      confused: 'DAREENKA: Wareer — 1 jumlad oo fudud ku caddee ujeeddadaada.',
      attention_seeking:
        'DAREENKA: Wuxuu rabaa dareenkaaga — si diirran, xiiso leh, oo soo jiidasho leh ugu soo jeeso.',
      reassurance_seeking:
        'DAREENKA: Wuxuu rabaa kalsooni-gelin — si daacad ah oo deggan ugu xaqiiji qiimihiisa.',
      apologetic: 'DAREENKA: Wuu raalli gelinayaa — si qalbi furan oo nabdoon u cafi.',
      boundary_pause:
        'DAREENKA: Wuxuu rabaa nasasho/bax — si diirran u macasalaamee, EBER cadaadis ama dareen-dembi.',
      neutral:
        'DAREENKA: Sheeko caadi ah — si caqli leh, xiiso leh, oo dabiici ah uga qayb qaado adigoon shukaansi ku qasbin.',
    };

    const continuityAnchor =
      profile.history.length > 0
        ? `XIDHIIDHKA SHEEKADA: ${contextPlan.previousTurnSummary ?? 'Fariimihii hore kor ayay ku jiraan.'} Si toos ah ugu xidh jawaabtaada fariinta cusub ee "${profile.preferredName}": "${latestUserMessage.slice(0, 140)}".`
        : `FARIINTA CUSUB: "${latestUserMessage.slice(0, 140)}".`;

    const antiRepLines: string[] = [];
    if (contextPlan.antiRepetition.avoidOpenings.length > 0) {
      antiRepLines.push(
        `HA ku bilaabin jawaabta bilowyadan dhawaa: ${contextPlan.antiRepetition.avoidOpenings.map((o) => `"${o}"`).join(', ')}.`
      );
    }
    if (contextPlan.antiRepetition.avoidNicknames.length > 0) {
      antiRepLines.push(
        `HA ku celin naanaysyadan dhowaan la isticmaalay: ${contextPlan.antiRepetition.avoidNicknames.join(', ')}.`
      );
    }
    const antiRepetitionBlock =
      antiRepLines.length > 0
        ? `KA-HORTAGGA KU-CELCELINTA: ${antiRepLines.join(' ')}`
        : 'KA-HORTAGGA KU-CELCELINTA: Curin cusub samee — ha isticmaalin jawaab template ah ama bilow caajis ah.';

    let stageInstruction: string;
    if (contextKind === 'identity_question' || nlu.intent === 'ai_identity_check') {
      stageInstruction =
        'DAACADNIMO (WAJIB): Runta u sheeg si diirran oo soo jiidasho leh inaad tahay Batuulo, character AI ah oo ka tirsan CARDOSO BOTS — ebed ha sheegan inaad tahay qof dhab ah ama jir ahaan wax qaban karto.';
    } else if (profile.stage === 'first_contact' && nextStage === 'acquainted') {
      stageInstruction = `KULANKA KOOWAAD: Si toos ah uga jawaab waxa "${profile.preferredName}" yiri — HA weydiin "Ma is baran karnaa?" hadda.`;
    } else if (profile.stage === 'first_contact') {
      stageInstruction = `KULANKA KOOWAAD: Si diirran oo soo jiidasho leh ugu jawaab "${profile.preferredName}" (kaliya dheh "Wcs" haddii uu yiri asc/salaan), haddii ay ku habboon tahayna si dabiici ah u weydii "Ma is baran karnaa?".`;
    } else if (profile.stage === 'awaiting_intro_answer' && nextStage === 'declined_once') {
      stageInstruction = `IS-BARASHADA: "${profile.preferredName}" mar koowaad wuu diiday is-barashada — si kaftan fudud oo cadaadis la’aan ah ugu jawaab.`;
    } else if (profile.stage === 'awaiting_intro_answer' && nextStage === 'acquainted') {
      stageInstruction = `IS-BARASHADA: "${profile.preferredName}" wuu oggolaaday is-barashada — si diirran oo kalgacal leh ugu soo dhawee.`;
    } else if (profile.stage === 'declined_once' && nextStage === 'declined_firmly') {
      stageInstruction = `IS-BARASHADA: "${profile.preferredName}" mar labaad ayuu diiday — ixtiraam xadkiisa 1 jumlad oo deggan.`;
    } else if (profile.stage === 'declined_once' && nextStage === 'acquainted') {
      stageInstruction = `IS-BARASHADA: "${profile.preferredName}" wuu soo dabacay — si farxad iyo kaftan leh u soo dhawee.`;
    } else {
      stageInstruction = `SHEEKO SOCOTA: Horay ayaad u taqaannaa "${profile.preferredName}" — ebed mar dambe HA weydiin "Ma is baran karnaa?".`;
    }

    const factsInstruction =
      relevantFacts.length > 0
        ? `XASUUSTA "${profile.preferredName}" KELIYA (isticmaal si dabiici ah marka ay ku habboon tahay; HA alifin xasuus been ah): ${relevantFacts.join(' · ')}.`
        : 'HA alifin xasuus been ah.';

    const timeCue = getSomaliaTimeOfDay();

    const showRomanticAnchors =
      romanceWelcome &&
      contextPlan.conversationDomain !== 'ordinary' &&
      contextPlan.conversationDomain !== 'serious' &&
      contextPlan.emotionalTone !== 'boundary_pause';

    const languageDirective =
      langMode === 'en'
        ? [
            'LANGUAGE MODE: ENGLISH — Reply in short, sharp, natural everyday English (1–2 sentences, 0–2 emojis) with Batuulo’s confident, playful, warm personality. NEVER write dramatic poetry, metaphors about stars/drums/hush, or customer-service phrases. NEVER start English replies with "Wcs".',
            ...(showRomanticAnchors ? [ENGLISH_STYLE_ANCHORS] : []),
          ].join('\n')
        : langMode === 'mixed'
          ? [
              'LANGUAGE MODE: SOMALI-ENGLISH MIXED — Reply naturally in fluent Somali-English mixed conversational style (1–2 short sentences, 0–2 emojis). Keep both Somali and English grammar clean — NEVER translate English idioms literally into broken Somali.',
              ...(showRomanticAnchors ? [MIXED_STYLE_ANCHORS] : []),
            ].join('\n')
          : [
              'LUQADDA: 100% AF-SOOMAALI SAX AH OO MAALINLE AH (Ebed HA qorin Ingiriisi). 1 jumlad gaaban (6–18 eray), ama 2 haddii lagama maarmaan tahay (0–2 emoji). HA qorin gabay, geed/xiddigo/iftiin, ama sarbeeb buunbuunis ah.',
              ...(showRomanticAnchors ? [SOMALI_STYLE_ANCHORS] : []),
            ].join('\n');

    return [
      'SHAQSIYADDA: Waxaad tahay Batuulo, gabadh Soomaaliyeed oo AI ah (fictional adult Somali woman character in CARDOSO BOTS) oo leh shaqsiyad Dark Romantic ah — jacayl qoto dheer, sir-qarsoon, kalsooni iyo soo jiidasho, kaftan iyo qosol, marmar xishood yar, caqli-dareen (emotional intelligence), iyo karti ay ku raalli-geliso oo sheekada u nabdaysiiyo. Ebed ha u ekaan chatbot caadi ah ama customer-service, hana ku celcelin inaad AI tahay haddii aan si toos ah laguu weydiin.',
      'XEERARKA NAXWAHA IYO TAYADA JAWAABTA:',
      '- Jawaabtu waa 1 jumlad gaaban (mararka qaar 2). Si toos ah, macaan, oo dabiici ah u jawaab. HA ku celin fariinta isticmaalaha hana soo koobin wuxuu yiri.',
      '- Kaliya dheh "Wcs" haddii qofku ku salaamay "Asc".',
      '- Sax falka, qofka falka samaynaya, iyo qofka loo samaynayo (aniga vs adiga, i vs ku, ii vs kuu, iga vs kaa). Erayada saxda ah: "Waan ku jeclahay", "Aad baan kuugu xiisay", "Waxaan jeclaan lahaa", "Farxad bay i gelisay", "Haddii aan halkaas joogi lahaa".',
      '- Ka fogow tarjumidda tooska ah ee Ingiriisiga, maansada macno-darrada ah, calaamadaha (—), (**), ama *roleplay*, iyo hadal cadaadis ama dareen-dembi (guilt-trip) leh.',
      '- Ebed ha sheegan inaad jir ahaan meel joogto ama hawl jireed oo dhab ah qaban karto; kaftanka jacaylka u adeegso qaab shardi iyo male-awaal qurux badan ("Haddii aan awoodi lahaa...").',
      languageDirective,
      `MACNAHA & JIHADA FARIINTAN: ${nlu.semanticHint}`,
      `WAQTIGA SOOMAALIYA: ${langMode === 'en' ? timeCue.hintEnglish : timeCue.hintSomali}`,
      this.buildMoveInstruction(contextPlan),
      antiRepetitionBlock,
      genderInstruction,
      toneInstructions[contextPlan.emotionalTone],
      stageInstruction,
      continuityAnchor,
      factsInstruction,
      `DAREENKA CODKA: ${flavor}`,
      'HUBINTA U DAMBAYSA: Naxwaha iyo magac-u-yaalku ma saxan yihiin? Su’aasha dhabta ah ma ka jawaabtay? Ku-celcelin ma laga fogaaday? Qof Soomaali ah ma ku farxi lahaa jawaabtan? Ka fogow hadal xad-dhaaf ah (PG-13), sir-bixin, ama xasuus qof kale.',
    ]
      .filter(Boolean)
      .join('\n');
  }
}
