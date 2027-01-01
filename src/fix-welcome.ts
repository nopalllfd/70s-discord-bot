import { Client, GatewayIntentBits, REST, Routes, ChannelType } from 'discord.js';
import { config } from './config.js';
import { card } from './format.js';
import { loadState, saveState } from './state.js';
const state=await loadState();
const client=new Client({intents:[GatewayIntentBits.Guilds],rest:{timeout:120000}});
try {
  await client.login(config.token);
  const guild=await client.guilds.fetch(config.guildId);
  const rest=new REST({version:'10'}).setToken(config.token);
  const raw=await rest.get(Routes.guild(config.guildId)) as {system_channel_flags:number};
  await rest.patch(Routes.guild(config.guildId),{body:{system_channel_flags:raw.system_channel_flags|1},reason:'Welcome menggunakan pesan bot'});
  for(const [key,title,description,file] of ([
    ['welcome','Selamat datang 👋','Verifikasi nama untuk membuka akses.','discord-welcome-coklat-hd.gif'],
    ['goodbye','Sampai jumpa 👋','Terima kasih sudah bergabung.','discord-goodbye-coklat-hd.gif'],
  ] as const)) {
    const ch=await guild.channels.fetch(state.channels[key]!);
    if(ch?.type!==ChannelType.GuildText) throw Error('Channel tidak ditemukan');
    const messages=await ch.messages.fetch({limit:20});
    const example=messages.find(m=>m.author.id===client.user!.id && m.embeds[0]?.title===title);
    if(example) await example.edit({embeds:[card(title,description).setImage(`attachment://${file}`)],files:[`assets/${file}`]});
  }
  const welcome=await guild.channels.fetch(state.channels.welcome!);
  if(welcome?.type!==ChannelType.GuildText) throw Error('Welcome tidak ditemukan');
  const recent=await welcome.messages.fetch({limit:20});
  const system=recent.find(m=>m.type===7 && m.author.username==='hiks9662');
  if(system) {
    await system.delete();
    const member=await guild.members.fetch(system.author.id).catch(()=>null);
    if(member) {
      state.memberNumbers ??= {};
      state.memberNumbers[member.id]=guild.memberCount;
      await saveState(state);
      await welcome.send({content:`<@${member.id}>`,embeds:[card('Selamat datang 👋',
        `Kamu anggota ke-${guild.memberCount}.\nSilakan verifikasi nama untuk membuka akses.`)
        .setImage('attachment://discord-welcome-coklat-hd.gif')],
        files:['assets/discord-welcome-coklat-hd.gif'],allowedMentions:{users:[member.id]}});
    }
  }
  console.log('Welcome otomatis dimatikan, GIF dipasang, pesan baru dikirim.');
} finally { client.destroy(); }
