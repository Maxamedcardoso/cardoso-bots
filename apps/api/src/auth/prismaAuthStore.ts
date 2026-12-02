import type { PrismaClient } from '@prisma/client';
import type {
  ActiveSessionInfo,
  AuthUser,
  ConnectedGuild,
  UserRole,
} from '@cardoso/shared';
import type {
  AuthStore,
  StoredDiscordAccountRecord,
  StoredOAuthStateRecord,
  StoredSessionRecord,
  StoredUserGuildsRecord,
  StoredUserRecord,
} from './store.js';

/**
 * Production PostgreSQL + Prisma ORM implementation of Phase 2 AuthStore.
 * Used automatically whenever DATABASE_URL points to a live PostgreSQL instance.
 */
export class PrismaAuthStore implements AuthStore {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  private mapUser(u: {
    id: string;
    email: string;
    displayName: string;
    passwordHash: string | null;
    role: 'USER' | 'ADMIN';
    createdAt: Date;
    lastLoginAt: Date | null;
  }): StoredUserRecord {
    return {
      id: u.id,
      email: u.email,
      displayName: u.displayName,
      passwordHash: u.passwordHash,
      role: u.role,
      createdAt: u.createdAt.toISOString(),
      lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
    };
  }

  async findUserByEmail(email: string): Promise<StoredUserRecord | null> {
    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
    return user ? this.mapUser(user) : null;
  }

  async findUserById(userId: string): Promise<StoredUserRecord | null> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    return user ? this.mapUser(user) : null;
  }

  async listAllUsers(): Promise<StoredUserRecord[]> {
    const users = await this.prisma.user.findMany({ orderBy: { createdAt: 'desc' } });
    return users.map((u) => this.mapUser(u));
  }

  async createUser(input: {
    email: string;
    displayName: string;
    passwordHash: string | null;
    role?: UserRole;
  }): Promise<StoredUserRecord> {
    const now = new Date();
    const user = await this.prisma.user.create({
      data: {
        email: input.email.trim().toLowerCase(),
        displayName: input.displayName.trim(),
        passwordHash: input.passwordHash,
        role: input.role ?? 'USER',
        lastLoginAt: now,
      },
    });
    return this.mapUser(user);
  }

  async updateUserLastLogin(userId: string, timestamp: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { lastLoginAt: new Date(timestamp) },
    });
  }

  async updateUserRole(userId: string, role: UserRole): Promise<StoredUserRecord | null> {
    const existing = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!existing) return null;
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { role },
    });
    return this.mapUser(updated);
  }

  async createSession(input: {
    tokenHash: string;
    userId: string;
    expiresAt: string;
    userAgent: string;
    ipAddress: string;
  }): Promise<StoredSessionRecord> {
    const session = await this.prisma.session.create({
      data: {
        tokenHash: input.tokenHash,
        userId: input.userId,
        expiresAt: new Date(input.expiresAt),
        userAgent: input.userAgent.slice(0, 180),
        ipAddress: input.ipAddress,
      },
    });
    return {
      id: session.id,
      tokenHash: session.tokenHash,
      userId: session.userId,
      createdAt: session.createdAt.toISOString(),
      expiresAt: session.expiresAt.toISOString(),
      userAgent: session.userAgent,
      ipAddress: session.ipAddress,
    };
  }

  async findValidSessionByTokenHash(tokenHash: string): Promise<StoredSessionRecord | null> {
    const session = await this.prisma.session.findUnique({ where: { tokenHash } });
    if (!session || session.expiresAt.getTime() <= Date.now()) {
      return null;
    }
    return {
      id: session.id,
      tokenHash: session.tokenHash,
      userId: session.userId,
      createdAt: session.createdAt.toISOString(),
      expiresAt: session.expiresAt.toISOString(),
      userAgent: session.userAgent,
      ipAddress: session.ipAddress,
    };
  }

  async listValidSessionsForUser(
    userId: string,
    currentSessionId?: string
  ): Promise<ActiveSessionInfo[]> {
    const sessions = await this.prisma.session.findMany({
      where: {
        userId,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    return sessions.map((s) => ({
      id: s.id,
      createdAt: s.createdAt.toISOString(),
      expiresAt: s.expiresAt.toISOString(),
      userAgent: s.userAgent,
      current: s.id === currentSessionId,
    }));
  }

  async countActiveSessions(userId?: string): Promise<number> {
    return this.prisma.session.count({
      where: {
        expiresAt: { gt: new Date() },
        ...(userId ? { userId } : {}),
      },
    });
  }

  async deleteSessionById(sessionId: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { id: sessionId } });
  }

  async deleteAllSessionsForUser(userId: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { userId } });
  }

  async findDiscordAccountByUserId(userId: string): Promise<StoredDiscordAccountRecord | null> {
    const acc = await this.prisma.discordAccount.findUnique({ where: { userId } });
    if (!acc) return null;
    return {
      userId: acc.userId,
      discordId: acc.discordId,
      username: acc.username,
      globalName: acc.globalName,
      avatarUrl: acc.avatarUrl,
      accessTokenEnc: acc.accessTokenEnc,
      refreshTokenEnc: acc.refreshTokenEnc,
      tokenExpiresAt: acc.tokenExpiresAt.toISOString(),
      connectedAt: acc.connectedAt.toISOString(),
      lastSyncedAt: acc.lastSyncedAt ? acc.lastSyncedAt.toISOString() : null,
    };
  }

  async findDiscordAccountByDiscordId(
    discordId: string
  ): Promise<StoredDiscordAccountRecord | null> {
    const acc = await this.prisma.discordAccount.findUnique({ where: { discordId } });
    if (!acc) return null;
    return {
      userId: acc.userId,
      discordId: acc.discordId,
      username: acc.username,
      globalName: acc.globalName,
      avatarUrl: acc.avatarUrl,
      accessTokenEnc: acc.accessTokenEnc,
      refreshTokenEnc: acc.refreshTokenEnc,
      tokenExpiresAt: acc.tokenExpiresAt.toISOString(),
      connectedAt: acc.connectedAt.toISOString(),
      lastSyncedAt: acc.lastSyncedAt ? acc.lastSyncedAt.toISOString() : null,
    };
  }

  async upsertDiscordAccount(record: StoredDiscordAccountRecord): Promise<void> {
    const existingOther = await this.prisma.discordAccount.findUnique({
      where: { discordId: record.discordId },
    });
    if (existingOther && existingOther.userId !== record.userId) {
      throw new Error('DISCORD_ACCOUNT_LINKED_TO_OTHER_USER');
    }

    await this.prisma.discordAccount.upsert({
      where: { userId: record.userId },
      create: {
        userId: record.userId,
        discordId: record.discordId,
        username: record.username,
        globalName: record.globalName,
        avatarUrl: record.avatarUrl,
        accessTokenEnc: record.accessTokenEnc,
        refreshTokenEnc: record.refreshTokenEnc,
        tokenExpiresAt: new Date(record.tokenExpiresAt),
        connectedAt: new Date(record.connectedAt),
        lastSyncedAt: record.lastSyncedAt ? new Date(record.lastSyncedAt) : null,
      },
      update: {
        discordId: record.discordId,
        username: record.username,
        globalName: record.globalName,
        avatarUrl: record.avatarUrl,
        accessTokenEnc: record.accessTokenEnc,
        refreshTokenEnc: record.refreshTokenEnc,
        tokenExpiresAt: new Date(record.tokenExpiresAt),
        lastSyncedAt: record.lastSyncedAt ? new Date(record.lastSyncedAt) : null,
      },
    });
  }

  async deleteDiscordAccountByUserId(userId: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.userServerAccess.deleteMany({ where: { userId } }),
      this.prisma.discordAccount.deleteMany({ where: { userId } }),
    ]);
  }

  async saveUserGuilds(
    userId: string,
    guilds: ConnectedGuild[],
    syncedAt: string
  ): Promise<void> {
    const syncDate = new Date(syncedAt);

    await this.prisma.$transaction(async (tx) => {
      await tx.userServerAccess.deleteMany({ where: { userId } });

      for (const guild of guilds) {
        await tx.server.upsert({
          where: { guildId: guild.guildId },
          create: {
            guildId: guild.guildId,
            name: guild.name,
            iconUrl: guild.iconUrl,
          },
          update: {
            name: guild.name,
            iconUrl: guild.iconUrl,
          },
        });

        await tx.userServerAccess.create({
          data: {
            userId,
            guildId: guild.guildId,
            owner: guild.owner,
            permissionsBitfield: guild.permissionsBitfield,
            hasAdministrator: guild.hasAdministrator,
            hasManageGuild: guild.hasManageGuild,
            accessRole: guild.accessRole,
            syncedAt: syncDate,
          },
        });
      }

      await tx.discordAccount.updateMany({
        where: { userId },
        data: { lastSyncedAt: syncDate },
      });
    });
  }

  async getUserGuilds(userId: string): Promise<StoredUserGuildsRecord | null> {
    const accesses = await this.prisma.userServerAccess.findMany({
      where: { userId },
      include: { server: true },
      orderBy: { server: { name: 'asc' } },
    });

    if (accesses.length === 0) {
      return null;
    }

    const syncedAt = accesses[0]!.syncedAt.toISOString();
    const guilds: ConnectedGuild[] = accesses.map((a) => ({
      guildId: a.guildId,
      name: a.server.name,
      iconUrl: a.server.iconUrl,
      owner: a.owner,
      permissionsBitfield: a.permissionsBitfield,
      hasAdministrator: a.hasAdministrator,
      hasManageGuild: a.hasManageGuild,
      accessRole: a.accessRole,
      syncedAt: a.syncedAt.toISOString(),
    }));

    return { userId, guilds, syncedAt };
  }

  async listAllConnectedGuilds(): Promise<Array<{ userId: string; guild: ConnectedGuild }>> {
    const accesses = await this.prisma.userServerAccess.findMany({
      include: { server: true },
    });
    return accesses.map((a) => ({
      userId: a.userId,
      guild: {
        guildId: a.guildId,
        name: a.server.name,
        iconUrl: a.server.iconUrl,
        owner: a.owner,
        permissionsBitfield: a.permissionsBitfield,
        hasAdministrator: a.hasAdministrator,
        hasManageGuild: a.hasManageGuild,
        accessRole: a.accessRole,
        syncedAt: a.syncedAt.toISOString(),
      },
    }));
  }

  async createOAuthState(record: StoredOAuthStateRecord): Promise<void> {
    await this.prisma.oAuthState.create({
      data: {
        stateHash: record.stateHash,
        userId: record.userId,
        redirectTo: record.redirectTo,
        createdAt: new Date(record.createdAt),
        expiresAt: new Date(record.expiresAt),
      },
    });
  }

  async consumeOAuthState(stateHash: string): Promise<StoredOAuthStateRecord | null> {
    const found = await this.prisma.oAuthState.findUnique({ where: { stateHash } });
    if (!found) return null;

    await this.prisma.oAuthState.deleteMany({ where: { stateHash } });
    if (found.expiresAt.getTime() <= Date.now()) {
      return null;
    }

    return {
      stateHash: found.stateHash,
      userId: found.userId,
      redirectTo: found.redirectTo,
      createdAt: found.createdAt.toISOString(),
      expiresAt: found.expiresAt.toISOString(),
    };
  }

  async toPublicUser(user: StoredUserRecord): Promise<AuthUser> {
    const discord = await this.findDiscordAccountByUserId(user.id);
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      discordAccount: discord
        ? {
            discordId: discord.discordId,
            username: discord.username,
            globalName: discord.globalName,
            avatarUrl: discord.avatarUrl,
            connectedAt: discord.connectedAt,
            lastSyncedAt: discord.lastSyncedAt,
          }
        : null,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
    };
  }

  async pruneExpiredRecords(): Promise<{ sessionsDeleted: number; statesDeleted: number }> {
    const now = new Date();
    const [sessionsRes, statesRes] = await this.prisma.$transaction([
      this.prisma.session.deleteMany({ where: { expiresAt: { lte: now } } }),
      this.prisma.oAuthState.deleteMany({ where: { expiresAt: { lte: now } } }),
    ]);
    return {
      sessionsDeleted: sessionsRes.count,
      statesDeleted: statesRes.count,
    };
  }
}
