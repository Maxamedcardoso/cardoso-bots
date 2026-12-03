/**
 * CARDOSO BOTS — Root Entrypoint for Pterodactyl / Free Discord Bot Panels
 * (e.g. Katabump, Bot-Hosting.net) where the panel executes `node index.js`.
 */
import('./scripts/start-bot-panel.mjs').catch((error) => {
  console.error('[cardoso-bot-panel] Fatal startup error:', error);
  process.exit(1);
});
