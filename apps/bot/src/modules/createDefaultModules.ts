import { CARDOSO_BOTS } from '@cardoso/shared';
import type { BotModulePlugin } from '../registry/types.js';

/**
 * Registers all 10 canonical CARDOSO modular bots inside the Central Bot Engine.
 * Phase 4 and Phase 5 will attach live AI, Moderation, Tickets, Welcome, Translator,
 * Gaming, Automation, Voice AI, and Music command handlers to each module seamlessly.
 */
export function createCatalogModulePlugins(): BotModulePlugin[] {
  return CARDOSO_BOTS.map((definition) => ({
    id: definition.id,
    definition,
    commandNames: [],
    commandsJson: [],
  }));
}
