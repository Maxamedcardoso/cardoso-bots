import type { BotConfigStore, StructuredLogger } from '@cardoso/database';
import type { BotDefinition } from '@cardoso/shared';
import type { RESTPostAPIChatInputApplicationCommandsJSONBody } from 'discord.js';

export interface CommandReplyPayload {
  content: string;
  ephemeral?: boolean;
}

/**
 * Minimal testable adapter over Discord.js ChatInputCommandInteraction so
 * modular command routing can be verified cleanly in Vitest without a live socket.
 */
export interface CommandInteractionLike {
  commandName: string;
  guildId: string | null;
  guildName: string | null;
  userId: string;
  hasManageGuildPermission: boolean;
  getSubcommand(): string | null;
  getStringOption(name: string): string | null;
  getBooleanOption(name: string): boolean | null;
  reply(payload: CommandReplyPayload): Promise<void>;
}

export interface BotModuleContext {
  store: BotConfigStore;
  logger: StructuredLogger;
  registeredModulesCount: number;
}

export interface BotModulePlugin {
  readonly id: string;
  readonly definition: BotDefinition;
  readonly commandNames: readonly string[];
  readonly commandsJson: readonly RESTPostAPIChatInputApplicationCommandsJSONBody[];
  onLoad?(ctx: BotModuleContext): Promise<void>;
  onUnload?(ctx: BotModuleContext): Promise<void>;
  handleCommand?(interaction: CommandInteractionLike, ctx: BotModuleContext): Promise<void>;
}
