import { Client, GatewayIntentBits, ChannelType } from 'discord.js';
import { config } from './config.js';
import { loadState, saveState } from './state.js';
import { readLedger, storageEmbed, cashFlowEmbed } from './finance.js';
const state=await loadState();
const client=new Client({intents:[GatewayIntentBits.Guilds]});
try {
  await client.login(config.token);
  const guild=await client.guilds.fetch(config.guildId);
  const cash=await guild.channels.fetch('1587482134178828489');
  const storage=await guild.channels.fetch('1587481913172558004');
  if(cash?.type!==ChannelType.GuildText || storage?.type!==ChannelType.GuildText) throw Error('Channel keuangan tidak ditemukan');
  if(cash.name!=='💰︱cash．flow') await cash.setName('💰︱cash．flow');
  state.channels.cashFlow=cash.id;
  state.channels.storage=storage.id;
  const ledger=await readLedger();
  const panel={
    embeds:[cashFlowEmbed(ledger)],
    components:[],
  };
  const cashMessages=await cash.messages.fetch({limit:30});
  const existingCash=cashMessages.find(m=>m.author.id===client.user!.id && m.embeds[0]?.title==='Cash Flow 70s B.M.C.');
  if(existingCash) await existingCash.edit(panel); else await cash.send(panel);
  const storageMessages=await storage.messages.fetch({limit:30});
  const existingStorage=storageMessages.find(m=>m.author.id===client.user!.id && m.embeds[0]?.title==='Storage 70s B.M.C.');
  if(existingStorage) await existingStorage.edit({embeds:[storageEmbed(ledger)]});
  else await storage.send({embeds:[storageEmbed(ledger)]});
  await saveState(state);
  console.log('Cash flow dan storage siap.');
} finally {client.destroy();}
