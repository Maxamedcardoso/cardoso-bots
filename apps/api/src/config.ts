import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(currentDir, '../../../.env');

dotenv.config({ path: rootEnvPath });
dotenv.config();

export interface ApiConfig {
  nodeEnv: string;
  port: number;
  corsOrigin: string;
  supportDataDir: string;
}

export function loadConfig(overrides: Partial<ApiConfig> = {}): ApiConfig {
  const parsedPort = Number(process.env.API_PORT ?? 4000);
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 4000;
  const defaultDataDir = path.resolve(currentDir, '../data');

  return {
    nodeEnv: overrides.nodeEnv ?? process.env.NODE_ENV ?? 'development',
    port: overrides.port ?? port,
    corsOrigin: overrides.corsOrigin ?? process.env.CORS_ORIGIN ?? 'http://localhost:5173',
    supportDataDir: overrides.supportDataDir ?? process.env.SUPPORT_DATA_DIR ?? defaultDataDir,
  };
}
