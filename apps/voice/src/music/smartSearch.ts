import type {
  MusicQueryLanguage,
  MusicSearchResult,
  ProviderSearchContext,
  SearchIntentKind,
} from './providers/types.js';

const ARABIC_CHAR_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;
const HINDI_DEVANAGARI_REGEX = /[\u0900-\u097F]/;
const TURKISH_CHAR_REGEX = /[ğüşöçıİĞÜŞÖÇ]/;

const SOMALI_QUERY_MARKERS = new Set([
  'soomaali',
  'somali',
  'somalia',
  'hees',
  'heeso',
  'heesaha',
  'qaraami',
  'qaaci',
  'dhaanto',
  'jacayl',
  'muusik',
  'muusig',
  'wadani',
  'guur',
  'xasan',
  'aadan',
  'samatar',
  'nimco',
  'dareen',
  'magool',
  'sulfa',
  'tubeec',
  'fiska',
  'farxiyo',
  'khadra',
  'daahir',
  'maxamed',
  'axmed',
  'cabdi',
  'cali',
  'cumar',
  'xuseen',
  'faadumo',
  'cismaan',
  'saalax',
  'dhuule',
  'digfeer',
  'qamar',
  'suugaani',
  'maanta',
  'mooge',
  'shankaroon',
  'horseed',
  'waaberi',
  'hobolada',
  'gabay',
  'buraanbur',
]);

const ARABIC_ROMANIZED_MARKERS = new Set([
  'arabic',
  'arab',
  'habibi',
  'tarab',
  'oud',
  'amr',
  'diab',
  'sherine',
  'elissa',
  'fairuz',
  'fairouz',
  'nancy',
  'ajram',
  'kalthoum',
  'kulthum',
  'kalthom',
  'tamer',
  'hosny',
  'wael',
  'kfoury',
  'kadim',
  'sahir',
  'aseel',
  'hameem',
  'nassay',
  'nasheed',
  'anashid',
]);

const TURKISH_MARKERS = new Set([
  'turkish',
  'turkiye',
  'turkce',
  'turk',
  'muzik',
  'sarki',
  'arabesk',
  'tarkan',
  'sezen',
  'aksu',
  'muslum',
  'ibrahim',
  'tatlises',
  'dedubluman',
  'simarik',
  'anadolu',
]);

const HINDI_MARKERS = new Set([
  'hindi',
  'bollywood',
  'indian',
  'punjabi',
  'desizone',
  'desi',
  'gaane',
  'arijit',
  'singh',
  'lata',
  'mangeshkar',
  'kishore',
  'rahman',
  'pritam',
  'kesariya',
  'tum',
  'qawwali',
  'ghazal',
]);

const GENRE_MOOD_WORDS = new Set([
  'songs',
  'song',
  'music',
  'mix',
  'playlist',
  'hits',
  'top',
  'best',
  'old',
  'classic',
  'classics',
  'romantic',
  'love',
  'sad',
  'chill',
  'lofi',
  'beats',
  'radio',
  'fm',
  'live',
  'instrumental',
  'traditional',
  'folk',
  'pop',
  'jazz',
  'afrobeats',
  'african',
  'somali',
  'soomaali',
  'arabic',
  'turkish',
  'hindi',
  'bollywood',
  'heeso',
  'qaraami',
  'qaaci',
  'muusik',
]);

const NOISE_MODIFIER_WORDS = new Set([
  'remix',
  'mashup',
  'nightcore',
  'slowed',
  'reverb',
  'karaoke',
  '8d',
  'sped',
  'ringtone',
  'parody',
  'type',
  'lofi',
]);

const SOMALI_TRANSLITERATION_MAP: Record<string, string[]> = {
  xasan: ['hassan', 'hasan'],
  hassan: ['xasan'],
  hasan: ['xasan', 'hassan'],
  aadan: ['adan', 'aden'],
  adan: ['aadan', 'aden'],
  aden: ['aadan', 'adan'],
  maxamed: ['mohamed', 'mohammed', 'muhammad'],
  mohamed: ['maxamed'],
  mohammed: ['maxamed'],
  axmed: ['ahmed', 'ahmad'],
  ahmed: ['axmed'],
  cali: ['ali'],
  ali: ['cali'],
  cabdi: ['abdi'],
  abdi: ['cabdi'],
  cumar: ['omar', 'umar'],
  omar: ['cumar'],
  cismaan: ['osman', 'othman'],
  osman: ['cismaan'],
  ciise: ['isse', 'issa'],
  isse: ['ciise'],
  xuseen: ['hussein', 'hussen'],
  hussein: ['xuseen'],
  xaliimo: ['halima', 'halimo'],
  halima: ['xaliimo'],
  faadumo: ['fadumo', 'faduma', 'fatima'],
  fadumo: ['faadumo'],
  caasha: ['asha', 'aisha'],
  nimco: ['nimo', 'nimca', 'nimko'],
  nimko: ['nimco'],
  dareen: ['daren'],
  daren: ['dareen'],
  khadra: ['hadra', 'khadro'],
  daahir: ['dahir', 'tahir'],
  dahir: ['daahir'],
  saalax: ['salax', 'salah'],
  salah: ['saalax'],
  ismaaciil: ['ismail'],
  ismail: ['ismaaciil'],
  cabdullaahi: ['abdullahi', 'abdalla', 'cabdalla'],
  abdullahi: ['cabdullaahi'],
  farxiyo: ['farhiya', 'farhiyo'],
  farhiya: ['farxiyo'],
  suldaan: ['sultan', 'suldan'],
  qaasim: ['qasim', 'kasim'],
  soomaali: ['somali'],
  somali: ['soomaali'],
  heeso: ['somali songs', 'hees'],
  hees: ['somali song'],
  heesaha: ['somali songs'],
  qaraami: ['somali classic', 'qaraami'],
  qaaci: ['qaraami', 'somali acoustic'],
  muusik: ['music'],
  muusig: ['music'],
  hore: ['old', 'classic'],
};

export function foldUnicodeForMatching(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[أإآا]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[ğ]/gi, 'g')
    .replace(/[ü]/gi, 'u')
    .replace(/[ş]/gi, 's')
    .replace(/[ö]/gi, 'o')
    .replace(/[ç]/gi, 'c')
    .replace(/[ıİ]/g, 'i')
    .toLowerCase();
}

export function tokenizeForMatching(input: string): string[] {
  const folded = foldUnicodeForMatching(input);
  return folded
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 || /^\d+$/.test(t));
}

function collapseDoubleLetters(token: string): string {
  return token.replace(/([a-z])\1+/g, '$1');
}

function boundedLevenshtein(a: string, b: string, maxDist = 2): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  const rows = a.length + 1;
  const cols = b.length + 1;
  let prev = new Array<number>(cols);
  for (let j = 0; j < cols; j++) prev[j] = j;

  for (let i = 1; i < rows; i++) {
    const curr = new Array<number>(cols);
    curr[0] = i;
    let rowMin = curr[0]!;
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j]! + 1, curr[j - 1]! + 1, prev[j - 1]! + cost);
      if (curr[j]! < rowMin) rowMin = curr[j]!;
    }
    if (rowMin > maxDist) return maxDist + 1;
    prev = curr;
  }
  return prev[cols - 1]!;
}

function tokensFuzzyMatch(
  queryToken: string,
  candidateToken: string,
  allowEditDistance = true
): number {
  if (queryToken === candidateToken) return 1.0;

  const qCollapsed = collapseDoubleLetters(queryToken);
  const cCollapsed = collapseDoubleLetters(candidateToken);
  if (qCollapsed === cCollapsed && qCollapsed.length >= 3) return 0.94;

  // Check explicit Somali transliteration pairs
  const mapped = SOMALI_TRANSLITERATION_MAP[queryToken];
  if (mapped?.includes(candidateToken)) return 0.95;

  // Prefix match for longer words
  if (
    queryToken.length >= 4 &&
    candidateToken.length >= 4 &&
    (candidateToken.startsWith(queryToken) || queryToken.startsWith(candidateToken))
  ) {
    return 0.85;
  }

  // Bounded typo edit distance only on the user's original query tokens (never chained on variants)
  if (allowEditDistance && queryToken.length >= 4 && candidateToken.length >= 4) {
    const allowed = queryToken.length >= 7 ? 2 : 1;
    const dist = boundedLevenshtein(qCollapsed, cCollapsed, allowed);
    if (dist <= allowed) {
      return dist === 1 ? 0.84 : 0.74;
    }
  }

  return 0;
}

export function detectMusicQueryLanguage(rawQuery: string): MusicQueryLanguage {
  const trimmed = rawQuery.normalize('NFC').trim();
  if (!trimmed) return 'en';

  if (ARABIC_CHAR_REGEX.test(trimmed)) return 'ar';
  if (HINDI_DEVANAGARI_REGEX.test(trimmed)) return 'hi';
  if (TURKISH_CHAR_REGEX.test(trimmed)) return 'tr';

  const tokens = tokenizeForMatching(trimmed);
  let so = 0;
  let ar = 0;
  let tr = 0;
  let hi = 0;

  for (const token of tokens) {
    if (SOMALI_QUERY_MARKERS.has(token)) so += 1;
    if (ARABIC_ROMANIZED_MARKERS.has(token)) ar += 1;
    if (TURKISH_MARKERS.has(token)) tr += 1;
    if (HINDI_MARKERS.has(token)) hi += 1;
  }

  const max = Math.max(so, ar, tr, hi);
  if (max === 0) return 'en';
  if (so === max) return 'so';
  if (ar === max) return 'ar';
  if (tr === max) return 'tr';
  if (hi === max) return 'hi';
  return 'intl';
}

export function classifySearchIntent(rawQuery: string): SearchIntentKind {
  const trimmed = rawQuery.trim();
  if (/^https?:\/\//i.test(trimmed)) return 'direct_url';

  const tokens = tokenizeForMatching(trimmed);
  if (tokens.length === 0) return 'specific_track';

  const radioExactWords = new Set(['quran', 'somali', 'lofi', 'chill', 'pop', 'jazz']);
  if (tokens.length === 1 && radioExactWords.has(tokens[0]!)) {
    return 'radio_preset';
  }

  const genreHits = tokens.filter((t) => GENRE_MOOD_WORDS.has(t)).length;
  // e.g. "Somali old songs", "Arabic romantic songs", "Turkish music", "Hindi songs", "live radio"
  if (
    genreHits === tokens.length ||
    (genreHits >= 2 && tokens.length <= 4) ||
    tokens.includes('radio') ||
    tokens.includes('playlist') ||
    tokens.includes('mix')
  ) {
    return 'genre_mood';
  }

  return 'specific_track';
}

function somaliRulePhoneticToken(token: string): string | null {
  let out = token
    .replace(/^x/, 'h')
    .replace(/x/g, 'h')
    .replace(/^c(?=[aeiou])/g, '')
    .replace(/aa/g, 'a')
    .replace(/ee/g, 'e')
    .replace(/ii/g, 'i')
    .replace(/oo/g, 'o')
    .replace(/uu/g, 'u')
    .replace(/'/g, '');
  if (out !== token && out.length >= 2) {
    return out;
  }
  return null;
}

export function buildSearchPlan(
  rawQuery: string,
  options: { limit?: number; timeoutMs?: number } = {}
): ProviderSearchContext {
  const originalQuery = rawQuery.normalize('NFC').trim();
  const language = detectMusicQueryLanguage(originalQuery);
  const intent = classifySearchIntent(originalQuery);
  const limit = options.limit ?? 5;
  const timeoutMs = options.timeoutMs ?? 8000;

  const variants: string[] = [];
  const seen = new Set<string>();
  const addVariant = (q: string) => {
    const clean = q.normalize('NFC').replace(/\s+/g, ' ').trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) return;
    seen.add(key);
    variants.push(clean);
  };

  // 1. Always preserve and search the user's exact original query first
  addVariant(originalQuery);

  // 2. Folded Turkish/diacritic/Arabic normalized variant if distinct
  const folded = foldUnicodeForMatching(originalQuery);
  if (folded && folded !== originalQuery.toLowerCase()) {
    addVariant(folded);
  }

  // 3. Token-level Somali / phonetic transliteration variants
  const rawTokens = originalQuery
    .normalize('NFC')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  if (rawTokens.length > 0 && rawTokens.length <= 6) {
    const tokenChoices: string[][] = rawTokens.map((tok) => {
      const lowerTok = foldUnicodeForMatching(tok).replace(/[^\p{L}\p{N}]/gu, '');
      const choices = [tok];
      const mapped = SOMALI_TRANSLITERATION_MAP[lowerTok];
      if (mapped) {
        for (const m of mapped) choices.push(m);
      }
      const rulePhonetic = somaliRulePhoneticToken(lowerTok);
      if (rulePhonetic && !choices.includes(rulePhonetic)) {
        choices.push(rulePhonetic);
      }
      return choices;
    });

    // Build primary alternative variant (pick first transliteration for each token)
    const primaryAlt = tokenChoices.map((c) => c[1] ?? c[0]!).join(' ');
    addVariant(primaryAlt);

    // Build secondary alternative variant (e.g. Aden vs Adan)
    const secondaryAlt = tokenChoices.map((c) => c[2] ?? c[1] ?? c[0]!).join(' ');
    addVariant(secondaryAlt);
  }

  // 4. Broad cultural / mood / era expansion queries (used for genre_mood or fallback enrichment)
  const expandedQueries: string[] = [];
  const addExpanded = (q: string) => {
    const clean = q.trim();
    if (clean && !seen.has(clean.toLowerCase()) && !expandedQueries.includes(clean)) {
      expandedQueries.push(clean);
    }
  };

  const lower = folded;
  if (intent === 'genre_mood') {
    if (language === 'so' || lower.includes('somali') || lower.includes('qaraami') || lower.includes('heeso')) {
      if (lower.includes('old') || lower.includes('classic') || lower.includes('qaraami') || lower.includes('hore')) {
        addExpanded('somali qaraami');
        addExpanded('Hassan Aden Samatar');
        addExpanded('Khadra Daahir');
        addExpanded('Magool');
      } else {
        addExpanded('somali music');
        addExpanded('Nimco Dareen');
        addExpanded('Hassan Aden Samatar');
      }
    } else if (language === 'ar' || lower.includes('arabic')) {
      addExpanded(lower.includes('romantic') || lower.includes('love') ? 'arabic romantic' : 'arabic music');
      addExpanded('Sherine');
      addExpanded('Amr Diab');
    } else if (language === 'tr' || lower.includes('turkish')) {
      addExpanded('turkish music');
      addExpanded('Tarkan');
      addExpanded('türkçe müzik');
    } else if (language === 'hi' || lower.includes('hindi') || lower.includes('bollywood')) {
      addExpanded('bollywood hits');
      addExpanded('Arijit Singh');
    } else if (lower.includes('african') || lower.includes('afrobeats')) {
      addExpanded('afrobeats');
      addExpanded('african music');
    }
  }

  return {
    originalQuery,
    variants: variants.slice(0, 4),
    expandedQueries: expandedQueries.slice(0, 4),
    language,
    intent,
    limit,
    timeoutMs,
  };
}

function getAllQueryTokensForScoring(plan: ProviderSearchContext): string[][] {
  return plan.variants
    .map((v) => tokenizeForMatching(v))
    .filter((arr) => arr.length > 0);
}

export function scoreTrackRelevance(
  plan: ProviderSearchContext,
  candidate: MusicSearchResult
): number {
  const titleTokens = tokenizeForMatching(candidate.title);
  const artistTokens = tokenizeForMatching(candidate.artist);
  const combinedTokens = [...titleTokens, ...artistTokens];
  const combinedText = `${foldUnicodeForMatching(candidate.title)} ${foldUnicodeForMatching(candidate.artist)}`;

  if (combinedTokens.length === 0) return 0;

  const queryTokenSets = getAllQueryTokensForScoring(plan);
  let bestSemanticScore = 0;

  for (let vIdx = 0; vIdx < queryTokenSets.length; vIdx++) {
    const qTokens = queryTokenSets[vIdx]!;
    const allowEdits = vIdx === 0;
    let matchedSum = 0;
    let exactCount = 0;

    for (const qt of qTokens) {
      let bestTokenMatch = 0;
      for (const ct of combinedTokens) {
        const sim = tokensFuzzyMatch(qt, ct, allowEdits);
        if (sim > bestTokenMatch) bestTokenMatch = sim;
      }
      matchedSum += bestTokenMatch;
      if (bestTokenMatch >= 0.94) exactCount += 1;
    }

    const coverage = matchedSum / qTokens.length;
    let variantScore = coverage * 62;

    // Exact phrase match bonus in title or artist
    const variantFolded = foldUnicodeForMatching(plan.variants[vIdx] ?? '');
    if (variantFolded.length >= 4 && combinedText.includes(variantFolded)) {
      variantScore += 22;
    }

    // Extra boost when original query matched directly
    if (vIdx === 0 && exactCount === qTokens.length) {
      variantScore += 8;
    }

    // Title-focused bonus vs artist-focused match
    const titleHits = qTokens.filter((qt) =>
      titleTokens.some((tt) => tokensFuzzyMatch(qt, tt) >= 0.85)
    ).length;
    const artistHits = qTokens.filter((qt) =>
      artistTokens.some((at) => tokensFuzzyMatch(qt, at) >= 0.85)
    ).length;

    if (titleHits > 0) variantScore += Math.min(10, titleHits * 4);
    if (artistHits > 0) variantScore += Math.min(8, artistHits * 4);

    if (variantScore > bestSemanticScore) {
      bestSemanticScore = variantScore;
    }
  }

  // For broad genre/mood/era queries, also match against expanded queries & cultural tags
  if (plan.intent === 'genre_mood') {
    for (const exp of plan.expandedQueries) {
      const expTokens = tokenizeForMatching(exp);
      if (expTokens.length === 0) continue;
      let matched = 0;
      for (const et of expTokens) {
        if (combinedTokens.some((ct) => tokensFuzzyMatch(et, ct) >= 0.85)) {
          matched += 1;
        }
      }
      const expScore = (matched / expTokens.length) * 65;
      if (expScore > bestSemanticScore) {
        bestSemanticScore = expScore;
      }
    }
    if (candidate.source === 'radio' && bestSemanticScore >= 25) {
      bestSemanticScore += 14;
    }
  }

  // Penalize unsolicited remix/mashup/lofi/karaoke unless the user explicitly asked for it
  const queryLower = foldUnicodeForMatching(plan.originalQuery);
  for (const modWord of NOISE_MODIFIER_WORDS) {
    if (
      !queryLower.includes(modWord) &&
      (titleTokens.includes(modWord) || artistTokens.includes(modWord))
    ) {
      bestSemanticScore -= 18;
    }
  }

  // Penalize generic radio stations when user asked for a specific song/artist
  if (plan.intent === 'specific_track' && candidate.source === 'radio') {
    bestSemanticScore -= 25;
  }

  // Availability weighting (only applied when track actually matches query!)
  if (bestSemanticScore >= 32) {
    switch (candidate.availability) {
      case 'full':
        bestSemanticScore += 14;
        break;
      case 'live':
        bestSemanticScore += plan.intent === 'genre_mood' || plan.intent === 'radio_preset' ? 12 : 4;
        break;
      case 'preview':
        bestSemanticScore += 8;
        break;
      case 'metadata_only':
        bestSemanticScore -= 6;
        break;
      default:
        break;
    }
  }

  return Math.max(0, Math.min(100, Math.round(bestSemanticScore)));
}

export function isRelevantResult(plan: ProviderSearchContext, score: number): boolean {
  if (plan.intent === 'genre_mood' || plan.intent === 'radio_preset') {
    return score >= 35;
  }
  return score >= 45;
}

export function deduplicateAndRankResults(
  plan: ProviderSearchContext,
  rawResults: MusicSearchResult[],
  limit = plan.limit
): MusicSearchResult[] {
  const scored: MusicSearchResult[] = [];
  for (const item of rawResults) {
    const score = scoreTrackRelevance(plan, item);
    if (!isRelevantResult(plan, score)) continue;
    scored.push({
      ...item,
      relevanceScore: score,
    });
  }

  // Sort descending by relevanceScore, breaking ties by playback availability
  const availabilityOrder: Record<string, number> = {
    full: 4,
    live: 3,
    preview: 2,
    metadata_only: 1,
  };

  scored.sort((a, b) => {
    const diff = (b.relevanceScore ?? 0) - (a.relevanceScore ?? 0);
    if (Math.abs(diff) >= 6) return diff;
    const availDiff =
      (availabilityOrder[b.availability ?? 'preview'] ?? 0) -
      (availabilityOrder[a.availability ?? 'preview'] ?? 0);
    if (availDiff !== 0) return availDiff;
    return diff;
  });

  // Deduplicate by normalized track identity (title+artist) AND URL
  const unique: MusicSearchResult[] = [];
  const seenUrls = new Set<string>();
  const seenTracks = new Set<string>();

  for (const item of scored) {
    const urlKey = item.url || item.sourceUrl || '';
    if (urlKey && seenUrls.has(urlKey)) continue;

    const normTitle = tokenizeForMatching(item.title).slice(0, 5).join(' ');
    const normArtist = tokenizeForMatching(item.artist).slice(0, 3).join(' ');
    const trackKey = normTitle && normArtist ? `${normTitle}::${normArtist}` : '';

    if (trackKey && seenTracks.has(trackKey)) {
      continue;
    }

    if (urlKey) seenUrls.add(urlKey);
    if (trackKey) seenTracks.add(trackKey);
    unique.push(item);
    if (unique.length >= limit) break;
  }

  return unique;
}
