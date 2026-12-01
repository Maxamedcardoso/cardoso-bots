import { PrismaClient } from '@prisma/client';

let sharedClient: PrismaClient | null = null;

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
