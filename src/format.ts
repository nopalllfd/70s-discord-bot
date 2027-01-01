import { EmbedBuilder } from 'discord.js';

export function card(title: string, description: string, color = 0x6f3b23) {
  return new EmbedBuilder().setTitle(title).setDescription(description).setColor(color);
}
