#!/usr/bin/env node
/**
 * CARDOSO BOTS — Low-RAM Bot Panel Launcher (scripts/start-bot-panel.mjs)
 *
 * Designed for Pterodactyl / Free Discord Bot Panels (Katabump, Bot-Hosting.net, etc.)
 * and lightweight VPS hosts:
 *  1. Ensures Prisma Client is generated (`node_modules/.prisma/client`).
 *  2. Builds ONLY the 5 lightweight bot workspaces (`shared`, `database`, `ai`,
 *     `voice`, `bot`) — skipping the React/Vite web frontend to stay low-RAM.
 *  3. Launches `apps/bot/dist/index.js` with conservative V8 memory limits and
 *     forwards SIGINT/SIGTERM cleanly.
 */

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');
const isWin = process.platform === 'win32';
const npmBin = isWin ? 'npm.cmd' : 'npm';

const requiredDistFiles = [
  path.join(repoRoot, 'packages', 'shared', 'dist', 'index.js'),
  path.join(repoRoot, 'packages', 'database', 'dist', 'index.js'),
  path.join(repoRoot, 'packages', 'ai', 'dist', 'index.js'),
  path.join(repoRoot, 'apps', 'voice', 'dist', 'index.js'),
  path.join(repoRoot, 'apps', 'bot', 'dist', 'index.js'),
];

const prismaGeneratedMarker = path.join(repoRoot, 'node_modules', '.prisma', 'client', 'schema.prisma');
const sourcePrismaSchema = path.join(repoRoot, 'packages', 'database', 'prisma', 'schema.prisma');
const botEntry = path.join(repoRoot, 'apps', 'bot', 'dist', 'index.js');

function log(level, message, context = {}) {
  console.log(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level,
      service: 'cardoso-bot-panel',
      message,
      ...(Object.keys(context).length > 0 ? { context } : {}),
    })
  );
}

function runNpmStep(args, label) {
  log('info', `Running ${label}...`, { command: `npm ${args.join(' ')}` });
  const result = spawnSync(npmBin, args, {
    cwd: repoRoot,
    stdio: 'inherit',
    shell: isWin,
    env: {
      ...process.env,
      NODE_OPTIONS: process.env.NODE_OPTIONS || '--max-old-space-size=320',
    },
  });
  if (result.status !== 0) {
    log('error', `${label} failed`, { exitCode: result.status });
    process.exit(result.status ?? 1);
  }
}

function getLatestMtimeMs(dir) {
  if (!fs.existsSync(dir)) return 0;
  let latest = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = getLatestMtimeMs(full);
      if (sub > latest) latest = sub;
    } else if (entry.isFile() && (entry.name.endsWith('.ts') || entry.name.endsWith('.prisma'))) {
      const mtime = fs.statSync(full).mtimeMs;
      if (mtime > latest) latest = mtime;
    }
  }
  return latest;
}

function needsBotBuild() {
  if ((process.env.FORCE_REBUILD ?? '').trim().toLowerCase() === 'true') return true;
  for (const distFile of requiredDistFiles) {
    if (!fs.existsSync(distFile)) return true;
  }
  const distMtime = fs.statSync(botEntry).mtimeMs;
  const srcMtime = Math.max(
    getLatestMtimeMs(path.join(repoRoot, 'apps', 'bot', 'src')),
    getLatestMtimeMs(path.join(repoRoot, 'apps', 'voice', 'src')),
    getLatestMtimeMs(path.join(repoRoot, 'packages', 'ai', 'src')),
    getLatestMtimeMs(path.join(repoRoot, 'packages', 'database', 'src')),
    getLatestMtimeMs(path.join(repoRoot, 'packages', 'shared', 'src'))
  );
  return srcMtime > distMtime + 2000;
}

if (!fs.existsSync(path.join(repoRoot, 'node_modules'))) {
  runNpmStep(['install', '--no-audit', '--no-fund'], 'dependency installation');
}

const prismaNeedsGenerate =
  !fs.existsSync(prismaGeneratedMarker) ||
  (fs.existsSync(sourcePrismaSchema) &&
    fs.readFileSync(sourcePrismaSchema, 'utf8') !== fs.readFileSync(prismaGeneratedMarker, 'utf8'));

if (prismaNeedsGenerate) {
  runNpmStep(['run', 'db:generate'], 'Prisma Client generation');
}

if (needsBotBuild()) {
  runNpmStep(['run', 'build:bot'], 'lightweight bot workspaces build');
}

const maxOldSpace = Number(process.env.BOT_MAX_OLD_SPACE_MB || 220);
const nodeArgs = [
  `--max-old-space-size=${Number.isFinite(maxOldSpace) && maxOldSpace >= 128 ? maxOldSpace : 220}`,
  botEntry,
];

log('info', 'Launching CARDOSO Discord Bot Engine (Panel Mode)', {
  nodeVersion: process.version,
  maxOldSpaceMb: maxOldSpace,
});

const child = spawn(process.execPath, nodeArgs, {
  cwd: repoRoot,
  env: {
    ...process.env,
    NODE_ENV: process.env.NODE_ENV || 'production',
  },
  stdio: 'inherit',
});

const forwardSignal = (signal) => {
  log('info', `Received ${signal}; stopping CARDOSO Bot Engine`);
  if (!child.killed) {
    child.kill(signal);
  }
};

process.on('SIGINT', () => forwardSignal('SIGINT'));
process.on('SIGTERM', () => forwardSignal('SIGTERM'));

child.once('exit', (code, signal) => {
  log('info', 'CARDOSO Bot Engine exited', { code, signal });
  process.exit(code ?? 0);
});
