import { Client, GatewayIntentBits, ChannelType } from 'discord.js';
import { config } from './config.js';
import { loadState } from './state.js';
import { card } from './format.js';
const state=await loadState();
const client=new Client({intents:[GatewayIntentBits.Guilds]});
try {
  await client.login(config.token);
  const edits: Record<string,{title:string,description:string,color?:number}> = {
    welcome:{title:'Selamat datang',description:'Silakan verifikasi nama untuk membuka akses.'},
    goodbye:{title:'Sampai jumpa',description:'Terima kasih sudah bergabung.'},
    verification:{title:'Verifikasi',description:'Isi first name dan last name melalui tombol di bawah.'},
    request:{title:'Approach',description:'Ajukan pendaftaran saat status dibuka.'},
    status:{title:'Status approach',description:state.open?'Pendaftaran dibuka.':'Pendaftaran ditutup.',color:state.open?0x2e7d32:0x9c3030},
    panelApproach:{title:'Panel approach',description:'Buka atau tutup pendaftaran.'},
    panelMember:{title:'Panel member',description:'Kelola anggota, moderasi, dan surname.'},
    panelRank:{title:'Panel rank',description:'Naikkan atau turunkan rank satu tingkat.'},
    structure:{title:'Struktur 70s B.M.C.',description:['President','Vice President','Sergeant at Arms','Secretary','Treasurer','Road Captain','Full Patch Member','Prospect'].map(n=>`<@&${state.roles[n]}>`).join('\n')},
  };
  for(const [key,format] of Object.entries(edits)) {
    const ch=await client.channels.fetch(state.channels[key]!);
    if(ch?.type!==ChannelType.GuildText) continue;
    const messages=await ch.messages.fetch({limit:30});
    const m=messages.find(m=>m.author.id===client.user!.id && (
      (key==='welcome' && m.content==='Selamat datang di 70s B.M.C.') ||
      (key==='goodbye' && m.content==='Terima kasih sudah bergabung. Sampai jumpa.') ||
      (key==='verification' && m.content.startsWith('Verifikasi nama')) ||
      (key==='request' && m.content.startsWith('Tekan tombol')) ||
      (key==='status' && ['Approach dibuka.','Approach ditutup.'].includes(m.content)) ||
      (key==='structure' && m.content.startsWith('**Struktur')) ||
      (key.startsWith('panel') && m.content.startsWith('Panel'))
    ));
    if(!m) {console.log('Tidak ditemukan:',key);continue;}
    await m.edit({content:'',embeds:[card(format.title,format.description,format.color)],components:m.components});
    console.log('Embed:',key);
  }
} finally {client.destroy();}
