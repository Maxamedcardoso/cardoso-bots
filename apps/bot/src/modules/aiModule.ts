import { BatuuloPersonaManager, normalizePersonality } from '@cardoso/ai';
import { getBotBySlug } from '@cardoso/shared';
import { SlashCommandBuilder } from 'discord.js';
import type { BotModulePlugin } from '../registry/types.js';

const CARDOSO_PREFIX_REGEX = /^cardoso(?:[\s,.:!?-]+|$)/i;
const BATUULO_PREFIX_REGEX = /^@?b(?:aa|a)tuu?lo(?:[\s,.:!?-]+|$)/i;
const BATUULO_AT_MENTION_REGEX = /(?:^|\s)@b(?:aa|a)tuu?lo(?=$|[\s,.:!?-])/i;
const BATUULO_GREETING_REGEX =
  /^(?:asc|wcs|wsc|assalamu\s*calaykum|salam|salaan|hey|hi|hello|yo|haye|macaanto|qalbi|abaayo)\s+@?b(?:aa|a)tuu?lo(?=$|[\s,.:!?-])/i;
const BATUULO_TRAILING_REGEX = /(?:^|\s)@?b(?:aa|a)tuu?lo[\s!?.،,]*$/i;
const BATUULO_ANY_WORD_REGEX = /\b@?b(?:aa|a)tuu?lo\b/i;

const MAX_TRACKED_BATUULO_REPLIES = 600;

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
  const batuuloReplyIds = new Set<string>();

  const trackBatuuloReplyId = (messageId: string | void): void => {
    if (!messageId) return;
    batuuloReplyIds.add(messageId);
    if (batuuloReplyIds.size > MAX_TRACKED_BATUULO_REPLIES) {
      const oldest = batuuloReplyIds.values().next().value;
      if (oldest) batuuloReplyIds.delete(oldest);
    }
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
        .setName('memory')
        .setDescription('Manage your personal opt-in conversation memory (including Batuulo chat)')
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

      if (sub === 'memory') {
        const action = interaction.getStringOption('action') ?? 'status';
        if (action === 'opt-in') {
          ctx.aiEngine.memory.setOptIn(guildId, interaction.userId, true, retentionDays);
          await interaction.reply({
            content: `Opt-in conversation memory is now **ENABLED** for you in this server (auto-expires after ${retentionDays} days). Use \`/ai memory action:clear\` or \`opt-out\` anytime.`,
            ephemeral: true,
          });
          return;
        }
        if (action === 'opt-out') {
          ctx.aiEngine.memory.setOptIn(guildId, interaction.userId, false);
          batuulo.clearUser(guildId, interaction.userId);
          await ctx.store.deleteBatuuloProfile(guildId, interaction.userId).catch(() => undefined);
          await interaction.reply({
            content:
              'Conversation memory (including your Batuulo chat history) is now **DISABLED** and erased.',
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
              'Your conversation history (Cardoso AI & Batuulo) in this server has been cleared.',
            ephemeral: true,
          });
          return;
        }
        const status = ctx.aiEngine.memory.getStatus(guildId, interaction.userId);
        let batuuloProfile = batuulo.getProfile(guildId, interaction.userId);
        if (!batuuloProfile) {
          const persisted = await ctx.store
            .getBatuuloProfile(guildId, interaction.userId)
            .catch(() => null);
          if (persisted) {
            batuuloProfile = batuulo.hydrateProfile(persisted);
          }
        }
        await interaction.reply({
          content: [
            `Your AI Memory Status: **${status.optIn ? 'OPTED IN' : 'DISABLED (Default)'}** · Stored turns: **${status.storedTurns}**`,
            batuuloProfile
              ? `Batuulo Chat Profile: Name **${batuuloProfile.preferredName}** · Turns: **${batuuloProfile.turnsCount}**`
              : `Batuulo Chat: Start chatting anytime with \`batuulo <fariintaada>\` or \`@batuulo\`.`,
          ].join('\n'),
          ephemeral: true,
        });
        return;
      }

      await interaction.reply({
        content:
          'Si aad ula sheekaysato CARDOSO, qor **`cardoso <fariintaada>`** ama **`@CARDOSO BOTS`**. Si aad ula sheekaysato **Batuulo**, qor **`batuulo <fariintaada>`** ama **`@batuulo`**! Settings: `/ai personality`, `/ai memory`, `/ai provider`.',
        ephemeral: true,
      });
    },
    async handleMessage(event, ctx) {
      const intent = extractNaturalChatIntent(event, batuuloReplyIds);
      if (!intent) return;

      const modState = await ctx.store.getGuildModule(event.guildId, definition.id);
      const personality = normalizePersonality(modState?.config.personality);
      const allowOllamaFallback = modState?.config.fallbackToOllama !== false;
      const retentionDays = Number(modState?.config.memoryRetentionDays ?? 7);

      try {
        // Fire typing indicator without blocking the AI call for faster replies
        void event.sendTyping?.().catch(() => undefined);

        if (intent.mode === 'batuulo') {
          // Hydrate guild Batuulo profiles once after restart so duplicate first-name & cross-user uniqueness work immediately
          if (!batuulo.hasHydratedGuild(event.guildId)) {
            batuulo.markGuildHydrated(event.guildId);
            const guildProfiles = await ctx.store
              .listGuildBatuuloProfiles(event.guildId, 100)
              .catch(() => []);
            for (const p of guildProfiles) {
              if (!batuulo.getProfile(p.guildId, p.userId)) {
                batuulo.hydrateProfile(p);
              }
            }
          }
          // Fallback: hydrate specific user if not in top-100 guild batch
          if (!batuulo.getProfile(event.guildId, event.authorId)) {
            const persisted = await ctx.store
              .getBatuuloProfile(event.guildId, event.authorId)
              .catch(() => null);
            if (persisted) {
              batuulo.hydrateProfile(persisted);
            }
          }

          const turn = batuulo.prepareTurn({
            guildId: event.guildId,
            userId: event.authorId,
            displayName: event.authorDisplayName,
            username: event.authorUsername,
            message: intent.prompt,
          });

          const result = await ctx.aiEngine.chat({
            prompt: intent.prompt,
            userId: event.authorId,
            guildId: event.guildId,
            systemPromptOverride: turn.systemPrompt,
            customHistory: turn.history,
            skipDefaultMemory: true,
            temperature: 0.95,
            maxTokens: 190,
            allowOllamaFallback,
          });

          const body =
            result.reply.length > 1950 ? `${result.reply.slice(0, 1947)}...` : result.reply;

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
        const msg =
          error instanceof Error ? error.message : 'Waan ka xumahay, hadda ma jawaabi karo.';
        if (event.replyToMessage) {
          await event.replyToMessage(msg).catch(() => undefined);
        }
      }
    },
  };
}
