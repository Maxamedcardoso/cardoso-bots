import { CARDOSO_BOTS } from '@cardoso/shared';
import type { BotModulePlugin } from '../registry/types.js';
import { createAiModulePlugin } from './aiModule.js';
import { createAnalyticsModulePlugin } from './analyticsModule.js';
import { createAutomationModulePlugin } from './automationModule.js';
import { createGamingModulePlugin } from './gamingModule.js';
import { createModeratorModulePlugin } from './moderatorModule.js';
import { createMusicModulePlugin } from './musicModule.js';
import { createQuranModulePlugin } from './quranModule.js';
import { createTicketsModulePlugin } from './ticketsModule.js';
import { createTranslatorModulePlugin } from './translatorModule.js';
import { createVoiceModulePlugin } from './voiceModule.js';
import { createWelcomeModulePlugin } from './welcomeModule.js';

/**
 * Registers all 11 / 11 active modular CARDOSO bots inside the Central Bot Engine:
 * AI, Voice AI, Moderator, Tickets, Welcome, Translator, Gaming, Music, Automation, Analytics, and Quran.
 */
export function createCatalogModulePlugins(): BotModulePlugin[] {
  const activeMap = new Map<string, BotModulePlugin>([
    ['cardoso-ai', createAiModulePlugin()],
    ['cardoso-voice-ai', createVoiceModulePlugin()],
    ['cardoso-moderator', createModeratorModulePlugin()],
    ['cardoso-tickets', createTicketsModulePlugin()],
    ['cardoso-welcome', createWelcomeModulePlugin()],
    ['cardoso-translator', createTranslatorModulePlugin()],
    ['cardoso-gaming', createGamingModulePlugin()],
    ['cardoso-music', createMusicModulePlugin()],
    ['cardoso-automation', createAutomationModulePlugin()],
    ['cardoso-analytics', createAnalyticsModulePlugin()],
    ['cardoso-quran', createQuranModulePlugin()],
  ]);

  return CARDOSO_BOTS.map((definition) => {
    const active = activeMap.get(definition.id);
    if (!active) {
      throw new Error(`Missing runtime plugin for catalog bot "${definition.id}"`);
    }
    return active;
  });
}
