import {Client,GatewayIntentBits,ChannelType,PermissionFlagsBits as P} from 'discord.js';
import {config} from './config.js';
import {loadState,saveState} from './state.js';
const state=await loadState();const client=new Client({intents:[GatewayIntentBits.Guilds]});
try {
 await client.login(config.token);const guild=await client.guilds.fetch(config.guildId);await guild.channels.fetch();await guild.roles.fetch();
 const memberRoles=['President','Vice President','Sergeant at Arms','Secretary','Treasurer','Road Captain','Full Patch Member'].map(n=>state.roles[n]).filter(Boolean);
 const botId=client.user.id;
 let category=guild.channels.cache.get(state.channels.prospect)??guild.channels.cache.find(c=>c.type===ChannelType.GuildCategory&&c.name==='Prospect');
 const access=[{id:guild.id,deny:[P.ViewChannel]},{id:botId,allow:[P.ViewChannel,P.SendMessages,P.ReadMessageHistory,P.ManageChannels,P.ManageThreads]},...[...memberRoles,state.roles.Prospect].map(id=>({id,allow:[P.ViewChannel,P.SendMessages,P.ReadMessageHistory,P.CreatePublicThreads,P.SendMessagesInThreads]}))];
 if(!category)category=await guild.channels.create({name:'Prospect',type:ChannelType.GuildCategory,permissionOverwrites:access});
 else await category.permissionOverwrites.set(access);
 state.channels.prospect=category.id;
 for(const [key,name] of [['prospectChat','💬︱prospect．chat'],['prospectGallery','📷︱prospect．gallery']]){
  let c=guild.channels.cache.get(state.channels[key])??guild.channels.cache.find(c=>c.parentId===category.id&&c.name===name);
  if(!c)c=await guild.channels.create({name,type:ChannelType.GuildText,parent:category.id,permissionOverwrites:access});
  else await c.lockPermissions();state.channels[key]=c.id;
 }
 await saveState(state);
 for(const key of ['memberAnnouncement','memberGeneral']){
  const cat=guild.channels.cache.get(state.channels[key]);if(cat?.type!==ChannelType.GuildCategory)throw Error('Kategori member tidak ditemukan '+key);
  for(const c of [cat,...cat.children.cache.values()]){
   if(!('permissionOverwrites' in c))continue;
   await c.permissionOverwrites.edit(guild.id,{ViewChannel:false});
   for(const role of guild.roles.cache.values()){
    if(role.id===guild.id||memberRoles.includes(role.id)||role.managed)continue;
    const overwrite=c.permissionOverwrites.cache.get(role.id);
    if(overwrite?.allow.has(P.ViewChannel))await c.permissionOverwrites.edit(role,{ViewChannel:null});
   }
   for(const id of [state.roles.Prospect,state.roles.Hangaround])await c.permissionOverwrites.edit(id,{ViewChannel:false});
   for(const id of memberRoles)await c.permissionOverwrites.edit(id,{ViewChannel:true});
   for(const overwrite of c.permissionOverwrites.cache.values())if(overwrite.type===1&&overwrite.id!==botId&&overwrite.allow.has(P.ViewChannel))await c.permissionOverwrites.edit(overwrite.id,{ViewChannel:null});
  }
 }
 console.log('Kategori Prospect dan akses Member selesai.');
}finally{client.destroy();}
