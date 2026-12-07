import {
  auditBatuuloReply,
  BatuuloPersonaManager,
  BatuuloQualityTracker,
  buildSomaliGrammarRepairPrompt,
  checkReplyRepetition,
  detectBatuuloLanguageMode,
  normalizePersonality,
  polishBatuuloReply,
  type BatuuloLanguageMode,
} from '@cardoso/ai';
import { getBotBySlug } from '@cardoso/shared';
import { ChannelType, SlashCommandBuilder } from 'discord.js';
import type { BotModulePlugin } from '../registry/types.js';

const CARDOSO_PREFIX_REGEX = /^cardoso(?:[\s,.:!?-]+|$)/i;
const BATUULO_PREFIX_REGEX = /^@?b(?:aa|a)tuu?lo(?:[\s,.:!?-]+|$)/i;
const BATUULO_AT_MENTION_REGEX = /(?:^|\s)@b(?:aa|a)tuu?lo(?=$|[\s,.:!?-])/i;
const BATUULO_GREETING_REGEX =
  /^(?:asc|wcs|wsc|assalamu\s*calaykum|salam|salaan|nabad|hee|hey|hi|hello|yo|haye|macaanto|qalbi|qlbi|abaayo)\s+@?b(?:aa|a)tuu?lo(?=$|[\s,.:!?-])/i;
const BATUULO_TRAILING_REGEX = /(?:^|\s)@?b(?:aa|a)tuu?lo[\s!?.،,]*$/i;
const BATUULO_ANY_WORD_REGEX = /\b@?b(?:aa|a)tuu?lo\b/i;

const MAX_TRACKED_BATUULO_REPLIES = 600;
const MAX_PROCESSED_MESSAGE_IDS = 1000;

export interface NaturalChatIntent {
  mode: 'cardoso' | 'batuulo';
  prompt: string;
}

function stripBatuuloName(raw: string): string {
  return raw
    .replace(BATUULO_PREFIX_REGEX, '')
    .replace(/(?:^|\s)@b(?:aa|a)tuu?lo(?=$|[\s,.:!?-])/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractNaturalChatIntent(
  event: {
    content: string;
    botMentioned?: boolean;
    repliedToBot?: boolean;
    repliedToMessageId?: string | null;
    cleanContentWithoutBotMention?: string;
  },
  batuuloMessageIds?: ReadonlySet<string>
): NaturalChatIntent | null {
  const raw = (event.cleanContentWithoutBotMention ?? event.content).trim();
  if (!raw && !event.botMentioned) return null;

  const explicitCardoso = CARDOSO_PREFIX_REGEX.test(raw);

  // 1. Direct reply to a message Batuulo sent (unless user explicitly switched back with `cardoso ...`)
  if (
    !explicitCardoso &&
    event.repliedToMessageId &&
    batuuloMessageIds?.has(event.repliedToMessageId)
  ) {
    const cleaned = stripBatuuloName(raw) || raw;
    return cleaned ? { mode: 'batuulo', prompt: cleaned } : null;
  }

  // 2. Explicit `batuulo ...`, `@batuulo`, `asc batuulo`, `... batuulo?`, or `@CARDOSO batuulo ...`
  const triggeredBatuulo =
    BATUULO_PREFIX_REGEX.test(raw) ||
    BATUULO_AT_MENTION_REGEX.test(raw) ||
    BATUULO_GREETING_REGEX.test(raw) ||
    BATUULO_TRAILING_REGEX.test(raw) ||
    (Boolean(event.botMentioned) && BATUULO_ANY_WORD_REGEX.test(raw));

  if (triggeredBatuulo) {
    const stripped = stripBatuuloName(raw);
    return {
      mode: 'batuulo',
      prompt: stripped || 'Asc',
    };
  }

  // 3. Regular CARDOSO AI triggers (`@CARDOSO`, reply to Cardoso, or `cardoso ...`)
  if (event.botMentioned) {
    const stripped = raw.replace(CARDOSO_PREFIX_REGEX, '').trim();
    return { mode: 'cardoso', prompt: stripped || 'Asc' };
  }

  if (event.repliedToBot) {
    return raw ? { mode: 'cardoso', prompt: raw } : null;
  }

  if (explicitCardoso) {
    const stripped = raw.replace(CARDOSO_PREFIX_REGEX, '').trim();
    return { mode: 'cardoso', prompt: stripped || 'Asc' };
  }

  return null;
}

export function extractNaturalChatPrompt(event: {
  content: string;
  botMentioned?: boolean;
  repliedToBot?: boolean;
  cleanContentWithoutBotMention?: string;
}): string | null {
  return extractNaturalChatIntent(event)?.prompt ?? null;
}

export function createAiModulePlugin(): BotModulePlugin {
  const definition = getBotBySlug('cardoso-ai')!;
  const batuulo = new BatuuloPersonaManager();
  const qualityTracker = new BatuuloQualityTracker();
  const batuuloReplyIds = new Set<string>();
  const processedMessageIds = new Set<string>();
  const inFlightUsers = new Set<string>();

  const trackBatuuloReplyId = (messageId: string | void): void => {
    if (!messageId) return;
    batuuloReplyIds.add(messageId);
    if (batuuloReplyIds.size > MAX_TRACKED_BATUULO_REPLIES) {
      const oldest = batuuloReplyIds.values().next().value;
      if (oldest) batuuloReplyIds.delete(oldest);
    }
  };

  const markMessageProcessed = (messageId: string | undefined): boolean => {
    if (!messageId) return true;
    if (processedMessageIds.has(messageId)) return false;
    processedMessageIds.add(messageId);
    if (processedMessageIds.size > MAX_PROCESSED_MESSAGE_IDS) {
      const oldest = processedMessageIds.values().next().value;
      if (oldest) processedMessageIds.delete(oldest);
    }
    return true;
  };

  const command = new SlashCommandBuilder()
    .setName('ai')
    .setDescription(
      'CARDOSO AI & Batuulo settings (chat via `cardoso <msg>`, `batuulo <msg>`, or @CARDOSO)'
    )
    .addSubcommand((sub) =>
      sub
        .setName('personality')
        .setDescription('Set server AI personality (Manage Server required)')
        .addStringOption((opt) =>
          opt
            .setName('preset')
            .setDescription('Personality style')
            .setRequired(true)
            .addChoices(
              { name: 'Helpful Global', value: 'helpful-global' },
              { name: 'Formal', value: 'formal' },
              { name: 'Community Host', value: 'community' },
              { name: 'Developer Mentor', value: 'coder' }
            )
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('batuulo')
        .setDescription('Configure Batuulo Somali romantic companion for this server (Admin)')
        .addBooleanOption((opt) =>
          opt
            .setName('enabled')
            .setDescription('Enable or disable Batuulo chat in this server')
            .setRequired(true)
        )
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('Optional channel to restrict Batuulo to (omit for all channels)')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('memory')
        .setDescription('Manage your personal conversation memory (Cardoso AI & Batuulo)')
        .addStringOption((opt) =>
          opt
            .setName('action')
            .setDescription('Memory control action')
            .setRequired(true)
            .addChoices(
              { name: 'Status', value: 'status' },
              { name: 'Opt In (Enable)', value: 'opt-in' },
              { name: 'Opt Out (Disable & Erase)', value: 'opt-out' },
              { name: 'Clear History', value: 'clear' }
            )
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('provider')
        .setDescription('Inspect configured Free-First AI providers & Ollama fallback')
    )
    .addSubcommand((sub) =>
      sub
        .setName('feedback')
        .setDescription('Rate your Batuulo conversation experience (1–5 stars)')
        .addIntegerOption((opt) =>
          opt
            .setName('rating')
            .setDescription('Rating from 1 (poor) to 5 (amazing)')
            .setMinValue(1)
            .setMaxValue(5)
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName('comment')
            .setDescription('Optional short feedback to improve Batuulo')
            .setMaxLength(200)
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('quality')
        .setDescription('View Batuulo Somali quality, repetition, latency & satisfaction metrics (Admin)')
    )
    .toJSON();

  return {
    id: definition.id,
    definition,
    commandNames: ['ai'],
    commandsJson: [command],
    async handleCommand(interaction, ctx) {
      const sub = interaction.getSubcommand();
      const guildId = interaction.guildId!;
      const modState = await ctx.store.getGuildModule(guildId, definition.id);
      const retentionDays = Number(modState?.config.memoryRetentionDays ?? 7);

      if (sub === 'provider') {
        const status = await ctx.aiEngine.getStatus();
        const lines = status.providers.map(
          (p) =>
            `${p.configured && p.reachable ? '🟢' : p.configured ? '🟡' : '⚪'} **${p.name}** (\`${p.model}\`) — ${p.note}`
        );
        await interaction.reply({
          content: [`**CARDOSO Central AI Engine — Free-First Providers**`, ...lines].join('\n'),
          ephemeral: true,
        });
        return;
      }

      if (sub === 'feedback') {
        const rawRating = interaction.getIntegerOption('rating') ?? 5;
        const comment = interaction.getStringOption('comment') ?? undefined;
        const saved = qualityTracker.recordFeedback({
          guildId,
          userId: interaction.userId,
          rating: rawRating,
          comment,
        });
        await interaction.reply({
          content: `Mahadsanid! Qiimeyntaada Batuulo (**${saved.rating}/5** ⭐) waa la diiwaangeliyey si tayada sheekada loo sii wanaajiyo.`,
          ephemeral: true,
        });
        return;
      }

      if (sub === 'quality') {
        if (!interaction.hasManageGuildPermission) {
          await interaction.reply({
            content:
              'Permission denied: Manage Server permission is required to view Batuulo quality metrics.',
            ephemeral: true,
          });
          return;
        }
        const snap = qualityTracker.getSnapshot(guildId);
        const pct = (r: number) => `${Math.round(r * 100)}%`;
        await interaction.reply({
          content: [
            '**Batuulo Conversation Quality & Satisfaction Metrics**',
            `• Turns: **${snap.totalTurns}** · Unique users: **${snap.uniqueUsers}** · Return usage: **${pct(snap.returnUsageRate)}**`,
            `• Somali quality pass rate: **${pct(snap.finalSomaliQualityRate)}** (first-pass: ${pct(snap.firstPassSomaliQualityRate)} · repaired: ${pct(snap.repairRate)})`,
            `• Context understanding: **${pct(snap.contextUnderstandingRate)}** · Repetition rate: **${pct(snap.finalRepetitionRate)}** (draft: ${pct(snap.draftRepetitionRate)})`,
            `• Response time: **${snap.avgLatencyMs}ms** avg (p95: ${snap.p95LatencyMs}ms)`,
            `• Satisfaction index: **${pct(snap.avgSatisfactionScore)}** · User rating: **${snap.avgUserRating !== null ? `${snap.avgUserRating}/5 (${snap.feedbackCount})` : 'No ratings yet'}**`,
            `• Languages: SO **${snap.languageBreakdown.so}** · EN **${snap.languageBreakdown.en}** · Mixed **${snap.languageBreakdown.mixed}**`,
          ].join('\n'),
          ephemeral: true,
        });
        return;
      }

      if (sub === 'personality') {
        if (!interaction.hasManageGuildPermission) {
          await interaction.reply({
            content:
              'Permission denied: Manage Server permission is required to change AI personality.',
            ephemeral: true,
          });
          return;
        }
        const preset = normalizePersonality(interaction.getStringOption('preset'));
        await ctx.store.upsertGuildModule({
          guildId,
          guildName: interaction.guildName ?? undefined,
          botId: definition.id,
          enabled: true,
          config: { personality: preset },
          updatedByUserId: `discord:${interaction.userId}`,
        });
        await interaction.reply({
          content: `CARDOSO AI personality for this server is now set to **${preset}**.`,
          ephemeral: true,
        });
        return;
      }

      if (sub === 'batuulo') {
        if (!interaction.hasManageGuildPermission) {
          await interaction.reply({
            content:
              'Permission denied: Manage Server permission is required to configure Batuulo.',
            ephemeral: true,
          });
          return;
        }
        const batuuloEnabled = interaction.getBooleanOption('enabled') !== false;
        const channelId = interaction.getChannelIdOption('channel') ?? '';
        await ctx.store.upsertGuildModule({
          guildId,
          guildName: interaction.guildName ?? undefined,
          botId: definition.id,
          enabled: true,
          config: {
            batuuloEnabled,
            batuuloChannelId: channelId,
          },
          updatedByUserId: `discord:${interaction.userId}`,
        });
        await interaction.reply({
          content: batuuloEnabled
            ? channelId
              ? `✅ **Batuulo** is now **ENABLED** for <#${channelId}> in this server.`
              : '✅ **Batuulo** is now **ENABLED** across all channels in this server (`batuulo <msg>` or `@batuulo`).'
            : '⏸️ **Batuulo** has been **DISABLED** in this server (regular CARDOSO AI stays active).',
          ephemeral: true,
        });
        return;
      }

      if (sub === 'memory') {
        const action = interaction.getStringOption('action') ?? 'status';
        if (action === 'opt-in') {
          ctx.aiEngine.memory.setOptIn(guildId, interaction.userId, true, retentionDays);
          batuulo.setMemoryOptOut(guildId, interaction.userId, false);
          await interaction.reply({
            content: `Opt-in conversation memory (Cardoso AI & Batuulo) is now **ENABLED** for you in this server (auto-expires after ${retentionDays} days). Use \`/ai memory action:clear\` or \`opt-out\` anytime.`,
            ephemeral: true,
          });
          return;
        }
        if (action === 'opt-out') {
          ctx.aiEngine.memory.setOptIn(guildId, interaction.userId, false);
          batuulo.setMemoryOptOut(guildId, interaction.userId, true);
          await ctx.store.deleteBatuuloProfile(guildId, interaction.userId).catch(() => undefined);
          await interaction.reply({
            content:
              'Conversation memory (including your Batuulo memories & history) is now **DISABLED** and erased. Batuulo will not save new memories unless you opt back in.',
            ephemeral: true,
          });
          return;
        }
        if (action === 'clear') {
          ctx.aiEngine.memory.clear(guildId, interaction.userId);
          batuulo.clearUser(guildId, interaction.userId);
          await ctx.store.deleteBatuuloProfile(guildId, interaction.userId).catch(() => undefined);
          await interaction.reply({
            content:
              'Your personal conversation history & memories (Cardoso AI & Batuulo) in this server have been cleared.',
            ephemeral: true,
          });
          return;
        }
        const status = ctx.aiEngine.memory.getStatus(guildId, interaction.userId);
        const optedOut = batuulo.isMemoryOptedOut(guildId, interaction.userId);
        let batuuloProfile = optedOut
          ? null
          : batuulo.getProfile(guildId, interaction.userId, retentionDays);
        if (!optedOut && !batuuloProfile) {
          const persisted = await ctx.store
            .getBatuuloProfile(guildId, interaction.userId)
            .catch(() => null);
          if (persisted) {
            batuuloProfile = batuulo.hydrateProfile(persisted, retentionDays);
          }
        }
        await interaction.reply({
          content: [
            `Cardoso AI Memory: **${status.optIn ? 'OPTED IN' : 'DISABLED (Default)'}** · Stored turns: **${status.storedTurns}**`,
            optedOut
              ? 'Batuulo Memory: **OPTED OUT** (nothing stored — use `/ai memory action:opt-in` to re-enable)'
              : batuuloProfile
                ? `Batuulo Memory: Name **${batuuloProfile.preferredName}** · Stored turns: **${batuuloProfile.turnsCount}** · Saved details: **${batuuloProfile.facts.length}**`
                : 'Batuulo Memory: No stored history yet (`batuulo <fariintaada>` or `@batuulo`).',
          ].join('\n'),
          ephemeral: true,
        });
        return;
      }

      await interaction.reply({
        content:
          'Si aad ula sheekaysato CARDOSO, qor **`cardoso <fariintaada>`** ama **`@CARDOSO BOTS`**. Si aad ula sheekaysato **Batuulo**, qor **`batuulo <fariintaada>`** ama **`@batuulo`**! Settings: `/ai personality`, `/ai batuulo`, `/ai memory`, `/ai provider`.',
        ephemeral: true,
      });
    },
    async handleMessage(event, ctx) {
      const intent = extractNaturalChatIntent(event, batuuloReplyIds);
      if (!intent) return;

      // Prevent duplicate replies from Discord event replays or simultaneous rapid messages
      if (!markMessageProcessed(event.messageId)) return;
      const flightKey = `${event.guildId}:${event.authorId}`;
      if (inFlightUsers.has(flightKey)) return;

      const modState = await ctx.store.getGuildModule(event.guildId, definition.id);
      const personality = normalizePersonality(modState?.config.personality);
      const allowOllamaFallback = modState?.config.fallbackToOllama !== false;
      const retentionDays = Math.max(1, Number(modState?.config.memoryRetentionDays ?? 7) || 7);

      if (intent.mode === 'batuulo') {
        // Respect per-server Batuulo enable/channel settings
        if (modState?.config.batuuloEnabled === false) return;
        const allowedChannelId =
          typeof modState?.config.batuuloChannelId === 'string'
            ? modState.config.batuuloChannelId.trim()
            : '';
        if (allowedChannelId && allowedChannelId !== event.channelId) return;
      }

      let batuuloErrorLang: BatuuloLanguageMode = 'so';
      inFlightUsers.add(flightKey);
      try {
        void event.sendTyping?.().catch(() => undefined);

        if (intent.mode === 'batuulo') {
          batuuloErrorLang = detectBatuuloLanguageMode(intent.prompt);
          const optedOut = batuulo.isMemoryOptedOut(event.guildId, event.authorId);

          if (!optedOut) {
            if (!batuulo.hasHydratedGuild(event.guildId)) {
              batuulo.markGuildHydrated(event.guildId);
              const guildProfiles = await ctx.store
                .listGuildBatuuloProfiles(event.guildId, 100)
                .catch(() => []);
              for (const p of guildProfiles) {
                if (!batuulo.getProfile(p.guildId, p.userId, retentionDays)) {
                  batuulo.hydrateProfile(p, retentionDays);
                }
              }
            }
            if (!batuulo.getProfile(event.guildId, event.authorId, retentionDays)) {
              const persisted = await ctx.store
                .getBatuuloProfile(event.guildId, event.authorId)
                .catch(() => null);
              if (persisted) {
                batuulo.hydrateProfile(persisted, retentionDays);
              }
            }
          }

          const turn = batuulo.prepareTurn({
            guildId: event.guildId,
            userId: event.authorId,
            displayName: event.authorDisplayName,
            username: event.authorUsername,
            message: intent.prompt,
            retentionDays,
          });
          batuuloErrorLang = turn.languageMode;

          const turnStartedAt = Date.now();
          const result = await ctx.aiEngine.chat({
            prompt: intent.prompt,
            userId: event.authorId,
            guildId: event.guildId,
            systemPromptOverride: turn.systemPrompt,
            customHistory: turn.history,
            skipDefaultMemory: true,
            temperature: turn.contextPlan.recommendedTemperature,
            maxTokens: 320,
            allowOllamaFallback,
          });

          const stripStrayWcs = !/\basc\b/i.test(turn.nlu.normalizedSomali);
          let polished = polishBatuuloReply(result.reply, { stripStrayWcs });
          const auditOpts = {
            languageMode: turn.languageMode,
            recentAssistantReplies: turn.recentAssistantReplies,
            expectNoQuestion: turn.contextPlan.antiRepetition.avoidQuestion,
          };
          const firstAudit = auditBatuuloReply(polished, turn.nlu, auditOpts);
          const draftRep = checkReplyRepetition(polished, turn.recentAssistantReplies);

          let finalAudit = firstAudit;
          let repaired = false;

          if (!firstAudit.ok) {
            try {
              const repairPrompt = buildSomaliGrammarRepairPrompt({
                userName: turn.profile.preferredName,
                userMessage: intent.prompt,
                flawedDraft: polished,
                nlu: turn.nlu,
                issues: firstAudit.issues,
                languageMode: turn.languageMode,
                avoidOpenings: turn.contextPlan.antiRepetition.avoidOpenings,
                avoidNicknames: turn.contextPlan.antiRepetition.avoidNicknames,
              });
              const repairedRes = await ctx.aiEngine.chat({
                prompt: intent.prompt,
                userId: `${event.authorId}:repair`,
                guildId: event.guildId,
                systemPromptOverride: repairPrompt,
                customHistory: turn.history.slice(-4),
                skipDefaultMemory: true,
                temperature: 0.28,
                maxTokens: 280,
                allowOllamaFallback,
              });
              const repairedPolished = polishBatuuloReply(repairedRes.reply, { stripStrayWcs });
              const reAudit = auditBatuuloReply(repairedPolished, turn.nlu, auditOpts);
              if (
                repairedPolished.length >= 3 &&
                (reAudit.ok || reAudit.issues.length < firstAudit.issues.length)
              ) {
                polished = repairedPolished;
                finalAudit = reAudit;
                repaired = true;
              }
            } catch {
              // Preserve the polished first reply if a secondary repair attempt hits rate limits
            }
          }

          const finalRep = checkReplyRepetition(polished, turn.recentAssistantReplies);
          const body =
            polished.length > 1950 ? `${polished.slice(0, 1947)}...` : polished;

          // Natural brief human typing pace in live Discord (never delays headless unit tests)
          if (event.sendTyping) {
            const targetPaceMs = Math.min(1250, 650 + body.length * 6);
            const remainingMs = targetPaceMs - (Date.now() - turnStartedAt);
            if (remainingMs > 80) {
              await new Promise((resolve) => setTimeout(resolve, remainingMs));
            }
          }

          if (!turn.memoryOptedOut) {
            batuulo.recordCompletedTurn({
              guildId: event.guildId,
              userId: event.authorId,
              userMessage: intent.prompt,
              batuuloReply: body,
              nextStage: turn.nextStage,
            });

            const exported = batuulo.exportProfile(event.guildId, event.authorId);
            if (exported) {
              await ctx.store.upsertBatuuloProfile(exported).catch(() => undefined);
            }
          }

          qualityTracker.recordTurn({
            guildId: event.guildId,
            userId: event.authorId,
            languageMode: turn.languageMode,
            domain: turn.contextPlan.conversationDomain,
            emotionalTone: turn.contextPlan.emotionalTone,
            latencyMs: Date.now() - turnStartedAt,
            firstPassGrammarOk: (firstAudit.grammarIssues?.length ?? 0) === 0,
            finalGrammarOk: (finalAudit.grammarIssues?.length ?? 0) === 0,
            repaired,
            contextClear: !turn.nlu.isUnclear && turn.nlu.intent !== 'confused',
            draftRepetitive: draftRep.isRepetitive,
            finalRepetitive: finalRep.isRepetitive,
            repetitionScore: finalRep.maxSimilarity,
          });

          if (event.replyToMessage) {
            const sentId = await event.replyToMessage(body);
            trackBatuuloReplyId(sentId);
          } else if (event.sendChannelNotice) {
            const sentId = await event.sendChannelNotice(body);
            trackBatuuloReplyId(sentId);
          }

          await ctx.featureStore
            .recordCommandUsage({
              guildId: event.guildId,
              botId: definition.id,
              commandName: 'batuulo-chat',
              latencyMs: result.latencyMs,
            })
            .catch(() => undefined);
          return;
        }

        const result = await ctx.aiEngine.chat({
          prompt: intent.prompt,
          userId: event.authorId,
          guildId: event.guildId,
          personality,
          allowOllamaFallback,
          memoryRetentionDays: retentionDays,
        });
        const body =
          result.reply.length > 1950 ? `${result.reply.slice(0, 1947)}...` : result.reply;
        if (event.replyToMessage) {
          await event.replyToMessage(body);
        } else if (event.sendChannelNotice) {
          await event.sendChannelNotice(body);
        }
        await ctx.featureStore
          .recordCommandUsage({
            guildId: event.guildId,
            botId: definition.id,
            commandName: 'natural-chat',
            latencyMs: result.latencyMs,
          })
          .catch(() => undefined);
      } catch (error) {
        const rawMsg =
          error instanceof Error ? error.message : 'Waan ka xumahay, hadda ma jawaabi karo.';
        let msg = rawMsg;
        if (intent.mode === 'batuulo') {
          if (/rate limit/i.test(rawMsg)) {
            msg =
              batuuloErrorLang === 'en'
                ? 'Hold on a second, catch your breath and message me again in a moment. ❤️'
                : 'Yar sug macaan, ilbiriqsi yar kadib ii soo qor. ❤️';
          } else if (/security guardrails/i.test(rawMsg)) {
            msg =
              batuuloErrorLang === 'en'
                ? 'Nice try, I keep my secrets close — talk to me normally instead.'
                : 'Isku day fiican, sirteyda ma bixiyo — si caadi ah ila sheekayso.';
          } else {
            msg =
              batuuloErrorLang === 'en'
                ? 'My signal slipped for a second — try messaging me again shortly. ❤️'
                : 'Waan ka xumahay, daqiiqad yar ayuu khadku igu go’ay — mar kale ii soo qor. ❤️';
          }
        }
        if (event.replyToMessage) {
          await event.replyToMessage(msg).catch(() => undefined);
        }
      } finally {
        inFlightUsers.delete(flightKey);
      }
    },
  };
}
