import { normalizePersonality } from '@cardoso/ai';
import { getBotBySlug } from '@cardoso/shared';
import { SlashCommandBuilder } from 'discord.js';
import type { BotModulePlugin } from '../registry/types.js';

const CARDOSO_PREFIX_REGEX = /^cardoso(?:[\s,.:!?-]+|$)/i;

export function extractNaturalChatPrompt(event: {
  content: string;
  botMentioned?: boolean;
  repliedToBot?: boolean;
  cleanContentWithoutBotMention?: string;
}): string | null {
  const raw = (event.cleanContentWithoutBotMention ?? event.content).trim();

  if (event.botMentioned) {
    const stripped = raw.replace(CARDOSO_PREFIX_REGEX, '').trim();
    return stripped || 'Asc';
  }

  if (event.repliedToBot) {
    return raw || null;
  }

  if (CARDOSO_PREFIX_REGEX.test(raw)) {
    const stripped = raw.replace(CARDOSO_PREFIX_REGEX, '').trim();
    return stripped || 'Asc';
  }

  return null;
}

export function createAiModulePlugin(): BotModulePlugin {
  const definition = getBotBySlug('cardoso-ai')!;

  const command = new SlashCommandBuilder()
    .setName('ai')
    .setDescription('CARDOSO AI settings (chat naturally by typing `cardoso <message>` or @CARDOSO)')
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
        .setDescription('Manage your personal opt-in conversation memory')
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
      sub.setName('provider').setDescription('Inspect configured Free-First AI providers & Ollama fallback')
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
            content: 'Permission denied: Manage Server permission is required to change AI personality.',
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
          await interaction.reply({
            content: 'Conversation memory is now **DISABLED** and all stored turns have been erased.',
            ephemeral: true,
          });
          return;
        }
        if (action === 'clear') {
          ctx.aiEngine.memory.clear(guildId, interaction.userId);
          await interaction.reply({
            content: 'Your conversation memory in this server has been cleared.',
            ephemeral: true,
          });
          return;
        }
        const status = ctx.aiEngine.memory.getStatus(guildId, interaction.userId);
        await interaction.reply({
          content: `Your AI Memory Status: **${status.optIn ? 'OPTED IN' : 'DISABLED (Default)'}** · Stored turns: **${status.storedTurns}**`,
          ephemeral: true,
        });
        return;
      }

      await interaction.reply({
        content:
          'Si aad ula sheekaysato CARDOSO, qor **`cardoso <fariintaada>`** ama tag-garee **`@CARDOSO BOTS`**. Settings: `/ai personality`, `/ai memory`, `/ai provider`.',
        ephemeral: true,
      });
    },
    async handleMessage(event, ctx) {
      const prompt = extractNaturalChatPrompt(event);
      if (!prompt) return;

      const modState = await ctx.store.getGuildModule(event.guildId, definition.id);
      const personality = normalizePersonality(modState?.config.personality);
      const allowOllamaFallback = modState?.config.fallbackToOllama !== false;
      const retentionDays = Number(modState?.config.memoryRetentionDays ?? 7);

      try {
        // Fire typing indicator without blocking the AI call for faster replies
        void event.sendTyping?.().catch(() => undefined);
        const result = await ctx.aiEngine.chat({
          prompt,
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
