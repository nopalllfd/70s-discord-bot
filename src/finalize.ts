import { Client, GatewayIntentBits, ChannelType } from 'discord.js';
import { config } from './config.js';
import { loadState, saveState } from './state.js';
const state=await loadState();
const client=new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMembers]});
try {
  await client.login(config.token);
  const guild=await client.guilds.fetch(config.guildId);
  await guild.roles.fetch();
  const role=guild.roles.cache.find(r=>r.name==='Management')??await guild.roles.create({name:'Management',permissions:[],reason:'Akses management'});
  state.roles.Management=role.id;
  const managers=['President','Vice President','Sergeant at Arms','Secretary'].map(n=>state.roles[n]!);
  const members=await guild.members.fetch();
  for(const member of members.values()) {
    if(member.user.bot) continue;
    const eligible=managers.some(id=>member.roles.cache.has(id));
    if(eligible&&!member.roles.cache.has(role.id)) await member.roles.add(role);
    if(!eligible&&member.roles.cache.has(role.id)) await member.roles.remove(role);
  }
  const cats=['lobby','announcement','about','registration','logs','general','memberAnnouncement','memberGeneral','management'];
  await guild.channels.setPositions(cats.map((key,position)=>({channel:state.channels[key]!,position})));
  await saveState(state);
  console.log('Role Management dan urutan kategori diperbarui.');
} finally {client.destroy();}
