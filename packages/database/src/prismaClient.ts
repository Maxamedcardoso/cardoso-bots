import net from 'node:net';
import { PrismaClient } from '@prisma/client';

let sharedClient: PrismaClient | null = null;

function isTcpPortReachable(host: string, port: number, timeoutMs = 450): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
    socket.once('timeout', () => finish(false));
  });
}

export function getPrismaClient(databaseUrl?: string): PrismaClient {
  if (!sharedClient) {
    sharedClient = new PrismaClient(
      databaseUrl
        ? {
            datasources: {
              db: { url: databaseUrl },
            },
          }
        : undefined
    );
  }
  return sharedClient;
}

export async function probePostgresConnection(databaseUrl?: string): Promise<{
  connected: boolean;
  client: PrismaClient | null;
  error?: string;
}> {
  const effectiveUrl = databaseUrl?.trim() || process.env.DATABASE_URL?.trim() || '';
  if (!effectiveUrl) {
    return {
      connected: false,
      client: null,
      error: 'DATABASE_URL is not configured.',
    };
  }

  // Fast TCP reachability check (<10ms on localhost) avoids spawning Prisma's Rust engine
  // when PostgreSQL is stopped on an 8GB RAM laptop, while allowing up to 4s for remote cloud DBs (Neon/Supabase/Render).
  try {
    const parsed = new URL(effectiveUrl);
    const host = parsed.hostname || '127.0.0.1';
    const port = Number(parsed.port || 5432);
    const isLocalHost = host === '127.0.0.1' || host === 'localhost' || host === '::1';
    const reachable = await isTcpPortReachable(host, port, isLocalHost ? 450 : 4000);
    if (!reachable) {
      return {
        connected: false,
        client: null,
        error: `PostgreSQL is not listening at ${host}:${port}.`,
      };
    }
  } catch {
    // Let Prisma handle non-standard URLs
  }

  try {
    const client = getPrismaClient(effectiveUrl);
    await client.$queryRaw`SELECT 1`;
    return { connected: true, client };
  } catch (error) {
    return {
      connected: false,
      client: null,
      error: error instanceof Error ? error.message : 'Unable to reach PostgreSQL.',
    };
  }
}

export async function disconnectPrisma(): Promise<void> {
  if (sharedClient) {
    await sharedClient.$disconnect();
    sharedClient = null;
  }
}
