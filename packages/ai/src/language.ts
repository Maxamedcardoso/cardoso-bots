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
]);

const ENGLISH_MARKERS = new Set([
  'the',
  'and',
  'is',
  'are',
  'what',
  'how',
  'please',
  'help',
  'can',
  'you',
  'hello',
  'hi',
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
]);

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
