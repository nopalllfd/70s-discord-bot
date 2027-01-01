import { randomInt, randomUUID } from 'node:crypto';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder, PermissionFlagsBits, StringSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle } from 'discord.js';
import * as db from './giveaway-store.js';

const statuses=['ACTIVE','ENDED','CANCELLED'];
const privateReply=content=>({content,ephemeral:true});
const pick=(items,count)=>{
  const pool=[...items], chosen=[];
  while(pool.length && chosen.length<count) chosen.push(pool.splice(randomInt(pool.length),1)[0]);
  return chosen;
};
export function durationMs(value) {
  const match=/^(\d+)(m|h|d|w)$/.exec(value??'');
  if(!match) throw Error('Durasi harus seperti 30m, 2h, atau 3d.');
  const units={m:60000,h:3600000,d:86400000,w:604800000};
  const ms=Number(match[1])*units[match[2]];
  if(!Number.isSafeInteger(ms)||ms<60000||ms>365*86400000) throw Error('Durasi antara 1 menit dan 365 hari.');
  return ms;
}
const buttons=(id,disabled=false)=>[new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId('give:join:'+id).setLabel('Join Giveaway').setStyle(ButtonStyle.Success).setDisabled(disabled),
  new ButtonBuilder().setCustomId('give:leave:'+id).setLabel('Leave').setStyle(ButtonStyle.Secondary).setDisabled(disabled),
)];
const embed=g=>new EmbedBuilder().setColor(g.status==='ACTIVE'?0x6f3b23:0x666666)
  .setTitle('🎁 '+g.name).setDescription(g.description)
  .addFields({name:'Status',value:g.status,inline:true},{name:'Pemenang',value:String(g.winnerCount),inline:true},
    {name:'Peserta',value:String(g.participants.length),inline:true},
    {name:'Berakhir',value:'<t:'+Math.floor(g.endsAt/1000)+':R>'})
  .setFooter({text:'70s B.M.C. · Giveaway'});
const result=g=>({content:g.winners.map(id=>'<@'+id+'>').join(' ')||undefined,
  embeds:[new EmbedBuilder().setColor(0x6f3b23).setTitle('Giveaway berakhir — '+g.name)
  .setDescription(g.description+'\n\n**Pemenang**\n'+(g.winners.map(id=>'<@'+id+'>').join('\n')||'Tidak ada peserta yang memenuhi syarat.'))],
  allowedMentions:{users:g.winners}});
const select=(id,options,placeholder)=>[new ActionRowBuilder().addComponents(
  new StringSelectMenuBuilder().setCustomId(id).setPlaceholder(placeholder).addOptions(options)
)];
const operations=['info','edit','end','cancel','participants','reroll'];
async function picker(guild,op,page=0) {
  if(!operations.includes(op)) throw Error('Tindakan tidak valid.');
  const all=(await db.list(guild)).filter(g=>op==='reroll'?g.status==='ENDED':
    ['edit','end','cancel'].includes(op)?g.status==='ACTIVE':true).sort((a,b)=>b.endsAt-a.endsAt);
  if(!all.length) return {content:'Tidak ada giveaway yang sesuai.',components:[]};
  const pages=Math.ceil(all.length/25);
  page=Math.max(0,Math.min(page,pages-1));
  const components=select('give:choose:'+op,all.slice(page*25,page*25+25).map(g=>({
    label:g.name.slice(0,100),value:g.id,description:g.status+' · '+new Date(g.endsAt).toLocaleDateString('id-ID')
  })),'Pilih giveaway');
  if(pages>1) components.push(new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('give:page:'+op+':'+(page-1)).setLabel('Sebelumnya').setStyle(ButtonStyle.Secondary).setDisabled(page===0),
    new ButtonBuilder().setCustomId('give:page:'+op+':'+(page+1)).setLabel('Berikutnya').setStyle(ButtonStyle.Secondary).setDisabled(page===pages-1)
  ));
  return {content:'Pilih giveaway · '+(page+1)+'/'+pages,components};
}
function editModal(g) {
  const field=(id,label,value,max,style=TextInputStyle.Short,required=true)=>
    new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(id).setLabel(label)
      .setStyle(style).setRequired(required).setMaxLength(max).setValue(value));
  return new ModalBuilder().setCustomId('give:editmodal:'+g.id).setTitle('Edit giveaway').addComponents(
    field('name','Nama hadiah',g.name,90),field('description','Deskripsi',g.description,1500,TextInputStyle.Paragraph),
    field('winners','Jumlah pemenang',String(g.winnerCount),2),
    field('duration','Durasi baru (opsional, contoh 2h)','',20,TextInputStyle.Short,false));
}
const isAdmin=(i,manager)=>i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)||manager(i.member);
async function findChannel(client,id) {
  const c=await client.channels.fetch(id);
  if(c?.type!==ChannelType.GuildText) throw Error('Channel giveaway tidak tersedia.');
  return c;
}
async function publishResult(client,g) {
  const channel=await findChannel(client,g.channelId);
  const source=await channel.messages.fetch(g.messageId);
  await source.edit({embeds:[embed(g)],components:buttons(g.id,true)});
  if(!g.resultId) {
    const msg=await channel.send(result(g));
    g.resultId=msg.id; await db.put(g);
  }
  g.notified ??= [];
  for(const id of g.winners) {
    if(g.notified.includes(id)) continue;
    if(g.roleId) await channel.guild.members.fetch(id).then(m=>m.roles.add(g.roleId));
    await client.users.fetch(id).then(u=>u.send('Kamu memenangkan giveaway '+g.name+' di '+channel.guild.name+'.')).catch(()=>{});
    g.notified.push(id); await db.put(g);
  }
  if(!g.threadId) {
    const msg=await channel.messages.fetch(g.resultId);
    const thread=await msg.startThread({name:g.name.slice(0,100),autoArchiveDuration:1440});
    g.threadId=thread.id; await db.put(g);
    await thread.send({embeds:result(g).embeds,allowedMentions:{parse:[]}});
  }
  g.published=true; await db.put(g);
}
async function finish(client,g) {
  if(g.status!=='ACTIVE') throw Error('Giveaway sudah ditutup.');
  g.status='ENDED'; g.winners=pick(g.participants,g.winnerCount); g.history=[];
  await db.put(g);
  await publishResult(client,g);
}
export function startScheduler(client) {
  const tick=()=>db.serialize(async()=>{
    const guilds=client.guilds.cache;
    for(const guild of guilds.values()) {
      for(const g of await db.list(guild.id)) {
        try {
          if(g.status==='ACTIVE' && g.endsAt<=Date.now()) await finish(client,g);
          else if(g.status==='ENDED'&&!g.published) await publishResult(client,g);
        } catch(e){console.error('Scheduler giveaway:',g.id,e.message);}
      }
    }
  }).catch(e=>console.error('Database giveaway:',e.message));
  void tick();
  const timer=setInterval(()=>void tick(),10000);
  timer.unref();
}
export async function handleGiveaway(i,manager) {
  if(!i.inGuild()) return false;
  const command=i.isChatInputCommand()&&i.commandName==='giveaway';
  const component=(i.isButton()||i.isStringSelectMenu()||i.isModalSubmit())&&i.customId.startsWith('give:');
  if(!command&&!component) return false;
  const participant=i.isButton()&&/^give:(join|leave):/.test(i.customId);
  if(!participant&&!isAdmin(i,manager)) {await i.reply(privateReply('Akses ditolak.'));return true;}
  if(i.isStringSelectMenu() && i.customId==='give:choose:edit') {
    const g=await db.get(i.guildId,i.values[0]);
    if(!g||g.status!=='ACTIVE') {await i.reply(privateReply('Giveaway sudah ditutup.'));return true;}
    await i.showModal(editModal(g));return true;
  }
  await i.deferReply({ephemeral:true});
  try {
    await db.serialize(async()=>{
      const guild=i.guildId;
      const cfg=await db.settings(guild);
      if(command) {
        const sub=i.options.getSubcommand();
        if(sub==='config') {
          if(!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) throw Error('Konfigurasi memerlukan izin Manage Server.');
          const ch=i.options.getChannel('channel'),role=i.options.getRole('role');
          if(ch && ch.type!==ChannelType.GuildText) throw Error('Pilih channel teks.');
          if(ch && ch.guildId!==guild) throw Error('Channel harus di server ini.');
          if(role && (role.id===guild || role.managed)) throw Error('Pilih role yang dapat diberikan bot.');
          if(ch) cfg.channelId=ch.id;
          if(role) cfg.roleId=role.id;
          await db.configure(guild,cfg);
          await i.editReply('Channel <#'+(cfg.channelId||i.channelId)+'>, role '+(cfg.roleId?'<@&'+cfg.roleId+'>':'belum diatur')+'.');return;
        }
        if(sub==='create') {
          if(!cfg.channelId||!cfg.roleId) throw Error('Atur channel dan role lewat /giveaway config terlebih dahulu.');
          const channel=await findChannel(i.client,cfg.channelId);
          if(channel.guildId!==guild) throw Error('Channel harus di server ini.');
          const g={id:randomUUID().slice(0,12),guildId:guild,channelId:cfg.channelId,roleId:cfg.roleId,
            name:i.options.getString('name',true),description:i.options.getString('description',true),
            winnerCount:i.options.getInteger('winners',true),endsAt:Date.now()+durationMs(i.options.getString('duration',true)),
            status:'ACTIVE',participants:[],winners:[],history:[],createdBy:i.user.id};
          const msg=await channel.send({content:'@everyone',allowedMentions:{parse:['everyone']},embeds:[embed(g)],components:buttons(g.id)});
          g.messageId=msg.id; await db.put(g);
          await i.editReply('Giveaway berhasil dibuat.');return;
        }
        if(sub==='list') {
          const all=await db.list(guild);
          await i.editReply(all.map(g=>g.name+' · '+g.status).join('\n').slice(0,1900)||'Belum ada giveaway.');return;
        }
        if(operations.includes(sub)) {await i.editReply(await picker(guild,sub));return;}
      }
      if(i.isModalSubmit() && i.customId.startsWith('give:editmodal:')) {
        const g=await db.get(guild,i.customId.split(':')[2]);
        if(!g||g.status!=='ACTIVE') throw Error('Giveaway sudah ditutup.');
        const winners=Number(i.fields.getTextInputValue('winners'));
        if(!Number.isInteger(winners)||winners<1||winners>20) throw Error('Jumlah pemenang harus 1–20.');
        const duration=i.fields.getTextInputValue('duration').trim();
        const endsAt=duration?Date.now()+durationMs(duration):g.endsAt;
        g.name=i.fields.getTextInputValue('name');g.description=i.fields.getTextInputValue('description');
        g.winnerCount=winners;g.endsAt=endsAt;
        await db.put(g);const c=await findChannel(i.client,g.channelId);
        await (await c.messages.fetch(g.messageId)).edit({embeds:[embed(g)],components:buttons(g.id)});
        await i.editReply('Giveaway diperbarui.');return;
      }
      if(i.isButton() && i.customId.startsWith('give:page:')) {
        const [,,op,page]=i.customId.split(':');
        await i.editReply(await picker(guild,op,Number(page)||0));return;
      }
      if(i.isStringSelectMenu() && i.customId.startsWith('give:choose:')) {
        const sub=i.customId.split(':')[2];
        if(!operations.includes(sub)) throw Error('Tindakan tidak valid.');
        const g=await db.get(guild,i.values[0]);
        if(!g) throw Error('Giveaway tidak ditemukan.');
        if(sub==='info') {await i.editReply({components:[],embeds:[embed(g)],content:'Pemenang: '+(g.winners.map(x=>'<@'+x+'>').join(', ')||'—')+'\nRiwayat reroll: '+g.history.length,allowedMentions:{parse:[]}});return;}
        if(sub==='participants') {
          const text=g.participants.map(id=>'<@'+id+'>').join('\n')||'Belum ada peserta.';
          await i.editReply({components:[],content:text.slice(0,1900),allowedMentions:{parse:[]},...(text.length>1900?{files:[{attachment:Buffer.from(g.participants.join('\n')),name:'participants.txt'}]}:{})});return;
        }
        if(sub==='reroll') {
          if(g.status!=='ENDED') throw Error('Giveaway belum berakhir.');
          await i.editReply({content:'Pemenang sebelumnya: '+(g.winners.map(x=>'<@'+x+'>').join(', ')||'—'),
            components:select('give:mode:'+g.id,[{label:'Replace Winner',value:'replace'},{label:'Full Reroll',value:'full'}],'Mode reroll'),allowedMentions:{parse:[]}});return;
        }
        if(g.status!=='ACTIVE') throw Error('Giveaway sudah ditutup.');
        if(sub==='end') {await finish(i.client,g);await i.editReply({content:'Giveaway berakhir.',components:[]});return;}
        if(sub==='cancel') {g.status='CANCELLED';await db.put(g);const c=await findChannel(i.client,g.channelId);
          await (await c.messages.fetch(g.messageId)).edit({embeds:[embed(g)],components:buttons(g.id,true)});await i.editReply({content:'Giveaway dibatalkan.',components:[]});return;}
        return;
      }
      if(i.isButton()) {
        const [,action,id]=i.customId.split(':');const g=await db.get(guild,id);
        if(!g||g.status!=='ACTIVE'||g.endsAt<=Date.now()) throw Error('Giveaway sudah ditutup.');
        if(action==='join') {if(g.participants.includes(i.user.id)) throw Error('Kamu sudah terdaftar.');g.participants.push(i.user.id);}
        else if(action==='leave') {g.participants=g.participants.filter(x=>x!==i.user.id);}
        else throw Error('Tindakan tidak valid.');
        await db.put(g);const c=await findChannel(i.client,g.channelId);
        await (await c.messages.fetch(g.messageId)).edit({embeds:[embed(g)],components:buttons(g.id)});
        await i.editReply(action==='join'?'Kamu terdaftar.':'Kamu keluar dari giveaway.');return;
      }
      if(i.isStringSelectMenu()) {
        const [,action,id]=i.customId.split(':');const value=i.values[0];
        if(action==='rerollpick') {
          const g=await db.get(guild,value);if(!g||g.status!=='ENDED') throw Error('Giveaway tidak ditemukan.');
          await i.editReply({content:'Pemenang sebelumnya: '+(g.winners.map(x=>'<@'+x+'>').join(', ')||'—'),
            components:select('give:mode:'+g.id,[{label:'Replace Winner',value:'replace'},{label:'Full Reroll',value:'full'}],'Mode reroll'),allowedMentions:{parse:[]}});return;
        }
        const g=await db.get(guild,id);if(!g||g.status!=='ENDED') throw Error('Giveaway tidak ditemukan.');
        if(action==='mode' && value==='replace') {
          if(!g.winners.length) throw Error('Tidak ada pemenang.');
          const guildMembers=await Promise.all(g.winners.map(async userId=>{
            const member=await i.guild.members.fetch(userId).catch(()=>null);
            const user=member?.user ?? await i.client.users.fetch(userId).catch(()=>null);
            return {label:(member?.displayName ?? user?.globalName ?? user?.username ?? 'Anggota tidak tersedia').slice(0,100),value:userId};
          }));
          await i.editReply({content:'Pilih pemenang yang diganti.',components:select('give:replace:'+id,
            guildMembers,'Pemenang')});return;
        }
        if(action!=='replace' && !(action==='mode'&&value==='full')) throw Error('Mode tidak valid.');
        if(action==='replace'&&!g.winners.includes(value)) throw Error('Pemenang sudah berubah.');
        const excluded=new Set([...g.winners,...g.history.flatMap(h=>h.previous)]);
        const available=g.participants.filter(x=>!excluded.has(x));
        const count=action==='replace'?1:g.winnerCount;
        if(available.length<count) throw Error('Peserta pengganti tidak cukup.');
        const previous=[...g.winners], chosen=pick(available,count);
        g.winners=action==='replace'?g.winners.map(x=>x===value?chosen[0]:x):chosen;
        g.history.push({at:Date.now(),actor:i.user.id,mode:action==='replace'?'replace':'full',previous,winners:[...g.winners]});
        await db.put(g);
        const c=await findChannel(i.client,g.channelId);await c.send(result(g));
        for(const winner of chosen) {
          if(g.roleId) await c.guild.members.fetch(winner).then(m=>m.roles.add(g.roleId)).catch(()=>{});
          await i.client.users.fetch(winner).then(u=>u.send('Kamu memenangkan giveaway '+g.name+'.')).catch(()=>{});
        }
        await i.editReply({content:'Reroll selesai.',components:[]});return;
      }
    });
  } catch(e) {await i.editReply({content:e.message||'Giveaway gagal diproses.',components:[]}).catch(()=>{});}
  return true;
}
