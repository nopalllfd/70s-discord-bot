import { Client, GatewayIntentBits, ChannelType, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { config } from './config.js';
import { loadState } from './state.js';
import { card } from './format.js';
const state=await loadState();
const client=new Client({intents:[GatewayIntentBits.Guilds]});
try {
  await client.login(config.token);
  const guild=await client.guilds.fetch(config.guildId);
  const ch=await guild.channels.fetch(state.channels.uploadMod!);
  if(ch?.type!==ChannelType.GuildText) throw Error('Channel upload mod tidak tersedia');
  await guild.roles.fetch();
  for(const id of Object.values(state.roles)) await ch.permissionOverwrites.edit(id,{SendMessages:false});
  for(const role of guild.roles.cache.values()) if(['Patched member','Treasure','Documenters','Crew 70s.B.M.C'].includes(role.name))
    await ch.permissionOverwrites.edit(role.id,{SendMessages:false});
  const messages=await ch.messages.fetch({limit:30});
  const old=messages.find(m=>m.author.id===client.user!.id && m.embeds[0]?.title==='Upload mod');
  const panel={embeds:[card('Upload mod','Tekan tombol, pilih kategori, lalu isi file dan deskripsi di form.')],
    components:[new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId('mod:upload').setLabel('Upload Mod').setStyle(ButtonStyle.Primary))]};
  if(old) await old.edit(panel); else await ch.send(panel);
  console.log('Panel upload mod menggunakan tombol.');
} finally {client.destroy();}
