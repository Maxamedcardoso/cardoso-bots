import { getBotBySlug } from '@cardoso/shared';
import { SlashCommandBuilder } from 'discord.js';
import type { BotModulePlugin } from '../registry/types.js';

export function createGamingModulePlugin(): BotModulePlugin {
  const definition = getBotBySlug('cardoso-gaming')!;

  const rankCommand = new SlashCommandBuilder()
    .setName('rank')
    .setDescription('CARDOSO GAMING — Check XP, level, and unlocked server achievements')
    .addUserOption((opt) =>
      opt.setName('user').setDescription('Member to inspect (defaults to yourself)').setRequired(false)
    )
    .toJSON();

  const leaderboardCommand = new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription('CARDOSO GAMING — Show top active members in this server')
    .toJSON();

  const challengeCommand = new SlashCommandBuilder()
    .setName('challenge')
    .setDescription('CARDOSO GAMING — Create or list community XP challenges')
    .addSubcommand((sub) =>
      sub
        .setName('create')
        .setDescription('Launch a community challenge (Manage Server required)')
        .addStringOption((opt) =>
          opt.setName('title').setDescription('Challenge title').setRequired(true)
        )
        .addIntegerOption((opt) =>
          opt
            .setName('goal')
            .setDescription('Target message/activity goal')
            .setMinValue(5)
            .setMaxValue(100000)
            .setRequired(true)
        )
        .addRoleOption((opt) =>
          opt.setName('reward').setDescription('Optional reward role').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('list').setDescription('List active challenges in this server')
    )
    .toJSON();

  return {
    id: definition.id,
    definition,
    commandNames: ['rank', 'leaderboard', 'challenge'],
    commandsJson: [rankCommand, leaderboardCommand, challengeCommand],

    async handleMessage(event, ctx) {
      const modState = await ctx.store.getGuildModule(event.guildId, definition.id);
      const cooldownSeconds = Number(modState?.config.xpCooldownSeconds ?? 60);
      const levelUpAnnouncements = modState?.config.levelUpAnnouncements !== false;

      const result = await ctx.featureStore.awardXp({
        guildId: event.guildId,
        discordUserId: event.authorId,
        username: event.authorUsername,
        xpDelta: 20,
        cooldownSeconds,
      });

      if (result.awarded && result.leveledUp && levelUpAnnouncements) {
        await event.sendChannelNotice?.(
          `🏆 Congratulations <@${event.authorId}>! You reached **Level ${result.profile.level}** (${result.profile.xp} XP)!`
        );
      }
    },

    async handleCommand(interaction, ctx) {
      const guildId = interaction.guildId!;
      const cmd = interaction.commandName.toLowerCase();

      if (cmd === 'rank') {
        const target = interaction.getUserOption('user') ?? {
          id: interaction.userId,
          username: interaction.username,
        };
        const profile = await ctx.featureStore.getGamingProfile(guildId, target.id);
        if (!profile) {
          await interaction.reply({
            content: `**${target.username}** has not earned XP in this server yet. Start chatting to level up!`,
            ephemeral: true,
          });
          return;
        }
        const badges = profile.achievements.length > 0 ? profile.achievements.join(', ') : 'None yet';
        await interaction.reply({
          content: [
            `🏆 **${profile.username} — Server Rank**`,
            `• Level: **${profile.level}** | XP: **${profile.xp}** | Counted Messages: **${profile.messagesCount}**`,
            `• Achievements: ${badges}`,
          ].join('\n'),
          ephemeral: false,
        });
        return;
      }

      if (cmd === 'leaderboard') {
        const top = await ctx.featureStore.getLeaderboard(guildId, 10);
        if (top.length === 0) {
          await interaction.reply({
            content: 'No leaderboard activity recorded for this server yet.',
            ephemeral: true,
          });
          return;
        }
        const lines = top.map(
          (p, i) => `**#${i + 1}** ${p.username} — Level **${p.level}** (${p.xp} XP)`
        );
        await interaction.reply({
          content: [`🏆 **${interaction.guildName ?? 'Server'} Leaderboard**`, ...lines].join('\n'),
          ephemeral: false,
        });
        return;
      }

      if (cmd === 'challenge') {
        const sub = interaction.getSubcommand();
        if (sub === 'create') {
          if (!interaction.hasManageGuildPermission) {
            await interaction.reply({
              content: 'Permission denied: Manage Server permission is required to create challenges.',
              ephemeral: true,
            });
            return;
          }
          const title = interaction.getStringOption('title')?.trim() ?? 'Community Sprint';
          const goal = interaction.getIntegerOption('goal') ?? 50;
          const rewardRoleId = interaction.getRoleIdOption('reward');
          const created = await ctx.featureStore.createChallenge({
            guildId,
            title,
            goalMessages: goal,
            rewardRoleId,
            createdBy: interaction.userId,
          });
          await interaction.reply({
            content: `🎯 Challenge **${created.title}** (\`${created.id}\`) created! Goal: **${created.goalMessages}** messages.${
              created.rewardRoleId ? ` Reward: <@&${created.rewardRoleId}>` : ''
            }`,
            ephemeral: false,
          });
          return;
        }

        const list = await ctx.featureStore.listChallenges(guildId);
        if (list.length === 0) {
          await interaction.reply({
            content: 'No active community challenges in this server yet.',
            ephemeral: true,
          });
          return;
        }
        const lines = list.map((c) => `• **${c.title}** (\`${c.id}\`) — Goal: ${c.goalMessages}`);
        await interaction.reply({
          content: [`🎯 **Active Challenges (${list.length})**`, ...lines].join('\n'),
          ephemeral: true,
        });
      }
    },
  };
}
