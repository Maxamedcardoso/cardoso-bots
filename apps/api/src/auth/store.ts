import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  ActiveSessionInfo,
  AuthUser,
  ConnectedGuild,
  LinkedDiscordAccount,
  UserRole,
} from '@cardoso/shared';

export interface StoredUserRecord {
  id: string;
  email: string;
  displayName: string;
  passwordHash: string | null;
  role: UserRole;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface StoredSessionRecord {
  id: string;
  tokenHash: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
  userAgent: string;
  ipAddress: string;
}

export interface StoredDiscordAccountRecord extends LinkedDiscordAccount {
  userId: string;
  accessTokenEnc: string;
  refreshTokenEnc: string | null;
  tokenExpiresAt: string;
}

export interface StoredOAuthStateRecord {
  stateHash: string;
  userId: string | null;
  redirectTo: string;
  createdAt: string;
  expiresAt: string;
}

export interface StoredUserGuildsRecord {
  userId: string;
  guilds: ConnectedGuild[];
  syncedAt: string;
}

interface AuthStoreData {
  users: StoredUserRecord[];
  sessions: StoredSessionRecord[];
  discordAccounts: StoredDiscordAccountRecord[];
  userGuilds: StoredUserGuildsRecord[];
  oauthStates: StoredOAuthStateRecord[];
}

export interface AuthStore {
  findUserByEmail(email: string): Promise<StoredUserRecord | null>;
  findUserById(userId: string): Promise<StoredUserRecord | null>;
  listAllUsers(): Promise<StoredUserRecord[]>;
  createUser(input: {
    email: string;
    displayName: string;
    passwordHash: string | null;
    role?: UserRole;
  }): Promise<StoredUserRecord>;
  updateUserLastLogin(userId: string, timestamp: string): Promise<void>;
  updateUserRole(userId: string, role: UserRole): Promise<StoredUserRecord | null>;

  createSession(input: {
    tokenHash: string;
    userId: string;
    expiresAt: string;
    userAgent: string;
    ipAddress: string;
  }): Promise<StoredSessionRecord>;
  findValidSessionByTokenHash(tokenHash: string): Promise<StoredSessionRecord | null>;
  listValidSessionsForUser(userId: string, currentSessionId?: string): Promise<ActiveSessionInfo[]>;
  countActiveSessions(userId?: string): Promise<number>;
  deleteSessionById(sessionId: string): Promise<void>;
  deleteAllSessionsForUser(userId: string): Promise<void>;

  findDiscordAccountByUserId(userId: string): Promise<StoredDiscordAccountRecord | null>;
  findDiscordAccountByDiscordId(discordId: string): Promise<StoredDiscordAccountRecord | null>;
  upsertDiscordAccount(record: StoredDiscordAccountRecord): Promise<void>;
  deleteDiscordAccountByUserId(userId: string): Promise<void>;

  saveUserGuilds(userId: string, guilds: ConnectedGuild[], syncedAt: string): Promise<void>;
  getUserGuilds(userId: string): Promise<StoredUserGuildsRecord | null>;
  listAllConnectedGuilds(): Promise<Array<{ userId: string; guild: ConnectedGuild }>>;

  createOAuthState(record: StoredOAuthStateRecord): Promise<void>;
  consumeOAuthState(stateHash: string): Promise<StoredOAuthStateRecord | null>;

  toPublicUser(user: StoredUserRecord): Promise<AuthUser>;
}

const EMPTY_DATA: AuthStoreData = {
  users: [],
  sessions: [],
  discordAccounts: [],
  userGuilds: [],
  oauthStates: [],
};

/**
 * Atomic JSON file-backed AuthStore for Phase 2 local development.
 * Implements the clean AuthStore interface so Phase 3 can swap in
 * PrismaAuthStore (PostgreSQL) without modifying auth routes or security logic.
 */
export class FileAuthStore implements AuthStore {
  private readonly filePath: string;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(dataDir: string) {
    this.filePath = path.join(dataDir, 'auth-store.json');
  }

  private async readData(): Promise<AuthStoreData> {
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<AuthStoreData>;
      return {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
        discordAccounts: Array.isArray(parsed.discordAccounts) ? parsed.discordAccounts : [],
        userGuilds: Array.isArray(parsed.userGuilds) ? parsed.userGuilds : [],
        oauthStates: Array.isArray(parsed.oauthStates) ? parsed.oauthStates : [],
      };
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'ENOENT') {
        return structuredClone(EMPTY_DATA);
      }
      throw error;
    }
  }

  private async mutate<T>(fn: (data: AuthStoreData) => T | Promise<T>): Promise<T> {
    let result!: T;
    const operation = this.writeQueue.then(async () => {
      const data = await this.readData();
      const now = Date.now();
      data.sessions = data.sessions.filter((s) => Date.parse(s.expiresAt) > now);
      data.oauthStates = data.oauthStates.filter((s) => Date.parse(s.expiresAt) > now);

      result = await fn(data);

      await fs.mkdir(path.dirname(this.filePath), { recursive: true });
      const tempPath = `${this.filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
      await fs.writeFile(tempPath, JSON.stringify(data, null, 2), 'utf8');
      await fs.rename(tempPath, this.filePath);
    });

    this.writeQueue = operation.catch(() => undefined);
    await operation;
    return result;
  }

  async findUserByEmail(email: string): Promise<StoredUserRecord | null> {
    const normalized = email.trim().toLowerCase();
    const data = await this.readData();
    return data.users.find((u) => u.email === normalized) ?? null;
  }

  async findUserById(userId: string): Promise<StoredUserRecord | null> {
    const data = await this.readData();
    return data.users.find((u) => u.id === userId) ?? null;
  }

  async listAllUsers(): Promise<StoredUserRecord[]> {
    const data = await this.readData();
    return [...data.users].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createUser(input: {
    email: string;
    displayName: string;
    passwordHash: string | null;
    role?: UserRole;
  }): Promise<StoredUserRecord> {
    const normalizedEmail = input.email.trim().toLowerCase();
    return this.mutate((data) => {
      if (data.users.some((u) => u.email === normalizedEmail)) {
        throw new Error('EMAIL_ALREADY_EXISTS');
      }
      const now = new Date().toISOString();
      const user: StoredUserRecord = {
        id: `usr_${crypto.randomUUID()}`,
        email: normalizedEmail,
        displayName: input.displayName.trim(),
        passwordHash: input.passwordHash,
        role: input.role ?? 'USER',
        createdAt: now,
        lastLoginAt: now,
      };
      data.users.push(user);
      return user;
    });
  }

  async updateUserLastLogin(userId: string, timestamp: string): Promise<void> {
    await this.mutate((data) => {
      const user = data.users.find((u) => u.id === userId);
      if (user) {
        user.lastLoginAt = timestamp;
      }
    });
  }

  async updateUserRole(userId: string, role: UserRole): Promise<StoredUserRecord | null> {
    return this.mutate((data) => {
      const user = data.users.find((u) => u.id === userId);
      if (!user) return null;
      user.role = role;
      return { ...user };
    });
  }

  async createSession(input: {
    tokenHash: string;
    userId: string;
    expiresAt: string;
    userAgent: string;
    ipAddress: string;
  }): Promise<StoredSessionRecord> {
    return this.mutate((data) => {
      const session: StoredSessionRecord = {
        id: `ses_${crypto.randomUUID()}`,
        tokenHash: input.tokenHash,
        userId: input.userId,
        createdAt: new Date().toISOString(),
        expiresAt: input.expiresAt,
        userAgent: input.userAgent.slice(0, 180),
        ipAddress: input.ipAddress,
      };
      data.sessions.push(session);
      return session;
    });
  }

  async findValidSessionByTokenHash(tokenHash: string): Promise<StoredSessionRecord | null> {
    const data = await this.readData();
    const now = Date.now();
    return (
      data.sessions.find((s) => s.tokenHash === tokenHash && Date.parse(s.expiresAt) > now) ?? null
    );
  }

  async listValidSessionsForUser(
    userId: string,
    currentSessionId?: string
  ): Promise<ActiveSessionInfo[]> {
    const data = await this.readData();
    const now = Date.now();
    return data.sessions
      .filter((s) => s.userId === userId && Date.parse(s.expiresAt) > now)
      .map((s) => ({
        id: s.id,
        createdAt: s.createdAt,
        expiresAt: s.expiresAt,
        userAgent: s.userAgent,
        current: s.id === currentSessionId,
      }));
  }

  async countActiveSessions(userId?: string): Promise<number> {
    const data = await this.readData();
    const now = Date.now();
    return data.sessions.filter(
      (s) => Date.parse(s.expiresAt) > now && (!userId || s.userId === userId)
    ).length;
  }

  async deleteSessionById(sessionId: string): Promise<void> {
    await this.mutate((data) => {
      data.sessions = data.sessions.filter((s) => s.id !== sessionId);
    });
  }

  async deleteAllSessionsForUser(userId: string): Promise<void> {
    await this.mutate((data) => {
      data.sessions = data.sessions.filter((s) => s.userId !== userId);
    });
  }

  async findDiscordAccountByUserId(userId: string): Promise<StoredDiscordAccountRecord | null> {
    const data = await this.readData();
    return data.discordAccounts.find((a) => a.userId === userId) ?? null;
  }

  async findDiscordAccountByDiscordId(
    discordId: string
  ): Promise<StoredDiscordAccountRecord | null> {
    const data = await this.readData();
    return data.discordAccounts.find((a) => a.discordId === discordId) ?? null;
  }

  async upsertDiscordAccount(record: StoredDiscordAccountRecord): Promise<void> {
    await this.mutate((data) => {
      const conflict = data.discordAccounts.find(
        (a) => a.discordId === record.discordId && a.userId !== record.userId
      );
      if (conflict) {
        throw new Error('DISCORD_ACCOUNT_LINKED_TO_OTHER_USER');
      }
      data.discordAccounts = data.discordAccounts.filter((a) => a.userId !== record.userId);
      data.discordAccounts.push(record);
    });
  }

  async deleteDiscordAccountByUserId(userId: string): Promise<void> {
    await this.mutate((data) => {
      data.discordAccounts = data.discordAccounts.filter((a) => a.userId !== userId);
      data.userGuilds = data.userGuilds.filter((g) => g.userId !== userId);
    });
  }

  async saveUserGuilds(
    userId: string,
    guilds: ConnectedGuild[],
    syncedAt: string
  ): Promise<void> {
    await this.mutate((data) => {
      data.userGuilds = data.userGuilds.filter((g) => g.userId !== userId);
      data.userGuilds.push({ userId, guilds, syncedAt });
      const account = data.discordAccounts.find((a) => a.userId === userId);
      if (account) {
        account.lastSyncedAt = syncedAt;
      }
    });
  }

  async getUserGuilds(userId: string): Promise<StoredUserGuildsRecord | null> {
    const data = await this.readData();
    return data.userGuilds.find((g) => g.userId === userId) ?? null;
  }

  async listAllConnectedGuilds(): Promise<Array<{ userId: string; guild: ConnectedGuild }>> {
    const data = await this.readData();
    const rows: Array<{ userId: string; guild: ConnectedGuild }> = [];
    for (const rec of data.userGuilds) {
      for (const guild of rec.guilds) {
        rows.push({ userId: rec.userId, guild });
      }
    }
    return rows;
  }

  async createOAuthState(record: StoredOAuthStateRecord): Promise<void> {
    await this.mutate((data) => {
      data.oauthStates.push(record);
    });
  }

  async consumeOAuthState(stateHash: string): Promise<StoredOAuthStateRecord | null> {
    return this.mutate((data) => {
      const now = Date.now();
      const index = data.oauthStates.findIndex(
        (s) => s.stateHash === stateHash && Date.parse(s.expiresAt) > now
      );
      if (index === -1) {
        return null;
      }
      const [found] = data.oauthStates.splice(index, 1);
      return found ?? null;
    });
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
}
