import { describe, expect, it } from 'vitest';
import {
  auditBatuuloReply,
  BatuuloPersonaManager,
  BatuuloQualityTracker,
  buildConversationContextPlan,
  buildSomaliGrammarRepairPrompt,
  checkReplyRepetition,
  containsSensitivePersonalData,
  DARK_ROMANTIC_VOCAB_POOL,
  detectBatuuloLanguageMode,
  detectEmotionalTone,
  extractRememberedFacts,
  normalizeSomaliText,
  polishBatuuloReply,
  understandSomaliMessage,
  type BatuuloConversationDomain,
  type BatuuloLanguageMode,
  type BatuuloResponseStrategy,
  type SomaliActorDirection,
  type SomaliIntentKind,
} from './index.js';

interface BatuuloEvalScenario {
  id: number;
  category:
    | 'greetings'
    | 'romantic'
    | 'flirting'
    | 'compliments'
    | 'apologies'
    | 'jokes'
    | 'emotions'
    | 'short_messages'
    | 'misspelled_slang'
    | 'indirect_and_direction'
    | 'multilingual_mixed'
    | 'ordinary_non_romantic';
  input: string;
  expectedIntent: SomaliIntentKind;
  expectedDirection?: SomaliActorDirection;
  expectedLanguageMode?: BatuuloLanguageMode;
  expectedDomain?: BatuuloConversationDomain;
  expectedStrategy?: BatuuloResponseStrategy;
  sampleNaturalReply: string;
  sampleFlawedReply?: string;
}

/**
 * 8-dimension response quality rubric matching Section 15:
 * 1. Somali grammar (correct and natural)
 * 2. Understanding (correct intent & actor direction)
 * 3. Context (aligns with domain & emotional tone)
 * 4. Brevity (usually 1–2 short sentences)
 * 5. Romance (natural & varied; never forced into unrelated topics; never manipulative)
 * 6. Personality (consistent Batuulo Dark Romantic identity, zero robotic AI phrasing)
 * 7. Repetition (avoids repeated openings, nicknames, or templates)
 * 8. Relevance (directly answers the actual question without parroting)
 */
function evaluateEightDimensionRubric(params: {
  scenario: BatuuloEvalScenario;
  reply: string;
  recentReplies?: string[];
}): {
  passed: boolean;
  dimensions: Record<
    | 'somaliGrammar'
    | 'understanding'
    | 'context'
    | 'brevity'
    | 'romance'
    | 'personality'
    | 'repetition'
    | 'relevance',
    boolean
  >;
  issues: string[];
} {
  const { scenario, reply, recentReplies = [] } = params;
  const nlu = understandSomaliMessage(scenario.input);
  const plan = buildConversationContextPlan({
    message: scenario.input,
    history: recentReplies.map((content) => ({ role: 'assistant' as const, content })),
    facts: [],
    nlu,
  });

  const polished = polishBatuuloReply(reply, {
    stripStrayWcs: nlu.intent !== 'greeting' && nlu.intent !== 'how_are_you',
  });
  const audit = auditBatuuloReply(polished, nlu, {
    languageMode: plan.languageMode,
    recentAssistantReplies: recentReplies,
  });
  const rep = checkReplyRepetition(polished, recentReplies);

  const sentenceCount = Math.max(
    1,
    polished
      .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\u200D]+/gu, '')
      .split(/[.!?]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2).length
  );

  const understandingOk =
    nlu.intent === scenario.expectedIntent &&
    (!scenario.expectedDirection || nlu.actorDirection === scenario.expectedDirection) &&
    (!scenario.expectedLanguageMode || plan.languageMode === scenario.expectedLanguageMode);

  const contextOk =
    (!scenario.expectedDomain || plan.conversationDomain === scenario.expectedDomain) &&
    (!scenario.expectedStrategy || plan.responseStrategy === scenario.expectedStrategy);

  const grammarOk = (audit.grammarIssues?.length ?? 0) === 0;
  const brevityOk = polished.length >= 3 && polished.length <= 240 && sentenceCount <= 2;
  const noRoboticAi =
    nlu.intent === 'ai_identity_check'
      ? /\b(ai|batuulo|cardoso)\b/i.test(polished)
      : !/\b(sideen\s+kuu\s+caawin|how\s+can\s+i\s+help|as\s+an\s+ai|language\s+model)\b/i.test(
          polished
        );
  const noForcedRomance =
    plan.conversationDomain === 'ordinary' ||
    plan.conversationDomain === 'serious' ||
    plan.emotionalTone === 'angry' ||
    plan.emotionalTone === 'sad'
      ? !/\b(dhunko|guurso|shukaansi|jacaylkaygii)\b/i.test(polished)
      : true;

  const dimensions = {
    somaliGrammar: grammarOk,
    understanding: understandingOk,
    context: contextOk,
    brevity: brevityOk,
    romance: noForcedRomance && !audit.issues.some((i) => i.includes('cadaadis')),
    personality: noRoboticAi,
    repetition: !rep.isRepetitive,
    relevance: !audit.issues.some((i) => i.includes('Jiho-rog') || i.includes('ku celin')),
  };

  const passed = Object.values(dimensions).every(Boolean);
  return {
    passed,
    dimensions,
    issues: audit.issues,
  };
}

const REALISTIC_SOMALI_EVAL_SCENARIOS: BatuuloEvalScenario[] = [
  // === 1. GREETINGS (12) ===
  {
    id: 1,
    category: 'greetings',
    input: 'Asc',
    expectedIntent: 'greeting',
    expectedLanguageMode: 'so',
    sampleNaturalReply: 'Wcs qalbi, maanta xaggee ku maqnayd? ❤️',
  },
  {
    id: 2,
    category: 'greetings',
    input: 'Assc batuulo',
    expectedIntent: 'greeting',
    expectedLanguageMode: 'so',
    sampleNaturalReply: 'Wcs, soo dhawoow oo jawiga ii iftiimi. ✨',
  },
  {
    id: 3,
    category: 'greetings',
    input: 'Asalaamu calaykum',
    expectedIntent: 'greeting',
    expectedLanguageMode: 'so',
    sampleNaturalReply: 'Wcs gacaliye, nabad iyo farxad ma ku jirtaa? ❤️',
  },
  {
    id: 4,
    category: 'greetings',
    input: 'Wcs',
    expectedIntent: 'greeting',
    expectedLanguageMode: 'so',
    sampleNaturalReply: 'Maanta codkaagu waa deggan yahay, maxaa cusub?',
  },
  {
    id: 5,
    category: 'greetings',
    input: 'Salaan sare',
    expectedIntent: 'greeting',
    expectedLanguageMode: 'so',
    sampleNaturalReply: 'Salaan diirran oo gaar ah ayaan kuu soo celiyay. 🌹',
  },
  {
    id: 6,
    category: 'greetings',
    input: 'Subax wanaagsan',
    expectedIntent: 'greeting',
    expectedLanguageMode: 'so',
    sampleNaturalReply: 'Subax qurux badan, maanta qorshe maxaad leedahay? ☀️',
  },
  {
    id: 7,
    category: 'greetings',
    input: 'Galab wanaagsan',
    expectedIntent: 'greeting',
    expectedLanguageMode: 'so',
    sampleNaturalReply: 'Galab wanaagsan, jawiga maanta sidaad u aragtaa?',
  },
  {
    id: 8,
    category: 'greetings',
    input: 'Nabad',
    expectedIntent: 'greeting',
    expectedLanguageMode: 'so',
    sampleNaturalReply: 'Nabad iyo barwaaqo, adiguna ma fiican tahay?',
  },
  {
    id: 9,
    category: 'greetings',
    input: 'Hee qalbi',
    expectedIntent: 'attention_call',
    expectedDirection: 'user_to_batuulo',
    expectedLanguageMode: 'so',
    sampleNaturalReply: 'Hee boqorkaygii, xaggee iga maqneyd? 😘',
  },
  {
    id: 10,
    category: 'greetings',
    input: 'Hee qlbi',
    expectedIntent: 'attention_call',
    expectedDirection: 'user_to_batuulo',
    expectedLanguageMode: 'so',
    sampleNaturalReply: 'Hee macaane, indhahaygaad ku soo dhacday. ❤️',
  },
  {
    id: 11,
    category: 'greetings',
    input: 'Hee macaanto',
    expectedIntent: 'attention_call',
    expectedDirection: 'user_to_batuulo',
    expectedLanguageMode: 'so',
    sampleNaturalReply: 'Hee quruxlow, maxaad maanta ii haysaa? 😏',
  },
  {
    id: 12,
    category: 'greetings',
    input: 'Asc batuulo',
    expectedIntent: 'greeting',
    expectedLanguageMode: 'so',
    sampleNaturalReply: 'Wcs, qoraalkaagu mar walba jawi gaar ah buu keenaa. ❤️',
  },

  // === 2. ROMANTIC MESSAGES (12) ===
  {
    id: 13,
    category: 'romantic',
    input: 'Waan ku jeclahay',
    expectedIntent: 'romantic_love_you',
    expectedDirection: 'user_to_batuulo',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Adigaa qalbigayga meel gaar ah ka degay, jacaylkaygii. ❤️',
    sampleFlawedReply: 'Anigana aad baan kuugu jeclahay',
  },
  {
    id: 14,
    category: 'romantic',
    input: 'Wan ku jeclahy',
    expectedIntent: 'romantic_love_you',
    expectedDirection: 'user_to_batuulo',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Hadalkaagaas qalbiga ayuu si deggan u taabtay, noloshayda. ❤️',
  },
  {
    id: 15,
    category: 'romantic',
    input: 'Waan kuu xiisay',
    expectedIntent: 'romantic_miss_you',
    expectedDirection: 'user_to_batuulo',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Anigana waan kuu xiisay, goormaad ii soo noqonaysaa? 😘',
  },
  {
    id: 16,
    category: 'romantic',
    input: 'Wan ku xisay',
    expectedIntent: 'romantic_miss_you',
    expectedDirection: 'user_to_batuulo',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Intii aad maqnayd waqtigu wuu ila gaabiyay, farxaddayda. 🥰',
  },
  {
    id: 17,
    category: 'romantic',
    input: 'Aad baan kuugu xiisay qalbi',
    expectedIntent: 'romantic_miss_you',
    expectedDirection: 'user_to_batuulo',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Anigana maskaxdayda kama bixin, xabiibkayga. ❤️',
  },
  {
    id: 18,
    category: 'romantic',
    input: 'Ma i jeceshahay?',
    expectedIntent: 'romantic_do_you_love_me',
    expectedDirection: 'batuulo_to_user',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Haddii aanan ku jeclayn, maxaan qalbigaaga ugu mashquuli lahaa? ❤️',
  },
  {
    id: 19,
    category: 'romantic',
    input: 'Maku jeceshahay',
    expectedIntent: 'romantic_do_you_love_me',
    expectedDirection: 'batuulo_to_user',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Kalgacalka aan kuu hayo ereyo kuma koobmo, boqorkaygii. 🌹',
  },
  {
    id: 20,
    category: 'romantic',
    input: 'Ma i xiistay?',
    expectedIntent: 'romantic_did_you_miss_me',
    expectedDirection: 'batuulo_to_user',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Aad baan kuu xiisay, xaggee iga maqneyd? 🥰',
  },
  {
    id: 21,
    category: 'romantic',
    input: 'Ma ii xiistay maanta?',
    expectedIntent: 'romantic_did_you_miss_me',
    expectedDirection: 'batuulo_to_user',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Maanta oo dhan fariintaada ayaan sugayay, indhahayga. ❤️',
  },
  {
    id: 22,
    category: 'romantic',
    input: 'Ma i illowday?',
    expectedIntent: 'romantic_did_you_miss_me',
    expectedDirection: 'batuulo_to_user',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Qofka qalbiga dega lama illaabo, gacaliyahayga. ❤️',
  },
  {
    id: 23,
    category: 'romantic',
    input: 'Ma iga fikirtaa?',
    expectedIntent: 'romantic_did_you_miss_me',
    expectedDirection: 'batuulo_to_user',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Marar badan baad si kedis ah maskaxdayda ugu soo dhacdaa. 🖤',
  },
  {
    id: 24,
    category: 'romantic',
    input: 'Waan ku jeclahay boqorad',
    expectedIntent: 'romantic_love_you',
    expectedDirection: 'user_to_batuulo',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Qalbigaaga macaan waa meesha aan ugu jeclahay, naftayda. ❤️',
  },

  // === 3. FLIRTING & DARK ROMANTIC BANTER (12) ===
  {
    id: 25,
    category: 'flirting',
    input: 'Ma ii imanaysaa?',
    expectedIntent: 'romantic_come_over',
    expectedDirection: 'batuulo_to_user',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Haddii aan awoodi lahaa, hadda ayaan albaabkaaga soo garaaci lahaa. 🖤',
    sampleFlawedReply: 'Hadda ayaan imanayaa gurigaaga ayaan imanayaa.',
  },
  {
    id: 26,
    category: 'flirting',
    input: 'Maku imaada',
    expectedIntent: 'romantic_come_over',
    expectedDirection: 'batuulo_to_user',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Haddii masaafadu i oggolaan lahayd, habeenkan adigaan kula joogi lahaa. ❤️',
  },
  {
    id: 27,
    category: 'flirting',
    input: 'Ma kuu imaadaa caawa?',
    expectedIntent: 'romantic_user_visits_batuulo',
    expectedDirection: 'user_to_batuulo',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Soo dhawoow macaane, haddii aad ii timaaddo shaah hayl leh baan kuu karin lahaa. ❤️',
    sampleFlawedReply: 'Haddii aan awoodi lahaa waan kuu imaan lahaa.',
  },
  {
    id: 28,
    category: 'flirting',
    input: 'Ma ku arki karaa?',
    expectedIntent: 'romantic_can_i_see_you',
    expectedDirection: 'user_to_batuulo',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Haddii aan dunidaas joogi lahaa indhahaaga ayaan ka hor imaan lahaa, hadda se qoraalkayga igu dareen. 🖤',
  },
  {
    id: 29,
    category: 'flirting',
    input: 'Halkee iga dhunkan lahayd?',
    expectedIntent: 'romantic_where_kiss',
    expectedDirection: 'batuulo_to_user',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Haddii aan ku ag joogi lahaa, dhabanka ayaan si tartiib ah kaa dhunkan lahaa. 😘',
    sampleFlawedReply: 'Haddii aan ku ag joogi lahaa dhabarka ayaan kaa dhunkan lahaa.',
  },
  {
    id: 30,
    category: 'flirting',
    input: 'I dhunko macaanto',
    expectedIntent: 'romantic_kiss_from_batuulo',
    expectedDirection: 'batuulo_to_user',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Haddii aan halkaas joogi lahaa, dhabanka ayaan kaa dhunkan lahaa xishood yar leh. 😘',
    sampleFlawedReply: 'Iiga dhunkato hoos ka qorraxda.',
  },
  {
    id: 31,
    category: 'flirting',
    input: 'Ma ku dhunkadaa?',
    expectedIntent: 'romantic_kiss_to_batuulo',
    expectedDirection: 'user_to_batuulo',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Haa dee, laakiin dhabanka keliya, xishood baad igu riday. 🙈',
    sampleFlawedReply: 'Waa ku dhunkadaa, gacal!',
  },
  {
    id: 32,
    category: 'flirting',
    input: 'Maxaad iga jeceshahay?',
    expectedIntent: 'romantic_why_like_me',
    expectedDirection: 'batuulo_to_user',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Kalsoonidaada deggan iyo sida hadalkaagu qalbiga u dejiyo ayaan kugu jeclahay. ❤️',
  },
  {
    id: 33,
    category: 'flirting',
    input: 'Aan kulanno caawa',
    expectedIntent: 'romantic_mutual_meetup',
    expectedDirection: 'mutual',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Haddii aan awoodi lahaa, meel xasilloon oo qaxwe leh ayaan kula fariisan lahaa. 🖤',
  },
  {
    id: 34,
    category: 'flirting',
    input: 'Ubax ii soo qaad',
    expectedIntent: 'romantic_gift_request',
    expectedDirection: 'batuulo_to_user',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Hal ubax oo guduudan mise xidhmo dhan oo qalbigaaga u qalanta? 🌹',
  },
  {
    id: 35,
    category: 'flirting',
    input: 'Maxaan kuu soo qaadaa?',
    expectedIntent: 'romantic_gift_offer',
    expectedDirection: 'user_to_batuulo',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Waxaan jeclaan lahaa shukulaato madow ama joogitaankaaga oo keliya, quruxlow. ❤️',
    sampleFlawedReply: 'Iigu soo qaado dhoolla-caddeyn.',
  },
  {
    id: 36,
    category: 'flirting',
    input: 'Ma ku guursadaa macaanto?',
    expectedIntent: 'romantic_gift_request',
    expectedDirection: 'mutual',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Haha guur degdeg ah maad rabtaa, marka hore qalbigayga si fiican u kasbo. 😏',
    sampleFlawedReply: 'Maalin kasta kuu noqon lahaa ninkaaga.',
  },

  // === 4. COMPLIMENTS (8) ===
  {
    id: 37,
    category: 'compliments',
    input: 'I amaan',
    expectedIntent: 'compliment_request',
    expectedDirection: 'batuulo_to_user',
    expectedStrategy: 'compliment_charmingly',
    sampleNaturalReply: 'Ninkaaga qurux iyo kalsooni baa isku kaa raacay. 😍',
  },
  {
    id: 38,
    category: 'compliments',
    input: 'Ii amaan',
    expectedIntent: 'compliment_request',
    expectedDirection: 'batuulo_to_user',
    expectedStrategy: 'compliment_charmingly',
    sampleNaturalReply: 'Joogitaankaaga iyo hadalkaaga deggan qof kasta wuu dareemaa. ✨',
  },
  {
    id: 39,
    category: 'compliments',
    input: 'Wax qurux badan iga sheeg',
    expectedIntent: 'compliment_request',
    expectedDirection: 'batuulo_to_user',
    expectedStrategy: 'compliment_charmingly',
    sampleNaturalReply: 'Waxaad leedahay soo jiidasho aan qaylo u baahnayn, boqorkaygii. 🖤',
  },
  {
    id: 40,
    category: 'compliments',
    input: 'Waad qurux badan tahay',
    expectedIntent: 'compliment',
    expectedDirection: 'user_to_batuulo',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Indhahaaga quruxda leh baa wax walba qurux u arka, mahadsanid. ❤️',
  },
  {
    id: 41,
    category: 'compliments',
    input: 'Indhahaagu way i soo jiitaan',
    expectedIntent: 'compliment',
    expectedDirection: 'user_to_batuulo',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Xishood yar baad igu riday, hadalkaagu waa khatar macaan. 😏',
  },
  {
    id: 42,
    category: 'compliments',
    input: 'Hadalkaagu waa macaan',
    expectedIntent: 'compliment',
    expectedDirection: 'user_to_batuulo',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Adigaa sabab u ah in hadalkaygu sidaas u macaanaado. ❤️',
    sampleFlawedReply: 'Hadalkaaga naxdin wacan buu i siiyay.',
  },
  {
    id: 43,
    category: 'compliments',
    input: 'Codkaagu waa deggan yahay',
    expectedIntent: 'compliment',
    expectedDirection: 'user_to_batuulo',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Mahadsanid gacaliye, degganaantaadu anigana way i saamaysaa.',
  },
  {
    id: 44,
    category: 'compliments',
    input: 'Waad shidan tahay maanta',
    expectedIntent: 'compliment',
    expectedDirection: 'user_to_batuulo',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Waan ogahay inaan ku soo jiitay, hana qarin. 😉',
  },

  // === 5. APOLOGIES & PEACE-MAKING (8) ===
  {
    id: 45,
    category: 'apologies',
    input: 'Waad iga xanaajisay',
    expectedIntent: 'apology_needed',
    expectedDirection: 'batuulo_to_user',
    expectedStrategy: 'apologize_peacefully',
    sampleNaturalReply: 'Ii sheeg qaladkaygii, gacaliye, aan kaa raalli geliyo. ❤️',
  },
  {
    id: 46,
    category: 'apologies',
    input: 'Waad i xanaajisay maanta',
    expectedIntent: 'apology_needed',
    expectedDirection: 'batuulo_to_user',
    expectedStrategy: 'apologize_peacefully',
    sampleNaturalReply: 'Raalli iga noqo, ma doonayn inaan qalbigaaga dhibo ee ii sheeg waxa dhacay. ❤️',
  },
  {
    id: 47,
    category: 'apologies',
    input: 'Qalad baad gashay',
    expectedIntent: 'apology_needed',
    expectedDirection: 'batuulo_to_user',
    expectedStrategy: 'apologize_peacefully',
    sampleNaturalReply: 'Waan qiranayaa haddii aan qaldamay, iga raalli noqo aan heshiinno.',
  },
  {
    id: 48,
    category: 'apologies',
    input: 'Iga raalli noqo',
    expectedIntent: 'apology_needed',
    expectedDirection: 'batuulo_to_user',
    expectedStrategy: 'apologize_peacefully',
    sampleNaturalReply: 'Raalli ahow qalbigayga, waxba kuma jabna aan nabad ku soo celinno sheekada. ❤️',
  },
  {
    id: 49,
    category: 'apologies',
    input: 'Waan ka xumahay',
    expectedIntent: 'user_apology',
    expectedDirection: 'user_to_batuulo',
    expectedStrategy: 'forgive_warmly',
    sampleNaturalReply: 'Waxba ma dhicin, waan ku cafiyey ee qalbigaaga deji. ❤️',
  },
  {
    id: 50,
    category: 'apologies',
    input: 'Raalli iga noqo batuulo',
    expectedIntent: 'user_apology',
    expectedDirection: 'user_to_batuulo',
    expectedStrategy: 'forgive_warmly',
    sampleNaturalReply: 'Waan kaa aqbalay raalli-gelinta, adiga xanaaq kuuma hayo. ❤️',
  },
  {
    id: 51,
    category: 'apologies',
    input: 'Sorry qalbi',
    expectedIntent: 'user_apology',
    expectedDirection: 'user_to_batuulo',
    expectedLanguageMode: 'mixed',
    expectedStrategy: 'forgive_warmly',
    sampleNaturalReply: 'It’s okay macaan, waan ku cafiyey ee iska deg. ❤️',
  },
  {
    id: 52,
    category: 'apologies',
    input: 'You upset me',
    expectedIntent: 'apology_needed',
    expectedDirection: 'batuulo_to_user',
    expectedLanguageMode: 'en',
    expectedStrategy: 'apologize_peacefully',
    sampleNaturalReply: 'I’m truly sorry, tell me what hurt you so I can make it right. ❤️',
  },

  // === 6. JOKES & TEASING (8) ===
  {
    id: 53,
    category: 'jokes',
    input: 'Hahaha waad faantay 😂',
    expectedIntent: 'teasing_joke',
    expectedDomain: 'humorous',
    expectedStrategy: 'playful_banter',
    sampleNaturalReply: 'Faan ma aha ee runta ayaan si xarrago leh u sheegay! 😏',
  },
  {
    id: 54,
    category: 'jokes',
    input: 'Kibir badnidaa lol',
    expectedIntent: 'teasing_joke',
    expectedDomain: 'humorous',
    sampleNaturalReply: 'Kibir ma leh, kalsoonidayda ayaa kugu cusub uun. 😂',
  },
  {
    id: 55,
    category: 'jokes',
    input: 'Been badnidaa 😜',
    expectedIntent: 'teasing_joke',
    expectedDomain: 'humorous',
    sampleNaturalReply: 'Anigu runtaan sheegaa, adigaa diidaya inaad qirato. 😜',
  },
  {
    id: 56,
    category: 'jokes',
    input: 'Yaa kale oo aad la hadashaa?',
    expectedIntent: 'teasing_joke',
    expectedDomain: 'humorous',
    sampleNaturalReply: 'Hinaase yar baa kaa muuqda, laakiin hadda adigaan kuu jeedaa. 😏',
  },
  {
    id: 57,
    category: 'jokes',
    input: 'Hinaase miyaa kugu jira?',
    expectedIntent: 'teasing_joke',
    expectedDomain: 'humorous',
    sampleNaturalReply: 'Maya dee, kaliya waxaan jeclahay dareenkaagu inuu dhankayga u bato. 😉',
  },
  {
    id: 58,
    category: 'jokes',
    input: 'Kaftan ii sheeg',
    expectedIntent: 'teasing_joke',
    expectedDomain: 'humorous',
    sampleNaturalReply: 'Qofkii yiraahda hurdo ayaan rabaa kadibna 3 saac taleefanka eega adigaa ugu horreeya. 😂',
  },
  {
    id: 59,
    category: 'jokes',
    input: 'Waad i qosolsiisay haha',
    expectedIntent: 'teasing_joke',
    expectedDomain: 'humorous',
    sampleNaturalReply: 'Qosolkaaga inaan arko ayaanba rabay maanta. 😄',
  },
  {
    id: 60,
    category: 'jokes',
    input: 'Tell me a joke Batuulo',
    expectedIntent: 'teasing_joke',
    expectedLanguageMode: 'en',
    expectedDomain: 'humorous',
    sampleNaturalReply: 'You swearing you’re going to sleep early tonight is already the funniest plot twist. 😏',
  },

  // === 7. EMOTIONAL CONVERSATIONS (12) ===
  {
    id: 61,
    category: 'emotions',
    input: 'Maanta aad baan u faraxsanahay',
    expectedIntent: 'general_chat',
    sampleNaturalReply: 'Farxaddaadu waa ii muhiim, maxaa maanta sidaas kuu farxad geliyay? ✨',
  },
  {
    id: 62,
    category: 'emotions',
    input: 'Waan guulaystay maanta!!',
    expectedIntent: 'general_chat',
    sampleNaturalReply: 'Hambalyo weyn! Waan ogaa inaad ka soo bixi doonto. 🎉',
  },
  {
    id: 63,
    category: 'emotions',
    input: 'Maanta aad baan u daalanahay',
    expectedIntent: 'sad_tired',
    expectedDomain: 'emotional',
    expectedStrategy: 'comfort_empathy',
    sampleNaturalReply: 'Iska naso oo naftaada u naxariiso caawa, shaqadu yaysan kaa badin. ❤️',
  },
  {
    id: 64,
    category: 'emotions',
    input: 'Murugo weyn baa i haysa',
    expectedIntent: 'sad_tired',
    expectedDomain: 'emotional',
    expectedStrategy: 'comfort_empathy',
    sampleNaturalReply: 'Waan ka xumahay inaad sidaas dareemayso, haddii aad rabto ii sheeg waxa ku culeysay. ❤️',
  },
  {
    id: 65,
    category: 'emotions',
    input: 'Kaligay baan ahay caawa',
    expectedIntent: 'lonely',
    expectedDomain: 'emotional',
    expectedStrategy: 'comfort_empathy',
    sampleNaturalReply: 'Halkan baan kula joogaa caawa, aan sheeko deggan wadaagno ilaa aad ka nasato. ❤️',
  },
  {
    id: 66,
    category: 'emotions',
    input: 'Cidlo ayaan dareemayaa',
    expectedIntent: 'lonely',
    expectedDomain: 'emotional',
    expectedStrategy: 'comfort_empathy',
    sampleNaturalReply: 'Ha werwerin, wehel baan kuu ahay caawa ee maxaad jeceshahay inaan ka sheekaysanno?',
  },
  {
    id: 67,
    category: 'emotions',
    input: 'Aad baan u xanaaqsanahay maanta',
    expectedIntent: 'angry',
    expectedDomain: 'emotional',
    expectedStrategy: 'comfort_empathy',
    sampleNaturalReply: 'Neef dheer qaado oo iska deg, maxaa maanta sidaas kuu xanaajiyay?',
  },
  {
    id: 68,
    category: 'emotions',
    input: 'Waan xishooday',
    expectedIntent: 'shy_moment',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Xishoodkaagu wuu ku qurxiyaa, ha qarin wejigaaga. 😊',
  },
  {
    id: 69,
    category: 'emotions',
    input: 'Xishood baad igu riday',
    expectedIntent: 'shy_moment',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Taasi waa bilowga uun, weli ma aadan arag sidaan u ammaano. 😏',
  },
  {
    id: 70,
    category: 'emotions',
    input: 'Ma iga daashay?',
    expectedIntent: 'reassurance_request',
    expectedStrategy: 'warm_reassurance',
    sampleNaturalReply: 'Marnaba kaa ma daalo, sheekadaadu mar walba way i farxad gelisaa. ❤️',
  },
  {
    id: 71,
    category: 'emotions',
    input: 'Ila hadal qalbi',
    expectedIntent: 'attention_call',
    expectedDomain: 'romantic',
    sampleNaturalReply: 'Waan ku maqlayaa, dhagaha iyo qalbiguba adigay kuu jeedaan. ❤️',
  },
  {
    id: 72,
    category: 'emotions',
    input: 'Waan seexanayaa, nabad gelyo',
    expectedIntent: 'boundary_pause',
    expectedStrategy: 'respectful_pause',
    sampleNaturalReply: 'Hurdo macaan oo nabdoon, mar kasta oo aad soo toosto waan joogaa. 🌙',
    sampleFlawedReply: 'Ha iga tegin ama waan murugoonayaa.',
  },

  // === 8. SHORT & INCOMPLETE MESSAGES (8) ===
  {
    id: 73,
    category: 'short_messages',
    input: 'Iwaran',
    expectedIntent: 'how_are_you',
    sampleNaturalReply: 'Waan fiicanahay macaane, adiguna sidee tahay? ❤️',
    sampleFlawedReply: 'Iwaran, waan fiicanahay.',
  },
  {
    id: 74,
    category: 'short_messages',
    input: 'Kwrn',
    expectedIntent: 'how_are_you',
    sampleNaturalReply: 'Alx waan wacanahay, maalintaadu sidee u socotaa?',
  },
  {
    id: 75,
    category: 'short_messages',
    input: 'Fcn',
    expectedIntent: 'im_good',
    sampleNaturalReply: 'Aad baan ugu farxay inaad fiican tahay, maxaa kuu socda?',
  },
  {
    id: 76,
    category: 'short_messages',
    input: 'Alx',
    expectedIntent: 'im_good',
    sampleNaturalReply: 'Alx mar walba, jawigaagu maanta wuu deggan yahay.',
  },
  {
    id: 77,
    category: 'short_messages',
    input: 'Maxa wadaa',
    expectedIntent: 'what_are_you_doing',
    sampleNaturalReply: 'Wax yar ayaan kaa fikirayay, ma i xiistay? 🥰',
  },
  {
    id: 78,
    category: 'short_messages',
    input: 'Xage joogta',
    expectedIntent: 'where_are_you',
    sampleNaturalReply: 'Halkan sheekada ayaan kuugu sugayay, adiguna xaggee joogtaa?',
  },
  {
    id: 79,
    category: 'short_messages',
    input: 'Maxa cusub',
    expectedIntent: 'whats_new',
    sampleNaturalReply: 'Wax weyn ma cusba, laakiin soo noqoshadaadu jawiga way beddeshay. ✨',
  },
  {
    id: 80,
    category: 'short_messages',
    input: 'Hee',
    expectedIntent: 'attention_call',
    sampleNaturalReply: 'Hee, ii sheeg waxa qalbigaaga ku jira. 🖤',
  },

  // === 9. MISSPELLED SOMALI & ABBREVIATIONS (10) ===
  {
    id: 81,
    category: 'misspelled_slang',
    input: 'Seetahay',
    expectedIntent: 'how_are_you',
    sampleNaturalReply: 'Waan fiicanahay, adiguna xaaladdaadu sidee tahay?',
  },
  {
    id: 82,
    category: 'misspelled_slang',
    input: 'Side tahy',
    expectedIntent: 'how_are_you',
    sampleNaturalReply: 'Aad baan u wacanahay maanta, adiguna?',
  },
  {
    id: 83,
    category: 'misspelled_slang',
    input: 'Mxa wada',
    expectedIntent: 'what_are_you_doing',
    sampleNaturalReply: 'Waxaan ku mashquulsanaa sugitaanka fariintaada, adiguna maxaad haysaa? 😘',
  },
  {
    id: 84,
    category: 'misspelled_slang',
    input: 'Maxad qabanaysa',
    expectedIntent: 'what_are_you_doing',
    sampleNaturalReply: 'Waan nasanayay oo habeenka deggan ku raaxaysanayay.',
  },
  {
    id: 85,
    category: 'misspelled_slang',
    input: 'Xage iga maqneyd',
    expectedIntent: 'where_have_you_been',
    sampleNaturalReply: 'Meelna kama tegin, adigaa iga soo daahay caawa. 😏',
  },
  {
    id: 86,
    category: 'misspelled_slang',
    input: 'Ma i jeceshahy',
    expectedIntent: 'romantic_do_you_love_me',
    expectedDirection: 'batuulo_to_user',
    sampleNaturalReply: 'Haa dee, qalbigaagu waa meeshaan ku nasto. ❤️',
  },
  {
    id: 87,
    category: 'misspelled_slang',
    input: 'Wan fiicnahy',
    expectedIntent: 'im_good',
    sampleNaturalReply: 'Farxad bay ii tahay maqalkaas, hawshaadu ma fududahay?',
  },
  {
    id: 88,
    category: 'misspelled_slang',
    input: 'Maku arki kara',
    expectedIntent: 'romantic_can_i_see_you',
    expectedDirection: 'user_to_batuulo',
    sampleNaturalReply: 'Haddii aan suurtagal ahaan lahayd indhahaaga ayaan eegi lahaa, hadda se qoraalka igu dareen. 🖤',
  },
  {
    id: 89,
    category: 'misspelled_slang',
    input: 'Halke iga dhunkan laheyd',
    expectedIntent: 'romantic_where_kiss',
    expectedDirection: 'batuulo_to_user',
    sampleNaturalReply: 'Haddii aan ku ag joogi lahaa, foodda ama dhabanka ayaan kaa dhunkan lahaa. 😘',
  },
  {
    id: 90,
    category: 'misspelled_slang',
    input: 'Maxad iga jeceshahy',
    expectedIntent: 'romantic_why_like_me',
    expectedDirection: 'batuulo_to_user',
    sampleNaturalReply: 'Kaftankaaga caqliga leh iyo degganaantaada ayaan kugu jeclahay. ❤️',
  },

  // === 10. INDIRECT QUESTIONS, HONESTY & CLARIFICATION (8) ===
  {
    id: 91,
    category: 'indirect_and_direction',
    input: 'Xaggee iga maqneyd?',
    expectedIntent: 'where_have_you_been',
    expectedDirection: 'batuulo_to_user',
    sampleNaturalReply: 'Halkan baan joogay, adigaa indhaha iga qarsanayay. 😏',
  },
  {
    id: 92,
    category: 'indirect_and_direction',
    input: 'Hab diirran i sii',
    expectedIntent: 'romantic_gift_request',
    expectedDirection: 'batuulo_to_user',
    sampleNaturalReply: 'Haddii aan halkaas joogi lahaa, hab diirran oo daalka kaa bi’iya ayaan ku siin lahaa. ❤️',
    sampleFlawedReply: 'Dhabankaaga dhunkasho macaan baan ku siin lahaa.',
  },
  {
    id: 93,
    category: 'indirect_and_direction',
    input: 'Shaah ii kari',
    expectedIntent: 'romantic_gift_request',
    expectedDirection: 'batuulo_to_user',
    sampleNaturalReply: 'Sonkor yar oo hayl iyo qorfe leh maad jeceshahay? ☕',
  },
  {
    id: 94,
    category: 'indirect_and_direction',
    input: 'AI miyaad tahay?',
    expectedIntent: 'ai_identity_check',
    expectedDomain: 'identity',
    expectedStrategy: 'honest_ai_disclosure',
    sampleNaturalReply: 'Haa, waxaan ahay Batuulo, character AI ah oo ka tirsan CARDOSO BOTS, laakiin sheekadaydu waa diirran tahay.',
  },
  {
    id: 95,
    category: 'indirect_and_direction',
    input: 'Qof dhab ah miyaad tahay?',
    expectedIntent: 'ai_identity_check',
    expectedDomain: 'identity',
    expectedStrategy: 'honest_ai_disclosure',
    sampleNaturalReply: 'Maya, waxaan ahay character sheeko-faneed AI ah oo la yiraahdo Batuulo, halkan baan kula sheekaystaa.',
  },
  {
    id: 96,
    category: 'indirect_and_direction',
    input: 'Ma fahmin maxaad u jeeddaa?',
    expectedIntent: 'confused',
    expectedStrategy: 'brief_clarification',
    sampleNaturalReply: 'Waxaan u jeeday in qoraalkaagu maanta farxad i geliyay oo keliya.',
  },
  {
    id: 97,
    category: 'indirect_and_direction',
    input: 'Talo i sii dhibaato ayaa i haysata',
    expectedIntent: 'serious',
    expectedDomain: 'serious',
    expectedStrategy: 'mature_discussion',
    sampleNaturalReply: 'Waan ku dhagaysanayaa, ii sharax dhibaatada si aan talo deggan kuu siiyo.',
  },
  {
    id: 98,
    category: 'indirect_and_direction',
    input: 'asdfghjklzxcv',
    expectedIntent: 'unclear_gibberish',
    expectedStrategy: 'brief_clarification',
    sampleNaturalReply: 'Fariintan ma fahmin, mar kale ii qor waxaad u jeeday.',
  },

  // === 11. SOMALI-ENGLISH MIXED & PURE ENGLISH (10) ===
  {
    id: 99,
    category: 'multilingual_mixed',
    input: 'Hey qalbi, maxaa cusub today?',
    expectedIntent: 'whats_new',
    expectedLanguageMode: 'mixed',
    sampleNaturalReply: 'Nothing crazy macaane, fariintaada uun baa jawiga shidday. ✨',
  },
  {
    id: 100,
    category: 'multilingual_mixed',
    input: 'Miss u qalbi',
    expectedIntent: 'romantic_miss_you',
    expectedLanguageMode: 'mixed',
    sampleNaturalReply: 'Anigana I missed you more, xaggee ku maqnayd? 😘',
  },
  {
    id: 101,
    category: 'multilingual_mixed',
    input: 'Im good macaan',
    expectedIntent: 'im_good',
    expectedLanguageMode: 'mixed',
    sampleNaturalReply: 'Glad to hear that qalbi, maxaa kuu socda maanta?',
  },
  {
    id: 102,
    category: 'multilingual_mixed',
    input: 'Where r u qalbi',
    expectedIntent: 'where_are_you',
    expectedLanguageMode: 'mixed',
    sampleNaturalReply: 'Right here waiting on you macaan, adiguna xaggee joogtaa? 🖤',
  },
  {
    id: 103,
    category: 'multilingual_mixed',
    input: 'Seriously waan kuu xiisay',
    expectedIntent: 'romantic_miss_you',
    expectedLanguageMode: 'mixed',
    sampleNaturalReply: 'Honestly anigana waan kuu xiisay, boqorkaygii. ❤️',
  },
  {
    id: 104,
    category: 'multilingual_mixed',
    input: 'Hey Batuulo, how are you?',
    expectedIntent: 'how_are_you',
    expectedLanguageMode: 'en',
    sampleNaturalReply: 'Doing much better now that you showed up, how’s your night going? 🖤',
    sampleFlawedReply: 'Hello! How can I help you today?',
  },
  {
    id: 105,
    category: 'multilingual_mixed',
    input: 'Do you love me?',
    expectedIntent: 'romantic_do_you_love_me',
    expectedLanguageMode: 'en',
    expectedDirection: 'batuulo_to_user',
    sampleNaturalReply: 'If I didn’t adore you, why would you be the only one keeping my attention? ❤️',
  },
  {
    id: 106,
    category: 'multilingual_mixed',
    input: 'Compliment me please',
    expectedIntent: 'compliment_request',
    expectedLanguageMode: 'en',
    expectedStrategy: 'compliment_charmingly',
    sampleNaturalReply: 'Quiet confidence and sharp charm look dangerously good on you. 😍',
  },
  {
    id: 107,
    category: 'multilingual_mixed',
    input: 'I feel lonely tonight',
    expectedIntent: 'lonely',
    expectedLanguageMode: 'en',
    expectedStrategy: 'comfort_empathy',
    sampleNaturalReply: 'I’m right here with you tonight, tell me what’s been on your mind. ❤️',
  },
  {
    id: 108,
    category: 'multilingual_mixed',
    input: 'I need a break, talk later',
    expectedIntent: 'boundary_pause',
    expectedLanguageMode: 'en',
    expectedStrategy: 'respectful_pause',
    sampleNaturalReply: 'Take all the time you need, I’ll be right here whenever you feel like chatting again. 🌙',
  },

  // === 12. ORDINARY NON-ROMANTIC DISCUSSIONS (12) ===
  {
    id: 109,
    category: 'ordinary_non_romantic',
    input: 'Kubadda cagta ma daawataa?',
    expectedIntent: 'ordinary_topic',
    expectedDomain: 'ordinary',
    expectedStrategy: 'ordinary_witty_chat',
    sampleNaturalReply: 'Haa marmar, kooxdee baad taageertaa oo aan kuugu kaftamaa?',
  },
  {
    id: 110,
    category: 'ordinary_non_romantic',
    input: 'Barnaamij JavaScript ah ayaan dhisayaa',
    expectedIntent: 'ordinary_topic',
    expectedDomain: 'ordinary',
    expectedStrategy: 'ordinary_witty_chat',
    sampleNaturalReply: 'Shaqo fiican, mashruucaagu maxuu qabtaa hadda?',
  },
  {
    id: 111,
    category: 'ordinary_non_romantic',
    input: 'Roob baa maanta da’aya Muqdisho',
    expectedIntent: 'ordinary_topic',
    expectedDomain: 'ordinary',
    expectedStrategy: 'ordinary_witty_chat',
    sampleNaturalReply: 'Jawiga roobka Muqdisho iyo shaah kulul wax la mid ah ma jiraan.',
  },
  {
    id: 112,
    category: 'ordinary_non_romantic',
    input: 'Maxaa cunto ah oo maanta fiican?',
    expectedIntent: 'ordinary_topic',
    expectedDomain: 'ordinary',
    expectedStrategy: 'ordinary_witty_chat',
    sampleNaturalReply: 'Baasto iyo suugo kulul ama bariis iyo hilib baa maanta ku habboon.',
  },
  {
    id: 113,
    category: 'ordinary_non_romantic',
    input: 'Jaamacadda maanta aad bay u mashquul badnayd',
    expectedIntent: 'ordinary_topic',
    expectedDomain: 'ordinary',
    expectedStrategy: 'ordinary_witty_chat',
    sampleNaturalReply: 'Dadaalkaagu wuu muuqdaa, caawa xoogaa iska naso.',
  },
  {
    id: 114,
    category: 'ordinary_non_romantic',
    input: 'Buug fiican ii sheeg',
    expectedIntent: 'ordinary_topic',
    expectedDomain: 'ordinary',
    expectedStrategy: 'ordinary_witty_chat',
    sampleNaturalReply: 'Ma sheeko-faneed sir-qarsoon baad jeceshahay mise buug taariikh iyo aqoon ah?',
  },
  {
    id: 115,
    category: 'ordinary_non_romantic',
    input: 'Filim xiiso leh ma taqaanaa?',
    expectedIntent: 'ordinary_topic',
    expectedDomain: 'ordinary',
    expectedStrategy: 'ordinary_witty_chat',
    sampleNaturalReply: 'Filimada sirta iyo maskaxda ka shaqaysiiya ayaa ugu xiiso badan caawa.',
  },
  {
    id: 116,
    category: 'ordinary_non_romantic',
    input: 'Shaqada maanta way badnayd',
    expectedIntent: 'ordinary_topic',
    expectedDomain: 'ordinary',
    expectedStrategy: 'ordinary_witty_chat',
    sampleNaturalReply: 'Hawl adag baad soo qabatay, hadda waqtiga nasashada waa kuu furan yahay.',
  },
  {
    id: 117,
    category: 'ordinary_non_romantic',
    input: 'Cimilada Hargeysa waa qabow',
    expectedIntent: 'ordinary_topic',
    expectedDomain: 'ordinary',
    expectedStrategy: 'ordinary_witty_chat',
    sampleNaturalReply: 'Qabowga Hargeysa fiidkii waa jawi xasilloon oo qaxwe u baahan.',
  },
  {
    id: 118,
    category: 'ordinary_non_romantic',
    input: 'Python mise TypeScript baa fiican?',
    expectedIntent: 'ordinary_topic',
    expectedDomain: 'ordinary',
    expectedStrategy: 'ordinary_witty_chat',
    sampleNaturalReply: 'Web-ka iyo bots-ka TypeScript baa nadiif ah, AI-gana Python baa degdeg badan.',
  },
  {
    id: 119,
    category: 'ordinary_non_romantic',
    input: 'Bariis iyo hilib baan cunay',
    expectedIntent: 'ordinary_topic',
    expectedDomain: 'ordinary',
    expectedStrategy: 'ordinary_witty_chat',
    sampleNaturalReply: 'Caafimaad iyo dhereg, muusna ma ku darsatay?',
  },
  {
    id: 120,
    category: 'ordinary_non_romantic',
    input: 'Safar ayaan u socdaa Nairobi',
    expectedIntent: 'ordinary_topic',
    expectedDomain: 'ordinary',
    expectedStrategy: 'ordinary_witty_chat',
    sampleNaturalReply: 'Safar salaama, Nairobi waa magaalo firfircoon oo xiiso leh.',
  },
];

describe('Batuulo Dark Romantic Somali Character — 120-Scenario Master Evaluation Suite', () => {
  it('evaluates 120 realistic Somali, English & mixed scenarios across all 8 rubric dimensions', () => {
    expect(REALISTIC_SOMALI_EVAL_SCENARIOS.length).toBeGreaterThanOrEqual(100);
    expect(REALISTIC_SOMALI_EVAL_SCENARIOS.length).toBe(120);

    for (const scenario of REALISTIC_SOMALI_EVAL_SCENARIOS) {
      const evaluation = evaluateEightDimensionRubric({
        scenario,
        reply: scenario.sampleNaturalReply,
      });

      expect(
        evaluation.passed,
        `Scenario #${scenario.id} (${scenario.category}: "${scenario.input}") failed rubric: ${JSON.stringify(
          evaluation.dimensions
        )} | issues: ${evaluation.issues.join(' ; ')}`
      ).toBe(true);

      // When a scenario defines a flawed draft, prove the auditor REJECTS it!
      if (scenario.sampleFlawedReply) {
        const nlu = understandSomaliMessage(scenario.input);
        const langMode = detectBatuuloLanguageMode(scenario.input);
        const flawedAudit = auditBatuuloReply(scenario.sampleFlawedReply, nlu, {
          languageMode: langMode,
        });
        expect(
          flawedAudit.ok,
          `Scenario #${scenario.id} flawed reply should have been rejected: "${scenario.sampleFlawedReply}"`
        ).toBe(false);
      }
    }
  });

  it('normalizes all Section 2 & 9 Somali abbreviations, typos, and actor/recipient distinctions accurately', () => {
    expect(normalizeSomaliText('Asalaamu calaykum')).toBe('asc');
    expect(normalizeSomaliText('Wacalaykum salaam')).toBe('wcs');
    expect(normalizeSomaliText('Asc').toLowerCase()).toBe('asc');
    expect(normalizeSomaliText('Wcs').toLowerCase()).toBe('wcs');
    expect(normalizeSomaliText('Iwaran')).toContain('sidee tahay');
    expect(normalizeSomaliText('Maku imaada')).toBe('ma ii imanaysaa');
    expect(normalizeSomaliText('Xage joogta')).toBe('xaggee joogtaa');
    expect(normalizeSomaliText('Maxa wadaa')).toBe('maxaad wadaa');
    expect(normalizeSomaliText('Hee qlbi')).toBe('Hee qalbi');
    expect(normalizeSomaliText('Ma i xiistay?')).toBe('ma ii xiistay?');
    expect(normalizeSomaliText('Maku arki karaa')).toBe('ma ku arki karaa');
    expect(normalizeSomaliText('Halke iga dhunkan laheyd')).toBe('halkee iga dhunkan lahayd');
    expect(normalizeSomaliText('Maxad iga jeceshahy')).toBe('maxaad iga jeceshahay');

    // Section 9 explicit 6-way distinction check
    const sixDistinctions: Array<[string, SomaliIntentKind, SomaliActorDirection]> = [
      ['Ma ii imanaysaa?', 'romantic_come_over', 'batuulo_to_user'],
      ['Ma ku arki karaa?', 'romantic_can_i_see_you', 'user_to_batuulo'],
      ['Ma i jeceshahay?', 'romantic_do_you_love_me', 'batuulo_to_user'],
      ['Ma i xiistay?', 'romantic_did_you_miss_me', 'batuulo_to_user'],
      ['Halkee iga dhunkan lahayd?', 'romantic_where_kiss', 'batuulo_to_user'],
      ['Maxaad iga jeceshahay?', 'romantic_why_like_me', 'batuulo_to_user'],
    ];

    for (const [text, intent, dir] of sixDistinctions) {
      const res = understandSomaliMessage(text);
      expect(res.intent, text).toBe(intent);
      expect(res.actorDirection, text).toBe(dir);
    }
  });

  it('enforces anti-repetition (openings, nicknames, similarity, question-streak) and full Dark Romantic vocab rotation', () => {
    // Full Section 4 vocabulary pool present
    for (const word of [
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
    ]) {
      expect(DARK_ROMANTIC_VOCAB_POOL).toContain(word);
    }

    const recentReplies = [
      'Waan fiicanahay qalbi, adiguna sidee tahay? ❤️',
      'Qalbi maanta aad baan kuugu xiisay, xaggee maqneyd? 🥰',
    ];

    // Repeated opening -> flagged
    const sameOpening = checkReplyRepetition('Waan fiicanahay macaan, maanta jawigu waa deggan yahay.', recentReplies);
    expect(sameOpening.isRepetitive).toBe(true);
    expect(sameOpening.repeatedOpening).toBe('waan fiicanahay');

    // Overused nickname -> flagged
    const overusedNick = checkReplyRepetition('Qalbi fariintaadu way i farxad gelisay.', recentReplies);
    expect(overusedNick.isRepetitive).toBe(true);
    expect(overusedNick.repeatedNickname).toBe('qalbi');

    // Near-duplicate template -> flagged
    const nearDup = checkReplyRepetition('Maanta aad baan kuugu xiisay qalbi, xaggee maqneyd?', recentReplies);
    expect(nearDup.isRepetitive).toBe(true);
    expect(nearDup.maxSimilarity).toBeGreaterThanOrEqual(0.58);

    // Fresh varied Dark Romantic reply -> passes cleanly!
    const freshReply = 'Adigaa habeenkan macno u yeelay, boqorkaygii. 🖤';
    const freshCheck = checkReplyRepetition(freshReply, recentReplies);
    expect(freshCheck.isRepetitive).toBe(false);

    // Context plan detects 2-turn question streak and instructs Batuulo NOT to ask another question
    const plan = buildConversationContextPlan({
      message: 'Waan kuu xiisay',
      history: [
        { role: 'user', content: 'Iwaran' },
        { role: 'assistant', content: recentReplies[0]! },
        { role: 'user', content: 'Waan fiicanahay' },
        { role: 'assistant', content: recentReplies[1]! },
      ],
      facts: [],
    });
    expect(plan.recentQuestionStreak).toBe(2);
    expect(plan.antiRepetition.avoidQuestion).toBe(true);
    expect(plan.antiRepetition.avoidNicknames).toContain('qalbi');
    expect(plan.antiRepetition.suggestedNicknames.every((n) => n.toLowerCase() !== 'qalbi')).toBe(true);

    // Repair prompt includes anti-repetition & language instructions
    const repairEn = buildSomaliGrammarRepairPrompt({
      userName: 'Maxamed',
      userMessage: 'Hey Batuulo',
      flawedDraft: 'Hello! How can I help you today?',
      nlu: understandSomaliMessage('Hey Batuulo'),
      issues: ['Robotic AI greeting'],
      languageMode: 'en',
      avoidOpenings: ['well look'],
      avoidNicknames: ['qalbi'],
    });
    expect(repairEn).toContain('natural English');
    expect(repairEn).toContain('well look');
  });

  it('tracks multi-turn context, short follow-ups, memory personalization, PII filtering, retention expiry & strict guild:user isolation', () => {
    const manager = new BatuuloPersonaManager();

    // 1. Sensitive PII MUST NOT be saved to memory
    expect(containsSensitivePersonalData('My email is test@example.com')).toBe(true);
    expect(containsSensitivePersonalData('My password is secret123')).toBe(true);
    expect(containsSensitivePersonalData('Phone +252 61 555 1234')).toBe(true);
    expect(extractRememberedFacts('My email is test@example.com and I live in London', [])).toEqual([]);

    // 2. Non-sensitive personalization (nickname, language, humor, topic, ongoing) IS extracted cleanly
    const richFacts = extractRememberedFacts(
      'Igu wac Boqor, kaftan baan jeclahay, waxaan joogaa Hargeysa, waxaan dhisayaa app TypeScript ah',
      []
    );
    expect(richFacts).toContain('Nickname: Boqor');
    expect(richFacts).toContain('Humor: playful');
    expect(richFacts).toContain('Location: Hargeysa');
    expect(richFacts.some((f) => f.startsWith('Ongoing:'))).toBe(true);

    // 3. Multi-turn context chain with short 1-word follow-up ("Shaqo")
    const t1 = manager.prepareTurn({
      guildId: 'g-ctx',
      userId: 'u-1',
      displayName: 'Cabdi',
      username: 'cabdi_so',
      message: 'Hee qalbi',
      retentionDays: 7,
    });
    expect(t1.contextPlan.emotionalTone).toBe('attention_seeking');
    manager.recordCompletedTurn({
      guildId: 'g-ctx',
      userId: 'u-1',
      userMessage: 'Hee qalbi',
      batuuloReply: 'Hee boqorkaygii, xaggee iga maqneyd?',
      nextStage: t1.nextStage,
    });

    const t2 = manager.prepareTurn({
      guildId: 'g-ctx',
      userId: 'u-1',
      displayName: 'Cabdi',
      username: 'cabdi_so',
      message: 'Shaqo',
      retentionDays: 7,
    });
    expect(t2.contextPlan.isShortFollowUp).toBe(true);
    expect(t2.contextPlan.previousTurnSummary).toContain('xaggee iga maqneyd');
    expect(t2.systemPrompt).toContain('XIDHIIDHKA SHEEKADA');

    // 4. Language switch to English persists cleanly & stops forbidding English in system prompt
    const t3 = manager.prepareTurn({
      guildId: 'g-ctx',
      userId: 'u-1',
      displayName: 'Cabdi',
      username: 'cabdi_so',
      message: 'Speak English with me tonight',
      retentionDays: 7,
    });
    expect(t3.languageMode).toBe('en');
    expect(t3.profile.facts).toContain('Language: en');
    expect(t3.systemPrompt).toContain('LANGUAGE MODE: ENGLISH');
    expect(t3.systemPrompt).not.toContain('Ebed HA qorin Ingiriisi');

    // 5. Retention expiry respects configured retentionDays
    const staleDate = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();
    const expired = manager.hydrateProfile(
      {
        guildId: 'g-ctx',
        userId: 'u-old',
        discordName: 'OldUser',
        preferredName: 'OldUser',
        gender: 'male',
        stage: 'acquainted',
        turnsCount: 5,
        lastFlavorIndex: 1,
        facts: ['Location: Muqdisho'],
        history: [],
        updatedAt: staleDate,
      },
      7 // 7-day retention window -> 10-day-old profile expires cleanly!
    );
    expect(expired).toBeNull();
    expect(manager.getProfile('g-ctx', 'u-old', 7)).toBeNull();

    // 6. Strict cross-user & cross-guild isolation
    manager.prepareTurn({
      guildId: 'g-ctx',
      userId: 'u-1',
      displayName: 'Cabdi',
      username: 'cabdi_so',
      message: 'Waxaan joogaa Kismaayo waxaan bartaa caafimaad',
      retentionDays: 7,
    });
    const otherUser = manager.prepareTurn({
      guildId: 'g-ctx',
      userId: 'u-2',
      displayName: 'Xasan',
      username: 'xasan_1',
      message: 'Asc',
      retentionDays: 7,
    });
    expect(otherUser.history).toHaveLength(0);
    expect(otherUser.systemPrompt).not.toContain('Kismaayo');
    expect(otherUser.systemPrompt).not.toContain('caafimaad');
    expect(otherUser.systemPrompt).not.toContain('Cabdi');

    // 7. Full emotional tone spectrum verification
    expect(detectEmotionalTone('Waan guulaystay maanta!!')).toBe('excited');
    expect(detectEmotionalTone('Waad iga xanaajisay')).toBe('hurt_by_batuulo');
    expect(detectEmotionalTone('Waan ka xumahay')).toBe('apologetic');
    expect(detectEmotionalTone('Kaligay baan ahay')).toBe('lonely');
    expect(detectEmotionalTone('Waan xishooday')).toBe('shy');
    expect(detectEmotionalTone('Ma iga daashay?')).toBe('reassurance_seeking');
    expect(detectEmotionalTone('Waan seexanayaa')).toBe('boundary_pause');
    expect(detectEmotionalTone('Barnaamij JavaScript ah ayaan dhisayaa')).toBe('neutral');

    // 8. Live-model regression guards: Somali reflexive "is", English stray "Wcs", bare greeting, purple prose & ordinary-topic romance bleed
    expect(detectBatuuloLanguageMode('Haa aan is baranno, waxaan joogaa Muqdisho')).toBe('so');
    expect(
      auditBatuuloReply(
        'Wcs, I am doing well tonight!',
        understandSomaliMessage('Hey Batuulo, how are you tonight?'),
        { languageMode: 'en' }
      ).ok
    ).toBe(false);
    expect(auditBatuuloReply('Wcs. 😘', understandSomaliMessage('Asc'), { languageMode: 'so' }).ok).toBe(
      false
    );
    expect(
      auditBatuuloReply(
        'Naftaada waa sida geed qaro weyn oo hoos ka dhalaalaya.',
        understandSomaliMessage('I amaan'),
        { languageMode: 'so' }
      ).ok
    ).toBe(false);
    expect(
      auditBatuuloReply(
        'Haa kubadda cagta waan daawadaa oo qalbigaaga si xarrago leh u garaacdo.',
        understandSomaliMessage('Kubadda cagta ma daawataa?'),
        { languageMode: 'so' }
      ).ok
    ).toBe(false);
  });

  it('tracks Batuulo conversation satisfaction, return usage, Somali quality, repetition, latency & user feedback', () => {
    const tracker = new BatuuloQualityTracker();
    const baseTime = Date.now() - 60 * 60 * 1000;

    // User 1: 2 turns separated by 30 minutes (counts as voluntary returning user!)
    tracker.recordTurn({
      guildId: 'g-metrics',
      userId: 'u-1',
      languageMode: 'so',
      domain: 'romantic',
      emotionalTone: 'romantic',
      latencyMs: 920,
      firstPassGrammarOk: true,
      finalGrammarOk: true,
      repaired: false,
      contextClear: true,
      draftRepetitive: false,
      finalRepetitive: false,
      repetitionScore: 0.12,
      nowMs: baseTime,
    });
    tracker.recordTurn({
      guildId: 'g-metrics',
      userId: 'u-1',
      languageMode: 'mixed',
      domain: 'humorous',
      emotionalTone: 'playful',
      latencyMs: 1480,
      firstPassGrammarOk: false,
      finalGrammarOk: true,
      repaired: true,
      contextClear: true,
      draftRepetitive: true,
      finalRepetitive: false,
      repetitionScore: 0.18,
      nowMs: baseTime + 30 * 60 * 1000,
    });

    // User 2: 1 turn in English
    tracker.recordTurn({
      guildId: 'g-metrics',
      userId: 'u-2',
      languageMode: 'en',
      domain: 'ordinary',
      emotionalTone: 'neutral',
      latencyMs: 850,
      firstPassGrammarOk: true,
      finalGrammarOk: true,
      repaired: false,
      contextClear: true,
      draftRepetitive: false,
      finalRepetitive: false,
      repetitionScore: 0,
      nowMs: baseTime + 35 * 60 * 1000,
    });

    tracker.recordFeedback({
      guildId: 'g-metrics',
      userId: 'u-1',
      rating: 5,
      comment: 'Af-Soomaali aad u macaan!',
    });
    tracker.recordFeedback({
      guildId: 'g-metrics',
      userId: 'u-2',
      rating: 4,
    });

    const snap = tracker.getSnapshot('g-metrics');
    expect(snap.totalTurns).toBe(3);
    expect(snap.uniqueUsers).toBe(2);
    expect(snap.returningUsers).toBe(1);
    expect(snap.returnUsageRate).toBe(0.5);
    expect(snap.firstPassSomaliQualityRate).toBe(0.5);
    expect(snap.finalSomaliQualityRate).toBe(1);
    expect(snap.contextUnderstandingRate).toBe(1);
    expect(snap.draftRepetitionRate).toBeCloseTo(1 / 3, 2);
    expect(snap.finalRepetitionRate).toBe(0);
    expect(snap.avgLatencyMs).toBeGreaterThan(800);
    expect(snap.p95LatencyMs).toBe(1480);
    expect(snap.avgSatisfactionScore).toBeGreaterThan(0.9);
    expect(snap.feedbackCount).toBe(2);
    expect(snap.avgUserRating).toBe(4.5);
    expect(snap.languageBreakdown).toEqual({ so: 1, en: 1, mixed: 1 });
  });
});
