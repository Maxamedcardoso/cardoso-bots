import { getBotBySlug } from '@cardoso/shared';
import { SlashCommandBuilder } from 'discord.js';
import type { BotModulePlugin } from '../registry/types.js';

export function createTranslatorModulePlugin(): BotModulePlugin {
  const definition = getBotBySlug('cardoso-translator')!;

  const command = new SlashCommandBuilder()
    .setName('translate')
    .setDescription('CARDOSO TRANSLATOR — Instant Somali, English, and Arabic translation')
    .addStringOption((opt) =>
      opt.setName('text').setDescription('Message text to translate').setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName('to')
        .setDescription('Target language')
        .setRequired(true)
        .addChoices(
          { name: 'Somali (Soomaali)', value: 'so' },
          { name: 'English', value: 'en' },
          { name: 'Arabic (العربية)', value: 'ar' },
          { name: 'Auto (Somali <-> English)', value: 'auto' }
        )
    )
    .toJSON();

  return {
    id: definition.id,
    definition,
    commandNames: ['translate'],
    commandsJson: [command],
    async handleCommand(interaction, ctx) {
      const text = interaction.getStringOption('text')?.trim() ?? '';
      const rawTo = interaction.getStringOption('to') ?? 'auto';
      const targetLanguage =
        rawTo === 'so' || rawTo === 'en' || rawTo === 'ar' || rawTo === 'auto' ? rawTo : 'auto';

      await interaction.deferReply(false);
      try {
        const result = await ctx.aiEngine.translate({
          text,
          targetLanguage,
          userId: interaction.userId,
        });
        await interaction.reply({
          content: [
            `**CARDOSO TRANSLATOR** (\`${result.sourceLanguage}\` -> \`${result.targetLanguage}\`)`,
            result.translatedText,
            `_Provider: \`${result.providerName}\` · ${result.latencyMs}ms_`,
          ].join('\n'),
          ephemeral: false,
        });
      } catch (error) {
        await interaction.reply({
          content:
            error instanceof Error
              ? error.message
              : 'Unable to translate message right now.',
          ephemeral: true,
        });
      }
    },
  };
}
