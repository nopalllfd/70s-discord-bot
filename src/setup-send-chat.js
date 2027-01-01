import {Client,GatewayIntentBits,ChannelType} from 'discord.js';
import {config} from './config.js';
import {loadState,saveState} from './state.js';
import {sendChatPanel} from './send-chat.js';
const state=await loadState();const client=new Client({intents:[GatewayIntentBits.Guilds]});
try{
 await client.login(config.token);const guild=await client.guilds.fetch(config.guildId);
 const parent=await guild.channels.fetch(state.channels.management);
 let channel=state.channels.panelSendChat?await guild.channels.fetch(state.channels.panelSendChat).catch(()=>null):null;
 if(!channel){channel=await guild.channels.create({name:'📨︱panel．send-chat',type:ChannelType.GuildText,parent:parent.id,permissionOverwrites:parent.permissionOverwrites.cache.map(o=>({id:o.id,type:o.type,allow:o.allow.bitfield,deny:o.deny.bitfield}))});state.channels.panelSendChat=channel.id;await saveState(state);}
 const messages=await channel.messages.fetch({limit:30});const old=messages.find(m=>m.author.id===client.user.id&&m.components.some(r=>r.components.some(c=>c.customId==='sendchat:open')));
 if(old)await old.edit(sendChatPanel());else await channel.send(sendChatPanel());console.log('Panel Send Chat siap.');
}finally{client.destroy();}
