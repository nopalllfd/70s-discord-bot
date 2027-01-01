import { Client, GatewayIntentBits, ChannelType, PermissionFlagsBits as P, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { config } from './config.js';
import { loadState, saveState } from './state.js';
import { card } from './format.js';
const state=await loadState();
const client=new Client({intents:[GatewayIntentBits.Guilds],rest:{timeout:120000}});
const modForums:[string,string][]=[
  ['modGraphics','🎨︱mod．graphics'],['modVehicles','🚗︱mod．vehicles'],
  ['modWeapons','🎮︱mod．weapons'],['modSkins','👕︱mod．skins'],
  ['modMaps','🗺️︱mod．maps'],['modSounds','🔊︱mod．sounds'],['modOthers','📦︱mod．others'],
];
try {
  await client.login(config.token);
  const guild=await client.guilds.fetch(config.guildId);
  await guild.channels.fetch();
  await guild.roles.fetch();
  const legacy=guild.roles.cache.filter(r=>['Patched member','Treasure','Documenters','Crew 70s.B.M.C'].includes(r.name)).map(r=>r.id);
  const roles=[...new Set([...Object.values(state.roles),...legacy])];
  async function ensure(key:string,name:string,type:ChannelType.GuildCategory|ChannelType.GuildText|ChannelType.GuildForum,parent?:string) {
    const c=guild.channels.cache.find(c=>c.name===name && c.parentId===(parent??null)) ??
      await guild.channels.create({name,type,...(parent?{parent}:{})});
    state.channels[key]=c.id;
    return c;
  }
  for(const [key,name] of [['tools','Tools'],['modding','Modding']] as const) {
    const cat=await ensure(key,name,ChannelType.GuildCategory);
    if(cat.type!==ChannelType.GuildCategory) throw Error('Kategori tidak cocok');
    await cat.permissionOverwrites.set([
      {id:guild.id,deny:[P.ViewChannel]},
      ...roles.map(id=>({id,allow:[P.ViewChannel,P.ReadMessageHistory,P.SendMessages,P.CreatePublicThreads,P.SendMessagesInThreads]})),
    ]);
  }
  const info=await ensure('toolsInfo','ℹ️︱information',ChannelType.GuildText,state.channels.tools);
  await ensure('shortlink','🔗︱bypass．shortlink',ChannelType.GuildText,state.channels.tools);
  const upload=await ensure('uploadMod','📤︱upload．mod',ChannelType.GuildText,state.channels.modding);
  for(const [key,name] of modForums) await ensure(key,name,ChannelType.GuildForum,state.channels.modding);
  for(const key of ['toolsInfo','shortlink','uploadMod',...modForums.map(([key])=>key)]) {
    const c=await guild.channels.fetch(state.channels[key]!);
    if(c && 'lockPermissions' in c) await c.lockPermissions();
  }
  for(const key of ['toolsInfo','uploadMod']) {
    const c=await guild.channels.fetch(state.channels[key]!);
    if(c && 'permissionOverwrites' in c) {
      await c.permissionOverwrites.edit(guild.id,{SendMessages:false});
      for(const id of roles) await c.permissionOverwrites.edit(id,{SendMessages:false});
    }
  }
  if(info.type===ChannelType.GuildText) {
    const messages=await info.messages.fetch({limit:20});
    if(!messages.some(m=>m.author.id===client.user!.id && m.embeds[0]?.title==='Tools 70s B.M.C.'))
      await info.send({embeds:[card('Tools 70s B.M.C.','Gunakan `/resolve-link` di channel bypass shortlink. Hasilnya tampil untuk semua orang.')]});
  }
  if(upload.type===ChannelType.GuildText) {
    const messages=await upload.messages.fetch({limit:20});
    if(!messages.some(m=>m.author.id===client.user!.id && m.embeds[0]?.title==='Upload mod'))
      await upload.send({embeds:[card('Upload mod','Tekan tombol Upload Mod, pilih kategori, lalu isi file dan deskripsi di form.')],
        components:[new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder()
          .setCustomId('mod:upload').setLabel('Upload Mod').setStyle(ButtonStyle.Primary))]});
  }
  await saveState(state);
  console.log('Tools dan Modding tersedia.');
} finally {client.destroy();}
