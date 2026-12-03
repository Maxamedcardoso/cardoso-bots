const CLIENT_ID =
  (import.meta.env.VITE_DISCORD_CLIENT_ID as string | undefined)?.trim() || '1577372228650012722';

export const DISCORD_BOT_INVITE_URL = `https://discord.com/oauth2/authorize?client_id=${CLIENT_ID}&permissions=1102124903488&scope=bot+applications.commands`;
