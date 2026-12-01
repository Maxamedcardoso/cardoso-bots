import type { ConnectedGuild, GuildAccessRole } from '@cardoso/shared';

export const DISCORD_PERMISSION_ADMINISTRATOR = 1n << 3n; // 0x8
export const DISCORD_PERMISSION_MANAGE_GUILD = 1n << 5n; // 0x20

export interface DiscordRawGuild {
  id: string;
  name: string;
  icon: string | null;
  owner: boolean;
  permissions: string;
}

export interface GuildPermissionEvaluation {
  hasAdministrator: boolean;
  hasManageGuild: boolean;
  canManageBots: boolean;
  accessRole: GuildAccessRole | null;
}

export function evaluateGuildPermissions(
  permissionsBitfield: string,
  isOwner: boolean
): GuildPermissionEvaluation {
  let bits = 0n;
  try {
    bits = BigInt(permissionsBitfield || '0');
  } catch {
    bits = 0n;
  }

  const hasAdministrator = (bits & DISCORD_PERMISSION_ADMINISTRATOR) !== 0n;
  const hasManageGuild = (bits & DISCORD_PERMISSION_MANAGE_GUILD) !== 0n;
  const canManageBots = isOwner || hasAdministrator || hasManageGuild;

  let accessRole: GuildAccessRole | null = null;
  if (isOwner) {
    accessRole = 'OWNER';
  } else if (hasAdministrator) {
    accessRole = 'ADMINISTRATOR';
  } else if (hasManageGuild) {
    accessRole = 'MANAGER';
  }

  return {
    hasAdministrator,
    hasManageGuild,
    canManageBots,
    accessRole,
  };
}

export function buildDiscordGuildIconUrl(guildId: string, iconHash: string | null): string | null {
  if (!iconHash) return null;
  const extension = iconHash.startsWith('a_') ? 'gif' : 'png';
  return `https://cdn.discordapp.com/icons/${guildId}/${iconHash}.${extension}?size=128`;
}

export function filterManageableGuilds(
  rawGuilds: DiscordRawGuild[],
  syncedAt = new Date().toISOString()
): ConnectedGuild[] {
  const manageable: ConnectedGuild[] = [];

  for (const guild of rawGuilds) {
    const evalResult = evaluateGuildPermissions(guild.permissions, Boolean(guild.owner));
    if (!evalResult.canManageBots || !evalResult.accessRole) {
      continue;
    }

    manageable.push({
      guildId: guild.id,
      name: guild.name,
      iconUrl: buildDiscordGuildIconUrl(guild.id, guild.icon),
      owner: Boolean(guild.owner),
      permissionsBitfield: guild.permissions,
      hasAdministrator: evalResult.hasAdministrator,
      hasManageGuild: evalResult.hasManageGuild,
      accessRole: evalResult.accessRole,
      syncedAt,
    });
  }

  return manageable.sort((a, b) => a.name.localeCompare(b.name));
}
