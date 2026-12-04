#!/usr/bin/env node
/**
 * CARDOSO BOTS — Ultra-Lean Pterodactyl / KataBump Bot Packager
 * Run via: npm run pack:bot
 *
 * Builds ONLY the 5 lightweight bot workspaces (`shared`, `database`, `ai`,
 * `voice`, `bot`) and creates `dist-panel/cardoso-bot-katabump.tar.gz` (~80 KB)
 * with pre-compiled `dist/` JS files, zero React/Vite/test bloat, and a
 * 308MB-RAM-safe `index.js` bootstrapper.
 *
 * NEVER includes `.env` or runtime `data/` files inside the archive.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');
const outDir = path.join(repoRoot, 'dist-panel');
const stageDir = path.join(outDir, '_staging');
const archivePath = path.join(outDir, 'cardoso-bot-katabump.tar.gz');

const isWin = process.platform === 'win32';
const npmBin = isWin ? 'npm.cmd' : 'npm';

// 1. Ensure fresh bot build
console.log('[pack:bot] Building 5 bot workspaces...');
const buildRes = spawnSync(npmBin, ['run', 'build:bot'], {
  cwd: repoRoot,
  stdio: 'inherit',
  shell: isWin,
});
if (buildRes.status !== 0) {
  process.exit(buildRes.status ?? 1);
}

// 2. Prepare clean staging directory
fs.rmSync(stageDir, { recursive: true, force: true });
fs.mkdirSync(stageDir, { recursive: true });

const workspaces = [
  'packages/shared',
  'packages/database',
  'packages/ai',
  'apps/voice',
  'apps/bot',
];

function writeCleanPackageJson(relDir, extraDeps = {}) {
  const srcPkg = JSON.parse(fs.readFileSync(path.join(repoRoot, relDir, 'package.json'), 'utf8'));
  const cleanPkg = {
    name: srcPkg.name,
    version: srcPkg.version,
    private: true,
    type: srcPkg.type ?? 'module',
    ...(srcPkg.main ? { main: srcPkg.main } : {}),
    ...(srcPkg.exports ? { exports: srcPkg.exports } : {}),
    dependencies: {
      ...(srcPkg.dependencies ?? {}),
      ...extraDeps,
    },
  };
  const destDir = path.join(stageDir, relDir);
  fs.mkdirSync(destDir, { recursive: true });
  fs.writeFileSync(path.join(destDir, 'package.json'), JSON.stringify(cleanPkg, null, 2) + '\n');
}

// Root package.json (bot-only workspaces — zero React/Vite/API/devDependencies)
const rootPkg = {
  name: 'cardoso-bots-panel',
  version: '1.0.0',
  private: true,
  workspaces,
  engines: { node: '>=20.0.0' },
  scripts: {
    start: 'node index.js',
    'db:generate': 'prisma generate --schema=./packages/database/prisma/schema.prisma',
  },
};
fs.writeFileSync(path.join(stageDir, 'package.json'), JSON.stringify(rootPkg, null, 2) + '\n');

// Copy compiled dist/ and clean package.json for each of the 5 workspaces
for (const ws of workspaces) {
  // Include prisma CLI in @cardoso/database runtime deps so Linux `prisma generate` succeeds on first boot
  const extraDeps = ws === 'packages/database' ? { prisma: '^5.22.0' } : {};
  writeCleanPackageJson(ws, extraDeps);
  fs.cpSync(path.join(repoRoot, ws, 'dist'), path.join(stageDir, ws, 'dist'), { recursive: true });
}

// Copy Prisma schema
fs.cpSync(
  path.join(repoRoot, 'packages', 'database', 'prisma'),
  path.join(stageDir, 'packages', 'database', 'prisma'),
  { recursive: true }
);

// Create lightweight 308MB-RAM-safe root index.js for KataBump / Pterodactyl
const panelIndexJs = `#!/usr/bin/env node
/**
 * CARDOSO BOTS — Ultra-Lean 308MB RAM Entrypoint (KataBump / Pterodactyl)
 */
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const isWin = process.platform === 'win32';
const npmBin = isWin ? 'npm.cmd' : 'npm';
const prismaClientFile = path.join(root, 'node_modules', '.prisma', 'client', 'schema.prisma');
const sourceSchemaFile = path.join(root, 'packages', 'database', 'prisma', 'schema.prisma');
const discordJsDir = path.join(root, 'node_modules', 'discord.js');
const botEntry = path.join(root, 'apps', 'bot', 'dist', 'index.js');

function runStep(cmd, args, label) {
  console.log('[cardoso-bot] ' + label + '...');
  const res = spawnSync(cmd, args, {
    cwd: root,
    stdio: 'inherit',
    shell: isWin,
    env: {
      ...process.env,
      NODE_OPTIONS: '--max-old-space-size=190',
    },
  });
  if (res.status !== 0) {
    console.error('[cardoso-bot] Failed during: ' + label + ' (exit ' + res.status + ')');
    process.exit(res.status || 1);
  }
}

if (!fs.existsSync(discordJsDir)) {
  runStep(npmBin, ['install', '--omit=dev', '--no-audit', '--no-fund', '--prefer-offline'], 'Installing bot runtime dependencies (first boot only)');
}

const prismaNeedsGenerate =
  !fs.existsSync(prismaClientFile) ||
  (fs.existsSync(sourceSchemaFile) &&
    fs.readFileSync(sourceSchemaFile, 'utf8') !== fs.readFileSync(prismaClientFile, 'utf8'));

if (prismaNeedsGenerate) {
  runStep(npmBin, ['run', 'db:generate'], 'Generating Linux Prisma Client');
}

// Create shared runtime data dir in case fallback storage is ever needed
fs.mkdirSync(path.join(root, 'apps', 'api', 'data'), { recursive: true });

console.log('[cardoso-bot] Starting CARDOSO Discord Bot Engine (Node ' + process.version + ')...');
const child = spawn(process.execPath, ['--max-old-space-size=190', botEntry], {
  cwd: root,
  env: { ...process.env, NODE_ENV: process.env.NODE_ENV || 'production' },
  stdio: 'inherit',
});

const stop = (sig) => {
  if (!child.killed) child.kill(sig);
};
process.on('SIGINT', () => stop('SIGINT'));
process.on('SIGTERM', () => stop('SIGTERM'));
child.once('exit', (code) => process.exit(code ?? 0));
`;
fs.writeFileSync(path.join(stageDir, 'index.js'), panelIndexJs);

// 3. Create UNIX-compatible .tar.gz archive (safe forward slashes for Linux Pterodactyl!)
if (fs.existsSync(archivePath)) fs.unlinkSync(archivePath);
const tarRes = spawnSync('tar', ['-czf', archivePath, '-C', stageDir, '.'], {
  cwd: repoRoot,
  stdio: 'inherit',
});
fs.rmSync(stageDir, { recursive: true, force: true });

if (tarRes.status !== 0) {
  console.error('[pack:bot] tar failed with exit code', tarRes.status);
  process.exit(tarRes.status ?? 1);
}

const stats = fs.statSync(archivePath);
console.log(
  `[pack:bot] Created ${path.relative(repoRoot, archivePath)} (${Math.round(stats.size / 1024)} KB) — ready to upload & Unarchive on KataBump!`
);
