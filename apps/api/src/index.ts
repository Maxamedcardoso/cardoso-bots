import { createApp } from './app.js';
import { loadConfig } from './config.js';

const config = loadConfig();
const app = createApp(config);

app.listen(config.port, '127.0.0.1', () => {
  console.log(
    `[CARDOSO BOTS API] Phase 1 server listening on http://127.0.0.1:${config.port} (${config.nodeEnv})`
  );
});
