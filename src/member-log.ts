import { EmbedBuilder, type GuildMember, type User } from 'discord.js';
import { card } from './format.js';

type Detail = [string, string];
export function memberLog(title: string, summary: string, details: Detail[], description: string, color = 0x6f3b23): EmbedBuilder {
  const lines = details.map(([label,value])=>`> **${label}** ${value}`).join('\n');
  return card(`70S B.M.C. — ${title}`,`${summary}\n\n**DETAIL ANGGOTA**\n${lines}\n\n**Keterangan**\n${description}`,color);
}
export const memberName = (member: GuildMember) => `${member.displayName} | <@${member.id}>`;
export const actorName = (actor: User) => `<@${actor.id}>`;
