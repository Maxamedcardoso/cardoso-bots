import { CARDOSO_BOTS } from '@cardoso/shared';
import type { BotModulePlugin } from '../registry/types.js';
import { createAiModulePlugin } from './aiModule.js';
import { createAutomationModulePlugin } from './automationModule.js';
import { createGamingModulePlugin } from './gamingModule.js';
import { createModeratorModulePlugin } from './moderatorModule.js';
import { createMusicModulePlugin } from './musicModule.js';
import { createTicketsModulePlugin } from './ticketsModule.js';
import { createTranslatorModulePlugin } from './translatorModule.js';
import { createVoiceModulePlugin } from './voiceModule.js';
import { createWelcomeModulePlugin } from './welcomeModule.js';

/**
 * Registers all 10 canonical CARDOSO bots inside the Central Bot Engine:
 * - 7 active Phase 4 Core Bots (AI, Translator, Moderator, Welcome, Tickets, Gaming, Automation)
 * - 2 active Phase 5 Voice & Audio Bots (CARDOSO VOICE AI, CARDOSO MUSIC)
 * - 1 Phase 6 Analytics descriptor (CARDOSO ANALYTICS)
 */
export function createCatalogModulePlugins(): BotModulePlugin[] {
  const activeMap = new Map<string, BotModulePlugin>([
    ['cardoso-ai', createAiModulePlugin()],
    ['cardoso-voice-ai', createVoiceModulePlugin()],
    ['cardoso-translator', createTranslatorModulePlugin()],
    ['cardoso-moderator', createModeratorModulePlugin()],
    ['cardoso-welcome', createWelcomeModulePlugin()],
    ['cardoso-tickets', createTicketsModulePlugin()],
    ['cardoso-gaming', createGamingModulePlugin()],
    ['cardoso-music', createMusicModulePlugin()],
    ['cardoso-automation', createAutomationModulePlugin()],
  ]);

  return CARDOSO_BOTS.map((definition) => {
    const active = activeMap.get(definition.id);
    if (active) return active;

    return {
      id: definition.id,
      definition,
      commandNames: [],
      commandsJson: [],
    };
  });
}
