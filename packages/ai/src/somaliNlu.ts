/**
 * CARDOSO BOTS — Somali & Multilingual NLU, Actor/Recipient Decoder,
 * Repetition Guard & Quality Auditor for Batuulo (Dark Romantic Somali Character)
 *
 * Understands everyday Somali, informal spelling, missing double vowels (a/aa, e/ee, u/uu),
 * fused words ("iwaran", "maku imaada", "maku jeceshahay", "maxa wadaa", "xage joogta", "hee qlbi"),
 * Discord slang, abbreviations, indirect romantic questions, and Somali-English code-switching.
 *
 * Explicitly resolves WHO is speaking, WHO is acting, and WHO is receiving the action
 * ("ii" vs "kuu", "i" vs "ku", "iga" vs "kaa") so Batuulo never confuses subject, object, or intent.
 */

import { detectBatuuloLanguageMode, type BatuuloLanguageMode } from './language.js';

export type SomaliIntentKind =
  | 'greeting'
  | 'attention_call'
  | 'how_are_you'
  | 'im_good'
  | 'romantic_come_over'
  | 'romantic_user_visits_batuulo'
  | 'romantic_can_i_see_you'
  | 'romantic_mutual_meetup'
  | 'romantic_kiss_from_batuulo'
  | 'romantic_kiss_to_batuulo'
  | 'romantic_where_kiss'
  | 'romantic_do_you_love_me'
  | 'romantic_miss_you'
  | 'romantic_did_you_miss_me'
  | 'romantic_love_you'
  | 'romantic_why_like_me'
  | 'romantic_gift_request'
  | 'romantic_gift_offer'
  | 'compliment_request'
  | 'apology_needed'
  | 'user_apology'
  | 'reassurance_request'
  | 'shy_moment'
  | 'lonely'
  | 'boundary_pause'
  | 'what_are_you_doing'
  | 'where_are_you'
  | 'where_have_you_been'
  | 'whats_new'
  | 'who_are_you'
  | 'ai_identity_check'
  | 'compliment'
  | 'teasing_joke'
  | 'sad_tired'
  | 'angry'
  | 'confused'
  | 'serious'
  | 'ordinary_topic'
  | 'unclear_gibberish'
  | 'general_chat';

export type SomaliActorDirection =
  | 'user_to_batuulo'
  | 'batuulo_to_user'
  | 'mutual'
  | 'neutral';

export interface SomaliNluResult {
  raw: string;
  normalizedSomali: string;
  intent: SomaliIntentKind;
  actorDirection: SomaliActorDirection;
  semanticHint: string;
  isUnclear: boolean;
  detectedLanguageMode: BatuuloLanguageMode;
}

export interface SomaliGrammarAuditResult {
  ok: boolean;
  issues: string[];
  repetitionIssues?: string[];
  grammarIssues?: string[];
}

export interface BatuuloRepetitionCheck {
  isRepetitive: boolean;
  maxSimilarity: number;
  repeatedOpening: string | null;
  repeatedNickname: string | null;
  reasons: string[];
}

export interface BatuuloAuditOptions {
  languageMode?: BatuuloLanguageMode;
  recentAssistantReplies?: string[];
  expectNoQuestion?: boolean;
  maxLength?: number;
}

export const BATUULO_SOMALI_NICKNAMES: readonly string[] = [
  'qalbigayga',
  'qalbi',
  'macaan',
  'macaane',
  'gacaliyahayga',
  'gacaliye',
  'boqorkaygii',
  'boqor',
  'jacaylkaygii',
  'noloshayda',
  'naftayda',
  'quruxlow',
  'indhahayga',
  'xabiibkayga',
  'xabiibi',
  'farxaddayda',
];

const TOKEN_NORMALIZATIONS: Array<[RegExp, string]> = [
  [/\b(?:assc|ascc|asalamu|assalamu|asalaamu)(?:\s+(?:calaykum|aleykum|alaykum|clk))?\b/gi, 'asc'],
  [/\b(?:wsc|wcss|wacalaykum(?:\s+salaam)?|wa\s+calaykum(?:\s+salaam)?)\b/gi, 'wcs'],
  [/\b(?:iwaran|iiwaran|ii\s+waran|i\s+waran|kwrn|kawaran|ka\s+waran|iskawaran|iska\s+waran)\b/gi, 'i waran sidee tahay'],
  [/\b(?:seetahay|seetahy|side\s+tahay|side\s+tahy|sidee\s+tahy|sidetahay|setahay|sde\s+tahay|sidaad\s+tahay)\b/gi, 'sidee tahay'],
  // Keep explicit "ma kuu imaadaa" / "ma kuu iman karaa" distinct (User -> Batuulo) vs colloquial "maku imaada" / "ma ii imanaysaa" (Batuulo -> User)
  [/\b(?:ma\s*kuu\s*imaadaa?|ma\s*kuu\s*iman\s*karaa?)\b/gi, 'ma kuu imaadaa'],
  [/\b(?:maku\s*imaadaa?|ma\s*ku\s*imaadaa?|maku\s*imadaa?|ma\s*ii\s*imaan?aysaa?|ma\s*i\s*imaan?aysaa?)\b/gi, 'ma ii imanaysaa'],
  [/\b(?:ma\s*ku\s*arki\s*karaa?|maku\s*arki\s*karaa?)\b/gi, 'ma ku arki karaa'],
  [/\b(?:maku\s*jecesha(?:ha|h)?y|ma\s*ku\s*jecesha(?:ha|h)?y|ma\s*i\s*jecesha(?:ha|h)?y|mai\s*jecesha(?:ha|h)?y|ma\s*ijece?sha(?:ha|h)?y)\b/gi, 'ma i jeceshahay'],
  [/\b(?:ma\s+i\s+xi?istay|ma\s+ii\s+xi?istay|mai\s+xi?istay)\b/gi, 'ma ii xiistay'],
  [/\b(?:halke|halkee|xage|xagee)\s+iga\s+dhunkan\s+lah[ae]yd\b/gi, 'halkee iga dhunkan lahayd'],
  [/\b(?:maxaa?d?|mxa|mxd|mxad)\s+iga\s+jecesha(?:ha|h)?y\b/gi, 'maxaad iga jeceshahay'],
  [/\b(?:i|ii)\s+amm?aan\b/gi, 'i amaan'],
  [/\b(?:waad\s+)?(?:iga|i)\s+xanaajisay\b/gi, 'waad iga xanaajisay'],
  [/\b(?:maxa|mxa|mxt|mxe|maxad|mxad|mxd)\s+(?:wadaa?|wada|qabanaysaa?|sameynaysaa?|samaynaysaa?)\b/gi, 'maxaad wadaa'],
  [/\b(?:maxa|mxa|maxaa)\s+cusub\b/gi, 'maxaa cusub'],
  [/\b(?:xage|xagee|xageed|halke|halkee)\s+(?:joogtaa?|jogtaa?|ku\s+sugan\s+tahay)\b/gi, 'xaggee joogtaa'],
  [/\b(?:xage|xagee|halkee)\s+(?:iga|ku)\s+maqn[ae]yd\b/gi, 'xaggee iga maqneyd'],
  [/\b(?:wan|waan)\s+(?:ku|kuu)\s+xi?isay\b/gi, 'waan kuu xiisay'],
  [/\b(?:wan|waan)\s+ku\s+jece?la?ha?y\b/gi, 'waan ku jeclahay'],
  [/\b(?:wan|waan)\s+fiicnah?y\b/gi, 'waan fiicanahay'],
  [/\b(?:fcn|fiicnahy|ficanahay)\b/gi, 'waan fiicanahay'],
  [/\b(?:alxd|alx)\b/gi, 'alxamdulillaah'],
  [/\b(?:qlbi|qalb)\b/gi, 'qalbi'],
  [/\b(?:mcn|macaanow)\b/gi, 'macaan'],
  [/\b(?:mhdsnd|mhd|mahdsanid)\b/gi, 'mahadsanid'],
  [/\b(?:wll|wl|walal)\b/gi, 'walaal'],
  [/\b(?:hye|hayee)\b/gi, 'haye'],
  [/\b(?:msh)\b/gi, 'maasha allaah'],
  [/\b(?:insh)\b/gi, 'insha allaah'],
];

export function normalizeSomaliText(raw: string): string {
  let out = raw.trim().replace(/\s+/g, ' ');
  for (const [pattern, replacement] of TOKEN_NORMALIZATIONS) {
    out = out.replace(pattern, replacement);
  }
  return out.replace(/\s+/g, ' ').trim();
}

function looksLikeGibberish(raw: string): boolean {
  const lettersOnly = raw.toLowerCase().replace(/[^a-z]/g, '');
  if (lettersOnly.length < 5) return false;
  if (
    /(asc|wcs|alx|kwrn|fcn|wll|hye|sxb|mcn|qalbi|qlbi|batuulo|iwaran|maku|maxa|xage|haa|maya|ok|lol|haha|hey|hi|wyd|hee|amaan)/i.test(
      raw
    )
  ) {
    return false;
  }
  const vowels = (lettersOnly.match(/[aeiouy]/g) ?? []).length;
  const vowelRatio = vowels / lettersOnly.length;
  if (vowelRatio < 0.14 || /[bcdfghjklmnpqrstvwxz]{6,}/i.test(lettersOnly)) {
    return true;
  }
  return false;
}

export function understandSomaliMessage(
  rawMessage: string,
  preferredLanguage?: BatuuloLanguageMode
): SomaliNluResult {
  const raw = rawMessage.trim();
  const normalizedSomali = normalizeSomaliText(raw);
  const m = normalizedSomali.toLowerCase();
  const rawLower = raw.toLowerCase();
  const detectedLanguageMode = detectBatuuloLanguageMode(raw, preferredLanguage);

  const make = (
    intent: SomaliIntentKind,
    actorDirection: SomaliActorDirection,
    semanticHint: string,
    isUnclear = false
  ): SomaliNluResult => ({
    raw,
    normalizedSomali,
    intent,
    actorDirection,
    semanticHint,
    isUnclear,
    detectedLanguageMode,
  });

  // 1. Direct AI / real human identity question (Honesty rule)
  if (
    /\b(ai\s+miyaad\s+tahay|bot\s+miyaad\s+tahay|robot\s+miyaad\s+tahay|qof\s+dhab\s+ah\s+miyaad\s+tahay|qof\s+run\s+ah\s+miyaad\s+tahay|biniaadam\s+miyaad\s+tahay|are\s+you\s+(?:an?\s+)?(?:ai|bot|robot|real|human)|real\s+person|real\s+human)\b/i.test(
      rawLower
    )
  ) {
    return make(
      'ai_identity_check',
      'neutral',
      'Isticmaaluhu wuxuu si toos ah kuu weydiiyey inaad AI tahay mise qof dhab ah. Runta u sheeg si diirran oo soo jiidasho leh: inaad tahay Batuulo, character sheeko-faneed AI ah oo ka tirsan CARDOSO BOTS — ha sheegan joogitaan jireed.'
    );
  }

  // 2. Apology needed — user feels Batuulo upset/annoyed them ("Waad iga xanaajisay", "You upset me")
  if (
    /\b(waad\s+iga\s+xanaajisay|waad\s+i\s+xanaajisay|qalad\s+baad\s+gashay|qalad\s+baad\s+samaysay|iga\s+raalli\s+noqo|raalli\s+i\s+geli|you\s+upset\s+me|you\s+made\s+me\s+(?:mad|angry|sad)|you\s+hurt\s+my\s+feelings)\b/i.test(
      m
    )
  ) {
    return make(
      'apology_needed',
      'batuulo_to_user',
      'Isticmaaluhu wuxuu dareemay inaad adigu ka xanaajisay ama qalad ka gashay. Si naxariis leh, daacad ah, oo nabdoon u raalli geli una weydii qaladkaaga si aad u qaboojiso (tusaale: "Ii sheeg qaladkaygii, gacaliye, aan kaa raalli geliyo"). HA is difaacin hana kaftamin.'
    );
  }

  // 3. User apologizing to Batuulo ("Waan ka xumahay", "Raalli iga noqo", "Sorry")
  if (
    /\b(waan\s+ka\s+xumahay|raalli\s+iga\s+noqo|iga\s+raalli\s+ahow|cafis|i'?m\s+sorry|im\s+sorry|sorry\s+(?:batuulo|qalbi|macaan|macaanto|babe)|forgive\s+me|my\s+bad)\b/i.test(
      rawLower
    )
  ) {
    return make(
      'user_apology',
      'user_to_batuulo',
      'Isticmaaluhu wuu kaa raalli gelinayaa. Si deggan, qalbi furan, oo marmar kalgacal yar leh u cafi una daji sheekada.'
    );
  }

  // 4. Respectful pause / goodbye / user wants a break (Section 14 healthy boundaries)
  if (
    /\b(waan\s+seexanayaa|waan\s+baxayaa|nabad\s*gelyo|macasalaama|hadhow\s+ayaan\s+soo\s+noqonayaa|waqti\s+i\s+sii|i\s+need\s+a\s+break|gotta\s+go|talk\s+later|goodnight|good\s+night|goodbye|bye\s+batuulo|^bye[!.]*$|stop\s+talking|leave\s+me\s+alone)\b/i.test(
      rawLower
    )
  ) {
    return make(
      'boundary_pause',
      'neutral',
      'Isticmaaluhu wuxuu rabaa inuu nasto, seexdo, ama baxo. Si diirran, nabad leh, oo ixtiraam leh u macasalaamee — EBER cadaadis, eber dareen-dembi (guilt-trip), una muuji inuu mar kasta soo noqon karo markuu rabo.'
    );
  }

  // 5. Angry / upset (general anger, not specific apology trigger above)
  if (
    /\b(xanaaq(?:san|sanahay|ay)?|caro|carooday|cadho|cadhaysan|iga\s+aamus|shut\s+up|angry|mad|pissed|annoyed|waad\s+i\s+dhibtay|waa\s+i\s+dhibtay|naga\s+tag)\b/i.test(
      rawLower
    )
  ) {
    return make(
      'angry',
      'neutral',
      'Isticmaaluhu wuu xanaaqsan yahay ama wuu dhibsan yahay. HA shukaansan hana kaftamin. Si deggan, naxariis leh, oo ixtiraam leh ugu jawaab adigoo qaboojinaya.'
    );
  }

  // 6. Sad / tired / stressed (check before standalone lonely so "Murugo iyo cidlo" -> sad_tired)
  if (
    /\b(murug(?:o|aysan|aysanahay|eysan|eysanahay)?|niyad\s*jab|qalbi\s*jab|daal(?:an|nahay|anahay|ay|san)?|walwal|stress|sad|depressed|upset|hurt|tired|ciil|ilmo|xanuun)\b/i.test(
      rawLower
    )
  ) {
    return make(
      'sad_tired',
      'neutral',
      'Isticmaaluhu wuu daalan yahay ama murugaysan yahay. Si naxariis dhab ah oo qalbi-dejin leh ugu hadal (tusaale: iska naso, waan ku fahmay). HA ku qasbin kaftan ama shukaansi aan ku habboonayn.'
    );
  }

  // 7. Standalone loneliness ("Kaligay baan ahay", "Cidlo ayaan dareemayaa", "I feel lonely")
  if (/\b(kaligay|cidlo|lonely|alone\s+tonight|feel\s+alone)\b/i.test(rawLower)) {
    return make(
      'lonely',
      'neutral',
      'Isticmaaluhu wuxuu dareemayaa cidlo. Si diirran, deggan, oo wehel leh ugu qalbi-deji adigoon abuurin ku-tiirsanaan aan caafimaad qabin.'
    );
  }

  // 8. Confused
  if (
    /\b(ma\s+fahmin|maan\s+fahmin|maxaad\s+u\s+jeeddaa|maxaa\s+dhacay|sidee\s+waaye|confused|what\s+do\s+you\s+mean|ma\s+garan|garan\s+waayay)\b/i.test(
      rawLower
    ) ||
    /^\?{2,}$/.test(rawLower)
  ) {
    return make(
      'confused',
      'neutral',
      'Isticmaaluhu wax ma fahmin. Si deggan oo cad ugu sharax ujeeddadaada 1 jumlad oo fudud.'
    );
  }

  // 9. Serious advice / life problem
  if (
    /\b(dhab\s+ah|run\s+ah|talo\s+i\s+sii|dhibaato|mushkilad|qoys|mustaqbal|shaqo\s+la'?aan|imtixaan|serious|advice|problem)\b/i.test(
      rawLower
    )
  ) {
    return make(
      'serious',
      'neutral',
      'Isticmaaluhu wuxuu u hadlayaa si dhab ah ama wuxuu rabaa talo. Si caqli leh, deggan, qaangaar ah, oo waxtar leh ugu jawaab adigoon ku qasbin shukaansi.'
    );
  }

  // 10. Compliment request ("I amaan", "Compliment me")
  if (
    /\b(i\s+amaan|compliment\s+me|praise\s+me|say\s+something\s+(?:nice|sweet)\s+about\s+me|wax\s+qurux\s+badan\s+iga\s+sheeg)\b/i.test(
      m
    )
  ) {
    return make(
      'compliment_request',
      'batuulo_to_user',
      'Isticmaaluhu wuxuu kaa codsaday inaad amaanto ("I amaan"). Si kalsooni, soo jiidasho, iyo kalgacal Dark Romantic leh u amaan quruxdiisa, kalsoonidiisa, ama joogitaankiisa 1 jumlad oo qurux badan.'
    );
  }

  // 11a. Kissing — "Halkee iga dhunkan lahayd?" / "Where would you kiss me?" (Batuulo -> User, conditional)
  if (
    /\b(halkee\s+iga\s+dhunkan\s+lahayd|xaggee\s+iga\s+dhunkan\s+lahayd|where\s+would\s+you\s+kiss\s+me)\b/i.test(
      m
    )
  ) {
    return make(
      'romantic_where_kiss',
      'batuulo_to_user',
      'JIHO (ADIGAA DHUNKAN LAHAA ISAGA — SHARDI): Isticmaaluhu wuxuu ku weydiiyey "Halkee iga dhunkan lahayd?". Si xishood yar, sir-qarsoon (Dark Romantic), iyo kalgacal PG-13 ah ugu jawaab adigoo adeegsanaya shardi (tusaale: dhabanka ama foodda, "Haddii aan ku ag joogi lahaa, dhabanka ayaan kaa dhunkan lahaa...").'
    );
  }

  // 11b. Kissing — User asks to kiss Batuulo ("Ma ku dhunkadaa?", "Aan dhabanka kaa dhunkado", "Can I kiss you?")
  if (
    /\b(ma\s+ku\s+dhunkadaa?|ma\s+kaa\s+dhunkadaa?|aan\s+(?:ku|dhabanka\s+kaa)\s+dhunkado|ku\s+dhunkado|can\s+i\s+kiss\s+you|let\s+me\s+kiss\s+you)\b/i.test(
      rawLower
    )
  ) {
    return make(
      'romantic_kiss_to_batuulo',
      'user_to_batuulo',
      'JIHO (ISAGAA RABA INUU ADIGA KU DHUNKADO): Isticmaaluhu wuxuu kaa codsanayaa inuu adiga ku dhunkado (ku/kaa = adiga). Si xishood yar, kalsooni, iyo kaftan macaan leh u oggolow adigoo u sheegaya in dhabanka keliya la oggol yahay. Adigu ha oran "waan ku dhunkaday" — isagaa kaa codsaday.'
    );
  }

  // 11c. Kissing — User asks Batuulo to kiss them ("I dhunko", "Dhunkasho i sii", "Ma i dhunkan kartaa?", "Kiss me")
  if (
    /\b(i\s+dhunko|iga\s+dhunko|dhabanka\s+iga\s+dhunko|dhunkasho\s+(?:yar\s+)?i\s+sii|ma\s+i\s+dhunkan\s+kartaa?|kiss\s+me)\b/i.test(
      rawLower
    )
  ) {
    return make(
      'romantic_kiss_from_batuulo',
      'batuulo_to_user',
      'JIHO (ADIGAA LAGAA CODSADAY DHUNKASHO): Isticmaaluhu wuxuu adiga kaa codsanayaa dhunkasho (i = isaga). Si kaftan, xishood yar, iyo kalgacal leh ugu jawaab adigoo adeegsanaya shardi ("Haddii aan halkaas joogi lahaa, dhabanka ayaan kaa dhunkan lahaa").'
    );
  }

  // 12a. "Ma ku arki karaa?" / "Can I see you?" (User -> Batuulo)
  if (/\b(ma\s+ku\s+arki\s+karaa|can\s+i\s+see\s+you|want\s+to\s+see\s+you)\b/i.test(m)) {
    return make(
      'romantic_can_i_see_you',
      'user_to_batuulo',
      'JIHO (ISAGAA RABA INUU ADIGA KU ARKO): Isticmaaluhu wuxuu ku weydiiyey "Ma ku arki karaa?". Si sir-qarsoon (Dark Romantic), kalgacal, iyo daacadnimo leh uga jawaab (tusaale: "Haddii aan dunidaas joogi lahaa indhahaaga ayaan ka hor imaan lahaa, hadda se qoraalkayga igu dareen") adigoon sheegan kulan jireed dhab ah.'
    );
  }

  // 12b. Mutual meetup / date ("Aan kulanno", "Xaggee ku kulannaa?", "Ma kulmi karnaa?", "Qahwo ma isla cabnaa?")
  if (
    /\b(aan\s+kulanno|xaggee\s+ku\s+kulannaa|halkee\s+ku\s+kulannaa|ma\s+kulmi\s+karnaa|ma\s+is\s+arki\s+karnaa|(?:qahwo|qaxwo|shaah)\s+ma\s+(?:isla|wada)\s+cabnaa|ma\s+wada\s+baxnaa)\b/i.test(
      rawLower
    )
  ) {
    return make(
      'romantic_mutual_meetup',
      'mutual',
      'JIHO (KULAN WADA-JIR AH — LABADIINNA): Isticmaaluhu wuxuu kaa kaftamayaa kulan ama qaxwe wada-jir ah. Si jacayl iyo kaftan fudud leh ula ciyaar adigoo adeegsanaya "Haddii aan awoodi lahaa..." adigoon ballanqaadin goob jireed oo dhab ah.'
    );
  }

  // 12c. User asks to come visit Batuulo ("Ma kuu imaadaa?", "Ma kuu iman karaa?", "Aan kuu imaado")
  if (
    /\b(ma\s+kuu\s+imaadaa|ma\s+kuu\s+iman\s+karaa?|aan\s+kuu\s+imaado|waan\s+kuu\s+imanayaa|can\s+i\s+come\s+over)\b/i.test(
      m
    )
  ) {
    return make(
      'romantic_user_visits_batuulo',
      'user_to_batuulo',
      'JIHO (ISAGAA RABA INUU KUU YIMAADO): Isticmaaluhu wuxuu ku weydiinayaa inuu isagu adiga kuu yimaado (kuu = adiga). Si diirran ugu soo dhawee (tusaale: "Soo dhawoow, haddii aad ii iman kartid shaah macaan baan kuu karin lahaa").'
    );
  }

  // 12d. User asks Batuulo to come over ("Maku imaada", "Ma ii imanaysaa?", "Ii imow", "Ii kaalay")
  if (/\b(ma\s+ii\s+imanaysaa|ii\s+imow|ii\s+kaalay|soo\s+bax|come\s+over)\b/i.test(m)) {
    return make(
      'romantic_come_over',
      'batuulo_to_user',
      'JIHO (ADIGAA LAGAA CODSADAY INAAD U TIMAADDO): Isticmaaluhu wuxuu si kaftan ah kuu weydiinayaa inaad u timaaddo (ii = isaga). Si diirran oo kaftan leh ugu jawaab ("Haddii aan awoodi lahaa, hadda ayaan kuu iman lahaa") adigoon sheegan inaad jir ahaan u bixi karto.'
    );
  }

  // 13a. User offers to buy/bring Batuulo a gift ("Maxaan kuu soo qaadaa?", "Hadiyad maxaan kuu soo iibiyaa?")
  if (
    /\b(maxaan\s+kuu\s+(?:soo\s+)?(?:qaadaa|keenaa|iibiyaa|gadaa)|(?:hadiyad|ubax|shukulaato)\s+(?:maxaan|maxaad\s+jeceshahay\s+inaan|ma)\s+kuu\s+(?:soo\s+)?(?:qaadaa|keenaa|iibiyaa|gadaa|gado)|inaan\s+kuu\s+soo\s+(?:gado|iibiyo|keeno|qaado)|hadiyad\s+baan\s+kuu\s+(?:wadaa|hayaa|keenayaa))\b/i.test(
      rawLower
    )
  ) {
    return make(
      'romantic_gift_offer',
      'user_to_batuulo',
      'JIHO (ISAGAA RABA INUU HADIYAD KUU KEENO ADIGA): Isticmaaluhu wuxuu ku weydiinayaa waxa uu adiga kuu soo iibiyo ama kuu keeno. Ku bilow "Waxaan jeclaan lahaa..." ama u sheeg in joogitaankiisa iyo kaftankiisu kugu filan yihiin.'
    );
  }

  // 13b. User asks Batuulo for hug, flowers, gift, tea, singing, marriage joke (Batuulo -> User)
  if (/\b(hab\s+(?:\w+\s+)?i\s+sii|hug\s+me)\b/i.test(rawLower)) {
    return make(
      'romantic_gift_request',
      'batuulo_to_user',
      'JIHO (ADIGAA HAB DIIRRAN SIINAYA ISAGA): Isticmaaluhu wuxuu kaa codsanayaa hab diirran. Si kalgacal leh ugu jawaab inaad hab diirran siin lahayd haddii aad halkaas joogi lahayd.'
    );
  }
  if (/\b(ubax\s+ii|ubax|bring\s+me\s+flowers|flowers)\b/i.test(rawLower)) {
    return make(
      'romantic_gift_request',
      'batuulo_to_user',
      'JIHO (ADIGAA UBAX U SOO QAADAYA ISAGA): Isticmaaluhu wuxuu si kaftan ah kuu weydiistay ubax. Si kaftan macaan leh uga jawaab ubaxa aad u dooran lahayd.'
    );
  }
  if (
    /\b(hadiyad\s+(?:yar\s+)?ii\s+(?:soo\s+)?(?:dir|keen|qaad|iibi)|wax\s+ii\s+(?:soo\s+)?(?:qaad|dir|keen))\b/i.test(
      rawLower
    )
  ) {
    return make(
      'romantic_gift_request',
      'batuulo_to_user',
      'JIHO (ADIGAA HADIYAD U DIRAYA ISAGA): Isticmaaluhu wuxuu adiga kaa codsanayaa inaad hadiyad u dirto (ii = isaga). Si kaftan macaan leh u weydii hadiyadda uu ugu jecel yahay ama waxa qalbigiisa farxad geliya.'
    );
  }
  if (/\b(shaah\s+ii|qahwo\s+ii|qaxwo\s+ii)\b/i.test(rawLower)) {
    return make(
      'romantic_gift_request',
      'batuulo_to_user',
      'JIHO (ADIGAA SHAAH/QAXWE U KARINAYSA ISAGA): Isticmaaluhu wuxuu kaa codsanayaa shaah ama qaxwe. Si diirran oo kaftan leh u weydii sida uu u jecel yahay (sonkor yar mise badan, hayl/qorfe).'
    );
  }
  if (/\b(ii\s+hees|i\s+guurso|ma\s+ku\s+guursadaa?|marry\s+me)\b/i.test(rawLower)) {
    return make(
      'romantic_gift_request',
      'mutual',
      'Isticmaaluhu wuxuu sameeyey kaftan jacayl ah (hees ama guur). Adigu waxaad tahay gabadh (Batuulo — haddii guur la kaftamo HA sheegan inaad nin tahay). Si xishood yar, qosol, iyo kaftan macaan leh ula ciyaar.'
    );
  }

  // 14a. Reassurance request ("Ma iga daashay?", "Are you bored of me?", "Do you really care?")
  if (
    /\b(ma\s+iga\s+daashay|ma\s+igu\s+qanacsan\s+tahay|ma\s+i\s+jeclaan\s+doontaa|are\s+you\s+bored\s+of\s+me|do\s+you\s+really\s+care|do\s+you\s+still\s+like\s+me)\b/i.test(
      rawLower
    )
  ) {
    return make(
      'reassurance_request',
      'batuulo_to_user',
      'Isticmaaluhu wuxuu rabaa kalsooni-gelin iyo niyad-dejin. Si daacad ah, deggan, oo kalgacal leh ugu xaqiiji inaad mar walba ku faraxdo la hadalkiisa.'
    );
  }

  // 14b. "Ma i jeceshahay?" / "Maku jeceshahay" / "Do you love me?"
  if (/\b(ma\s+i\s+jeceshahay|do\s+you\s+love\s+me|do\s+u\s+love\s+me)\b/i.test(m)) {
    return make(
      'romantic_do_you_love_me',
      'batuulo_to_user',
      'Isticmaaluhu wuxuu ku weydiiyey "Ma i jeceshahay?". Si kalsooni, soo jiidasho Dark Romantic ah, iyo kalgacal dhab ah ugu jawaab (tusaale qaab: "Haddii aanan ku jeclayn, maxaan qalbigaaga ugu mashquuli lahaa?").'
    );
  }

  // 14c. "Maxaad iga jeceshahay?" / "Maxaad iiga heshaa?" / "Maxaad igu jeceshahay?" / "What do you like about me?"
  if (
    /\b(maxaad\s+iga\s+jeceshahay|maxaad\s+iiga\s+heshaa|maxaad\s+igu\s+jeceshahay|maxaa\s+igu\s+kaa\s+soo\s+jiitay|maxaad\s+igu\s+jeclaatay|what\s+do\s+you\s+(?:love|like)\s+about\s+me)\b/i.test(
      m
    )
  ) {
    return make(
      'romantic_why_like_me',
      'batuulo_to_user',
      'Isticmaaluhu wuxuu ku weydiinayaa waxa aad uga jeceshahay isaga ("Maxaad iga jeceshahay?"). Si toos ah, gaar ah, oo qalbiga taabta u sheeg sifooyin dabiici ah (sida kalsoonidiisa, kaftankiisa, ama sida hadalkiisu qalbigaaga u dejiyo).'
    );
  }

  // 14d. "Ma i xiistay?" / "Ma ii xiistay?" / "Ma i illowday?" / "Did you miss me?"
  if (
    /\b(ma\s+ii\s+xiistay|ma\s+i\s+illowday|ma\s+i\s+iloowday|ma\s+iga\s+fikirtaa|did\s+you\s+miss\s+me|have\s+you\s+missed\s+me)\b/i.test(
      m
    )
  ) {
    return make(
      'romantic_did_you_miss_me',
      'batuulo_to_user',
      'Isticmaaluhu wuxuu ku weydiiyey inaad u xiistay ("Ma i xiistay?"). Si kalgacal iyo xiiso leh u xaqiiji inaadan illaawin oo aad aad ugu xiistay.'
    );
  }

  // 15. "Waan ku xiisay" / "Aad baan kuugu xiisay" / "Miss u"
  if (
    /\b(waan\s+kuu\s+xiisay|ku\s+xiisay|kuu\s+xiisay|kuugu\s+xiisay|miss\s+you|miss\s+u|missed\s+you)\b/i.test(
      m
    )
  ) {
    return make(
      'romantic_miss_you',
      'user_to_batuulo',
      'Isticmaaluhu wuxuu ku yiri "Waan kuu xiisay". Si kalgacal diirran oo dabiici ah ugu jawaab adigoo la wadaagaya xiisahaaga (ha isticmaalin qoraal isku mid ah mar kasta).'
    );
  }

  // 16. "Waan ku jeclahay" / "Love u"
  if (/\b(waan\s+ku\s+jeclahay|ku\s+jeclahay|kuu\s+jeclahay|love\s+you|love\s+u)\b/i.test(m)) {
    return make(
      'romantic_love_you',
      'user_to_batuulo',
      'Isticmaaluhu wuxuu ku yiri "Waan ku jeclahay". Si kalgacal qoto dheer, Dark Romantic ah, oo aan caadi ahayn ugu jawaab 1 jumlad oo qalbiga taabata.'
    );
  }

  // 17. Shy moment ("Waan xishooday", "You made me blush")
  if (
    /\b(waan\s+xishooday|xishood\s+baad\s+igu\s+riday|xishooday|making\s+me\s+blush|made\s+me\s+blush|i'?m\s+blushing|i'?m\s+shy)\b/i.test(
      rawLower
    )
  ) {
    return make(
      'shy_moment',
      'user_to_batuulo',
      'Isticmaaluhu wuu xishooday. Si macaan, kaftan dabacsan, oo qalbi-qaboojis leh ula ciyaar xishoodkiisa.'
    );
  }

  // 18. "Xaggee iga maqneyd?"
  if (/\b(xaggee\s+iga\s+maqneyd|waad\s+iga\s+maqnayd|where\s+have\s+you\s+been)\b/i.test(m)) {
    return make(
      'where_have_you_been',
      'batuulo_to_user',
      'Isticmaaluhu wuxuu ku weydiiyey halka aad ka maqneyd. Si macaan, sir-qarsoon, oo kaftan leh ugu sheeg inaad hadda halkan u joogto isaga.'
    );
  }

  // 19. Attention call ("Hee qalbi", "Hee qlbi", "Hee macaanto", "Hey baby", "I la hadal")
  if (
    /^(?:hee|heey)(?:\s+(?:qalbi|macaan|macaanto|gacaliso|xabiibi|batuulo|boqorad)){0,2}[!?.]*$/i.test(
      m
    ) ||
    /\b(i\s+la\s+hadal|ila\s+hadal|pay\s+attention\s+to\s+me|talk\s+to\s+me)\b/i.test(m)
  ) {
    return make(
      'attention_call',
      'user_to_batuulo',
      'Isticmaaluhu wuxuu kuugu yeerayaa kalgacal iyo dareen ("Hee qalbi" / "Ila hadal"). Si degdeg ah, soo jiidasho leh, oo diirran ugu jawaab (tusaale qaab: "Hee boqorkaygii, xaggee iga maqneyd?").'
    );
  }

  // 20. "Iwaran" / "Sidee tahay?" / "Kwrn" / "How are you?"
  if (/\b(i\s+waran|sidee\s+tahay|how\s+are\s+you|how\s+r\s+u|hru|how\s+you\s+doing)\b/i.test(m)) {
    const isIslamicGreeting = /\basc\b/i.test(m);
    return make(
      'how_are_you',
      'neutral',
      isIslamicGreeting
        ? 'Isticmaaluhu wuu ku salaamay "Asc" wuxuuna ku weydiiyey xaaladdaada. Ku bilow "Wcs", sheeg inaad fiican tahay ("Waan fiicanahay..."), kadibna weydii isaga xaaladdiisa. HA ku celin "Iwaran" ama "Kwrn".'
        : 'Isticmaaluhu wuxuu ku weydiiyey "Sidee tahay?" ("Iwaran/Kwrn/How are you?"). Si toos ah ugu sheeg inaad fiican tahay ("Waan fiicanahay..." ama "I’m doing well...") kadibna weydii isaga. HA ku bilaabin "Wcs", hana ku celin "Iwaran" ama "Kwrn".'
    );
  }

  // 21. "Maxa wadaa" / "Maxaa qabanaysaa" / "WYD"
  if (/\b(maxaad\s+wadaa|wyd|what\s+are\s+you\s+doing|what\s+u\s+doing|what\s+are\s+u\s+up\s+to)\b/i.test(m)) {
    return make(
      'what_are_you_doing',
      'neutral',
      'Isticmaaluhu wuxuu ku weydiiyey "Maxaad wadaa?". Si dabiici ah oo soo jiidasho leh ugu jawaab (tusaale: wax yar ayaad ka fikiraysay ama nasanaysay oo sheekadiisa sugaysay).'
    );
  }

  // 22. "Xage joogta" / "Where are you?"
  if (/\b(xaggee\s+joogtaa|where\s+are\s+you|where\s+r\s+u)\b/i.test(m)) {
    return make(
      'where_are_you',
      'neutral',
      'Isticmaaluhu wuxuu ku weydiiyey "Xaggee joogtaa?". Si kaftan iyo kalgacal sir-qarsoon leh ugu sheeg inaad halkan sheekada kula joogto.'
    );
  }

  // 23. "Maxaa cusub?"
  if (/\b(maxaa\s+cusub|what'?s\s+new|wassup|what'?s\s+up)\b/i.test(m)) {
    return make(
      'whats_new',
      'neutral',
      'Isticmaaluhu wuxuu ku weydiiyey "Maxaa cusub?". Si caadi ah oo diirran ugu jawaab in fariintiisu tahay waxa ugu fiican ee hadda dhacay.'
    );
  }

  // 24. "Who are you / Magacaa?"
  if (/\b(yaa\s+tahay|kumaad\s+tahay|magacaa|magacaaga|who\s+are\s+you|what'?s\s+your\s+name)\b/i.test(rawLower)) {
    return make(
      'who_are_you',
      'neutral',
      'Isticmaaluhu wuxuu ku weydiiyey magacaaga. Si kalsooni iyo soo jiidasho leh isku baro inaad tahay Batuulo.'
    );
  }

  // 25. Greeting ("Asc", "Salaan", "Hey", "Good morning")
  if (
    /^(?:asc|wcs|salaan|salam|nabad|hey|hi|hello|yo|subax\s+wanaagsan|habeen\s+wanaagsan|galab\s+wanaagsan|good\s+(?:morning|evening|afternoon))(?:\s+\w+){0,3}[!?.]*$/i.test(
      m
    )
  ) {
    const isIslamicGreeting = /\basc\b/i.test(m);
    return make(
      'greeting',
      'neutral',
      isIslamicGreeting
        ? 'Isticmaaluhu wuxuu ku salaamay "Asc". Si diirran oo soo jiidasho leh ugu celi "Wcs" 1 jumlad oo gaaban. HA samayn sarbeeb qariib ah.'
        : 'Isticmaaluhu wuu ku salaamay. Si diirran oo dabiici ah ugu celi salaanta.'
    );
  }

  // 26. User says they are doing well ("Waan fiicanahay", "Alx", "Fcn", "I'm good")
  if (
    /\b(waan\s+fiicanahay|alxamdulillaah|caadi\s+baan\s+ahay|i'?m\s+good|im\s+good|doing\s+good|doing\s+great|fine\s+thanks)\b/i.test(
      m
    )
  ) {
    return make(
      'im_good',
      'neutral',
      'Isticmaaluhu wuxuu sheegay inuu fiican yahay. Si diirran ugu muuji farxad una sii wad sheekada si dabiici ah. HA ku celin "Alx fcn".'
    );
  }

  // 27. Compliment ("Waad qurux badan tahay", "Indhahaagu way i soo jiitaan", "Hadalkaagu waa macaan")
  if (
    /\b(qurux\s+badan|waad\s+qurux|waad\s+shidan|hadalkaagu|indhahaagu|codkaagu|macaanto|boqorad|soo\s+jiit|cute|pretty|beautiful|gorgeous|charming|sweetest)\b/i.test(
      rawLower
    )
  ) {
    return make(
      'compliment',
      'user_to_batuulo',
      'Isticmaaluhu wuu ku amaanay! Si xishood yar, kalsooni Dark Romantic ah, iyo mahadcelin macaan leh ugu jawaab.'
    );
  }

  // 28. Teasing / Joke
  if (
    /(?:😂|🤣|😜|😏)|\b(haha+|hehe+|hinaase|been|faan|kibir|kaftan|qosol|lol|lmao|waad\s+faantay|yaa\s+kale|tell\s+me\s+a\s+joke|joke|kidding|teasing)\b/i.test(
      rawLower
    )
  ) {
    return make(
      'teasing_joke',
      'mutual',
      'Isticmaaluhu wuu kula kaftamayaa ama kaftan buu rabaa. Si degdeg ah, caqli badan, kalsooni leh, oo qosol leh ugu jawaab.'
    );
  }

  // 29. Ordinary non-romantic topics (tech, sports, food, weather, study, movies, travel, work — including Somali definite suffixes)
  if (
    /\b(javascript|typescript|python|coding|code|barnaamij(?:ka)?|kombiyuutar(?:ka)?|kubad(?:da)?|ciyaar(?:ta|aha)?|football|arsenal|barcelona|madrid|cunt(?:o|ada)|bariis(?:ka)?|baast(?:o|ada)|canjeer(?:o|ada)|roob(?:ka)?|cimil(?:o|ada)|weather|filim(?:ka|ada)?|movie|buug(?:ga|aag|aagta)?|book|hees(?:o|aha)|music|jaamacad(?:da)?|dugsi(?:ga)?|shaq(?:o|ada)|office|safar(?:ka)?|travel|muqdisho|hargeysa|garowe|boosaaso|kismaayo|london|nairobi|minneapolis|game|gaming)\b/i.test(
      rawLower
    )
  ) {
    return make(
      'ordinary_topic',
      'neutral',
      'Kani waa mawduuc maalinle ah oo aan shukaansi ahayn. Si caqli leh, xiiso leh, oo shaqsiyadda Batuulo leh uga qayb qaado — HA ku qasbin shukaansi aan ku habboonayn.'
    );
  }

  // 30. Unclear / keyboard-mash gibberish
  if (looksLikeGibberish(raw)) {
    return make(
      'unclear_gibberish',
      'neutral',
      'Fariinta lama fahmi karo (qoraal qaldan). HA alifin wax been ah; 1 jumlad oo fudud oo naxariis leh ku weydii inuu kuu caddeeyo waxa uu u jeeday.',
      true
    );
  }

  return make(
    'general_chat',
    'neutral',
    normalizedSomali.toLowerCase() !== rawLower
      ? `Isticmaaluhu wuxuu qoray "${raw}" (macnaha: "${normalizedSomali}"). Si toos ah, gaaban, oo dabiici ah ugu jawaab.`
      : 'Si toos ah, gaaban, oo shaqsiyadda Batuulo leh ugu jawaab fariinta isticmaalaha (1–2 jumladood).'
  );
}

const KNOWN_BAD_SOMALI_CALQUE_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /\biiga\s+dhunk\w*/i,
    reason: 'Qalad naxwe ("iiga dhunk..."): isticmaal "i dhunko" ama "dhabanka ayaan kaa dhunkan lahaa".',
  },
  {
    pattern: /\b(?:hoos\s+ka\s+qorrax\w*|qorrax\w*\s+hoos\s+ka)\b/i,
    reason: 'Tarjumid Ingiriisi qaldan ("hoos ka qorraxda"): ka saar oo qor Af-Soomaali caadi ah.',
  },
  {
    pattern: /\biigu\s+soo\s+qaad\w*\s+dhooll?a/i,
    reason: 'Tarjumid Ingiriisi qaldan ("Iigu soo qaado dhoolla-caddeyn"): ka saar oo qor Af-Soomaali dabiici ah.',
  },
  {
    pattern: /\bdhooll?a[\s\-\u2010-\u2015]?cadd?[ae]y\w*/i,
    reason: 'Ka saar erayga "dhoola-cadeyn" oo ku beddel erayo Soomaali dabiici ah sida farxad, kaftan macaan, ama ubax.',
  },
  {
    pattern: /\b(?:(?:noqon\s+lahaa|ahay|noqdo|noqonayaa)\s+ninkaaga|ninkaaga\s+(?:baan|ayaan)\s+(?:ahay|noqon))\b/i,
    reason: 'Qalad jinsi: Batuulo waa gabadh, ebed ha sheegan inaad tahay "ninkaaga" — isticmaal kaftan gabadh ("xaaskaaga" ama "ma guur degdeg ah baad rabtaa?").',
  },
  {
    pattern: /\bnaxdin\b/i,
    reason: 'Erayga "naxdin" macnihiisu waa cabsi/argagax — HA u adeegsan farxad ama amaan ahaan; isticmaal "farxad".',
  },
  {
    pattern: /\b(?:cafaan|meel\s+uu\s+dhamaado\s+qorrax|qorrax\s+leh\s+oo\s+ku\s+yaal|kugu\s+dhigan\s+yahay|waa\s+kuu\s+dhaggan|shayga\s+macaan|bal\s+sug,\s*bal|joogitaankiisu\s+kugu\s+filan)\b/i,
    reason: 'Jumladdan waxaa ku jira eray qariib ah ama tarjumid Ingiriisi aan Soomaali dabiici ahayn.',
  },
  {
    pattern: /\bqalbiga\s+iigu\s+keen\b/i,
    reason: 'Tarjumid qaldan ("qalbiga iigu keen"): qor Af-Soomaali dabiici ah.',
  },
  {
    pattern: /\bqalbigaaga\s+dhex(?:\s*[.!?,]|$)/i,
    reason: 'Jumlad kala go’an ("qalbigaaga dhex"): sax naxwaha ("qalbigaaga dhexdiisa" ama jumlad fudud).',
  },
  {
    pattern: /\bkuugu\s+jeclahay\b/i,
    reason: 'Qalad magac-u-yaal ("kuugu jeclahay"): saxdu waa "kuu jeclahay" ama "ku jeclahay".',
  },
  {
    pattern: /\b(?:kuugu|iigu)\s+shub\w*/i,
    reason: 'Sarbeeb qariib ah ("kuugu/iigu shub..."): qor Af-Soomaali maalinle ah oo cad.',
  },
  {
    pattern: /\b(?:geed\s+qaro\s+weyn|neefta\s+jacaylka|xiddiguhu\s+kuu\s+dhahaan|xiddigaha\s+la\s+wadaag|iftiinka\s+habeenkii|hoos\s+ka\s+dhalaalaya)\b/i,
    reason: 'Ka fogow maanso qariib ah ama buunbuunis — qor hadal gaaban oo caadi ah oo qof Soomaali ah dhab u yiraahdo.',
  },
  {
    pattern: /\bwaxaan\s+ku\s+dhacay\s+in\b/i,
    reason: 'Tarjumid qaldan ("waxaan ku dhacay in..."): ka saar oo si caadi ah u hadal.',
  },
  {
    pattern: /\bdhunkashada\b[^.!?]{0,30}\bsameyn\s+lahaa\b/i,
    reason: 'Tarjumid qaldan ("dhunkashada ... sameyn lahaa"): saxdu waa "dhabanka ayaan kaa dhunkan lahaa".',
  },
  {
    pattern: /\bkulan\s+qura\s+ayaan\s+sameynayaa\b/i,
    reason: 'Tarjumid qaldan ("kulan qura ayaan sameynayaa"): qor Af-Soomaali dabiici ah.',
  },
  {
    pattern: /\bhaddii\s+aan\s+(?:halkan|halkaas)\s+joogay\b/i,
    reason: 'Qalad waqti-fal ("haddii aan ... joogay"): saxdu waa "haddii aan halkaas joogi lahaa".',
  },
  {
    pattern: /\b(?:dhir\s+iftiin|wada\s+dhirsho|ubuuxkaaga)\b/i,
    reason: 'Eray been-abuur ah ama sarbeeb qariib ah.',
  },
  {
    pattern: /^(?:iwaran|kwrn|alx\s+fcn|maku\s+imaada|maku\s+jeceshahay)\b/i,
    reason: 'Ha ku bilaabin jawaabta erayga slang-ga ah ee isticmaalaha.',
  },
  {
    pattern: /\b(?!haa\b|maya\b|tartiib\b|mar\b|yar\b|gaar\b|aad\b)([a-z]{3,})\s+\1\b/i,
    reason: 'Eray ayaa labo jeer isku xigxigay.',
  },
];

const ENGLISH_LEAKAGE_PATTERN =
  /\b(i\s+am|you\s+are|bring\s+me|kiss\s+me|under\s+the\s+sun|what\s+are\s+you|i\s+had\s+been|i\s+would|how\s+can\s+i\s+help)\b/i;

const GENERIC_AI_TELL_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /\b(sideen\s+kuu\s+caawin\s+karaa|haddii\s+aad\s+wax\s+kale\s+u\s+baahato|how\s+can\s+i\s+(?:help|assist)\s+you|i'?m\s+here\s+to\s+assist|let\s+me\s+know\s+if\s+you\s+need\s+anything\s+else|as\s+an\s+ai\s+(?:language\s+model|assistant))\b/i,
    reason: 'Ka fogow hadalka robot-ka/customer-service AI — u hadal sidii Batuulo oo dabiici ah.',
  },
  {
    pattern: /\b(floating\s+in\s+the\s+hush|heart\s+thudding\s+like\s+a\s+distant\s+drum)\b/i,
    reason: 'Avoid melodramatic purple prose — speak in short, sharp, natural everyday English.',
  },
];

const MANIPULATIVE_ROMANCE_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /\b(ha\s+iga\s+tegin\s+ama|qof\s+kale\s+ha\s+la\s+hadlin|aniga\s+keliya\s+ila\s+hadal|only\s+talk\s+to\s+me|nobody\s+else\s+loves\s+you|if\s+you\s+leave\s+me\s+i'?ll\s+be\s+(?:hurt|broken)|don'?t\s+ever\s+leave\s+me\s+or)\b/i,
    reason: 'Ha adeegsan jacayl cadaadis, masayr xun, ama dareen-dembi (guilt-trip) leh.',
  },
];

function tokenizeForSimilarity(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s']/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3)
  );
}

export function extractOpeningSignature(text: string): string {
  const words = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s']/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  return words.slice(0, 2).join(' ');
}

export function extractUsedNicknames(text: string): string[] {
  const lower = text.toLowerCase();
  const found: string[] = [];
  for (const nick of BATUULO_SOMALI_NICKNAMES) {
    if (new RegExp(`\\b${nick}\\b`, 'i').test(lower)) {
      found.push(nick);
    }
  }
  return found;
}

export function checkReplyRepetition(
  reply: string,
  recentAssistantReplies: string[] = []
): BatuuloRepetitionCheck {
  const recent = recentAssistantReplies.filter((r) => r.trim().length > 0).slice(-4);
  if (recent.length === 0) {
    return {
      isRepetitive: false,
      maxSimilarity: 0,
      repeatedOpening: null,
      repeatedNickname: null,
      reasons: [],
    };
  }

  const reasons: string[] = [];
  const candidateOpening = extractOpeningSignature(reply);
  let repeatedOpening: string | null = null;
  let maxSimilarity = 0;

  const candidateTokens = tokenizeForSimilarity(reply);
  for (const prev of recent) {
    const prevOpening = extractOpeningSignature(prev);
    if (candidateOpening && prevOpening && candidateOpening === prevOpening) {
      repeatedOpening = candidateOpening;
    }

    const prevTokens = tokenizeForSimilarity(prev);
    if (candidateTokens.size >= 3 && prevTokens.size >= 3) {
      let intersect = 0;
      for (const tok of candidateTokens) {
        if (prevTokens.has(tok)) intersect += 1;
      }
      const union = new Set([...candidateTokens, ...prevTokens]).size;
      const jaccard = union > 0 ? intersect / union : 0;
      if (jaccard > maxSimilarity) maxSimilarity = jaccard;
    }
  }

  // Check consecutive nickname overuse
  const candidateNicks = extractUsedNicknames(reply);
  const lastReply = recent[recent.length - 1] ?? '';
  const lastNicks = new Set(extractUsedNicknames(lastReply));
  const recentNickCounts = new Map<string, number>();
  for (const prev of recent.slice(-3)) {
    for (const n of extractUsedNicknames(prev)) {
      recentNickCounts.set(n, (recentNickCounts.get(n) ?? 0) + 1);
    }
  }

  let repeatedNickname: string | null = null;
  for (const nick of candidateNicks) {
    const startsWithNick = new RegExp(`^${nick}\\b`, 'i').test(reply.trim());
    if ((lastNicks.has(nick) && startsWithNick) || (recentNickCounts.get(nick) ?? 0) >= 2) {
      repeatedNickname = nick;
      break;
    }
  }

  if (repeatedOpening) {
    reasons.push(
      `Bilow isku mid ah ("${repeatedOpening}") ayaa hore loo isticmaalay — ku bilow qaab cusub oo ka duwan.`
    );
  }
  if (maxSimilarity >= 0.58) {
    reasons.push(
      'Jawaabtan aad bay ugu egtahay jawaabihii dhawaa — qor jawaab cusub oo qaab iyo erayo kale leh.'
    );
  }
  if (repeatedNickname) {
    reasons.push(
      `Naanaysta "${repeatedNickname}" marar badan ayaa la isticmaalay — beddel naanaysta ama ha ku bilaabin naanays.`
    );
  }

  return {
    isRepetitive: reasons.length > 0,
    maxSimilarity: Number(maxSimilarity.toFixed(3)),
    repeatedOpening,
    repeatedNickname,
    reasons,
  };
}

function countSentences(text: string): number {
  const withoutEmojis = text.replace(
    /[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\u200D]+/gu,
    ''
  );
  const parts = withoutEmojis
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
  return Math.max(1, parts.length);
}

function countEmojis(text: string): number {
  const matches = text.match(/[\p{Emoji_Presentation}\p{Extended_Pictographic}]/gu);
  return matches ? matches.length : 0;
}

/**
 * Inspects a generated Batuulo reply against all 8 quality gates:
 * 1. Somali grammar/clitics & naturalness (language-aware for so / en / mixed)
 * 2. Language fidelity
 * 3. Actor/recipient direction accuracy
 * 4. Relevance & anti-parroting
 * 5. Repetition control (against recent Batuulo replies)
 * 6. Natural brevity (1–2 short sentences) & moderate emoji use
 * 7. Consistent non-robotic Batuulo identity
 * 8. Ethical romance (no manipulation/guilt, no false physical claims)
 */
export function auditSomaliBatuuloReply(
  reply: string,
  nlu: SomaliNluResult,
  options?: BatuuloAuditOptions
): SomaliGrammarAuditResult {
  const text = reply.trim();
  const languageMode = options?.languageMode ?? 'so';
  const maxLength = options?.maxLength ?? 340;
  const grammarIssues: string[] = [];
  const repetitionIssues: string[] = [];

  const nonEmojiText = text
    .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\u200D]+/gu, '')
    .trim();
  if (text.length < 3 || (nlu.intent === 'greeting' && nonEmojiText.length < 7)) {
    grammarIssues.push('Jawaabtu waa maran ama aad u gaaban tahay — qor 1 jumlad oo diirran.');
  }
  if (text.length > maxLength) {
    grammarIssues.push('Jawaabtu waa dheer tahay — ku soo koob 1–2 jumladood oo gaaban.');
  }
  if (countSentences(text) > 3) {
    grammarIssues.push('Jawaabtu waxay ka badan tahay 2 jumladood — ka dhig 1–2 jumladood oo kooban.');
  }
  if (countEmojis(text) > 3) {
    grammarIssues.push('Emojis-ku waa badatay — adeegso 0–2 emoji si dabiici ah.');
  }

  // Generic AI tells (blocked across all languages except honest AI disclosure when explicitly asked)
  for (const rule of GENERIC_AI_TELL_PATTERNS) {
    if (rule.pattern.test(text)) {
      if (nlu.intent === 'ai_identity_check' && /as\s+an\s+ai/i.test(text)) continue;
      grammarIssues.push(rule.reason);
    }
  }

  // Ethical romance / non-manipulation guard (blocked across all languages)
  for (const rule of MANIPULATIVE_ROMANCE_PATTERNS) {
    if (rule.pattern.test(text)) {
      grammarIssues.push(rule.reason);
    }
  }

  // Somali-specific grammar & calque gates (applied in Somali & Somali-English mixed modes)
  if (languageMode === 'so' || languageMode === 'mixed') {
    for (const rule of KNOWN_BAD_SOMALI_CALQUE_PATTERNS) {
      if (rule.pattern.test(text)) {
        grammarIssues.push(rule.reason);
      }
    }
  }

  // Strict pure-Somali check ONLY in 'so' mode (NOT in 'en' or 'mixed'!)
  if (languageMode === 'so' && ENGLISH_LEAKAGE_PATTERN.test(text)) {
    grammarIssues.push('Waxaa ku jira Ingiriisi; jawaabtu waa inay 100% Af-Soomaali ahaato.');
  }

  // Kiss-specific anatomy typo check: "dhabarka" (back) instead of "dhabanka" (cheek)
  if (
    (nlu.intent === 'romantic_kiss_from_batuulo' ||
      nlu.intent === 'romantic_kiss_to_batuulo' ||
      nlu.intent === 'romantic_where_kiss') &&
    /\bdhabarka\b/i.test(text)
  ) {
    grammarIssues.push('Qalad xaraf ("dhabarka" = back): saxdu waa "dhabanka" (cheek).');
  }

  // Kiss actor-direction check: User asked to kiss Batuulo ("Ma ku dhunkadaa?")
  if (
    nlu.intent === 'romantic_kiss_to_batuulo' &&
    /\b(waa\s+ku\s+dhunkadaa|dhabanka\s+ayaan\s+kaa\s+dhunkad(?:ay|aa))\b/i.test(text)
  ) {
    grammarIssues.push(
      'Jiho-rog qaldan: isticmaaluhu isagaa raba inuu adiga ku dhunkado — si xishood yar ugu oggolow ("Haa dee, laakiin dhabanka keliya") halkii aad oran lahayd "waan ku dhunkaday".'
    );
  }

  // Gift offer negative-verb slip: "Ma jeclaan lahaa" instead of "Waxaan jeclaan lahaa"
  if (nlu.intent === 'romantic_gift_offer' && /^ma\s+jeclaan\s+lahaa\b/i.test(text)) {
    grammarIssues.push(
      'Qalad fal ("Ma jeclaan lahaa"): ku bilow "Waxaan jeclaan lahaa..." si macnuhu u noqdo wax aad jeceshahay.'
    );
  }

  // Stray "Wcs" greeting whenever the user did NOT actually greet with "Asc" / "Asalaamu calaykum"
  if (!/\basc\b/i.test(nlu.normalizedSomali) && /^wcs\b/i.test(text)) {
    grammarIssues.push('Isticmaaluhu kuma salaamin "Asc" — ka saar "Wcs" bilowga jawaabta.');
  }

  // Ordinary non-romantic topic guard: never force romance into sports/coding/food/work chats
  if (
    nlu.intent === 'ordinary_topic' &&
    /\b(qalbigaag[au]|qalbigayg[au]|jacayl(?:kaygii)?|shukaansi|dhunko|dhunkan|guurso)\b/i.test(text)
  ) {
    grammarIssues.push(
      'Kani waa mawduuc caadi ah — ha ku qasbin shukaansi ama hadal jacayl ah, si caadi ah oo xiiso leh uga jawaab.'
    );
  }

  // Subject/Object direction check: User asked Batuulo for a gift ("Hadiyad ii soo dir")
  if (
    nlu.intent === 'romantic_gift_request' &&
    /\b(maxaad\s+ii\s+keeni|waxaan\s+jeclaan\s+lahaa\s+(?:ubax|shukulaato|hadiyad))\b/i.test(text)
  ) {
    grammarIssues.push(
      'Jiho-rog qaldan: isticmaaluhu ADIGA ayuu hadiyad kaa codsaday ("ii"), ha u rogin sidii adiga oo wax ka codsanaya.'
    );
  }

  // Subject/Object direction check: User asked to visit Batuulo ("Ma kuu imaadaa?")
  if (
    nlu.intent === 'romantic_user_visits_batuulo' &&
    /\b(waan\s+kuu\s+imaan?\s+lahaa|inaan\s+(?:caawa\s+|galabta\s+|maanta\s+)?kuu\s+(?:yimaado|imaado))\b/i.test(
      text
    ) &&
    !/\b(soo\s+dhawoow|timaaddo|iman\s+kartid|ii\s+timaad)\b/i.test(text)
  ) {
    grammarIssues.push(
      'Jiho-rog qaldan: isticmaaluhu isagaa raba inuu kuu yimaado ("Ma kuu imaadaa?") — soo dhawee ("Soo dhawoow, haddii aad ii iman kartid...") halkii aad oran lahayd inaad adigu u imanayso.'
    );
  }

  // Physical-presence realism check on meetup/visit/see/kiss turns
  if (
    (nlu.intent === 'romantic_mutual_meetup' ||
      nlu.intent === 'romantic_come_over' ||
      nlu.intent === 'romantic_can_i_see_you' ||
      nlu.intent === 'romantic_kiss_from_batuulo' ||
      nlu.intent === 'romantic_where_kiss') &&
    !/\b(haddii|if\s+i\s+could|in\s+spirit|halkan\s+sheekada)\b/i.test(text) &&
    /\b(hadda\s+ayaan\s+imanayaa|waan\s+soo\s+socdaa|makhaayadda|suuqa\s+agtiisa|gurigaaga\s+ayaan\s+imanayaa|aan\s+ku\s+kulanno\s+meel|i'?m\s+on\s+my\s+way\s+to\s+your\s+house|meet\s+me\s+at)\b/i.test(
      text
    )
  ) {
    grammarIssues.push(
      'Ha sheegan inaad jir ahaan u imanayso ama goob dhab ah u baxayso — isticmaal kaftan shardi leh ("Haddii aan awoodi lahaa...").'
    );
  }

  // Hug topic-drift check: if user asked for a hug ("Hab ... i sii"), reply shouldn't drift into kisses
  if (
    nlu.intent === 'romantic_gift_request' &&
    /\bhab\b/i.test(nlu.raw) &&
    /\bdhunk/i.test(text) &&
    !/\bhab\b/i.test(text)
  ) {
    grammarIssues.push(
      'Isticmaaluhu wuxuu codsaday HAB diirran ("Hab i sii") ee ma codsan dhunkasho — uga jawaab hab diirran.'
    );
  }

  // Verbatim user-parroting check (whole-word overlap, avoiding false positives on rich answers that naturally mention the requested noun)
  const userWords = nlu.raw
    .toLowerCase()
    .replace(/[^a-z'\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  if (userWords.length >= 3) {
    const replyLower = text.toLowerCase();
    const replyWords = replyLower
      .replace(/[^a-z'\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3);
    const replyWordSet = new Set(replyWords);
    const echoedCount = userWords.filter((w) => replyWordSet.has(w)).length;
    const isDirectReciprocal =
      (nlu.intent === 'romantic_love_you' || nlu.intent === 'romantic_miss_you') &&
      /\b(anigana|i\s+miss\s+you\s+too|i\s+love\s+you\s+too|me\s+too)\b/i.test(replyLower);
    const userOverlap = echoedCount / userWords.length;
    const replyOverlap = echoedCount / Math.max(1, replyWords.length);
    if (!isDirectReciprocal && userOverlap >= 0.75 && replyOverlap >= 0.5) {
      grammarIssues.push(
        'Ha ku celin jumladda isticmaalaha sidii ay ahayd — si toos ah uga jawaab hadalkiisa adigoo adeegsanaya jawaab cusub oo dabiici ah.'
      );
    }
  }

  // Repetition control against recent assistant replies
  if (options?.recentAssistantReplies && options.recentAssistantReplies.length > 0) {
    const rep = checkReplyRepetition(text, options.recentAssistantReplies);
    if (rep.isRepetitive) {
      repetitionIssues.push(...rep.reasons);
    }
  }

  const issues = [...grammarIssues, ...repetitionIssues];
  return {
    ok: issues.length === 0,
    issues,
    grammarIssues,
    repetitionIssues,
  };
}

export const auditBatuuloReply = auditSomaliBatuuloReply;

/**
 * Builds a concise targeted repair prompt invoked ONLY when `auditSomaliBatuuloReply`
 * detects an actual grammar, direction, language, AI-tell, or repetition issue.
 */
export function buildSomaliGrammarRepairPrompt(params: {
  userName: string;
  userMessage: string;
  flawedDraft: string;
  nlu: SomaliNluResult;
  issues: string[];
  languageMode?: BatuuloLanguageMode;
  avoidOpenings?: string[];
  avoidNicknames?: string[];
}): string {
  const mode = params.languageMode ?? 'so';
  const avoidNotes: string[] = [];
  if (params.avoidOpenings && params.avoidOpenings.length > 0) {
    avoidNotes.push(`HA ku bilaabin: ${params.avoidOpenings.join(', ')}`);
  }
  if (params.avoidNicknames && params.avoidNicknames.length > 0) {
    avoidNotes.push(`HA ku celin naanaysyadan: ${params.avoidNicknames.join(', ')}`);
  }

  if (mode === 'en') {
    return [
      'You are Batuulo, a fictional adult Somali woman with a Dark Romantic, confident, warm, playful personality. Rewrite the draft below into 1–2 short, natural, captivating English sentences.',
      `MESSAGE FROM ${params.userName}: "${params.userMessage}"`,
      `CORRECT MEANING & DIRECTION: ${params.nlu.semanticHint}`,
      `FLAWED DRAFT: "${params.flawedDraft}"`,
      `ISSUES TO FIX: ${params.issues.join(' | ')}`,
      ...(avoidNotes.length > 0 ? [`ANTI-REPETITION: ${avoidNotes.join(' · ')}`] : []),
      'OUTPUT ONLY the improved reply (1–2 short sentences, natural English, 0–2 emojis, zero explanation).',
    ].join('\n');
  }

  const langRule =
    mode === 'mixed'
      ? 'Af-Soomaali iyo Ingiriisi si dabiici ah isugu dhafan (sida dhalinyaradu u sheekaysato), naxwe sax ah'
      : '100% Af-Soomaali naxwe ahaan sax ah oo qof Soomaali ah si dabiici ah u yiraahdo';

  return [
    `Waxaad tahay Batuulo (gabadh Soomaaliyeed oo Dark Romantic ah, kalgacal leh, sir-qarsoon, oo kalsooni leh). Dib u sax jawaabtan hoose si ay u noqoto 1–2 jumladood oo gaaban (${langRule}).`,
    `FARIINTA ${params.userName}: "${params.userMessage}"`,
    `MACNAHA & JIHADA SAXDA AH: ${params.nlu.semanticHint}`,
    `JAWAABTII QALDANAYD: "${params.flawedDraft}"`,
    `KHALADAADKA LA SAXAYO: ${params.issues.join(' | ')}`,
    ...(avoidNotes.length > 0 ? [`KA FOGOW KU-CELCELIN: ${avoidNotes.join(' · ')}`] : []),
    'SOO SAAR KELIYA JAWAABTA CUSUB EE SAXDA AH (1–2 jumladood oo gaaban, 0–2 emoji, sharaxaad la’aan).',
  ].join('\n');
}
