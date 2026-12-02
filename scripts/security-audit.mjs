#!/usr/bin/env node
/**
 * CARDOSO BOTS — Phase 8 Automated Security & Production Readiness Audit
 * Run via: npm run audit:security
 *
 * Verifies:
 *  1. Secret & runtime-data exclusions in .gitignore and .dockerignore
 *  2. Zero leaked API keys, tokens, or private keys in tracked source/config files
 *  3. Strict RBAC (requireRole('ADMIN')) and multi-tenant isolation (requireGuildAccess)
 *  4. Express production hardening (Helmet CSP, trust proxy, rate limit, x-powered-by disabled, SESSION_SECRET >= 32)
 *  5. Voice privacy (storeAudioRecordings: false) and authorized music compliance
 *  6. Non-root Dockerfiles, Nginx TLS 1.2/1.3 hardening, and Render Blueprint hygiene
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');

const results = [];

function check(name, passed, details) {
  results.push({ name, passed, details });
  const badge = passed ? '[PASS]' : '[FAIL]';
  console.log(`${badge} ${name}${details ? ` — ${details}` : ''}`);
}

function readText(relPath) {
  const fullPath = path.join(repoRoot, relPath);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Missing required file: ${relPath}`);
  }
  return fs.readFileSync(fullPath, 'utf8');
}

const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', '.vite', 'coverage', 'data', 'certs']);
const TEXT_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.mjs',
  '.cjs',
  '.json',
  '.yml',
  '.yaml',
  '.conf',
  '.md',
  '.html',
  '.css',
  '.prisma',
  '.example',
]);

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, out);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name);
      if (
        TEXT_EXTENSIONS.has(ext) ||
        entry.name.startsWith('Dockerfile') ||
        entry.name === '.env.example'
      ) {
        out.push(full);
      }
    }
  }
  return out;
}

try {
  console.log('=== CARDOSO BOTS v1.0.0 — Security & Production Readiness Audit ===\n');

  // 1. Secret & runtime exclusions
  const gitignore = readText('.gitignore');
  const dockerignore = readText('.dockerignore');
  const requiredIgnores = ['.env', 'apps/api/data/', 'apps/bot/data/', 'docker/certs/'];
  const missingGit = requiredIgnores.filter((pattern) => !gitignore.includes(pattern));
  const missingDocker = requiredIgnores.filter((pattern) => !dockerignore.includes(pattern));

  check(
    'Gitignore protects secrets, runtime data, and TLS keys',
    missingGit.length === 0,
    missingGit.length === 0 ? 'All 4 patterns present' : `Missing: ${missingGit.join(', ')}`
  );
  check(
    'Dockerignore excludes secrets, runtime data, and TLS keys',
    missingDocker.length === 0,
    missingDocker.length === 0 ? 'All 4 patterns present' : `Missing: ${missingDocker.join(', ')}`
  );

  // 2. Hardcoded secret leak scan across repository sources
  const secretDetectors = [
    { label: 'Google AI Studio Key', regex: new RegExp('AIza' + '[0-9A-Za-z_-]{35}') },
    { label: 'Groq API Key', regex: new RegExp('gsk_' + '[0-9A-Za-z]{20,}') },
    { label: 'Vertex AI Express Key', regex: new RegExp('AQ\\.' + '[A-Za-z0-9_-]{30,}') },
    {
      label: 'Discord Bot Token',
      regex: new RegExp('[MN][A-Za-z0-9]{23,28}\\.[A-Za-z0-9_-]{6}\\.[A-Za-z0-9_-]{27,}'),
    },
    {
      label: 'Private Key PEM Block',
      regex: new RegExp('-----BEGIN ' + '(RSA |EC |OPENSSH )?PRIVATE KEY-----'),
    },
  ];

  const filesToScan = [
    ...walkFiles(path.join(repoRoot, 'packages')),
    ...walkFiles(path.join(repoRoot, 'apps')),
    ...walkFiles(path.join(repoRoot, 'docker')),
    path.join(repoRoot, 'Dockerfile'),
    path.join(repoRoot, 'docker-compose.yml'),
    path.join(repoRoot, 'render.yaml'),
    path.join(repoRoot, '.env.example'),
  ].filter((f) => fs.existsSync(f));

  const leaks = [];
  for (const filePath of filesToScan) {
    const content = fs.readFileSync(filePath, 'utf8');
    for (const detector of secretDetectors) {
      if (detector.regex.test(content)) {
        leaks.push(`${path.relative(repoRoot, filePath)} (${detector.label})`);
      }
    }
  }

  check(
    'Zero hardcoded API keys, bot tokens, or private keys in source/config',
    leaks.length === 0,
    leaks.length === 0
      ? `Scanned ${filesToScan.length} source/config files cleanly`
      : `Potential secrets found: ${leaks.join('; ')}`
  );

  // 3. RBAC & Multi-Tenant Isolation
  const adminRoute = readText('apps/api/src/routes/admin.ts');
  const dashboardRoute = readText('apps/api/src/routes/dashboard.ts');
  const serversRoute = readText('apps/api/src/routes/servers.ts');

  check(
    'Admin API routes enforce strict ADMIN RBAC guard',
    adminRoute.includes("requireRole('ADMIN')"),
    'apps/api/src/routes/admin.ts uses requireRole(\'ADMIN\')'
  );
  check(
    'Customer Dashboard & Server APIs enforce auth + per-guild tenant isolation',
    dashboardRoute.includes('requireAuth') &&
      dashboardRoute.includes('requireGuildAccess') &&
      serversRoute.includes('requireAuth') &&
      serversRoute.includes('requireGuildAccess'),
    'Verified in dashboard.ts and servers.ts'
  );

  // 4. Express & Production Hardening
  const apiApp = readText('apps/api/src/app.ts');
  const apiConfig = readText('apps/api/src/config.ts');

  const appHardened =
    apiApp.includes("app.disable('x-powered-by')") &&
    apiApp.includes('helmet(') &&
    apiApp.includes('contentSecurityPolicy') &&
    apiApp.includes("app.set('trust proxy', 1)") &&
    apiApp.includes('rateLimit(');
  check(
    'Express API applies Helmet CSP, trust proxy, rate limiting, and hides X-Powered-By',
    appHardened,
    'Verified in apps/api/src/app.ts'
  );
  check(
    'Production config rejects weak SESSION_SECRET (< 32 chars)',
    apiConfig.includes("nodeEnv === 'production' && envSecret.length < 32"),
    'Verified in apps/api/src/config.ts'
  );

  // 5. Voice Privacy & Authorized Music Compliance
  const voiceMgr = readText('apps/voice/src/pipeline/voiceSessionManager.ts');
  const musicMgr = readText('apps/voice/src/music/musicQueueManager.ts');

  check(
    'Voice AI enforces zero default audio recording storage',
    voiceMgr.includes('storeAudioRecordings: false'),
    'Verified in voiceSessionManager.ts'
  );
  check(
    'Music engine enforces authorized HTTPS source validation (no DRM/ToS bypass)',
    musicMgr.includes('validateAuthorizedAudioSource') &&
      musicMgr.includes('BLOCKED_SCRAPING_HOSTS'),
    'Verified in musicQueueManager.ts'
  );

  // 6. Container, Nginx TLS & Render Blueprint Security
  const webDockerfile = readText('Dockerfile');
  const botDockerfile = readText('docker/Dockerfile.bot');
  const voiceDockerfile = readText('docker/Dockerfile.voice');
  const nginxConf = readText('docker/nginx.conf');
  const renderYaml = readText('render.yaml');

  check(
    'All production Dockerfiles run as non-root USER node',
    webDockerfile.includes('USER node') &&
      botDockerfile.includes('USER node') &&
      voiceDockerfile.includes('USER node'),
    'Verified in Dockerfile, docker/Dockerfile.bot, docker/Dockerfile.voice'
  );
  check(
    'Nginx TLS proxy enforces TLS 1.2/1.3, HSTS, and disables server_tokens',
    nginxConf.includes('ssl_protocols TLSv1.2 TLSv1.3;') &&
      nginxConf.includes('Strict-Transport-Security') &&
      nginxConf.includes('server_tokens off;'),
    'Verified in docker/nginx.conf'
  );
  check(
    'Render Blueprint defines health check and auto-generated SESSION_SECRET',
    renderYaml.includes('healthCheckPath: /api/health') &&
      renderYaml.includes('generateValue: true'),
    'Verified in render.yaml'
  );

  const failed = results.filter((r) => !r.passed);
  console.log(`\nAudit Summary: ${results.length - failed.length}/${results.length} checks passed.`);

  if (failed.length > 0) {
    process.exit(1);
  }
} catch (error) {
  console.error('[AUDIT ERROR]', error instanceof Error ? error.message : String(error));
  process.exit(1);
}
