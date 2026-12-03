#!/usr/bin/env node
/**
 * CARDOSO BOTS — Unified Production Supervisor (scripts/start-prod.mjs)
 *
 * Always starts the primary Web + Express API server (`apps/api/dist/index.js`).
 * When `RUN_EMBEDDED_BOT=true` and `DISCORD_BOT_TOKEN` is configured (e.g. Render.com
 * single-container deployment), also launches and supervises the Central Discord Bot
 * Engine (`apps/bot/dist/index.js`) with crash isolation and graceful shutdown.
 *
 * In multi-container Docker Compose deployments, keep `RUN_EMBEDDED_BOT=false` (default)
 * so `api-web` and `bot` run in separate dedicated containers.
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');

const apiEntry = path.join(repoRoot, 'apps', 'api', 'dist', 'index.js');
const botEntry = path.join(repoRoot, 'apps', 'bot', 'dist', 'index.js');

const runEmbeddedBot =
  (process.env.RUN_EMBEDDED_BOT ?? 'false').trim().toLowerCase() === 'true';
const hasBotToken = Boolean(process.env.DISCORD_BOT_TOKEN?.trim());

function log(level, message, context = {}) {
  console.log(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level,
      service: 'cardoso-prod-supervisor',
      message,
      ...(Object.keys(context).length > 0 ? { context } : {}),
    })
  );
}

if (!fs.existsSync(apiEntry)) {
  log('error', 'Missing compiled API entry point. Run `npm run build` first.', { apiEntry });
  process.exit(1);
}

let shuttingDown = false;
let botChild = null;
let botRestartTimer = null;
let botRestartAttempts = 0;
const MAX_BOT_RESTARTS = 5;

log('info', 'Starting CARDOSO BOTS Web + API server', {
  runEmbeddedBot,
  botTokenConfigured: hasBotToken,
});

const apiChild = spawn(process.execPath, ['--max-old-space-size=200', apiEntry], {
  cwd: repoRoot,
  env: process.env,
  stdio: 'inherit',
});

function startBotProcess() {
  if (shuttingDown) return;

  if (!fs.existsSync(botEntry)) {
    log('warn', 'Embedded bot requested, but compiled apps/bot/dist/index.js was not found.', {
      botEntry,
    });
    return;
  }

  const startedAt = Date.now();
  log('info', 'Launching embedded CARDOSO Discord Bot Engine', {
    attempt: botRestartAttempts + 1,
    privilegedIntents:
      (process.env.DISCORD_ENABLE_PRIVILEGED_INTENTS ?? 'false').trim().toLowerCase() === 'true',
  });

  botChild = spawn(process.execPath, ['--max-old-space-size=200', botEntry], {
    cwd: repoRoot,
    env: process.env,
    stdio: 'inherit',
  });

  botChild.once('exit', (code, signal) => {
    botChild = null;
    if (shuttingDown) return;

    const livedMs = Date.now() - startedAt;
    if (livedMs > 60_000) {
      botRestartAttempts = 0;
    }

    botRestartAttempts += 1;
    if (botRestartAttempts > MAX_BOT_RESTARTS) {
      log(
        'error',
        'Embedded Discord Bot Engine reached max restart attempts; keeping Web + API online without bot.',
        { code, signal, attempts: botRestartAttempts }
      );
      return;
    }

    const delayMs = Math.min(30_000, botRestartAttempts * 5_000);
    log('warn', 'Embedded Discord Bot Engine exited unexpectedly; scheduling isolated restart', {
      code,
      signal,
      retryInMs: delayMs,
      attempt: botRestartAttempts,
    });

    botRestartTimer = setTimeout(() => {
      botRestartTimer = null;
      startBotProcess();
    }, delayMs);
  });
}

if (runEmbeddedBot) {
  if (!hasBotToken) {
    log(
      'warn',
      'RUN_EMBEDDED_BOT=true but DISCORD_BOT_TOKEN is empty; starting Web + API only.'
    );
  } else {
    // Small stagger keeps cold-start CPU/RAM smooth on 512MB cloud containers
    botRestartTimer = setTimeout(() => {
      botRestartTimer = null;
      startBotProcess();
    }, 1500);
  }
}

function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;

  log('info', `Received ${signal}; shutting down supervised services cleanly`);

  if (botRestartTimer) {
    clearTimeout(botRestartTimer);
    botRestartTimer = null;
  }

  if (botChild && !botChild.killed) {
    botChild.kill('SIGTERM');
  }
  if (apiChild && !apiChild.killed) {
    apiChild.kill('SIGTERM');
  }

  setTimeout(() => {
    if (botChild && !botChild.killed) botChild.kill('SIGKILL');
    if (apiChild && !apiChild.killed) apiChild.kill('SIGKILL');
    process.exit(0);
  }, 5000).unref();
}

apiChild.once('exit', (code, signal) => {
  if (!shuttingDown) {
    log('error', 'Primary Web + API server exited; stopping supervisor', { code, signal });
    shuttingDown = true;
    if (botRestartTimer) clearTimeout(botRestartTimer);
    if (botChild && !botChild.killed) botChild.kill('SIGTERM');
    process.exit(code ?? 1);
  } else {
    process.exit(0);
  }
});

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
