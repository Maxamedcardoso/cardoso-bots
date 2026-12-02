import { CARDOSO_BOTS } from '@cardoso/shared';
import type { BotModulePlugin } from '../registry/types.js';
import { createAiModulePlugin } from './aiModule.js';
import { createAutomationModulePlugin } from './automationModule.js';
import { createGamingModulePlugin } from './gamingModule.js';
import { createModeratorModulePlugin } from './moderatorModule.js';
import { createTicketsModulePlugin } from './ticketsModule.js';
import { createTranslatorModulePlugin } from './translatorModule.js';
import { createWelcomeModulePlugin } from './welcomeModule.js';

/**
 * Registers all 10 canonical CARDOSO bots inside the Central Bot Engine:
 * - 7 active Phase 4 Core Bots with live slash commands & event handlers
 * - 3 modular descriptors (Voice AI, Music, Analytics) activating in Phases 5 & 6
 */
export function createCatalogModulePlugins(): BotModulePlugin[] {
  const activeMap = new Map<string, BotModulePlugin>([
    ['cardoso-ai', createAiModulePlugin()],
    ['cardoso-translator', createTranslatorModulePlugin()],
    ['cardoso-moderator', createModeratorModulePlugin()],
    ['cardoso-welcome', createWelcomeModulePlugin()],
    ['cardoso-tickets', createTicketsModulePlugin()],
    ['cardoso-gaming', createGamingModulePlugin()],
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
