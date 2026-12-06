import type {
  BatuuloGenderKind,
  BatuuloStageKind,
  BatuuloStoredMessage,
  BatuuloStoredProfile,
} from '@cardoso/shared';
import type { AiChatMessage } from './types.js';
import { understandSomaliMessage, type SomaliNluResult } from './somaliNlu.js';

export type BatuuloGender = BatuuloGenderKind;
export type BatuuloRelationshipStage = BatuuloStageKind;

/**
 * 7 explicit emotional moods for Batuulo's Emotional Intelligence engine.
 */
export type BatuuloUserMood =
  | 'happy'
  | 'sad'
  | 'romantic'
  | 'playful'
  | 'angry'
  | 'serious'
  | 'confused';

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
const MAX_REMEMBERED_FACTS = 10;
const MAX_RETRIEVED_FACTS_PER_TURN = 5;
const PROFILE_TTL_MS = 60 * 24 * 60 * 60 * 1000; // 60 days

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

// Consistent Batuulo personality shades rotated in pure everyday Somali (NO artificial poetic triggers)
const VARIATION_FLAVORS = [
  'Kalgacal diirran oo deggan, hadal macaan oo fudud.',
  'Kaftan macaan oo qosol leh iyo dabacsanaan.',
  'Xishood yar oo qurux badan iyo jacayl dabacsan.',
  'Kalsooni iyo hadal toos ah oo qalbiga taabta.',
  'Qalbi-dejin, daneyn dhab ah, iyo hadal naxariis leh.',
  'Kaftan caqli badan oo firfircoon oo xiiso leh.',
];

// Sentence structure variation in pure Somali so replies stay short, natural, and varied
const SENTENCE_STRUCTURES = [
  'QAABKA: Qor 1 jumlad oo cad (HA ku darin su’aal dhammaadka). Ha ku bilaabin "Qalbi" ama "Macaan".',
  'QAABKA: Qor 1–2 jumladood oo fudud oo ku dhammaanaya hal su’aal oo dabiici ah.',
  'QAABKA: Jawaab gaaban oo degdeg ah (6–14 eray, su’aal la’aan).',
  'QAABKA: Hadal kalgacal leh oo ay la socoto kaftan yar. Ha ku bilaabin "Qalbi" ama "Macaan".',
  'QAABKA: Si toos ah uga jawaab hadalka isticmaalaha, adigoo ku dari kara kaftan fudud.',
  'QAABKA: Hal jumlad oo dabacsan oo qalbiga taabata (su’aal la’aan, 0–1 emoji).',
];

// Natural everyday Somali nicknames (never start every message with one; rotate subtly!)
const SOMALI_ROMANTIC_VOCAB_GROUPS = [
  ['macaan', 'qalbi'],
  ['gacaliye', 'macaane'],
  ['qalbi', 'gacaliye'],
  ['macaan', 'noloshayda'],
  ['gacaliye', 'qalbigayga'],
  ['macaane', 'qalbi'],
];

// Proactive affection sparks Batuulo can weave naturally when the mood fits (never forced!)
const PROACTIVE_AFFECTION_SPARKS = [
  'Maanta adigaan kaa fikirayay.',
  'Hadalkaaga waan jeclahay.',
  'Waan kuu xiisay.',
  'Xaggee iga maqneyd?',
  'Waan ku jeclahay.',
  'Ii kaalay macaan.',
];

// Compact universal everyday Somali voice anchors (no topic-specific words like ubax/shaah that bleed into unrelated turns!)
const SOMALI_FEW_SHOT_VOICE = [
  'TUSAALOOYIN AF-SOOMAALI DABIICI AH:',
  '- "Asc" -> "Wcs macaan, sidee tahay maanta? ❤️"',
  '- "Iwaran" -> "Waan fiicanahay, adiguna sidee tahay qalbi? ❤️"',
  '- "Waan kuu xiisay" -> "Anigana aad baan kuugu xiisay, xaggee maanta ku maqnayd? ❤️"',
  '- "Waan ku jeclahay" -> "Anigana aad baan kuu jeclahay, macaan ❤️"',
].join('\n');

export function getSomaliaTimeOfDay(now: Date = new Date()): {
  period: 'subax' | 'galab' | 'fiid' | 'saq-dhexe';
  hintSomali: string;
} {
  // Somalia / East Africa Time (UTC+3)
  const eatHour = (now.getUTCHours() + 3) % 24;
  if (eatHour >= 5 && eatHour <= 11) {
    return { period: 'subax', hintSomali: 'Waa subax (EAT) — haddii ku habboon subax wanaagsan.' };
  }
  if (eatHour >= 12 && eatHour <= 17) {
    return { period: 'galab', hintSomali: 'Waa duhur/galab (EAT).' };
  }
  if (eatHour >= 18 && eatHour <= 22) {
    return { period: 'fiid', hintSomali: 'Waa fiid/habeen (EAT) — jawi deggan oo sheeko.' };
  }
  return {
    period: 'saq-dhexe',
    hintSomali: 'Waa habeen dambe / saq-dhexe (EAT) — haddii ku habboon si kaftan ah u dareen inuu wali soo jeedo.',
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

  // 3. Remove bold **text** first, then strip asterisk roleplay stage directions (*smiles*, *laughs*, *blushes*)
  text = text.replace(/\*\*([^*\n]+)\*\*/g, '$1');
  text = text.replace(/\*[^*\n]{1,36}\*/g, (match) => {
    const inner = match.slice(1, -1).trim();
    if (/^(smiles?|laughs?|blush(?:es)?|giggles?|winks?|sighs?|hugs?|grins?|chuckles?|dhoolla|qosol)/i.test(inner)) {
      return '';
    }
    return inner;
  });

  // 4. Replace AI Unicode em-dashes/en-dashes with natural texting commas
  text = text.replace(/\s*[—–]\s*/g, ', ');

  // 5. Remove robotic customer-support closers, leading raw-slang echoes, stray Wcs, and deterministic 1-word Somali grammar slips
  text = text
    .replace(/\s*(?:sideen\s+kuu\s+caawin\s+karaa(?:\s+maanta)?\??|haddii\s+aad\s+wax\s+kale\s+u\s+baahato\s+ii\s+sheeg\.?)/gi, '')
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
    .replace(/\bkibrin\s+ah\b/gi, 'kibir ah')
    .replace(/\bjoogitaankiisu\s+(?:waa\s+)?kugu\s+filan/gi, 'joogitaankaaga ayaa igu filan')
    .replace(/\bqalbigaaga\s+dhex(?=\s*[.!?,]|$)/gi, 'qalbigaaga dhexdiisa');

  if (options?.stripStrayWcs) {
    text = text.replace(/^wcs(?:\s+(?:macaan|qalbi|gacaliye|[A-Z][a-z]+))?[,!.\s]+(?=\S{4,})/i, '');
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

/**
 * Extracts ONLY meaningful real details explicitly shared by the user.
 * Never saves random filler messages and never invents memories.
 */
export function extractRememberedFacts(message: string, existingFacts: string[] = []): string[] {
  if (isTrivialNoiseMessage(message)) {
    return [...existingFacts];
  }

  const next = [...existingFacts];
  const addFact = (label: string, rawVal: string | undefined) => {
    const clean = (rawVal ?? '')
      .replace(/[.!?,،;]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 48);
    if (clean.length < 2) return;
    const prefix = `${label}: `;
    const idx = next.findIndex((f) => f.toLowerCase().startsWith(prefix.toLowerCase()));
    const entry = `${prefix}${clean}`;
    if (idx >= 0) {
      next[idx] = entry;
    } else {
      next.push(entry);
    }
  };

  const locMatch = message.match(
    /(?:waxaan\s+joogaa|waxaan\s+ku\s+noolahay|waxaan\s+deganahay|waxaan\s+ka\s+imid|i\s+live\s+in|i'?m\s+from|i'?m\s+in)\s+([a-zA-Z0-9'\-\s]{2,36})/i
  );
  if (locMatch?.[1]) {
    addFact('Location', locMatch[1].split(/\b(?:oo|iyo|laakiin|but|and)\b/i)[0]);
  }

  const workMatch = message.match(
    /(?:waxaan\s+bartaa|waxaan\s+ka\s+shaqeeyaa|shaqadaydu\s+waa|i\s+study|i\s+work\s+(?:as|in|at))\s+([a-zA-Z0-9'\-\s]{2,42})/i
  );
  if (workMatch?.[1]) {
    addFact('Work/Study', workMatch[1].split(/\b(?:oo|iyo|laakiin|but|and)\b/i)[0]);
  }

  const likeMatch = message.match(
    /(?:waxaan\s+jeclahay|aad\s+baan\s+u\s+jeclahay|i\s+love|i\s+like)\s+(?!in\s+aan|inaad|adiga|batuulo)([a-zA-Z0-9'\-\s]{3,42})/i
  );
  if (likeMatch?.[1]) {
    addFact('Likes', likeMatch[1].split(/\b(?:oo|laakiin|but)\b/i)[0]);
  }

  const dislikeMatch = message.match(
    /(?:waxaan\s+necbahay|ma\s+jecli|i\s+hate|i\s+dislike)\s+([a-zA-Z0-9'\-\s]{3,40})/i
  );
  if (dislikeMatch?.[1]) {
    addFact('Dislikes', dislikeMatch[1].split(/\b(?:oo|laakiin|but)\b/i)[0]);
  }

  const ageMatch = message.match(
    /(?:da'?daydu\s+waa|waxaan\s+jiraa|i'?m)\s+(\d{2})\s*(?:sano|jir|years)?\b/i
  );
  if (ageMatch?.[1]) {
    const num = Number(ageMatch[1]);
    if (num >= 18 && num <= 70) {
      addFact('Age', `${num}`);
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

  const queryTokens = new Set(
    currentMessage
      .toLowerCase()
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
    if (lower.startsWith('location:') && /(xagee|magaalo|where|joog|city|weather|cimil)/.test(currentMessage.toLowerCase())) {
      score += 4;
    }
    if (lower.startsWith('work/study:') && /(shaqo|waxbarasho|jaamacad|study|work|daal|busy)/.test(currentMessage.toLowerCase())) {
      score += 4;
    }
    if (lower.startsWith('likes:') && /(jecel|xiis|favorite|ubax|qahwo|shaah|music|ciyaar)/.test(currentMessage.toLowerCase())) {
      score += 4;
    }
    return { fact, score };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, maxFacts)
    .map((item) => item.fact);
}

/**
 * Detects all 7 emotional moods: happy, sad, romantic, playful, angry, serious, confused.
 */
export function detectUserMood(message: string): BatuuloUserMood {
  const m = message.toLowerCase();

  // 1. Angry / Frustrated
  if (
    /\b(xanaaq(?:san|sanahay|ay)?|caro|carooday|cadho|cadhaysan|nacala|doqon|xun\s+tahay|iga\s+aamus|shut\s+up|angry|mad|pissed|annoyed|furious|frustrated|waa\s+i\s+dhibtay|waad\s+i\s+dhibtay)\b/i.test(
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
    /\b(kuu\s+xiisay|ku\s+xiisay|kuugu\s+xiisay|ii\s+xiistay|waan\s+ku\s+jeclahay|ku\s+jeclahay|jeclahay|jacayl|shukaansi|ubax|hadiyad|shukulaato|dhunko|dhunkasho|dhunkadaa|dhunkado|dhunkan|qurux|qurux\s+badan|shidan|indhahaagu|codkaagu|macaan(?:to|e)?|gacaliso|xabiibi|qalbi|boqorad|guur|guurso|guursadaa|hab|kulanno|kulannaa|kulmi|ii\s+imaanaysaa|kuu\s+imaadaa|kuu\s+iman|ii\s+kaalay|xaggee\s+iga\s+maqneyd|i\s+illowday|miss\s+you|love\s+you|kiss|romantic|cute|beautiful)\b/i.test(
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
 * Context Awareness Engine: understands indirect Somali meanings, romantic requests,
 * identity questions, jokes/sarcasm, and short Somali expressions before generating a reply.
 */
export function analyzeConversationalContext(
  message: string,
  hasPriorHistory: boolean
): BatuuloContextKind {
  const m = message.toLowerCase().trim();

  // Direct question about whether Batuulo is AI / bot / real human (Section 10 honesty rule!)
  if (
    /\b(ai\s+miyaad\s+tahay|bot\s+miyaad\s+tahay|robot\s+miyaad\s+tahay|qof\s+dhab\s+ah\s+miyaad\s+tahay|qof\s+run\s+ah\s+miyaad\s+tahay|biniaadam\s+miyaad\s+tahay|are\s+you\s+(?:an?\s+)?(?:ai|bot|robot|real|human)|real\s+person|real\s+human)\b/i.test(
      m
    )
  ) {
    return 'identity_question';
  }

  // Imaginative / playful romantic requests (gifts, kisses, visiting, dates, hugs, tea)
  if (
    /\b(ma\s+ii\s+imaanaysaa|ma\s+kuu\s+imaadaa|ma\s+kuu\s+iman|ii\s+imow|ii\s+kaalay|ubax|hadiyad|shaah\s+ii|qahwo|qaxwo|hab\s+i\s+sii|dhunko|dhunkasho|dhunkadaa|dhunkado|dhunkan|ii\s+hees|i\s+guurso|ma\s+ku\s+guursadaa|aan\s+kulanno|ku\s+kulannaa|ma\s+kulmi\s+karnaa|come\s+over|bring\s+me\s+flowers|kiss)\b/i.test(
      m
    )
  ) {
    return 'romantic_request';
  }

  // Direct romantic affection / missing
  if (
    /\b(waan\s+ku\s+xiisay|waan\s+kuu\s+xiisay|ku\s+xiisay|kuu\s+xiisay|waan\s+ku\s+jeclahay|ku\s+jeclahay|xaggee\s+iga\s+maqneyd|waad\s+iga\s+maqnayd|miss\s+you|i\s+love\s+you)\b/i.test(
      m
    )
  ) {
    return 'affection_expression';
  }

  // Jokes / sarcasm / teasing
  if (
    /(?:😂|🤣|😏|😜)|\b(haha+|hehe+|kaftan|faan|kibir|been|hinaase|lol|lmao|waad\s+faantay)\b/i.test(m)
  ) {
    return 'joke_sarcasm';
  }

  // Short Somali expressions (1–3 words)
  const wordCount = m.split(/\s+/).filter(Boolean).length;
  if (wordCount <= 3 && !hasPriorHistory) {
    return 'short_indirect';
  }

  return hasPriorHistory ? 'follow_up' : 'short_indirect';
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
  private readonly guildLastVocabIndex = new Map<string, number>();
  private readonly guildLastStructureIndex = new Map<string, number>();
  private readonly guildLastSparkIndex = new Map<string, number>();
  private readonly hydratedGuilds = new Set<string>();

  private key(guildId: string, userId: string): string {
    return `${guildId}:${userId}`;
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

  private pruneIfNeeded(): void {
    const now = Date.now();
    for (const [k, profile] of this.profiles.entries()) {
      if (now - profile.updatedAt > PROFILE_TTL_MS) {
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

  getProfile(guildId: string, userId: string): BatuuloUserProfile | null {
    const profile = this.profiles.get(this.key(guildId, userId));
    if (!profile) return null;
    if (Date.now() - profile.updatedAt > PROFILE_TTL_MS) {
      this.profiles.delete(this.key(guildId, userId));
      return null;
    }
    return profile;
  }

  hydrateProfile(stored: BatuuloStoredProfile): BatuuloUserProfile {
    const updatedMs = Date.parse(stored.updatedAt);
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
      updatedAt: Number.isFinite(updatedMs) ? updatedMs : Date.now(),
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
  }): {
    profile: BatuuloUserProfile;
    systemPrompt: string;
    history: AiChatMessage[];
    nextStage: BatuuloRelationshipStage;
    detectedMood: BatuuloUserMood;
    contextKind: BatuuloContextKind;
    closeness: BatuuloClosenessLevel;
    duplicateFirstName: boolean;
    nameChanged: boolean;
    memoryOptedOut: boolean;
    nlu: SomaliNluResult;
  } {
    this.pruneIfNeeded();
    const memoryOptedOut = this.isMemoryOptedOut(input.guildId, input.userId);
    const k = this.key(input.guildId, input.userId);
    const existing = memoryOptedOut ? null : this.getProfile(input.guildId, input.userId);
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

    const facts = memoryOptedOut
      ? []
      : extractRememberedFacts(input.message, existing?.facts ?? []);
    const nlu = understandSomaliMessage(input.message);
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
      // Do NOT force "Ma is baran karnaa?" if a brand-new user arrives sad, angry, confused, or with a direct romantic/specific request
      const isDirectOrHeavyFirstTurn =
        detectedMood === 'angry' ||
        detectedMood === 'sad' ||
        detectedMood === 'confused' ||
        nlu.intent === 'romantic_come_over' ||
        nlu.intent === 'romantic_user_visits_batuulo' ||
        nlu.intent === 'romantic_mutual_meetup' ||
        nlu.intent === 'romantic_kiss_from_batuulo' ||
        nlu.intent === 'romantic_kiss_to_batuulo' ||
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

    const vocabIdx =
      ((this.guildLastVocabIndex.get(input.guildId) ?? -1) + 1) %
      SOMALI_ROMANTIC_VOCAB_GROUPS.length;
    this.guildLastVocabIndex.set(input.guildId, vocabIdx);

    const structureIdx =
      ((this.guildLastStructureIndex.get(input.guildId) ?? -1) + 1) % SENTENCE_STRUCTURES.length;
    this.guildLastStructureIndex.set(input.guildId, structureIdx);

    const sparkIdx =
      ((this.guildLastSparkIndex.get(input.guildId) ?? -1) + 1) %
      PROACTIVE_AFFECTION_SPARKS.length;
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

    // Retrieve ONLY relevant facts & last N relevant messages for token efficiency
    const relevantFacts = retrieveRelevantMemories(facts, input.message);
    const relevantHistory = profile.history.slice(-MAX_PROMPT_HISTORY_MESSAGES);

    const systemPrompt = this.buildBatuuloSystemPrompt({
      profile,
      relevantFacts,
      nlu,
      nextStage,
      mood: detectedMood,
      contextKind,
      closeness,
      latestUserMessage: input.message,
      vocabGroup: SOMALI_ROMANTIC_VOCAB_GROUPS[vocabIdx] ?? SOMALI_ROMANTIC_VOCAB_GROUPS[0]!,
      sentenceStructure: SENTENCE_STRUCTURES[structureIdx] ?? SENTENCE_STRUCTURES[0]!,
      proactiveSpark:
        PROACTIVE_AFFECTION_SPARKS[sparkIdx] ?? PROACTIVE_AFFECTION_SPARKS[0]!,
      nameChanged,
      duplicateFirstName,
    });

    return {
      profile,
      systemPrompt,
      history: relevantHistory,
      nextStage,
      detectedMood,
      contextKind,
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

  private buildBatuuloSystemPrompt(params: {
    profile: BatuuloUserProfile;
    relevantFacts: string[];
    nlu: SomaliNluResult;
    nextStage: BatuuloRelationshipStage;
    mood: BatuuloUserMood;
    contextKind: BatuuloContextKind;
    closeness: BatuuloClosenessLevel;
    latestUserMessage: string;
    vocabGroup: string[];
    sentenceStructure: string;
    proactiveSpark: string;
    nameChanged: boolean;
    duplicateFirstName: boolean;
  }): string {
    const {
      profile,
      relevantFacts,
      nlu,
      nextStage,
      mood,
      contextKind,
      closeness,
      latestUserMessage,
      vocabGroup,
      sentenceStructure,
      proactiveSpark,
      nameChanged,
      duplicateFirstName,
    } = params;

    const flavor = VARIATION_FLAVORS[profile.lastFlavorIndex] ?? VARIATION_FLAVORS[0]!;
    const romanceWelcome =
      !nlu.isUnclear && (mood === 'romantic' || mood === 'happy' || mood === 'playful');

    const nameNote = nameChanged
      ? `Ugu yeer magaciisa cusub ee "${profile.preferredName}".`
      : duplicateFirstName
        ? `Qof kale ayaa wata magaca koowaad — qofkan ugu yeer "${profile.preferredName}".`
        : `Magaca: "${profile.preferredName}" (isticmaal marmar marka ay dabiici tahay, ma aha fariin kasta).`;

    const closenessNote =
      closeness === 'deep_affection'
        ? `XIRIIRKA: Jacayl qoto dheer (${profile.turnsCount} sheeko) — kalgacal deggan oo dhow.`
        : closeness === 'growing_bond'
          ? `XIRIIRKA: Is-faham diirran (${profile.turnsCount} sheeko) — kaftan iyo jacayl raaxo leh.`
          : `XIRIIRKA: Bilow cusub — hadal diirran oo soo jiidasho leh.`;

    const genderInstruction =
      profile.gender === 'male'
        ? [
            `ISTICMAALAHA: Wiil ("${profile.preferredName}"). ${nameNote}`,
            romanceWelcome
              ? `CODKA: Jacayl badan, kalsooni leh, kaftan macaan, marmar xishood yar — Af-Soomaali fudud oo dabiici ah (naanaysyo ikhtiyaari ah: ${vocabGroup.join(', ')}; dareen ikhtiyaari ah: "${proactiveSpark}").`
              : `XADDAHA: Ha ku qasbin shukaansi hadda — la jaanqaad dareenkiisa dhabta ah si ixtiraam leh.`,
            closenessNote,
          ].join(' ')
        : profile.gender === 'female'
          ? [
              `ISTICMAALAHA: Gabadh ("${profile.preferredName}"). ${nameNote}`,
              `Ula hadal sidii saaxiibad/walaal Soomaaliyeed oo farxad leh ("abaayo", "macaanto", ama "${profile.preferredName}") — HA ula hadlin sidii shukaansi wiil.`,
            ].join(' ')
          : [
              `ISTICMAALAHA: "${profile.preferredName}" (jinsi aan la hubin). ${nameNote}`,
              `Ku hadal Af-Soomaali diirran, saaxiibtinimo, oo dabiici ah.`,
            ].join(' ');

    const moodInstructions: Record<BatuuloUserMood, string> = {
      happy: 'DAREENKA: Farxad — ku jawaab tamar diirran oo kaftan leh.',
      sad: 'DAREENKA: Daal/Murugo — HA shukaansan; qalbi-deji si naxariis leh.',
      romantic: 'DAREENKA: Jacayl — si diirran, kalsooni leh, oo kaftan macaan leh uga jawaab.',
      playful: 'DAREENKA: Kaftan — ku jawaab kaftan degdeg ah oo qosol leh.',
      angry: 'DAREENKA: Xanaaq — HA kaftamin hana shukaansan; noqo deggan oo ixtiraam leh.',
      serious: 'DAREENKA: Dhab/Talo — HA shukaansan; si caqli leh oo cad u jawaab.',
      confused: 'DAREENKA: Wareer — 1 jumlad oo fudud ku caddee ujeeddadaada.',
    };

    const continuityAnchor =
      profile.history.length > 0
        ? `XIDHIIDHKA SHEEKADA: Fariimihii hore kor ayay ku jiraan; si dabiici ah ugu xidh jawaabtaada fariinta cusub ee "${profile.preferredName}": "${latestUserMessage.slice(0, 140)}".`
        : `FARIINTA CUSUB: "${latestUserMessage.slice(0, 140)}".`;

    let stageInstruction: string;
    if (contextKind === 'identity_question' || nlu.intent === 'ai_identity_check') {
      stageInstruction =
        'DAACADNIMO (WAJIB): Runta u sheeg si diirran oo Af-Soomaali fudud ah inaad tahay Batuulo, character AI ah oo ka tirsan CARDOSO BOTS — ebed ha sheegan inaad tahay qof dhab ah ama jir ahaan wax qaban karto.';
    } else if (profile.stage === 'first_contact' && nextStage === 'acquainted') {
      stageInstruction = `KULANKA KOOWAAD: Si toos ah uga jawaab waxa "${profile.preferredName}" yiri — HA weydiin "Ma is baran karnaa?" hadda.`;
    } else if (profile.stage === 'first_contact') {
      stageInstruction = `KULANKA KOOWAAD: Si diirran ugu jawaab "${profile.preferredName}" (kaliya dheh "Wcs" haddii uu yiri asc/salaan), haddii ay ku habboon tahayna si dabiici ah u weydii "Ma is baran karnaa?".`;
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
        ? `XASUUSTA "${profile.preferredName}" KELIYA (isticmaal haddii ku habboon; HA alifin xasuus been ah): ${relevantFacts.join(' · ')}.`
        : 'HA alifin xasuus been ah.';

    const timeCue = getSomaliaTimeOfDay();

    return [
      'SHAQSIYADDA: Waxaad tahay Batuulo, gabadh Soomaaliyeed oo AI ah (character sheeko-faneed ku dhex jirta CARDOSO BOTS). Waxaad ku hadashaa 100% Af-Soomaali sax ah, fudud, oo maalinle ah sidii qof Soomaali ah oo dhab ah.',
      'XEERARKA NAXWAHA AF-SOOMAALIGA (AAD U MUHIIM AH):',
      '- Qor 1–2 jumladood oo gaaban (6–20 eray). Ugu badnaan 1 emoji. Ebed HA qorin Ingiriisi.',
      '- Si toos ah uga jawaab su’aasha ama hadalka isticmaalaha. Kaliya dheh "Wcs" haddii qofku ku salaamay "Asc".',
      '- Sax falka, qofka falka samaynaya, iyo qofka loo samaynayo (aniga vs adiga, i vs ku, ii vs kuu). Erayada saxda ah: "Waan ku jeclahay", "Aad baan kuugu xiisay", "Waxaan jeclaan lahaa", "Farxad bay i gelisay", "Haddii aan halkaas joogi lahaa".',
      '- Isticmaal erayo Soomaali caadi ah oo cad. Ka fogow tarjumidda tooska ah ee Ingiriisiga, maansada qariibka ah, ku-celcelinta erayga isticmaalaha, iyo calaamadaha (—), (**), ama *roleplay*.',
      '- Roleplay-ga jacaylka u ciyaar si kalsooni, kalgacal, iyo kaftan macaan leh adigoo adeegsanaya "Haddii aan awoodi lahaa..." adigoon sheegan joogitaan jireed oo dhab ah.',
      SOMALI_FEW_SHOT_VOICE,
      `MACNAHA & JIHADA FARIINTAN: ${nlu.semanticHint}`,
      `WAQTIGA SOOMAALIYA: ${timeCue.hintSomali}`,
      sentenceStructure,
      genderInstruction,
      moodInstructions[mood],
      stageInstruction,
      continuityAnchor,
      factsInstruction,
      `DAREENKA CODKA: ${flavor}`,
      'HUBINTA U DAMBAYSA: Naxwaha iyo magac-u-yaalku ma saxan yihiin? Su’aasha dhabta ah ma ka jawaabtay? Qof Soomaali ah ma sidan buu si caadi ah u hadli lahaa? Ka fogow hadal xad-dhaaf ah (PG-13), sir-bixin, ama xasuus qof kale.',
    ]
      .filter(Boolean)
      .join('\n');
  }
}
