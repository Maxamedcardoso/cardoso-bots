import { createLogger } from '@cardoso/database';
import { REST, Routes } from 'discord.js';
import { loadBotConfig } from '../config.js';
import { createCatalogModulePlugins } from '../modules/createDefaultModules.js';
import { buildCoreEngineCommandJson } from '../registry/moduleRegistry.js';

async function deployCommands() {
  const config = loadBotConfig();
  const logger = createLogger('cardoso-bot-deploy', { minLevel: config.logLevel });

  if (!config.discordBotToken || !config.discordClientId) {
    logger.error(
      'Missing DISCORD_BOT_TOKEN or DISCORD_CLIENT_ID in .env. Set both before deploying Discord slash commands.'
    );
    process.exitCode = 1;
    return;
  }

  const plugins = createCatalogModulePlugins();
  const payload = [
    buildCoreEngineCommandJson(),
    ...plugins.flatMap((plugin) => plugin.commandsJson),
  ];

  const rest = new REST({ version: '10' }).setToken(config.discordBotToken);

  if (config.discordDevGuildId) {
    logger.info('Deploying slash commands to development guild', {
      guildId: config.discordDevGuildId,
      commandCount: payload.length,
    });
    await rest.put(
      Routes.applicationGuildCommands(config.discordClientId, config.discordDevGuildId),
      { body: payload }
    );
  } else {
    logger.info('Deploying global Discord slash commands', {
      commandCount: payload.length,
    });
    await rest.put(Routes.applicationCommands(config.discordClientId), {
      body: payload,
    });
  }

  logger.info('Discord slash commands deployed successfully', {
    commandCount: payload.length,
  });
}

void deployCommands();
