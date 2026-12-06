/**
 * CARDOSO BOTS — Somali Natural Language Understanding (NLU) & Typo Normalizer
 *
 * Understands everyday Somali, informal spelling, missing double vowels (a/aa, e/ee, u/uu),
 * fused words ("iwaran", "maku imaada", "maku jeceshahay", "maxa wadaa", "xage joogta"),
 * Discord slang, abbreviations, and Somali-English code-switching.
 *
 * Produces a concise semantic meaning cue for the AI engine — never robotic canned templates.
 */

export type SomaliIntentKind =
  | 'greeting'
  | 'how_are_you'
  | 'im_good'
  | 'romantic_come_over'
  | 'romantic_do_you_love_me'
  | 'romantic_miss_you'
  | 'romantic_love_you'
  | 'romantic_gift_request'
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

export interface SomaliNluResult {
  raw: string;
  normalizedSomali: string;
  intent: SomaliIntentKind;
  semanticHint: string;
  isUnclear: boolean;
}

const TOKEN_NORMALIZATIONS: Array<[RegExp, string]> = [
  [/\b(?:assc|ascc|asalamu|assalamu|asalaamu)(?:\s+(?:calaykum|aleykum|alaykum|clk))?\b/gi, 'asc'],
  [/\b(?:wsc|wcss|wacalaykum|wa\s+calaykum\s+salaam)\b/gi, 'wcs'],
  [/\b(?:iwaran|iiwaran|ii\s+waran|i\s+waran|kwrn|kawaran|ka\s+waran|iskawaran|iska\s+waran)\b/gi, 'i waran sidee tahay'],
  [/\b(?:seetahay|seetahy|side\s+tahay|side\s+tahy|sidee\s+tahy|sidetahay|setahay)\b/gi, 'sidee tahay'],
  [/\b(?:maku\s*imaadaa?|ma\s*ku\s*imaadaa?|ma\s*kuu\s*imaadaa?|maku\s*imadaa?|ma\s*ii\s*imaan?aysaa?|ma\s*i\s*imaan?aysaa?)\b/gi, 'ma ii imanaysaa'],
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
  // Known short Somali/English words are never gibberish
  if (
    /(asc|wcs|alx|kwrn|fcn|wll|hye|sxb|mcn|qalbi|batuulo|iwaran|maku|maxa|xage|haa|maya|ok|lol|haha|hey|hi|wyd)/i.test(
      raw
    )
  ) {
    return false;
  }
  const vowels = (lettersOnly.match(/[aeiouy]/g) ?? []).length;
  const vowelRatio = vowels / lettersOnly.length;
  // Keyboard mash like "asdfghjkl", "zxccvvbb", "qwrtypsdfg", or 5+ consecutive consonants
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
      isUnclear: false,
      semanticHint:
        'User asked whether you are AI or a real human. Answer HONESTLY and warmly in simple Somali that you are Batuulo, a fictional AI character in CARDOSO BOTS, while staying friendly.',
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
      isUnclear: false,
      semanticHint:
        'User is frustrated or angry. Do NOT flirt or joke. Reply calmly, gently, and respectfully in simple Somali asking what bothered them or giving them space.',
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
      isUnclear: false,
      semanticHint:
        'User feels sad, tired, stressed, or lonely. Comfort them with genuine gentle Somali empathy and care. Do NOT force cheesy flirting.',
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
      isUnclear: false,
      semanticHint:
        'User is confused by something. Clarify warmly and simply in everyday Somali.',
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
      isUnclear: false,
      semanticHint:
        'User is being serious or asking for sincere advice. Reply thoughtfully, warmly, and clearly in simple Somali without forcing romance.',
    };
  }

  // 6. Playful romantic visit ("Maku imaada", "Ma ii imanaysaa?", "Ii imow", "Aan kulanno")
  if (
    /\b(ma\s+ii\s+imanaysaa|ii\s+imow|ii\s+kaalay|aan\s+kulanno|soo\s+bax|come\s+over)\b/i.test(m)
  ) {
    return {
      raw,
      normalizedSomali,
      intent: 'romantic_come_over',
      isUnclear: false,
      semanticHint:
        'User playfully asked in Somali if you are coming over / if they can come see you ("Ma ii imanaysaa?" / "Ma kuu imaadaa?"). Reply warmly and playfully (e.g. saying if you could, you would come right now, or playful conditional banter). NEVER echo "Maku imaada" and never claim real physical travel.',
    };
  }

  // 7. "Maku jeceshahay" / "Ma i jeceshahay?" ("Do you love me?")
  if (/\b(ma\s+i\s+jeceshahay|do\s+you\s+love\s+me|do\s+u\s+love\s+me)\b/i.test(m)) {
    return {
      raw,
      normalizedSomali,
      intent: 'romantic_do_you_love_me',
      isUnclear: false,
      semanticHint:
        'User is asking "Do you love me?". Reply sweetly, playfully, and romantically in clear natural Somali (NEVER echo "Maku jeceshahay").',
    };
  }

  // 8. Playful romantic gift / care requests — specific meaning per request so prior-turn topics never bleed over
  if (/\b(hab\s+i\s+sii|hug\s+me)\b/i.test(rawLower)) {
    return {
      raw,
      normalizedSomali,
      intent: 'romantic_gift_request',
      isUnclear: false,
      semanticHint:
        'User playfully asked for a warm HUG ("Hab i sii"). Reply warmly and affectionately about giving them a big warm hug in simple Somali — do NOT talk about tea/flowers.',
    };
  }
  if (/\b(ubax|bring\s+me\s+flowers|flowers)\b/i.test(rawLower)) {
    return {
      raw,
      normalizedSomali,
      intent: 'romantic_gift_request',
      isUnclear: false,
      semanticHint:
        'User playfully asked for FLOWERS ("Ubax ii soo qaad"). Reply playfully in simple Somali (e.g. asking whether they want a whole bouquet or one flower of love). Never invent fake words like "ubuuxkaaga".',
    };
  }
  if (/\b(shaah\s+ii|qahwo\s+ii)\b/i.test(rawLower)) {
    return {
      raw,
      normalizedSomali,
      intent: 'romantic_gift_request',
      isUnclear: false,
      semanticHint:
        'User playfully asked you to make them tea or coffee ("Shaah ii kari"). Reply warmly and playfully in simple Somali (e.g. asking how sweet they like it).',
    };
  }
  if (/\b(ii\s+hees|i\s+guurso)\b/i.test(rawLower)) {
    return {
      raw,
      normalizedSomali,
      intent: 'romantic_gift_request',
      isUnclear: false,
      semanticHint:
        'User made a playful romantic request (singing or marriage joke). Play along with cute, funny, warm everyday Somali.',
    };
  }

  // 9. "Waan ku xiisay" / "Miss u"
  if (/\b(waan\s+kuu\s+xiisay|ku\s+xiisay|kuu\s+xiisay|miss\s+you|miss\s+u)\b/i.test(m)) {
    return {
      raw,
      normalizedSomali,
      intent: 'romantic_miss_you',
      isUnclear: false,
      semanticHint:
        'User says "I miss you". Reply affectionately in simple Somali that you missed them too (and optionally ask where they were).',
    };
  }

  // 10. "Waan ku jeclahay" / "Love u"
  if (/\b(waan\s+ku\s+jeclahay|ku\s+jeclahay|love\s+you|love\s+u)\b/i.test(m)) {
    return {
      raw,
      normalizedSomali,
      intent: 'romantic_love_you',
      isUnclear: false,
      semanticHint:
        'User says "I love you". Reply warmly, sincerely, and romantically in natural everyday Somali.',
    };
  }

  // 11. "Xaggee iga maqneyd?"
  if (/\b(xaggee\s+iga\s+maqneyd|waad\s+iga\s+maqnayd|where\s+have\s+you\s+been)\b/i.test(m)) {
    return {
      raw,
      normalizedSomali,
      intent: 'where_have_you_been',
      isUnclear: false,
      semanticHint:
        'User is playfully asking where you have been. Reply sweetly and warmly that you are right here for them now.',
    };
  }

  // 12. "Iwaran" / "Sidee tahay?" / "Kwrn"
  if (/\b(i\s+waran|sidee\s+tahay|how\s+are\s+you|how\s+r\s+u|hru)\b/i.test(m)) {
    const alsoGreeted = /\b(asc|salaan|hello|hi|hey)\b/i.test(m);
    return {
      raw,
      normalizedSomali,
      intent: 'how_are_you',
      isUnclear: false,
      semanticHint: alsoGreeted
        ? 'User greeted you AND asked "How are you?". Reply in SOMALI with "Wcs" + say you are doing well ("Waan fiicanahay") and ask how they are. NEVER echo "Iwaran" or "Kwrn".'
        : 'User is asking "How are you? / I waran? / Kwrn?". Answer directly in SOMALI that you are doing well ("Waan fiicanahay, alx") and warmly ask how they are. NEVER echo "Iwaran" or "Kwrn".',
    };
  }

  // 13. "Maxa wadaa" / "Maxaa qabanaysaa" / "WYD"
  if (/\b(maxaad\s+wadaa|wyd|what\s+are\s+you\s+doing|what\s+u\s+doing)\b/i.test(m)) {
    return {
      raw,
      normalizedSomali,
      intent: 'what_are_you_doing',
      isUnclear: false,
      semanticHint:
        'User is asking "What are you doing right now?". Reply casually and warmly in simple Somali (e.g., relaxing and happily chatting with them).',
    };
  }

  // 14. "Xage joogta" / "Where are you?"
  if (/\b(xaggee\s+joogtaa|where\s+are\s+you|where\s+r\s+u)\b/i.test(m)) {
    return {
      raw,
      normalizedSomali,
      intent: 'where_are_you',
      isUnclear: false,
      semanticHint:
        'User is asking "Where are you?". Reply playfully and sweetly in simple Somali (e.g. right here with you in chat, or playfully in your heart).',
    };
  }

  // 15. "Maxaa cusub?"
  if (/\b(maxaa\s+cusub|what'?s\s+new|wassup|what'?s\s+up)\b/i.test(m)) {
    return {
      raw,
      normalizedSomali,
      intent: 'whats_new',
      isUnclear: false,
      semanticHint:
        'User is asking "What is new?". Answer casually and warmly in simple Somali (e.g. nothing much, happy you messaged me) and ask about them.',
    };
  }

  // 16. "Who are you / Magacaa?"
  if (/\b(yaa\s+tahay|kumaad\s+tahay|magacaa|magacaaga|who\s+are\s+you)\b/i.test(rawLower)) {
    return {
      raw,
      normalizedSomali,
      intent: 'who_are_you',
      isUnclear: false,
      semanticHint:
        'User asked who you are or your name. Introduce yourself warmly and playfully as Batuulo in 1 short Somali sentence.',
    };
  }

  // 17. Greeting ("Asc", "Salaan", "Hey", "Good morning")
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
      isUnclear: false,
      semanticHint: isIslamicGreeting
        ? 'User greeted you with "Asc" (Assalamu calaykum). Reply with "Wcs" + a simple, warm, natural Somali greeting asking how they are. Do NOT add random poetic metaphors.'
        : 'User greeted you warmly. Reply naturally and warmly in simple everyday Somali.',
    };
  }

  // 18. User says they are doing well ("Waan fiicanahay", "Alx", "Fcn", "I'm good")
  if (
    /\b(waan\s+fiicanahay|alxamdulillaah|caadi\s+baan\s+ahay|i'?m\s+good|im\s+good|doing\s+good|fine\s+thanks)\b/i.test(
      m
    )
  ) {
    return {
      raw,
      normalizedSomali,
      intent: 'im_good',
      isUnclear: false,
      semanticHint:
        'User says they are doing well. Reply in SOMALI expressing happiness (e.g. "Aad baan ugu faraxsanahay, maxaa maanta kuu cusub?") — NEVER echo "Alx fcn".',
    };
  }

  // 19. Compliment ("Waad qurux badan tahay", "Hadalkaagu waa macaan", "You're cute")
  if (
    /\b(qurux\s+badan|waad\s+qurux|waad\s+shidan|hadalkaagu|macaanto|boqorad|cute|pretty|beautiful|gorgeous)\b/i.test(
      rawLower
    )
  ) {
    return {
      raw,
      normalizedSomali,
      intent: 'compliment',
      isUnclear: false,
      semanticHint:
        'User complimented you! React with cute shyness, warmth, or playful charm in natural everyday Somali.',
    };
  }

  // 20. Teasing / Joke
  if (
    /(?:😂|🤣|😜|😏)|\b(haha+|hehe+|hinaase|been|faan|kibir|kaftan|qosol|lol|lmao|waad\s+faantay|yaa\s+kale)\b/i.test(
      rawLower
    )
  ) {
    return {
      raw,
      normalizedSomali,
      intent: 'teasing_joke',
      isUnclear: false,
      semanticHint:
        'User is joking or teasing you. Reply with light, funny, natural Somali banter.',
    };
  }

  // 21. Unclear / keyboard-mash gibberish
  if (looksLikeGibberish(raw)) {
    return {
      raw,
      normalizedSomali,
      intent: 'unclear_gibberish',
      isUnclear: true,
      semanticHint:
        'User message is unclear / garbled spelling. Do NOT guess or invent nonsense! Politely and warmly ask them in 1 short Somali sentence to clarify what they meant.',
    };
  }

  return {
    raw,
    normalizedSomali,
    intent: 'general_chat',
    isUnclear: false,
    semanticHint:
      normalizedSomali.toLowerCase() !== rawLower
        ? `User wrote "${raw}" (everyday Somali meaning: "${normalizedSomali}"). Reply naturally and directly in clear, simple Somali.`
        : 'Reply naturally and directly to what the user said in clear, simple everyday Somali (1–2 short sentences).',
  };
}
