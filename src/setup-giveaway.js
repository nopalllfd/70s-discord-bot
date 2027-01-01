import 'dotenv/config';
import { REST, Routes } from 'discord.js';
import { configure } from './giveaway-store.js';
const guild=process.env.DISCORD_GUILD_ID;
const rest=new REST({version:'10'}).setToken(process.env.DISCORD_TOKEN);
const roles=await rest.get(Routes.guildRoles(guild));
const role=roles.find(r=>r.name==='Giveaway Winner') ??
  await rest.post(Routes.guildRoles(guild),{body:{name:'Giveaway Winner',permissions:'0',hoist:true},reason:'Role pemenang giveaway'});
const channels=await rest.get(Routes.guildChannels(guild));
const channel=channels.find(c=>c.name.includes('giveaway')&&c.type===0);
if(!channel) throw Error('Channel giveaway tidak ditemukan.');
await configure(guild,{channelId:channel.id,roleId:role.id});
console.log('Giveaway channel',channel.id,'winner role',role.id);
