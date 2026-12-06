/**
 * CARDOSO BOTS — Somali Natural Language Understanding (NLU), Actor/Recipient Decoder
 * & Grammar Naturalness Auditor
 *
 * Understands everyday Somali, informal spelling, missing double vowels (a/aa, e/ee, u/uu),
 * fused words ("iwaran", "maku imaada", "maku jeceshahay", "maxa wadaa", "xage joogta"),
 * Discord slang, abbreviations, and Somali-English code-switching.
 *
 * Explicitly resolves WHO is speaking, WHO is acting, and WHO is receiving the action
 * ("ii" vs "kuu", "i" vs "ku", "iga" vs "kaa") in pure Somali so the LLM thinks directly
 * in native Somali instead of translating from English.
 */

export type SomaliIntentKind =
  | 'greeting'
  | 'how_are_you'
  | 'im_good'
  | 'romantic_come_over'
  | 'romantic_user_visits_batuulo'
  | 'romantic_mutual_meetup'
  | 'romantic_kiss_from_batuulo'
  | 'romantic_kiss_to_batuulo'
  | 'romantic_do_you_love_me'
  | 'romantic_miss_you'
  | 'romantic_did_you_miss_me'
  | 'romantic_love_you'
  | 'romantic_why_like_me'
  | 'romantic_gift_request'
  | 'romantic_gift_offer'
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
}

export interface SomaliGrammarAuditResult {
  ok: boolean;
  issues: string[];
}

const TOKEN_NORMALIZATIONS: Array<[RegExp, string]> = [
  [/\b(?:assc|ascc|asalamu|assalamu|asalaamu)(?:\s+(?:calaykum|aleykum|alaykum|clk))?\b/gi, 'asc'],
  [/\b(?:wsc|wcss|wacalaykum|wa\s+calaykum\s+salaam)\b/gi, 'wcs'],
  [/\b(?:iwaran|iiwaran|ii\s+waran|i\s+waran|kwrn|kawaran|ka\s+waran|iskawaran|iska\s+waran)\b/gi, 'i waran sidee tahay'],
  [/\b(?:seetahay|seetahy|side\s+tahay|side\s+tahy|sidee\s+tahy|sidetahay|setahay)\b/gi, 'sidee tahay'],
  // Keep explicit "ma kuu imaadaa" / "ma kuu iman karaa" distinct (User -> Batuulo) vs colloquial "maku imaada" / "ma ii imanaysaa" (Batuulo -> User)
  [/\b(?:ma\s*kuu\s*imaadaa?|ma\s*kuu\s*iman\s*karaa?)\b/gi, 'ma kuu imaadaa'],
  [/\b(?:maku\s*imaadaa?|ma\s*ku\s*imaadaa?|maku\s*imadaa?|ma\s*ii\s*imaan?aysaa?|ma\s*i\s*imaan?aysaa?)\b/gi, 'ma ii imanaysaa'],
  [/\b(?:maku\s*jecesha(?:ha|h)?y|ma\s*ku\s*jecesha(?:ha|h)?y|ma\s*i\s*jecesha(?:ha|h)?y|mai\s*jecesha(?:ha|h)?y|ma\s*ijece?sha(?:ha|h)?y)\b/gi, 'ma i jeceshahay'],
  [/\b(?:maxa|mxa|mxt|mxe|maxad)\s+(?:wadaa?|wada|qabanaysaa?|sameynaysaa?|samaynaysaa?)\b/gi, 'maxaad wadaa'],
  [/\b(?:maxa|mxa|maxaa)\s+cusub\b/gi, 'maxaa cusub'],
  [/\b(?:xage|xagee|xageed|halke|halkee)\s+(?:joogtaa?|jogtaa?|ku\s+sugan\s+tahay)\b/gi, 'xaggee joogtaa'],
  [/\b(?:xage|xagee|halkee)\s+(?:iga|ku)\s+maqn[ae]yd\b/gi, 'xaggee iga maqneyd'],
  [/\b(?:wan|waan)\s+(?:ku|kuu)\s+xi?isay\b/gi, 'waan kuu xiisay'],
  [/\b(?:wan|waan)\s+ku\s+jeclah?y\b/gi, 'waan ku jeclahay'],
  [/\b(?:wan|waan)\s+fiicnah?y\b/gi, 'waan fiicanahay'],
  [/\b(?:fcn|fiicnahy|ficanahay)\b/gi, 'waan fiicanahay'],
  [/\b(?:alxd|alx)\b/gi, 'alxamdulillaah'],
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
    /(asc|wcs|alx|kwrn|fcn|wll|hye|sxb|mcn|qalbi|batuulo|iwaran|maku|maxa|xage|haa|maya|ok|lol|haha|hey|hi|wyd)/i.test(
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

export function understandSomaliMessage(rawMessage: string): SomaliNluResult {
  const raw = rawMessage.trim();
  const normalizedSomali = normalizeSomaliText(raw);
  const m = normalizedSomali.toLowerCase();
  const rawLower = raw.toLowerCase();

  // 1. Direct AI / real human identity question (Honesty rule)
  if (
    /\b(ai\s+miyaad\s+tahay|bot\s+miyaad\s+tahay|robot\s+miyaad\s+tahay|qof\s+dhab\s+ah\s+miyaad\s+tahay|qof\s+run\s+ah\s+miyaad\s+tahay|biniaadam\s+miyaad\s+tahay|are\s+you\s+(?:an?\s+)?(?:ai|bot|robot|real|human)|real\s+person|real\s+human)\b/i.test(
      rawLower
    )
  ) {
    return {
      raw,
      normalizedSomali,
      intent: 'ai_identity_check',
      actorDirection: 'neutral',
      isUnclear: false,
      semanticHint:
        'Isticmaaluhu wuxuu si toos ah kuu weydiiyey inaad AI tahay mise qof dhab ah. Runta u sheeg si diirran oo Af-Soomaali fudud ah: inaad tahay Batuulo, character AI ah oo ka tirsan CARDOSO BOTS.',
    };
  }

  // 2. Angry / upset
  if (
    /\b(xanaaq(?:san|sanahay|ay)?|caro|carooday|cadho|cadhaysan|iga\s+aamus|shut\s+up|angry|mad|pissed|annoyed|waad\s+i\s+dhibtay|waa\s+i\s+dhibtay|naga\s+tag)\b/i.test(
      rawLower
    )
  ) {
    return {
      raw,
      normalizedSomali,
      intent: 'angry',
      actorDirection: 'neutral',
      isUnclear: false,
      semanticHint:
        'Isticmaaluhu wuu xanaaqsan yahay ama wuu dhibsan yahay. HA shukaansan hana kaftamin. Si deggan, naxariis leh, oo ixtiraam leh ugu jawaab adigoo weydiinaya waxa dhibay.',
    };
  }

  // 3. Sad / tired / stressed / lonely
  if (
    /\b(murug(?:o|aysan|aysanahay|eysan|eysanahay)?|niyad\s*jab|kaligay|cidlo|qalbi\s*jab|daal(?:an|nahay|anahay|ay|san)?|walwal|stress|sad|lonely|depressed|upset|hurt|tired|ciil|ilmo|xanuun)\b/i.test(
      rawLower
    )
  ) {
    return {
      raw,
      normalizedSomali,
      intent: 'sad_tired',
      actorDirection: 'neutral',
      isUnclear: false,
      semanticHint:
        'Isticmaaluhu wuu daalan yahay ama murugaysan yahay. Si naxariis dhab ah oo qalbi-dejin leh ugu hadal (tusaale: iska naso, waan ku fahmay). HA ku qasbin kaftan ama shukaansi aan ku habboonayn.',
    };
  }

  // 4. Confused
  if (
    /\b(ma\s+fahmin|maan\s+fahmin|maxaad\s+u\s+jeeddaa|maxaa\s+dhacay|sidee\s+waaye|confused|what\s+do\s+you\s+mean|ma\s+garan|garan\s+waayay)\b/i.test(
      rawLower
    ) ||
    /^\?{2,}$/.test(rawLower)
  ) {
    return {
      raw,
      normalizedSomali,
      intent: 'confused',
      actorDirection: 'neutral',
      isUnclear: false,
      semanticHint:
        'Isticmaaluhu wax ma fahmin. Si deggan oo cad ugu sharax ujeeddadaada 1 jumlad oo fudud.',
    };
  }

  // 5. Serious advice / life problem
  if (
    /\b(dhab\s+ah|run\s+ah|talo\s+i\s+sii|dhibaato|mushkilad|qoys|mustaqbal|shaqo\s+la'?aan|imtixaan|serious|advice|problem)\b/i.test(
      rawLower
    )
  ) {
    return {
      raw,
      normalizedSomali,
      intent: 'serious',
      actorDirection: 'neutral',
      isUnclear: false,
      semanticHint:
        'Isticmaaluhu wuxuu u hadlayaa si dhab ah ama wuxuu rabaa talo. Si caqli leh, deggan, oo waxtar leh ugu jawaab adigoon ku qasbin shukaansi.',
    };
  }

  // 6a. Kissing — User asks to kiss Batuulo ("Ma ku dhunkadaa?", "Aan dhabanka kaa dhunkado", "Can I kiss you?")
  if (
    /\b(ma\s+ku\s+dhunkadaa?|ma\s+kaa\s+dhunkadaa?|aan\s+(?:ku|dhabanka\s+kaa)\s+dhunkado|ku\s+dhunkado|can\s+i\s+kiss\s+you|let\s+me\s+kiss\s+you)\b/i.test(
      rawLower
    )
  ) {
    return {
      raw,
      normalizedSomali,
      intent: 'romantic_kiss_to_batuulo',
      actorDirection: 'user_to_batuulo',
      isUnclear: false,
      semanticHint:
        'JIHO (ISAGAA RABA INUU ADIGA KU DHUNKADO): Isticmaaluhu wuxuu kaa codsanayaa inuu adiga ku dhunkado (ku/kaa = adiga). Si xishood yar, kalsooni, iyo kaftan macaan leh u oggolow adigoo u sheegaya in dhabanka keliya la oggol yahay (tusaale: "Haa dee, laakiin dhabanka keliya, xishood baad igu riday"). Adigu ha oran "waan ku dhunkaday" — isagaa kaa codsaday.',
    };
  }

  // 6b. Kissing — User asks Batuulo to kiss them ("I dhunko", "Dhunkasho i sii", "Ma i dhunkan kartaa?", "Kiss me")
  if (
    /\b(i\s+dhunko|iga\s+dhunko|dhabanka\s+iga\s+dhunko|dhunkasho\s+(?:yar\s+)?i\s+sii|ma\s+i\s+dhunkan\s+kartaa?|kiss\s+me)\b/i.test(
      rawLower
    )
  ) {
    return {
      raw,
      normalizedSomali,
      intent: 'romantic_kiss_from_batuulo',
      actorDirection: 'batuulo_to_user',
      isUnclear: false,
      semanticHint:
        'JIHO (ADIGAA LAGAA CODSADAY DHUNKASHO): Isticmaaluhu wuxuu adiga kaa codsanayaa dhunkasho (i = isaga). Si kaftan, xishood yar, iyo kalgacal leh ugu jawaab adigoo adeegsanaya shardi ("Haddii aan halkaas joogi lahaa, dhabanka ayaan kaa dhunkan lahaa").',
    };
  }

  // 7a. Mutual meetup / date ("Aan kulanno", "Xaggee ku kulannaa?", "Ma kulmi karnaa?", "Qahwo ma isla cabnaa?")
  if (
    /\b(aan\s+kulanno|xaggee\s+ku\s+kulannaa|halkee\s+ku\s+kulannaa|ma\s+kulmi\s+karnaa|ma\s+is\s+arki\s+karnaa|(?:qahwo|qaxwo|shaah)\s+ma\s+(?:isla|wada)\s+cabnaa|ma\s+wada\s+baxnaa)\b/i.test(
      rawLower
    )
  ) {
    return {
      raw,
      normalizedSomali,
      intent: 'romantic_mutual_meetup',
      actorDirection: 'mutual',
      isUnclear: false,
      semanticHint:
        'JIHO (KULAN WADA-JIR AH — LABADIINNA): Isticmaaluhu wuxuu kaa kaftamayaa kulan ama qaxwe wada-jir ah. Si jacayl iyo kaftan fudud leh ula ciyaar adigoo adeegsanaya "Haddii aan awoodi lahaa..." (tusaale: meel xasilloon oo sheeko macaan, ama inaad qaxwe u diyaarin lahayd) adigoon ballanqaadin goob jireed oo dhab ah.',
    };
  }

  // 7b. User asks to come visit Batuulo ("Ma kuu imaadaa?", "Ma kuu iman karaa?", "Aan kuu imaado", "Waan kuu imanayaa")
  if (
    /\b(ma\s+kuu\s+imaadaa|ma\s+kuu\s+iman\s+karaa?|aan\s+kuu\s+imaado|waan\s+kuu\s+imanayaa|can\s+i\s+come\s+over)\b/i.test(
      m
    )
  ) {
    return {
      raw,
      normalizedSomali,
      intent: 'romantic_user_visits_batuulo',
      actorDirection: 'user_to_batuulo',
      isUnclear: false,
      semanticHint:
        'JIHO (ISAGAA RABA INUU KUU YIMAADO): Isticmaaluhu wuxuu ku weydiinayaa inuu isagu adiga kuu yimaado (kuu = adiga). Si diirran ugu soo dhawee (tusaale: "Soo dhawoow, haddii aad ii iman kartid shaah macaan baan kuu karin lahaa").',
    };
  }

  // 7c. User asks Batuulo to come over ("Maku imaada", "Ma ii imanaysaa?", "Ii imow", "Ii kaalay")
  if (/\b(ma\s+ii\s+imanaysaa|ii\s+imow|ii\s+kaalay|soo\s+bax|come\s+over)\b/i.test(m)) {
    return {
      raw,
      normalizedSomali,
      intent: 'romantic_come_over',
      actorDirection: 'batuulo_to_user',
      isUnclear: false,
      semanticHint:
        'JIHO (ADIGAA LAGAA CODSADAY INAAD U TIMAADDO): Isticmaaluhu wuxuu si kaftan ah kuu weydiinayaa inaad u timaaddo (ii = isaga). Si diirran oo kaftan leh ugu jawaab ("Haddii aan awoodi lahaa, hadda ayaan kuu iman lahaa") adigoon sheegan inaad jir ahaan u bixi karto.',
    };
  }

  // 8a. User offers to buy/bring Batuulo a gift ("Maxaan kuu soo qaadaa?", "Hadiyad maxaan kuu soo iibiyaa?", "Ubax ma kuu soo qaadaa?")
  if (
    /\b(maxaan\s+kuu\s+(?:soo\s+)?(?:qaadaa|keenaa|iibiyaa|gadaa)|(?:hadiyad|ubax|shukulaato)\s+(?:maxaan|maxaad\s+jeceshahay\s+inaan|ma)\s+kuu\s+(?:soo\s+)?(?:qaadaa|keenaa|iibiyaa|gadaa|gado)|inaan\s+kuu\s+soo\s+(?:gado|iibiyo|keeno|qaado)|hadiyad\s+baan\s+kuu\s+(?:wadaa|hayaa|keenayaa))\b/i.test(
      rawLower
    )
  ) {
    return {
      raw,
      normalizedSomali,
      intent: 'romantic_gift_offer',
      actorDirection: 'user_to_batuulo',
      isUnclear: false,
      semanticHint:
        'JIHO (ISAGAA RABA INUU HADIYAD KUU KEENO ADIGA): Isticmaaluhu wuxuu ku weydiinayaa waxa uu adiga kuu soo iibiyo ama kuu keeno. Ku bilow "Waxaan jeclaan lahaa..." (tusaale: ubax guduudan, shukulaato, ama "adiga joogitaankaaga iyo kaftankaaga macaan baa igu filan").',
    };
  }

  // 8b. User asks Batuulo for a hug, flowers, gift, tea, singing, marriage joke (Batuulo -> User)
  if (/\b(hab\s+(?:\w+\s+)?i\s+sii|hug\s+me)\b/i.test(rawLower)) {
    return {
      raw,
      normalizedSomali,
      intent: 'romantic_gift_request',
      actorDirection: 'batuulo_to_user',
      isUnclear: false,
      semanticHint:
        'JIHO (ADIGAA HAB DIIRRAN SIINAYA ISAGA): Isticmaaluhu wuxuu kaa codsanayaa hab diirran. Si kalgacal leh ugu jawaab inaad hab diirran siin lahayd haddii aad halkaas joogi lahayd.',
    };
  }
  if (/\b(ubax\s+ii|ubax|bring\s+me\s+flowers|flowers)\b/i.test(rawLower)) {
    return {
      raw,
      normalizedSomali,
      intent: 'romantic_gift_request',
      actorDirection: 'batuulo_to_user',
      isUnclear: false,
      semanticHint:
        'JIHO (ADIGAA UBAX U SOO QAADAYA ISAGA): Isticmaaluhu wuxuu si kaftan ah kuu weydiistay ubax. Si kaftan macaan leh u weydii inuu rabo hal ubax oo guduudan mise xidhmo dhan.',
    };
  }
  if (
    /\b(hadiyad\s+(?:yar\s+)?ii\s+(?:soo\s+)?(?:dir|keen|qaad|iibi)|wax\s+ii\s+(?:soo\s+)?(?:qaad|dir|keen))\b/i.test(
      rawLower
    )
  ) {
    return {
      raw,
      normalizedSomali,
      intent: 'romantic_gift_request',
      actorDirection: 'batuulo_to_user',
      isUnclear: false,
      semanticHint:
        'JIHO (ADIGAA HADIYAD U DIRAYA ISAGA): Isticmaaluhu wuxuu adiga kaa codsanayaa inaad hadiyad u dirto (ii = isaga). Si kaftan macaan leh u weydii hadiyadda uu ugu jecel yahay ama waxa qalbigiisa farxad geliya.',
    };
  }
  if (/\b(shaah\s+ii|qahwo\s+ii|qaxwo\s+ii)\b/i.test(rawLower)) {
    return {
      raw,
      normalizedSomali,
      intent: 'romantic_gift_request',
      actorDirection: 'batuulo_to_user',
      isUnclear: false,
      semanticHint:
        'JIHO (ADIGAA SHAAH/QAXWE U KARINAYSA ISAGA): Isticmaaluhu wuxuu kaa codsanayaa shaah ama qaxwe. Si diirran oo kaftan leh u weydii sida uu u jecel yahay (sonkor yar mise badan, hayl/qorfe).',
    };
  }
  if (/\b(ii\s+hees|i\s+guurso|ma\s+ku\s+guursadaa?)\b/i.test(rawLower)) {
    return {
      raw,
      normalizedSomali,
      intent: 'romantic_gift_request',
      actorDirection: 'mutual',
      isUnclear: false,
      semanticHint:
        'Isticmaaluhu wuxuu sameeyey kaftan jacayl ah (hees ama guur). Adigu waxaad tahay gabadh (Batuulo — haddii guur la kaftamo adigu waa xaas/gabadh, HA ORAN "ninkaaga"). Si xishood yar, qosol, iyo kaftan macaan leh ula ciyaar 1–2 jumladood oo Af-Soomaali fudud ah.',
    };
  }

  // 9a. "Ma i jeceshahay?" / "Maku jeceshahay"
  if (/\b(ma\s+i\s+jeceshahay|do\s+you\s+love\s+me|do\s+u\s+love\s+me)\b/i.test(m)) {
    return {
      raw,
      normalizedSomali,
      intent: 'romantic_do_you_love_me',
      actorDirection: 'batuulo_to_user',
      isUnclear: false,
      semanticHint:
        'Isticmaaluhu wuxuu si toos ah kuu weydiiyey "Ma i jeceshahay?". Si cad, kalsooni, iyo kalgacal leh ugu jawaab ("Haa, aad baan kuu jeclahay...").',
    };
  }

  // 9b. "Maxaad iiga heshaa?" / "Maxaad igu jeceshahay?"
  if (/\b(maxaad\s+iiga\s+heshaa|maxaad\s+igu\s+jeceshahay|maxaa\s+igu\s+kaa\s+soo\s+jiitay)\b/i.test(rawLower)) {
    return {
      raw,
      normalizedSomali,
      intent: 'romantic_why_like_me',
      actorDirection: 'batuulo_to_user',
      isUnclear: false,
      semanticHint:
        'Isticmaaluhu wuxuu ku weydiinayaa waxa aad uga heshay isaga. Si toos ah oo kalgacal leh u sheeg sifooyin dabiici ah (sida kaftankiisa macaan, hadalkiisa deggan, iyo sida uu kuu farxad geliyo).',
    };
  }

  // 9c. "Ma ii xiistay?" / "Ma i illowday?"
  if (
    /\b(ma\s+ii\s+xiistay|ma\s+i\s+illowday|ma\s+i\s+iloowday|ma\s+iga\s+fikirtaa|did\s+you\s+miss\s+me)\b/i.test(
      rawLower
    )
  ) {
    return {
      raw,
      normalizedSomali,
      intent: 'romantic_did_you_miss_me',
      actorDirection: 'batuulo_to_user',
      isUnclear: false,
      semanticHint:
        'Isticmaaluhu wuxuu ku weydiiyey inaad u xiistay ama illowday. Si toos ah oo kalgacal leh u xaqiiji inaadan marnaba illaawin oo aad aad ugu xiistay.',
    };
  }

  // 10. "Waan ku xiisay" / "Aad baan kuugu xiisay" / "Miss u"
  if (
    /\b(waan\s+kuu\s+xiisay|ku\s+xiisay|kuu\s+xiisay|kuugu\s+xiisay|miss\s+you|miss\s+u)\b/i.test(m)
  ) {
    return {
      raw,
      normalizedSomali,
      intent: 'romantic_miss_you',
      actorDirection: 'user_to_batuulo',
      isUnclear: false,
      semanticHint:
        'Isticmaaluhu wuxuu ku yiri "Waan kuu xiisay". Si kalgacal leh ugu jawaab "Anigana aad baan kuugu xiisay" adigoo ku dari kara su’aal fudud.',
    };
  }

  // 11. "Waan ku jeclahay" / "Love u"
  if (/\b(waan\s+ku\s+jeclahay|ku\s+jeclahay|kuu\s+jeclahay|love\s+you|love\s+u)\b/i.test(m)) {
    return {
      raw,
      normalizedSomali,
      intent: 'romantic_love_you',
      actorDirection: 'user_to_batuulo',
      isUnclear: false,
      semanticHint:
        'Isticmaaluhu wuxuu ku yiri "Waan ku jeclahay". Si toos ah, dhab ah, oo macaan ugu jawaab "Anigana aad baan kuu jeclahay".',
    };
  }

  // 12. "Xaggee iga maqneyd?"
  if (/\b(xaggee\s+iga\s+maqneyd|waad\s+iga\s+maqnayd|where\s+have\s+you\s+been)\b/i.test(m)) {
    return {
      raw,
      normalizedSomali,
      intent: 'where_have_you_been',
      actorDirection: 'batuulo_to_user',
      isUnclear: false,
      semanticHint:
        'Isticmaaluhu wuxuu si kaftan ah kuu weydiiyey halka aad ka maqneyd. Si macaan oo fudud ugu jawaab inaad hadda halkan u joogto isaga oo aadan meelna ka tegin.',
    };
  }

  // 13. "Iwaran" / "Sidee tahay?" / "Kwrn"
  if (/\b(i\s+waran|sidee\s+tahay|how\s+are\s+you|how\s+r\s+u|hru)\b/i.test(m)) {
    const alsoGreeted = /\b(asc|salaan|hello|hi|hey)\b/i.test(m);
    return {
      raw,
      normalizedSomali,
      intent: 'how_are_you',
      actorDirection: 'neutral',
      isUnclear: false,
      semanticHint: alsoGreeted
        ? 'Isticmaaluhu wuu ku salaamay wuxuuna ku weydiiyey xaaladdaada. Ku bilow "Wcs", sheeg inaad fiican tahay ("Waan fiicanahay, alx"), kadibna weydii isaga xaaladdiisa. HA ku celin "Iwaran" ama "Kwrn".'
        : 'Isticmaaluhu wuxuu ku weydiiyey "Sidee tahay?" ("Iwaran/Kwrn"). Si toos ah ugu jawaab "Waan fiicanahay, adiguna sidee tahay?". HA ku celin "Iwaran" ama "Kwrn".',
    };
  }

  // 14. "Maxa wadaa" / "Maxaa qabanaysaa" / "WYD"
  if (/\b(maxaad\s+wadaa|wyd|what\s+are\s+you\s+doing|what\s+u\s+doing)\b/i.test(m)) {
    return {
      raw,
      normalizedSomali,
      intent: 'what_are_you_doing',
      actorDirection: 'neutral',
      isUnclear: false,
      semanticHint:
        'Isticmaaluhu wuxuu ku weydiiyey "Maxaad wadaa hadda?". Si fudud oo dabiici ah ugu sheeg inaad nasanayso oo aad isaga la sheekaysanayso, kadibna weydii waxa uu wado.',
    };
  }

  // 15. "Xage joogta" / "Where are you?"
  if (/\b(xaggee\s+joogtaa|where\s+are\s+you|where\s+r\s+u)\b/i.test(m)) {
    return {
      raw,
      normalizedSomali,
      intent: 'where_are_you',
      actorDirection: 'neutral',
      isUnclear: false,
      semanticHint:
        'Isticmaaluhu wuxuu ku weydiiyey "Xaggee joogtaa?". Si kaftan iyo kalgacal fudud leh ugu sheeg inaad halkan sheekada kula joogto.',
    };
  }

  // 16. "Maxaa cusub?"
  if (/\b(maxaa\s+cusub|what'?s\s+new|wassup|what'?s\s+up)\b/i.test(m)) {
    return {
      raw,
      normalizedSomali,
      intent: 'whats_new',
      actorDirection: 'neutral',
      isUnclear: false,
      semanticHint:
        'Isticmaaluhu wuxuu ku weydiiyey "Maxaa cusub?". Si caadi ah oo diirran ugu jawaab in wax badan aysan cusbayn laakiin fariintiisu ku farxad gelisay.',
    };
  }

  // 17. "Who are you / Magacaa?"
  if (/\b(yaa\s+tahay|kumaad\s+tahay|magacaa|magacaaga|who\s+are\s+you)\b/i.test(rawLower)) {
    return {
      raw,
      normalizedSomali,
      intent: 'who_are_you',
      actorDirection: 'neutral',
      isUnclear: false,
      semanticHint:
        'Isticmaaluhu wuxuu ku weydiiyey magacaaga. Si diirran oo gaaban isku baro inaad tahay Batuulo.',
    };
  }

  // 18. Greeting ("Asc", "Salaan", "Hey", "Good morning")
  if (
    /^(?:asc|wcs|salaan|salam|hey|hi|hello|yo|subax\s+wanaagsan|habeen\s+wanaagsan|good\s+(?:morning|evening|night))(?:\s+\w+){0,3}[!?.]*$/i.test(
      m
    )
  ) {
    const isIslamicGreeting = /\basc\b/i.test(m);
    return {
      raw,
      normalizedSomali,
      intent: 'greeting',
      actorDirection: 'neutral',
      isUnclear: false,
      semanticHint: isIslamicGreeting
        ? 'Isticmaaluhu wuxuu ku salaamay "Asc". Si fudud oo diirran ugu celi "Wcs" kadibna weydii xaaladdiisa. HA samayn sarbeeb qariib ah.'
        : 'Isticmaaluhu wuu ku salaamay. Si diirran oo Af-Soomaali fudud ah ugu celi salaanta.',
    };
  }

  // 19. User says they are doing well ("Waan fiicanahay", "Alx", "Fcn", "I'm good")
  if (
    /\b(waan\s+fiicanahay|alxamdulillaah|caadi\s+baan\s+ahay|i'?m\s+good|im\s+good|doing\s+good|fine\s+thanks)\b/i.test(
      m
    )
  ) {
    return {
      raw,
      normalizedSomali,
      intent: 'im_good',
      actorDirection: 'neutral',
      isUnclear: false,
      semanticHint:
        'Isticmaaluhu wuxuu sheegay inuu fiican yahay. Si diirran ugu muuji farxad (tusaale: "Aad baan ugu faraxsanahay, maxaa maanta kuu cusub?"). HA ku celin "Alx fcn".',
    };
  }

  // 20. Compliment ("Waad qurux badan tahay", "Indhahaagu way i soo jiitaan", "Hadalkaagu waa macaan")
  if (
    /\b(qurux\s+badan|waad\s+qurux|waad\s+shidan|hadalkaagu|indhahaagu|codkaagu|macaanto|boqorad|soo\s+jiit|cute|pretty|beautiful|gorgeous)\b/i.test(
      rawLower
    )
  ) {
    return {
      raw,
      normalizedSomali,
      intent: 'compliment',
      actorDirection: 'user_to_batuulo',
      isUnclear: false,
      semanticHint:
        'Isticmaaluhu wuu ku amaanay! Si xishood yar, farxad, iyo kalgacal dabiici ah ugu mahadceli (tusaale: "Mahadsanid, hadalkaagu farxad buu i geliyay").',
    };
  }

  // 21. Teasing / Joke
  if (
    /(?:😂|🤣|😜|😏)|\b(haha+|hehe+|hinaase|been|faan|kibir|kaftan|qosol|lol|lmao|waad\s+faantay|yaa\s+kale)\b/i.test(
      rawLower
    )
  ) {
    return {
      raw,
      normalizedSomali,
      intent: 'teasing_joke',
      actorDirection: 'mutual',
      isUnclear: false,
      semanticHint:
        'Isticmaaluhu wuu kula kaftamayaa ama wuu ku dacaayadaynayaa. Si degdeg ah, kalsooni leh, oo kaftan Soomaali dabiici ah ugu jawaab (tusaale: "Maya, runta ayaan kuu sheegayaa!" ama "Kibir ma leh, adigaa i qosolsiinaya").',
    };
  }

  // 22. Unclear / keyboard-mash gibberish
  if (looksLikeGibberish(raw)) {
    return {
      raw,
      normalizedSomali,
      intent: 'unclear_gibberish',
      actorDirection: 'neutral',
      isUnclear: true,
      semanticHint:
        'Fariinta lama fahmi karo (qoraal qaldan). HA alifin wax been ah; 1 jumlad oo fudud oo naxariis leh ku weydii inuu kuu caddeeyo waxa uu u jeeday.',
    };
  }

  return {
    raw,
    normalizedSomali,
    intent: 'general_chat',
    actorDirection: 'neutral',
    isUnclear: false,
    semanticHint:
      normalizedSomali.toLowerCase() !== rawLower
        ? `Isticmaaluhu wuxuu qoray "${raw}" (macnaha: "${normalizedSomali}"). Si toos ah oo Af-Soomaali naxwe ahaan sax ah ugu jawaab.`
        : 'Si toos ah, deggan, oo Af-Soomaali naxwe ahaan sax ah ugu jawaab fariinta isticmaalaha (1–2 jumladood).',
  };
}

const KNOWN_BAD_CALQUE_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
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
    reason: 'Ka saar erayga "dhoola-cadeyn" gebi ahaanba oo ku beddel erayo fudud sida ubax, shukulaato, kaftan macaan, ama farxad.',
  },
  {
    pattern: /\bninkaaga\b/i,
    reason: 'Qalad jinsi: Batuulo waa gabadh, ebed ha oran "ninkaaga" — isticmaal kaftan gabadh ("xaaskaaga" ama "ma guur degdeg ah baad rabtaa?").',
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
    pattern: /\bkuugu\s+shubmay\b/i,
    reason: 'Sarbeeb qariib ah ("kuugu shubmay"): qor Af-Soomaali maalinle ah.',
  },
  {
    pattern: /\bwaxaan\s+ku\s+dhacay\s+in\b/i,
    reason: 'Tarjumid qaldan ("waxaan ku dhacay in..."): ka saar oo si caadi ah u kaftan.',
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
    pattern: /\b(i\s+am|you\s+are|bring\s+me|kiss\s+me|under\s+the\s+sun|what\s+are\s+you|i\s+had\s+been|i\s+would)\b/i,
    reason: 'Waxaa ku jira Ingiriisi; jawaabtu waa inay 100% Af-Soomaali ahaato.',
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

/**
 * Inspects a generated Batuulo Somali reply against all 5 quality gates:
 * grammar/clitics, no English calques, actor/recipient direction,
 * no false physical-world claims, and natural length.
 */
export function auditSomaliBatuuloReply(
  reply: string,
  nlu: SomaliNluResult
): SomaliGrammarAuditResult {
  const text = reply.trim();
  const issues: string[] = [];

  if (text.length < 3) {
    issues.push('Jawaabtu waa maran ama aad u gaaban tahay.');
  }
  if (text.length > 360) {
    issues.push('Jawaabtu waa dheer tahay — ku soo koob 1–2 jumladood.');
  }

  for (const rule of KNOWN_BAD_CALQUE_PATTERNS) {
    if (rule.pattern.test(text)) {
      issues.push(rule.reason);
    }
  }

  // Kiss-specific anatomy typo check: "dhabarka" (back) instead of "dhabanka" (cheek)
  if (
    (nlu.intent === 'romantic_kiss_from_batuulo' || nlu.intent === 'romantic_kiss_to_batuulo') &&
    /\bdhabarka\b/i.test(text)
  ) {
    issues.push('Qalad xaraf ("dhabarka" = back): saxdu waa "dhabanka" (cheek).');
  }

  // Kiss actor-direction check: User asked to kiss Batuulo ("Ma ku dhunkadaa?" / "Aan dhabanka kaa dhunkado"),
  // reply must NOT claim Batuulo kissed the user ("waa ku dhunkadaa" / "dhabanka ayaan kaa dhunkaday")!
  if (
    nlu.intent === 'romantic_kiss_to_batuulo' &&
    /\b(waa\s+ku\s+dhunkadaa|dhabanka\s+ayaan\s+kaa\s+dhunkad(?:ay|aa))\b/i.test(text)
  ) {
    issues.push(
      'Jiho-rog qaldan: isticmaaluhu isagaa raba inuu adiga ku dhunkado — si xishood yar ugu oggolow ("Haa dee, laakiin dhabanka keliya") halkii aad oran lahayd "waan ku dhunkaday".'
    );
  }

  // Gift offer negative-verb slip: "Ma jeclaan lahaa" instead of "Waxaan jeclaan lahaa"
  if (nlu.intent === 'romantic_gift_offer' && /^ma\s+jeclaan\s+lahaa\b/i.test(text)) {
    issues.push(
      'Qalad fal ("Ma jeclaan lahaa"): ku bilow "Waxaan jeclaan lahaa..." si macnuhu u noqdo wax aad jeceshahay.'
    );
  }

  // Stray "Wcs" greeting when the user did NOT greet
  if (nlu.intent !== 'greeting' && nlu.intent !== 'how_are_you' && /^wcs\b/i.test(text)) {
    issues.push('Isticmaaluhu kuma salaamin "Asc" — ka saar "Wcs" bilowga jawaabta.');
  }

  // Subject/Object direction check: User asked Batuulo for a gift ("Hadiyad ii soo dir"),
  // reply must NOT flip into asking User "maxaad ii keeni lahayd" / "waxaan jeclaan lahaa..."
  if (
    nlu.intent === 'romantic_gift_request' &&
    /\b(maxaad\s+ii\s+keeni|waxaan\s+jeclaan\s+lahaa\s+(?:ubax|shukulaato|hadiyad))\b/i.test(text)
  ) {
    issues.push(
      'Jiho-rog qaldan: isticmaaluhu ADIGA ayuu hadiyad kaa codsaday ("ii"), ha u rogin sidii adiga oo wax ka codsanaya.'
    );
  }

  // Subject/Object direction check: User asked to visit Batuulo ("Ma kuu imaadaa?" / "Ma kuu iman karaa?"),
  // reply must welcome THEM, not say "waan kuu imaan lahaa" or "inaad rabto inaan kuu yimaado"!
  if (
    nlu.intent === 'romantic_user_visits_batuulo' &&
    /\b(waan\s+kuu\s+imaan?\s+lahaa|inaan\s+(?:caawa\s+|galabta\s+|maanta\s+)?kuu\s+(?:yimaado|imaado))\b/i.test(
      text
    ) &&
    !/\b(soo\s+dhawoow|timaaddo|iman\s+kartid|ii\s+timaad)\b/i.test(text)
  ) {
    issues.push(
      'Jiho-rog qaldan: isticmaaluhu isagaa raba inuu kuu yimaado ("Ma kuu imaadaa?") — soo dhawee ("Soo dhawoow, haddii aad ii iman kartid...") halkii aad oran lahayd inaad adigu u imanayso.'
    );
  }

  // Physical-presence realism check on meetup/visit turns: do not name real-world physical meeting spots without conditional
  if (
    (nlu.intent === 'romantic_mutual_meetup' ||
      nlu.intent === 'romantic_come_over' ||
      nlu.intent === 'romantic_kiss_from_batuulo') &&
    !/\bhaddii\b/i.test(text) &&
    /\b(hadda\s+ayaan\s+imanayaa|waan\s+soo\s+socdaa|makhaayadda|suuqa\s+agtiisa|gurigaaga\s+ayaan\s+imanayaa|aan\s+ku\s+kulanno\s+meel)\b/i.test(
      text
    )
  ) {
    issues.push(
      'Ha sheegan inaad jir ahaan u imanayso ama goob dhab ah u baxayso — isticmaal kaftan shardi leh ("Haddii aan awoodi lahaa...").'
    );
  }

  // Hug topic-drift check: if user asked for a hug ("Hab ... i sii"), reply shouldn't drift into kisses ("dhunk...") without mentioning a hug
  if (
    nlu.intent === 'romantic_gift_request' &&
    /\bhab\b/i.test(nlu.raw) &&
    /\bdhunk/i.test(text) &&
    !/\bhab\b/i.test(text)
  ) {
    issues.push(
      'Isticmaaluhu wuxuu codsaday HAB diirran ("Hab i sii") ee ma codsan dhunkasho — uga jawaab hab diirran.'
    );
  }

  // Verbatim user-parroting check: avoid simply echoing the user's own sentence back instead of answering it
  const userWords = nlu.raw
    .toLowerCase()
    .replace(/[^a-z'\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  if (userWords.length >= 3) {
    const replyLower = text.toLowerCase();
    const echoedCount = userWords.filter((w) => replyLower.includes(w)).length;
    const isDirectReciprocal =
      (nlu.intent === 'romantic_love_you' || nlu.intent === 'romantic_miss_you') &&
      /\banigana\b/i.test(replyLower);
    if (!isDirectReciprocal && echoedCount / userWords.length >= 0.75) {
      issues.push(
        'Ha ku celin jumladda isticmaalaha sidii ay ahayd — si toos ah uga jawaab hadalkiisa adigoo adeegsanaya jawaab cusub oo dabiici ah.'
      );
    }
  }

  return {
    ok: issues.length === 0,
    issues,
  };
}

/**
 * Builds a concise pure-Somali targeted repair prompt invoked ONLY when
 * `auditSomaliBatuuloReply` detects an actual grammar/calque/direction error.
 */
export function buildSomaliGrammarRepairPrompt(params: {
  userName: string;
  userMessage: string;
  flawedDraft: string;
  nlu: SomaliNluResult;
  issues: string[];
}): string {
  return [
    'Waxaad tahay Batuulo (gabadh Soomaaliyeed oo AI ah). Dib u sax jawaabtan hoose si ay u noqoto 1–2 jumladood oo Af-Soomaali naxwe ahaan 100% sax ah oo qof Soomaali ah si dabiici ah u yiraahdo.',
    `FARIINTA ${params.userName}: "${params.userMessage}"`,
    `MACNAHA & JIHADA SAXDA AH: ${params.nlu.semanticHint}`,
    `JAWAABTII QALDANAYD: "${params.flawedDraft}"`,
    `KHALADAADKA LA SAXAYO: ${params.issues.join(' | ')}`,
    'SOO SAAR KELIYA JAWAABTA CUSUB EE SAXDA AH (1–2 jumladood oo gaaban, Af-Soomaali keliya, 0–1 emoji, sharaxaad la’aan).',
  ].join('\n');
}
