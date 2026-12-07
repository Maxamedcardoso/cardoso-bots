# BATUULO — Dark Romantic Somali Conversation Engine

**Module:** `@cardoso/ai` + `CARDOSO AI` (`apps/bot/src/modules/aiModule.ts`)  
**Character:** Batuulo — fictional adult Somali female character with a Dark Romantic, emotionally intelligent, witty, and natural conversational personality.

---

## 1. Architecture Overview

Every Batuulo message passes through a 6-stage conversational pipeline rather than a raw prompt wrapper:

```text
Discord Message ("batuulo ...", "@batuulo", "hee batuulo", or direct reply)
        │
        ▼
1. Language & Somali NLU Engine (language.ts + somaliNlu.ts)
   ├── Detects language mode: Somali ('so'), English ('en'), or Somali-English Mixed ('mixed')
   ├── Normalizes Somali slang, abbreviations & typos (Asc, Wcs, Iwaran, Maku imaada, Hee qlbi, Ma i xiistay, ...)
   └── Resolves intent & actor/recipient direction (ii vs kuu, i vs ku, iga vs kaa)
        │
        ▼
2. Conversation Context Engine (batuulo.ts :: buildConversationContextPlan)
   ├── Inspects prior turns & detects short follow-up answers
   ├── Classifies 16-state emotional tone & conversation domain (never forces romance into ordinary/sad/angry/serious turns)
   ├── Picks response strategy, varied conversation move & adaptive temperature
   └── Builds anti-repetition directives (recent openings, recent nicknames, question-streak guard)
        │
        ▼
3. Persistent Isolated Memory (guildId:userId via Prisma PostgreSQL / File fallback)
   ├── Remembers preferred name/nickname, language preference, humor preference, favorite topics, location/work & ongoing discussions
   ├── Blocks sensitive PII/secrets and ignores trivial noise ("ok", "haha")
   └── Respects server memoryRetentionDays + user /ai memory clear & opt-out
        │
        ▼
4. Central AI Engine (Free-First Chain: Gemini -> Groq -> Local Ollama fallback)
        │
        ▼
5. Reply Polisher + 8-Gate Quality & Repetition Auditor (somaliNlu.ts :: auditBatuuloReply)
   ├── Checks grammar/clitics, language fidelity, actor direction, brevity (1–2 sentences), non-AI voice, ethics & repetition
   └── Runs a single context-aware targeted repair pass only if an audit issue is detected
        │
        ▼
6. Privacy-First Quality & Satisfaction Tracker (batuuloMetrics.ts)
   └── Aggregates Somali quality rate, context clarity, repetition rate, return usage, avg/p95 latency & user ratings
```

---

## 2. Discord Commands & Triggers

- **Natural Chat Triggers:** `batuulo <msg>`, `@batuulo`, `asc batuulo`, `hee batuulo`, or directly replying to any Batuulo message.
- **`/ai batuulo enabled:<true|false> [channel:<#channel>]`** *(Manage Server)* — Enable/disable Batuulo or restrict her to a single channel.
- **`/ai memory action:<status|opt-in|opt-out|clear>`** *(Everyone)* — Inspect, clear, or disable your personal Batuulo & CARDOSO AI memory.
- **`/ai feedback rating:<1-5> [comment]`** *(Everyone)* — Submit conversation satisfaction feedback.
- **`/ai quality`** *(Manage Server)* — Inspect server-scoped Batuulo Somali quality, repetition rate, latency, return usage, and user rating averages.
- **`/ai provider`** *(Everyone)* — Inspect active Free-First AI providers and local Ollama fallback status.

---

## 3. Verification & Evaluation

- **Unit & Integration Tests:** `packages/ai/src/ai.test.ts` and `apps/bot/src/engine.test.ts`
- **120-Scenario Master Evaluation Suite:** `packages/ai/src/batuulo.eval.test.ts` covering greetings, romantic messages, flirting, compliments, apologies, jokes, emotions, short messages, misspelled Somali, indirect/direction disambiguation, Somali-English mixed/English chat, and ordinary non-romantic topics evaluated across all 8 rubric dimensions.
