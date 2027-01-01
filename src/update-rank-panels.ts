import { Client, GatewayIntentBits, ChannelType, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { config } from './config.js';
import { loadState, saveState } from './state.js';
import { card } from './format.js';
const state=await loadState();
const client=new Client({intents:[GatewayIntentBits.Guilds]});
const btn=(id:string,label:string,style=ButtonStyle.Secondary)=>new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
const row=(...items:ButtonBuilder[])=>new ActionRowBuilder<ButtonBuilder>().addComponents(items);
try {
  await client.login(config.token);
  const guild=await client.guilds.fetch(config.guildId);
  await guild.channels.fetch();
  async function ensure(key:string,name:string,parent:string) {
    const c=guild.channels.cache.find(c=>c.name===name && c.parentId===parent) ??
      await guild.channels.create({name,type:ChannelType.GuildText,parent});
    if(c.type!==ChannelType.GuildText) throw Error('Channel teks diperlukan');
    state.channels[key]=c.id;
    if ('lockPermissions' in c) await c.lockPermissions();
    return c;
  }
  await ensure('rank','📈︱log．rank',state.channels.logs!);
  const panelRank=await ensure('panelRank','📊︱panel．rank',state.channels.management!);
  await ensure('managementChat','💬︱management．chat',state.channels.management!);
  const panel=await guild.channels.fetch(state.channels.panelMember!);
  if(panel?.type!==ChannelType.GuildText) throw Error('Panel member tidak ditemukan');
  const messages=await panel.messages.fetch({limit:20});
  const existing=messages.find(m=>m.author.id===client.user!.id && m.embeds[0]?.title==='Tambah member');
  const memberPanel={
    embeds:[card('Panel member','Pilih tindakan, lalu pilih anggota.')],
    components:[
      row(btn('manual','Add member'),btn('surname','Surname')),
      row(btn('warn1','Warn 1'),btn('warn2','Warn 2'),btn('unwarn','Lepas warn')),
      row(btn('kick','Kick',ButtonStyle.Danger),btn('blacklist','Blacklist',ButtonStyle.Danger),btn('unblacklist','Unblacklist')),
    ],
  };
  if(existing) await existing.edit(memberPanel);
  else await panel.send(memberPanel);
  if(panelRank.type!==ChannelType.GuildText) throw Error('Panel rank bukan channel teks');
  const rankMessages=await panelRank.messages.fetch({limit:10});
  const rankPanel={embeds:[card('Panel rank','Naikkan, turunkan, atau pilih rank tujuan. Perubahan dicatat di log rank.')],
    components:[row(btn('uprank','Uprank',ButtonStyle.Success),btn('downrank','Downrank',ButtonStyle.Danger),btn('setrank','Set Rank'))]};
  const existingRank=rankMessages.find(m=>m.author.id===client.user!.id && m.embeds[0]?.title==='Panel rank');
  if(existingRank) await existingRank.edit(rankPanel); else await panelRank.send(rankPanel);
  for(const key of ['panelModeration','panelSurname']) {
    const old=await guild.channels.fetch(state.channels[key]!);
    if(old?.type===ChannelType.GuildText) await old.delete('Panel digabung ke panel member');
    delete state.channels[key];
  }
  await saveState(state);
  console.log('Panel member digabung, panel rank dan management chat dibuat.');
} finally {client.destroy();}
