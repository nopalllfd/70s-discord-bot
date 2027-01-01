import { Client, GatewayIntentBits, ChannelType, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits as P } from 'discord.js';
import { config } from './config.js';
import { loadState } from './state.js';
const state=await loadState();
const client=new Client({intents:[GatewayIntentBits.Guilds]});
const row=(...buttons:ButtonBuilder[])=>new ActionRowBuilder<ButtonBuilder>().addComponents(buttons);
const btn=(id:string,label:string,style=ButtonStyle.Secondary)=>new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
try {
  await client.login(config.token);
  const guild=await client.guilds.fetch(config.guildId);
  const get=async(key:string)=>{
    const c=await guild.channels.fetch(state.channels[key]!);
    if(c?.type!==ChannelType.GuildText) throw Error(key);
    return c;
  };
  const request=await get('request');
  await request.permissionOverwrites.edit(state.roles.Civil!,{ViewChannel:true,SendMessages:false,SendMessagesInThreads:true});
  for(const n of ['President','Vice President','Sergeant at Arms','Secretary'])
    await request.permissionOverwrites.edit(state.roles[n]!,{ViewChannel:true,ManageThreads:true,SendMessagesInThreads:true});
  for(const key of ['memberAnnouncement','memberGeneral']) {
    const c=await guild.channels.fetch(state.channels[key]!);
    if(c?.type===ChannelType.GuildCategory) {
      await c.permissionOverwrites.delete(state.roles.Civil!);
      const memberRoles=['President','Vice President','Sergeant at Arms','Secretary','Treasurer','Road Captain','Full Patch Member','Prospect'];
      for(const n of memberRoles) await c.permissionOverwrites.edit(state.roles[n]!,{ViewChannel:true});
      for(const child of c.children.cache.values()) if('lockPermissions' in child) await child.lockPermissions();
    }
  }
  await (await get('welcome')).send({content:'Selamat datang di 70s B.M.C.',files:['assets/discord-welcome-coklat-hd.gif']});
  await (await get('goodbye')).send({content:'Terima kasih sudah bergabung. Sampai jumpa.',files:['assets/discord-goodbye-coklat-hd.gif']});
  await (await get('verification')).send({content:'Verifikasi nama untuk membuka akses server.',components:[row(btn('verify','Verifikasi',ButtonStyle.Primary))]});
  await (await get('request')).send({content:'Tekan tombol untuk mengajukan approach saat pendaftaran dibuka.',components:[row(btn('approach','Approach',ButtonStyle.Primary))]});
  await (await get('status')).send(state.open?'Approach dibuka.':'Approach ditutup.');
  await (await get('panelApproach')).send({content:'Panel approach',components:[row(btn('open','Open',ButtonStyle.Success),btn('close','Close',ButtonStyle.Danger))]});
  await (await get('panelMember')).send({content:'Panel anggota',components:[
    row(btn('manual','Add member'),btn('surname','Surname')),
    row(btn('warn1','Warn 1'),btn('warn2','Warn 2'),btn('unwarn','Lepas warn')),
    row(btn('kick','Kick',ButtonStyle.Danger),btn('blacklist','Blacklist',ButtonStyle.Danger),btn('unblacklist','Unblacklist')),
  ]});
  await (await get('panelRank')).send({content:'Panel rank',components:[row(btn('uprank','Uprank',ButtonStyle.Success),btn('downrank','Downrank',ButtonStyle.Danger))]});
  await (await get('structure')).send({content:'**Struktur 70s B.M.C.**\n'+
    ['President','Vice President','Sergeant at Arms','Secretary','Treasurer','Road Captain','Full Patch Member','Prospect']
      .map(n=>`<@&${state.roles[n]}>`).join('\n'),allowedMentions:{parse:[]}});
  console.log('Panel, GIF, dan struktur diterbitkan.');
} finally {client.destroy();}
