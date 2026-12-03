export type QuranReciterKey =
  | 'alafasy'
  | 'abdulbasit'
  | 'sudais'
  | 'maher'
  | 'ghamdi'
  | 'dosari'
  | 'minshawi'
  | 'husary';

export interface QuranReciterInfo {
  key: QuranReciterKey;
  name: string;
  arabicName: string;
  basePath: string;
}

export const QURAN_RECITERS: Record<QuranReciterKey, QuranReciterInfo> = {
  alafasy: {
    key: 'alafasy',
    name: 'Sheikh Mishary Rashid Alafasy',
    arabicName: 'مشاري راشد العفاسي',
    basePath: 'https://download.quranicaudio.com/quran/mishaari_raashid_al_3afaasee',
  },
  abdulbasit: {
    key: 'abdulbasit',
    name: 'Sheikh Abdulbasit Abdulsamad',
    arabicName: 'عبدالباسط عبدالصمد',
    basePath: 'https://download.quranicaudio.com/quran/abdul_basit_murattal',
  },
  sudais: {
    key: 'sudais',
    name: 'Sheikh Abdulrahman Al-Sudais',
    arabicName: 'عبدالرحمن السديس',
    basePath: 'https://download.quranicaudio.com/quran/abdurrahmaan_as-sudays',
  },
  maher: {
    key: 'maher',
    name: 'Sheikh Maher Al-Muaiqly',
    arabicName: 'ماهر المعيقلي',
    basePath: 'https://download.quranicaudio.com/quran/maher_almu3aiqly/year1440',
  },
  ghamdi: {
    key: 'ghamdi',
    name: 'Sheikh Saad Al-Ghamdi',
    arabicName: 'سعد الغامدي',
    basePath: 'https://download.quranicaudio.com/quran/sa3d_al-ghaamidi/complete',
  },
  dosari: {
    key: 'dosari',
    name: 'Sheikh Yasser Al-Dosari',
    arabicName: 'ياسر الدوسري',
    basePath: 'https://download.quranicaudio.com/quran/yasser_ad-dussary',
  },
  minshawi: {
    key: 'minshawi',
    name: 'Sheikh Muhammad Siddiq Al-Minshawi',
    arabicName: 'محمد صديق المنشاوي',
    basePath: 'https://download.quranicaudio.com/quran/muhammad_siddeeq_al-minshaawee',
  },
  husary: {
    key: 'husary',
    name: 'Sheikh Mahmoud Khalil Al-Husary',
    arabicName: 'محمود خليل الحصري',
    basePath: 'https://download.quranicaudio.com/quran/mahmood_khaleel_al-husaree',
  },
};

export type QuranLiveRadioKey = 'abdulbasit' | 'sudais' | 'maher' | 'minshawi' | 'somali';

export interface QuranLiveRadioInfo {
  key: QuranLiveRadioKey;
  title: string;
  reciter: string;
  url: string;
}

export const QURAN_LIVE_RADIOS: Record<QuranLiveRadioKey, QuranLiveRadioInfo> = {
  abdulbasit: {
    key: 'abdulbasit',
    title: 'Quran Radio — Sheikh Abdulbasit (24/7 Live)',
    reciter: 'Sheikh Abdulbasit Abdulsamad',
    url: 'https://radio.mp3islam.com/listen/abdulbasit/radio.mp3',
  },
  sudais: {
    key: 'sudais',
    title: 'Quran Radio — Sheikh Al-Sudais (24/7 Live)',
    reciter: 'Sheikh Abdulrahman Al-Sudais',
    url: 'https://radio.mp3islam.com/listen/sudais/radio.mp3',
  },
  maher: {
    key: 'maher',
    title: 'Quran Radio — Sheikh Maher Al-Muaiqly (24/7 Live)',
    reciter: 'Sheikh Maher Al-Muaiqly',
    url: 'https://radio.mp3islam.com/listen/maher/radio.mp3',
  },
  minshawi: {
    key: 'minshawi',
    title: 'Quran Radio — Sheikh Al-Minshawi (24/7 Live)',
    reciter: 'Sheikh Muhammad Siddiq Al-Minshawi',
    url: 'https://radio.mp3islam.com/listen/minshawi/radio.mp3',
  },
  somali: {
    key: 'somali',
    title: 'Somali Quran Translation Radio (24/7 Live)',
    reciter: 'Tarjumaadda Quraanka Af-Soomaali',
    url: 'https://serverkw.quran-uni.com:8020/;',
  },
};

export interface QuranSurahInfo {
  number: number;
  name: string;
  arabicName: string;
  ayahs: number;
}

const RAW_SURAHS: ReadonlyArray<[number, string, string, number]> = [
  [1, 'Al-Fatihah', 'الفاتحة', 7],
  [2, 'Al-Baqarah', 'البقرة', 286],
  [3, 'Ali Imran', 'آل عمران', 200],
  [4, 'An-Nisa', 'النساء', 176],
  [5, 'Al-Maidah', 'المائدة', 120],
  [6, 'Al-Anam', 'الأنعام', 165],
  [7, 'Al-Araf', 'الأعراف', 206],
  [8, 'Al-Anfal', 'الأنفال', 75],
  [9, 'At-Tawbah', 'التوبة', 129],
  [10, 'Yunus', 'يونس', 109],
  [11, 'Hud', 'هود', 123],
  [12, 'Yusuf', 'يوسف', 111],
  [13, 'Ar-Rad', 'الرعد', 43],
  [14, 'Ibrahim', 'إبراهيم', 52],
  [15, 'Al-Hijr', 'الحجر', 99],
  [16, 'An-Nahl', 'النحل', 128],
  [17, 'Al-Isra', 'الإسراء', 111],
  [18, 'Al-Kahf', 'الكهف', 110],
  [19, 'Maryam', 'مريم', 98],
  [20, 'Taha', 'طه', 135],
  [21, 'Al-Anbya', 'الأنبياء', 112],
  [22, 'Al-Hajj', 'الحج', 78],
  [23, 'Al-Muminun', 'المؤمنون', 118],
  [24, 'An-Nur', 'النور', 64],
  [25, 'Al-Furqan', 'الفرقان', 77],
  [26, 'Ash-Shuara', 'الشعراء', 227],
  [27, 'An-Naml', 'النمل', 93],
  [28, 'Al-Qasas', 'القصص', 88],
  [29, 'Al-Ankabut', 'العنكبوت', 69],
  [30, 'Ar-Rum', 'الروم', 60],
  [31, 'Luqman', 'لقمان', 34],
  [32, 'As-Sajdah', 'السجدة', 30],
  [33, 'Al-Ahzab', 'الأحزاب', 73],
  [34, 'Saba', 'سبأ', 54],
  [35, 'Fatir', 'فاطر', 45],
  [36, 'Ya-Sin', 'يس', 83],
  [37, 'As-Saffat', 'الصافات', 182],
  [38, 'Sad', 'ص', 88],
  [39, 'Az-Zumar', 'الزمر', 75],
  [40, 'Ghafir', 'غافر', 85],
  [41, 'Fussilat', 'فصلت', 54],
  [42, 'Ash-Shuraa', 'الشورى', 53],
  [43, 'Az-Zukhruf', 'الزخرف', 89],
  [44, 'Ad-Dukhan', 'الدخان', 59],
  [45, 'Al-Jathiyah', 'الجاثية', 37],
  [46, 'Al-Ahqaf', 'الأحقاف', 35],
  [47, 'Muhammad', 'محمد', 38],
  [48, 'Al-Fath', 'الفتح', 29],
  [49, 'Al-Hujurat', 'الحجرات', 18],
  [50, 'Qaf', 'ق', 45],
  [51, 'Adh-Dhariyat', 'الذاريات', 60],
  [52, 'At-Tur', 'الطور', 49],
  [53, 'An-Najm', 'النجم', 62],
  [54, 'Al-Qamar', 'القمر', 55],
  [55, 'Ar-Rahman', 'الرحمن', 78],
  [56, 'Al-Waqiah', 'الواقعة', 96],
  [57, 'Al-Hadid', 'الحديد', 29],
  [58, 'Al-Mujadila', 'المجادلة', 22],
  [59, 'Al-Hashr', 'الحشر', 24],
  [60, 'Al-Mumtahanah', 'الممتحنة', 13],
  [61, 'As-Saf', 'الصف', 14],
  [62, 'Al-Jumuah', 'الجمعة', 11],
  [63, 'Al-Munafiqun', 'المنافقون', 11],
  [64, 'At-Taghabun', 'التغابن', 18],
  [65, 'At-Talaq', 'الطلاق', 12],
  [66, 'At-Tahrim', 'التحريم', 12],
  [67, 'Al-Mulk', 'الملك', 30],
  [68, 'Al-Qalam', 'القلم', 52],
  [69, 'Al-Haqqah', 'الحاقة', 52],
  [70, 'Al-Maarij', 'المعارج', 44],
  [71, 'Nuh', 'نوح', 28],
  [72, 'Al-Jinn', 'الجن', 28],
  [73, 'Al-Muzzammil', 'المزمل', 20],
  [74, 'Al-Muddaththir', 'المدثر', 56],
  [75, 'Al-Qiyamah', 'القيامة', 40],
  [76, 'Al-Insan', 'الإنسان', 31],
  [77, 'Al-Mursalat', 'المرسلات', 50],
  [78, 'An-Naba', 'النبأ', 40],
  [79, 'An-Naziat', 'النازعات', 46],
  [80, 'Abasa', 'عبس', 42],
  [81, 'At-Takwir', 'التكوير', 29],
  [82, 'Al-Infitar', 'الانفطار', 19],
  [83, 'Al-Mutaffifin', 'المطففين', 36],
  [84, 'Al-Inshiqaq', 'الانشقاق', 25],
  [85, 'Al-Buruj', 'البروج', 22],
  [86, 'At-Tariq', 'الطارق', 17],
  [87, 'Al-Ala', 'الأعلى', 19],
  [88, 'Al-Ghashiyah', 'الغاشية', 26],
  [89, 'Al-Fajr', 'الفجر', 30],
  [90, 'Al-Balad', 'البلد', 20],
  [91, 'Ash-Shams', 'الشمس', 15],
  [92, 'Al-Layl', 'الليل', 21],
  [93, 'Ad-Duhaa', 'الضحى', 11],
  [94, 'Ash-Sharh', 'الشرح', 8],
  [95, 'At-Tin', 'التين', 8],
  [96, 'Al-Alaq', 'العلق', 19],
  [97, 'Al-Qadr', 'القدر', 5],
  [98, 'Al-Bayyinah', 'البينة', 8],
  [99, 'Az-Zalzalah', 'الزلزلة', 8],
  [100, 'Al-Adiyat', 'العاديات', 11],
  [101, 'Al-Qariah', 'القارعة', 11],
  [102, 'At-Takathur', 'التكاثر', 8],
  [103, 'Al-Asr', 'العصر', 3],
  [104, 'Al-Humazah', 'الهمزة', 9],
  [105, 'Al-Fil', 'الفيل', 5],
  [106, 'Quraysh', 'قريش', 4],
  [107, 'Al-Maun', 'الماعون', 7],
  [108, 'Al-Kawthar', 'الكوثر', 3],
  [109, 'Al-Kafirun', 'الكافرون', 6],
  [110, 'An-Nasr', 'النصر', 3],
  [111, 'Al-Masad', 'المسد', 5],
  [112, 'Al-Ikhlas', 'الإخلاص', 4],
  [113, 'Al-Falaq', 'الفلق', 5],
  [114, 'An-Nas', 'الناس', 6],
];

export const QURAN_SURAHS: readonly QuranSurahInfo[] = RAW_SURAHS.map(
  ([number, name, arabicName, ayahs]) => ({
    number,
    name,
    arabicName,
    ayahs,
  })
);

function normalizeSurahText(text: string): string {
  return text
    .toLowerCase()
    .replace(/^(surah|suurad|suurah|al-|ar-|as-|at-|an-|ad-|ash-|az-|adh-)/g, '')
    .replace(/[^a-z0-9\u0600-\u06FF]/g, '');
}

export function findQuranSurah(input: string): QuranSurahInfo | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const num = Number(trimmed);
  if (Number.isInteger(num) && num >= 1 && num <= 114) {
    return QURAN_SURAHS[num - 1] ?? null;
  }

  const exactAr = QURAN_SURAHS.find((s) => s.arabicName === trimmed);
  if (exactAr) return exactAr;

  const norm = normalizeSurahText(trimmed);
  if (!norm) return null;

  const exactNorm = QURAN_SURAHS.find((s) => normalizeSurahText(s.name) === norm);
  if (exactNorm) return exactNorm;

  const partial = QURAN_SURAHS.find(
    (s) =>
      normalizeSurahText(s.name).includes(norm) ||
      norm.includes(normalizeSurahText(s.name)) ||
      s.arabicName.includes(trimmed)
  );
  return partial ?? null;
}

export function resolveReciterKey(raw?: string | null): QuranReciterKey {
  const key = (raw ?? '').trim().toLowerCase() as QuranReciterKey;
  if (key in QURAN_RECITERS) return key;
  return 'alafasy';
}

export function buildSurahAudioUrl(reciterKey: QuranReciterKey, surahNumber: number): string {
  const reciter = QURAN_RECITERS[reciterKey] ?? QURAN_RECITERS.alafasy;
  const padded = String(Math.max(1, Math.min(114, Math.floor(surahNumber)))).padStart(3, '0');
  return `${reciter.basePath}/${padded}.mp3`;
}

export interface QuranAyahResult {
  verseKey: string;
  surahNumber: number;
  surahName: string;
  surahArabic: string;
  ayahNumber: number;
  arabicUthmani: string;
  somaliTranslation: string;
  englishTranslation: string;
}

function stripHtmlTags(raw: string): string {
  return raw
    .replace(/<sup[^>]*>.*?<\/sup>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Fetches any Holy Qur'an Ayah (e.g. "2:255" or "random") live from the official
 * Quran.com v4 API with Arabic Uthmani + Somali (#46 Mahmud Muhammad Abduh) + English (#20 Saheeh International).
 */
export async function fetchQuranAyah(reference = 'random'): Promise<QuranAyahResult> {
  const ref = reference.trim().toLowerCase();
  const isRandom = !ref || ref === 'random';

  let endpoint: string;
  if (isRandom) {
    endpoint =
      'https://api.quran.com/api/v4/verses/random?language=en&fields=text_uthmani&translations=46,20';
  } else {
    if (!/^\d{1,3}:\d{1,3}$/.test(ref)) {
      throw new Error('Geli tixraac sax ah sida `2:255` (Ayat al-Kursi), `1:1`, `36:1`, ama `random`.');
    }
    endpoint = `https://api.quran.com/api/v4/verses/by_key/${encodeURIComponent(
      ref
    )}?language=en&fields=text_uthmani&translations=46,20`;
  }

  const res = await fetch(endpoint, {
    headers: { Accept: 'application/json', 'User-Agent': 'CARDOSO-BOTS/1.0' },
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    throw new Error(`Aayadda "${reference}" lama helin (HTTP ${res.status}). Hubi lambarka suuradda & aayadda.`);
  }

  const json = (await res.json()) as {
    verse?: {
      verse_key?: string;
      text_uthmani?: string;
      translations?: Array<{ resource_id?: number; text?: string }>;
    };
  };

  const verse = json.verse;
  if (!verse?.verse_key || !verse.text_uthmani) {
    throw new Error('Jawaabta API-ga Quraanka way dhimanayd. Fadlan mar kale isku day.');
  }

  const [surahStr, ayahStr] = verse.verse_key.split(':');
  const surahNum = Number(surahStr) || 1;
  const ayahNum = Number(ayahStr) || 1;
  const surahInfo = QURAN_SURAHS[surahNum - 1] ?? QURAN_SURAHS[0]!;

  const translations = verse.translations ?? [];
  const somaliRaw = translations.find((t) => t.resource_id === 46)?.text ?? '';
  const englishRaw = translations.find((t) => t.resource_id === 20)?.text ?? '';

  return {
    verseKey: verse.verse_key,
    surahNumber: surahNum,
    surahName: surahInfo.name,
    surahArabic: surahInfo.arabicName,
    ayahNumber: ayahNum,
    arabicUthmani: verse.text_uthmani.trim(),
    somaliTranslation: stripHtmlTags(somaliRaw),
    englishTranslation: stripHtmlTags(englishRaw),
  };
}
