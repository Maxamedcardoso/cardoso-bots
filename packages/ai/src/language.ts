import type { AiLanguageCode } from '@cardoso/shared';

const ARABIC_CHAR_REGEX = /[\u0600-\u06FF\u0750-\u077F]/;

const SOMALI_MARKERS = new Set([
  'waa',
  'waxaa',
  'waxaan',
  'sidee',
  'tahay',
  'mahadsanid',
  'mahadsan',
  'waan',
  'fiican',
  'soomaali',
  'somali',
  'walaal',
  'sxb',
  'saaxiib',
  'haye',
  'maxaa',
  'maxaad',
  'igu',
  'ayaa',
  'ayaan',
  'aad',
  'bilaash',
  'caawi',
  'fadlan',
  'nabad',
  'subax',
  'galab',
  'habeen',
  'wanaagsan',
  'asc',
  'wsc',
  'wcs',
  'alx',
  'alxd',
  'iwaran',
  'kwrn',
  'fcn',
  'wll',
  'wl',
  'hye',
  'mhdsnd',
  'mhd',
  'msh',
  'insh',
  'mxt',
  'mxe',
  'assalamu',
  'asalamu',
  'calaykum',
  'salaan',
  'kawaran',
  'waran',
  'seetahay',
  'fiicanahay',
  'abowe',
  'aboowe',
  'abayo',
  'abaayo',
  'hayee',
  'war',
  'warya',
  'waryaa',
  'caadi',
  'qatar',
  'xagee',
  'goorma',
  'sax',
  'maya',
  'haa',
  'waayahay',
  'caawa',
  'saaka',
  'xalay',
  'adna',
  'aniga',
  'adiga',
  'walal',
  'walaalo',
  'halkan',
  'rabaa',
  'doonayaa',
  'samee',
  'sharax',
  'isharax',
  'sheeg',
  'barasho',
  'bulsho',
  'luqad',
  'su\'aal',
  'jawaab',
  'mahad',
  'dhis',
  'bilow',
  'shaqayn',
  'lacag',
  'hadda',
  'maanta',
  'beri',
  'shalay',
  'ku',
  'ka',
  'la',
  'u',
  'ee',
  'iyo',
  'maku',
  'imaada',
  'imanaysaa',
  'imaanaysaa',
  'jeceshahay',
  'jeclahay',
  'jeclahy',
  'xiisay',
  'xisay',
  'maxa',
  'mxa',
  'xage',
  'joogta',
  'joogtaa',
  'qalbi',
  'macaan',
  'macaanto',
  'gacaliye',
  'gacaliso',
  'ubax',
  'wadaa',
  'fiicnahy',
  'wan',
  'dhunko',
  'dhunkasho',
  'dhunkadaa',
  'dhunkado',
  'dhabanka',
  'hadiyad',
  'kulanno',
  'kulannaa',
  'shukulaato',
  'xiistay',
  'qlbi',
  'qalbigayga',
  'macaane',
  'gacaliyahayga',
  'boqorkaygii',
  'boqor',
  'boqorad',
  'jacayl',
  'jacaylkaygii',
  'noloshayda',
  'naftayda',
  'quruxlow',
  'qurux',
  'indhahayga',
  'xabiibkayga',
  'xabiibi',
  'farxaddayda',
  'hee',
  'amaan',
  'ammaan',
  'raalli',
  'xanaajisay',
  'xanaaqsanahay',
  'xanaaq',
  'arki',
  'halkee',
  'halke',
  'dhunkan',
  'lahayd',
  'xishood',
  'xishooday',
  'seexanayaa',
  'nabadgelyo',
  'gelyo',
  'maxad',
  'mxad',
  'mxd',
  'sde',
  'jeclahy',
  'jeceshahy',
  'jecelahay',
  'xageed',
  'maqneyd',
  'maqnayd',
  'illowday',
  'iloowday',
  'qalad',
  'qaladka',
  'murugo',
  'murugaysanahay',
  'cidlo',
  'kaligay',
  'daalanahay',
  'talo',
  'dhibaato',
  'kubadda',
  'cunto',
  'roob',
  'shaqo',
  'jaamacad',
  'kaftan',
  'hinaase',
  'shidan',
  'guurso',
  'guursadaa',
  'kaalay',
  'imow',
  'qaxwo',
  'qahwo',
  'shaah',
  'ninkaaga',
  'xaaskaaga',
  'faraxsanahay',
  'adiguna',
  'anigana',
  'runtii',
  'haddii',
  'laakiin',
  'maxaan',
  'yaa',
  'kumaad',
  'magacaa',
  'magacaygu',
  'magacayga',
  'hadhow',
  'baxayaa',
  'xumahay',
  'ii',
  'iga',
  'kuu',
  'kaa',
  'iiga',
]);

const ENGLISH_MARKERS = new Set([
  'the',
  'and',
  'is',
  'are',
  'am',
  'was',
  'were',
  'what',
  'how',
  'please',
  'help',
  'can',
  'could',
  'would',
  'should',
  'you',
  'your',
  'yourself',
  'me',
  'my',
  'hello',
  'hi',
  'hey',
  'thanks',
  'thank',
  'translate',
  'server',
  'discord',
  'bot',
  'explain',
  'create',
  'build',
  'why',
  'where',
  'when',
  'who',
  'do',
  'did',
  'does',
  'dont',
  'love',
  'miss',
  'sorry',
  'upset',
  'angry',
  'mad',
  'sad',
  'lonely',
  'tired',
  'bored',
  'really',
  'cute',
  'pretty',
  'beautiful',
  'handsome',
  'kiss',
  'hug',
  'good',
  'morning',
  'evening',
  'night',
  'goodnight',
  'bye',
  'goodbye',
  'break',
  'speak',
  'english',
  'tell',
  'compliment',
  'joke',
  'doing',
  'today',
  'tonight',
  'baby',
  'sweetheart',
  'honey',
  'flirt',
  'feel',
  'feeling',
  'fine',
  'great',
  'cool',
  'work',
  'study',
  'busy',
  'about',
  'with',
  'want',
  'need',
  'stop',
  'sleep',
  'sleeping',
  'talking',
  'talk',
  'chat',
  'wyd',
  'hru',
  'im',
  'seriously',
  'honestly',
  'something',
  'nice',
  'funny',
  'tease',
  'blush',
  'blushing',
  'bored',
  'happy',
  'excited',
]);

export type BatuuloLanguageMode = 'so' | 'en' | 'mixed';

export function detectExplicitLanguageRequest(text: string): BatuuloLanguageMode | null {
  const lower = text.toLowerCase();
  if (
    /\b(speak\s+english|talk\s+(?:in\s+|to\s+me\s+in\s+)?english|english\s+please|in\s+english|ingiriis(?:i)?\s+(?:igu\s+la\s+hadal|ku\s+hadal))\b/i.test(
      lower
    )
  ) {
    return 'en';
  }
  if (
    /\b(speak\s+somali|talk\s+(?:in\s+|to\s+me\s+in\s+)?somali|somali\s+please|af[\s-]*soomaali\s+(?:igu\s+la\s+hadal|ku\s+hadal)|soomaali\s+(?:igu\s+la\s+hadal|ku\s+hadal))\b/i.test(
      lower
    )
  ) {
    return 'so';
  }
  if (
    /\b(mix\s+somali\s+and\s+english|somali[\s-]+english|isku\s+dar\s+af[\s-]*soomaali\s+iyo\s+ingiriis)\b/i.test(
      lower
    )
  ) {
    return 'mixed';
  }
  return null;
}

export function detectBatuuloLanguageMode(
  text: string,
  preferredLanguage?: BatuuloLanguageMode
): BatuuloLanguageMode {
  const trimmed = text.trim();
  if (!trimmed) return preferredLanguage ?? 'so';

  const explicit = detectExplicitLanguageRequest(trimmed);
  if (explicit) return explicit;

  const lower = trimmed.toLowerCase();
  const tokens = lower
    .replace(/[^a-z'\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  if (tokens.length === 0) {
    return preferredLanguage ?? 'so';
  }

  let somaliScore = 0;
  let englishScore = 0;

  const hasSomaliReflexiveIs =
    /\b(?:aan|ma|way|waan|waad|la)\s+is\b|\bis\s+(?:bar|ark|fahm|jecel|ka|ku|la|u|dhex)\w*/i.test(
      lower
    );

  for (const rawTok of tokens) {
    const tok = rawTok.replace(/^'+|'+$/g, '');
    const noApos = tok.replace(/'/g, '');
    if (SOMALI_MARKERS.has(tok) || SOMALI_MARKERS.has(noApos)) {
      somaliScore += 1;
    }
    if (tok === 'is' && hasSomaliReflexiveIs) {
      continue;
    }
    if (ENGLISH_MARKERS.has(tok) || ENGLISH_MARKERS.has(noApos)) {
      englishScore += 1;
    }
  }

  // Boost multi-word Somali phrases & English contractions/clauses
  if (
    /\b(sidee\s+tahay|iska\s+waran|see\s+tahay|waan\s+ku|waxaan\s+|ma\s+i\s+|ma\s+ii\s+|ma\s+ku\s+|ma\s+kuu\s+|hee\s+qalbi|hee\s+qlbi|i\s+amaan|waad\s+iga)\b/i.test(
      lower
    )
  ) {
    somaliScore += 2;
  }
  if (
    /\b(i'm|i\s+am|you're|don't|can't|what's|how\s+are|miss\s+you|love\s+you|do\s+you|can\s+i|are\s+you|tell\s+me|complement\s+me|compliment\s+me|good\s+morning|good\s+night)\b/i.test(
      lower
    )
  ) {
    englishScore += 2;
  }

  // Genuine Somali-English code-switching
  if (somaliScore >= 1 && englishScore >= 1) {
    // Pure English message that merely mentions "batuulo" shouldn't become mixed; "batuulo" is not in SOMALI_MARKERS.
    return 'mixed';
  }
  if (somaliScore >= 1) {
    return 'so';
  }
  if (englishScore >= 1) {
    return 'en';
  }
  return preferredLanguage ?? 'so';
}

export function detectLanguage(text: string): AiLanguageCode {
  const trimmed = text.trim();
  if (!trimmed) return 'en';

  if (ARABIC_CHAR_REGEX.test(trimmed)) {
    return 'ar';
  }

  const tokens = trimmed
    .toLowerCase()
    .replace(/[^a-z'\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  if (tokens.length === 0) {
    return 'other';
  }

  let somaliScore = 0;
  let englishScore = 0;

  for (const token of tokens) {
    if (SOMALI_MARKERS.has(token)) somaliScore += 1;
    if (ENGLISH_MARKERS.has(token)) englishScore += 1;
  }

  // Boost distinctive Somali multi-word greetings / informal expressions
  const lower = trimmed.toLowerCase();
  if (
    lower.includes('sidee tahay') ||
    lower.includes('iska waran') ||
    lower.includes('see tahay') ||
    lower.includes('asc walaal') ||
    lower.includes('mahadsanid')
  ) {
    somaliScore += 3;
  }

  if (somaliScore > englishScore && somaliScore >= 1) {
    return 'so';
  }
  if (englishScore >= 1) {
    return 'en';
  }
  return 'en';
}

export function getLanguageDisplayName(code: AiLanguageCode): string {
  switch (code) {
    case 'so':
      return 'Somali (Soomaali)';
    case 'ar':
      return 'Arabic (العربية)';
    case 'en':
      return 'English';
    default:
      return 'the user’s language';
  }
}
