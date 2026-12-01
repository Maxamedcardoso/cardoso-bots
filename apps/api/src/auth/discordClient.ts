import type { DiscordRawGuild } from './permissions.js';

const DISCORD_API_BASE = 'https://discord.com/api/v10';
const DISCORD_OAUTH_AUTHORIZE = 'https://discord.com/oauth2/authorize';

export interface DiscordOAuthCredentials {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export interface DiscordTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token?: string;
  scope: string;
}

export interface DiscordUserProfile {
  id: string;
  username: string;
  global_name: string | null;
  avatar: string | null;
  email?: string | null;
  verified?: boolean;
}

export interface DiscordOAuthClient {
  buildAuthorizeUrl(creds: DiscordOAuthCredentials, state: string): string;
  exchangeCode(creds: DiscordOAuthCredentials, code: string): Promise<DiscordTokenResponse>;
  refreshToken(creds: DiscordOAuthCredentials, refreshToken: string): Promise<DiscordTokenResponse>;
  fetchCurrentUser(accessToken: string): Promise<DiscordUserProfile>;
  fetchCurrentUserGuilds(accessToken: string): Promise<DiscordRawGuild[]>;
}

export function buildDiscordAvatarUrl(discordId: string, avatarHash: string | null): string | null {
  if (!avatarHash) return null;
  const ext = avatarHash.startsWith('a_') ? 'gif' : 'png';
  return `https://cdn.discordapp.com/avatars/${discordId}/${avatarHash}.${ext}?size=128`;
}

export class LiveDiscordOAuthClient implements DiscordOAuthClient {
  buildAuthorizeUrl(creds: DiscordOAuthCredentials, state: string): string {
    const params = new URLSearchParams({
      client_id: creds.clientId,
      redirect_uri: creds.redirectUri,
      response_type: 'code',
      scope: 'identify email guilds',
      state,
      prompt: 'consent',
    });
    return `${DISCORD_OAUTH_AUTHORIZE}?${params.toString()}`;
  }

  async exchangeCode(creds: DiscordOAuthCredentials, code: string): Promise<DiscordTokenResponse> {
    const body = new URLSearchParams({
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      grant_type: 'authorization_code',
      code,
      redirect_uri: creds.redirectUri,
    });

    const response = await fetch(`${DISCORD_API_BASE}/oauth2/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    });

    if (!response.ok) {
      throw new Error(`Discord token exchange failed (HTTP ${response.status}).`);
    }

    return (await response.json()) as DiscordTokenResponse;
  }

  async refreshToken(
    creds: DiscordOAuthCredentials,
    refreshToken: string
  ): Promise<DiscordTokenResponse> {
    const body = new URLSearchParams({
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    });

    const response = await fetch(`${DISCORD_API_BASE}/oauth2/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    });

    if (!response.ok) {
      throw new Error(`Discord token refresh failed (HTTP ${response.status}).`);
    }

    return (await response.json()) as DiscordTokenResponse;
  }

  async fetchCurrentUser(accessToken: string): Promise<DiscordUserProfile> {
    const response = await fetch(`${DISCORD_API_BASE}/users/@me`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch Discord user profile (HTTP ${response.status}).`);
    }

    return (await response.json()) as DiscordUserProfile;
  }

  async fetchCurrentUserGuilds(accessToken: string): Promise<DiscordRawGuild[]> {
    const response = await fetch(`${DISCORD_API_BASE}/users/@me/guilds`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch Discord guilds (HTTP ${response.status}).`);
    }

    return (await response.json()) as DiscordRawGuild[];
  }
}
