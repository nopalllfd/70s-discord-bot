import {
  Client, Events, GatewayIntentBits, ChannelType, PermissionFlagsBits, ActionRowBuilder,
  ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, UserSelectMenuBuilder, StringSelectMenuBuilder,
  LabelBuilder, FileUploadBuilder,
  MessageFlags, Routes, type GuildMember, type TextChannel, type ThreadChannel, type Interaction,
  type ButtonInteraction, type ModalSubmitInteraction, type UserSelectMenuInteraction,
} from 'discord.js';
import { config } from './config.js';
import { loadState, saveState } from './state.js';
import { card } from './format.js';
import { memberLog, memberName, actorName } from './member-log.js';
import { resolveLink } from './resolve-link.js';
import { handleGiveaway, startScheduler } from './giveaway.js';
import { handleSendChat } from './send-chat.js';
import { addEntry, readLedger, storageEmbed, cashFlowEmbed, financeLogEmbed, parseDate, today,
  type FinanceKind, type FinanceDirection } from './finance.js';

const state = await loadState();
const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers,
  GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent], rest: { timeout: 120000 } });
let membersInitialized = false;
const goodbyeInProgress=new Set<string>();
const welcomeInProgress=new Set<string>();
const management = ['President','Vice President','Sergeant at Arms','Secretary'].map(n=>state.roles[n]!);
const ranks = ['Civil','Supporter','Hangaround','Prospect','Full Patch Member','Road Captain','Treasurer','Secretary','Sergeant at Arms','Vice President','President'];
const modOptions = [
  ['modGraphics','Graphics'],['modVehicles','Vehicles'],['modWeapons','Weapons game'],
  ['modSkins','Skins'],['modMaps','Maps'],['modSounds','Sounds'],['modOthers','Others'],
] as const;
const isManager = (m: GuildMember) => management.some(id=>m.roles.cache.has(id));
const canFinance = (m: GuildMember) => isManager(m) || m.roles.cache.has(state.roles.Treasurer!);
const getMember = async (guild: import('discord.js').Guild, id: string) =>
  guild.members.cache.get(id) ?? await guild.members.fetch(id);
const ephemeral = (content: string) => ({ content, flags: MessageFlags.Ephemeral as const });
const button = (id: string, label: string, style = ButtonStyle.Secondary) =>
  new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
const row = (...buttons: ButtonBuilder[]) => new ActionRowBuilder<ButtonBuilder>().addComponents(buttons);
const field = (id: string, label: string, required = true, max = 32) =>
  new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder()
    .setCustomId(id).setLabel(label).setStyle(TextInputStyle.Short).setRequired(required).setMaxLength(max));
function namesModal(id: string, surname = false) {
  const modal = new ModalBuilder().setCustomId(id).setTitle(id.startsWith('manual:') ? 'Tambah member' : 'Nama anggota')
    .addComponents(field('first','First name'),field('last','Last name'));
  if (surname) modal.addComponents(field('surname','Surname',false,30));
  return modal;
}
async function channel(key: string): Promise<TextChannel> {
  const c = await client.channels.fetch(state.channels[key]!);
  if (!c || c.type !== ChannelType.GuildText) throw Error('Channel tidak tersedia');
  return c;
}
async function detailedLog(key: string, title: string, summary: string, details: [string,string][], description: string) {
  await (await channel(key)).send({embeds:[memberLog(title,summary,details,description)],allowedMentions:{parse:[]}});
}
async function refreshFinancePanels() {
  const ledger=await readLedger();
  for(const [key,title,embed] of [
    ['storage','Storage 70s B.M.C.',storageEmbed(ledger)],
    ['cashFlow','Cash Flow 70s B.M.C.',cashFlowEmbed(ledger)],
  ] as const) {
    const c=await channel(key);
    const messages=await c.messages.fetch({limit:30});
    const panel=messages.find(m=>m.author.id===client.user?.id && m.embeds[0]?.title===title);
    if(panel) await panel.edit({embeds:[embed],...(key==='cashFlow'?{components:[]}:{})});
  }
}
async function saveFinance(kind:FinanceKind,direction:FinanceDirection,amount:number,date:string,from:string,reason:string,actorId:string) {
  const {entry}=await addEntry({kind,direction,amount,date,from:from.trim(),reason:reason.trim(),actorId});
  const logChannel=kind==='cash'||kind==='compo'?'cashFlow':'storage';
  try { await (await channel(logChannel)).send({embeds:[financeLogEmbed(entry)],allowedMentions:{parse:[]}}); }
  catch(e) { console.error('Log transaksi gagal:',e); }
  try { await refreshFinancePanels(); }
  catch(e) { console.error('Panel finance gagal:',e); }
}
function cleanName(s: string) {
  const value=s.trim().replace(/\s+/g,' ');
  if (!value || /[\n\r"@<>]/.test(value)) throw Error('Nama tidak valid');
  return value;
}
async function setName(member: GuildMember, first: string, last: string, surname = '') {
  const name = [cleanName(first), surname ? `"${cleanName(surname)}"` : '', cleanName(last)].filter(Boolean).join(' ');
  if (name.length>32) throw Error('Nama melebihi 32 karakter');
  await member.setNickname(name);
}
async function updateStatus() {
  await (await channel('status')).send({content:'@everyone',allowedMentions:{parse:['everyone']},
    embeds:[card('Status approach',state.open ? 'Pendaftaran dibuka.' : 'Pendaftaran ditutup.',state.open?0x2e7d32:0x9c3030)]});
}
async function handle(i: Interaction) {
  if (!i.inGuild() || i.guildId !== config.guildId || !i.guild) return;
  const guild=i.guild;
  if (i.isChatInputCommand()) {
    if (i.commandName==='ping') { await i.reply('Pong!'); return; }
    if(i.commandName==='absence') {
      if(i.channelId!==state.channels.absence){await i.reply(ephemeral('Gunakan command ini di channel absence.'));return;}
      const member=await getMember(guild,i.user.id);
      if(!member.roles.cache.has(state.roles.Civil!) && !isManager(member)) {await i.reply(ephemeral('Verifikasi diperlukan.'));return;}
      await i.showModal(new ModalBuilder().setCustomId('absence:submit').setTitle('Absence request')
        .addComponents(field('start','Start date DD-MM-YYYY',true,10),field('end','End date DD-MM-YYYY',true,10),field('reason','Reason',true,500)));
      return;
    }
    if(i.commandName==='resolve-link') {
      if(i.channelId!==state.channels.shortlink) {await i.reply(ephemeral('Gunakan di channel bypass shortlink.'));return;}
      await i.deferReply();
      try {
        const url=await resolveLink(i.options.getString('url',true),i.options.getString('passcode')??undefined);
        await i.editReply({content:`Tujuan tautan: ${url}`,allowedMentions:{parse:[]}});
      } catch(e) { await i.editReply(e instanceof Error?e.message:'Tautan gagal diperiksa.'); }
      return;
    }
    const actor=await getMember(guild,i.user.id);
    const financeCommands:Record<string,[FinanceKind,FinanceDirection]>={
      addcash:['cash','in'],takecash:['cash','out'],addcompo:['compo','in'],takecompo:['compo','out'],
      addst:['st','in'],takest:['st','out'],addmj:['mj','in'],takemj:['mj','out'],
      addweap:['weap','in'],takeweap:['weap','out'],
    };
    const financeType=financeCommands[i.commandName];
    if(financeType) {
      if(!canFinance(actor)){await i.reply(ephemeral('Khusus Treasurer dan Management.'));return;}
      const commandChannel=financeType[0]==='cash'||financeType[0]==='compo'?'cashFlow':'storage';
      if(i.channelId!==state.channels[commandChannel]) {
        await i.reply(ephemeral(commandChannel==='cashFlow'?'Gunakan di channel cash flow.':'Gunakan di channel storage.'));return;
      }
      const from=i.options.getString('from',true).trim();
      if(!from){await i.reply(ephemeral('Dari / Oleh wajib diisi.'));return;}
      let date:string;
      try { date=parseDate(i.options.getString('date')||today()); }
      catch(e){await i.reply(ephemeral((e as Error).message));return;}
      await i.deferReply({flags:MessageFlags.Ephemeral});
      await saveFinance(financeType[0],financeType[1],i.options.getInteger('amount',true),date,from,
        i.options.getString('reason')??'',i.user.id);
      await i.editReply('Transaksi tercatat.'); return;
    }
    if (!isManager(actor)) { await i.reply(ephemeral('Akses ditolak.')); return; }
    const request=state.requests[i.channelId];
    if (!request || !i.channel?.isThread() || request.status!=='pending') {
      await i.reply(ephemeral('Gunakan di thread approach yang masih aktif.')); return;
    }
    await i.deferReply({flags:MessageFlags.Ephemeral});
    const target=await guild.members.fetch(request.userId);
    if (i.commandName==='accept') {
      await setName(target,request.first,request.last,i.options.getString('surname')??'');
      await target.roles.add(state.roles.Prospect!);
      if (state.roles.Hangaround) await target.roles.remove(state.roles.Hangaround);
      await detailedLog('inout','MEMBER MASUK','Approach diterima di 70s B.M.C.',
        [['Nama',memberName(target)],['Rank awal',`<@&${state.roles.Prospect}>`],['Diterima oleh',actorName(i.user)]],
        'Anggota baru masuk sebagai Prospect.');
      request.status='accepted';
    } else if (i.commandName==='reject') {
      request.status='rejected';
      await detailedLog('violations','APPROACH DITOLAK','Pengajuan approach ditutup.',
        [['Nama',memberName(target)],['Diproses oleh',actorName(i.user)]],
        'Pengajuan tidak diterima.');
    } else return;
    await saveState(state);
    await i.editReply('Selesai.');
    await i.channel.setLocked(true);
    await i.channel.setArchived(true);
    return;
  }
  if (i.isButton()) {
    const id=i.customId;
    if(id==='mod:upload') {
      if(i.channelId!==state.channels.uploadMod){await i.reply(ephemeral('Gunakan di channel upload mod.'));return;}
      const member=await getMember(guild,i.user.id);
      if(!member.roles.cache.has(state.roles.Civil!) && !isManager(member)) {
        await i.reply(ephemeral('Verifikasi diperlukan.'));return;
      }
      const modal=new ModalBuilder().setCustomId('mod:submit').setTitle('Upload mod')
        .addLabelComponents(
          new LabelBuilder().setLabel('Kategori').setStringSelectMenuComponent(
            new StringSelectMenuBuilder().setCustomId('category').setPlaceholder('Pilih jenis mod')
              .addOptions(modOptions.map(([value,label])=>({value,label})))),
          new LabelBuilder().setLabel('File mod').setFileUploadComponent(
            new FileUploadBuilder().setCustomId('file').setRequired(true).setMaxValues(1)),
          new LabelBuilder().setLabel('Deskripsi').setTextInputComponent(
            new TextInputBuilder().setCustomId('description').setStyle(TextInputStyle.Paragraph)
              .setRequired(false).setMaxLength(500)),
        );
      await i.showModal(modal);
      return;
    }
    if (id==='verify') {
      const m=await getMember(guild,i.user.id);
      if (m.roles.cache.has(state.roles.Civil!)) { await i.reply(ephemeral('Kamu sudah terverifikasi.')); return; }
      if (state.blacklist[i.user.id]) { await i.reply(ephemeral('Verifikasi tidak tersedia.')); return; }
      await i.showModal(namesModal('verify:submit')); return;
    }
    if (id==='approach') {
      const m=await getMember(guild,i.user.id);
      if (!state.open) { await i.reply(ephemeral('Approach sedang ditutup.')); return; }
      if (!m.roles.cache.has(state.roles.Civil!) || state.blacklist[i.user.id]) { await i.reply(ephemeral('Verifikasi diperlukan.')); return; }
      if (Object.values(state.requests).some(r=>r.userId===i.user.id && r.status==='pending')) {
        await i.reply(ephemeral('Kamu sudah punya approach aktif.')); return;
      }
      await i.showModal(namesModal('approach:submit')); return;
    }
    const actor=await getMember(guild,i.user.id);
    if (!isManager(actor)) { await i.reply(ephemeral('Akses ditolak.')); return; }
    if (id==='open' || id==='close') {
      if(state.open===(id==='open')) { await i.reply(ephemeral('Status sudah sesuai.')); return; }
      state.open=id==='open'; await saveState(state); await updateStatus();
      await i.reply(ephemeral('Status diperbarui.')); return;
    }
    if (['manual','warn1','warn2','unwarn','kick','blacklist','unblacklist','surname','uprank','downrank','setrank'].includes(id)) {
      const select=new UserSelectMenuBuilder().setCustomId(`select:${id}`).setPlaceholder('Pilih anggota');
      await i.reply({ ...ephemeral('Pilih anggota.'),components:[new ActionRowBuilder<UserSelectMenuBuilder>().addComponents(select)] }); return;
    }
  }
  if (i.isUserSelectMenu() && i.customId.startsWith('select:')) {
    const actor=await getMember(guild,i.user.id);
    if (!isManager(actor)) { await i.reply(ephemeral('Akses ditolak.')); return; }
    const op=i.customId.slice(7), target=i.values[0]!;
    if (op==='uprank' || op==='downrank') {
      await i.showModal(new ModalBuilder().setCustomId(`rank:${op}:${target}`).setTitle(op==='uprank'?'Uprank':'Downrank')
        .addComponents(field('reason','Alasan',true,200)));
      return;
    }
    if (op==='setrank') {
      const select=new StringSelectMenuBuilder().setCustomId(`ranktarget:${target}`).setPlaceholder('Pilih rank tujuan')
        .addOptions(ranks.slice(1).map(name=>({label:name,value:name})));
      await i.reply({...ephemeral('Pilih rank tujuan.'),components:[new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(select)]});
      return;
    }
    if (op==='manual') { await i.showModal(namesModal(`manual:${target}`,true)); return; }
    const modal=new ModalBuilder().setCustomId(`action:${op}:${target}`).setTitle('Tindakan anggota')
      .addComponents(field(op==='surname'?'surname':'reason',op==='surname'?'Surname':'Alasan',true,op==='surname'?30:200));
    await i.showModal(modal); return;
  }
  if(i.isStringSelectMenu() && i.customId.startsWith('ranktarget:')) {
    const actor=await getMember(guild,i.user.id);
    if(!isManager(actor)){await i.reply(ephemeral('Akses ditolak.'));return;}
    const target=i.customId.slice('ranktarget:'.length), newRank=i.values[0]!;
    if(!ranks.includes(newRank) || newRank==='Civil'){await i.reply(ephemeral('Rank tidak valid.'));return;}
    await i.showModal(new ModalBuilder().setCustomId(`rank:set:${target}:${newRank}`).setTitle('Set rank')
      .addComponents(field('reason','Alasan',true,200)));
    return;
  }
  if (i.isModalSubmit()) await modalHandle(i);
}
async function modalHandle(i: ModalSubmitInteraction) {
  const guild=i.guild!;
  const id=i.customId;
  if(id==='absence:submit') {
    if(i.channelId!==state.channels.absence){await i.reply(ephemeral('Channel tidak sesuai.'));return;}
    const member=await getMember(guild,i.user.id);
    if(!member.roles.cache.has(state.roles.Civil!) && !isManager(member)){await i.reply(ephemeral('Verifikasi diperlukan.'));return;}
    let start:string,end:string;
    try { start=parseDate(i.fields.getTextInputValue('start')); end=parseDate(i.fields.getTextInputValue('end')); }
    catch(e){await i.reply(ephemeral((e as Error).message));return;}
    const startTime=Date.UTC(...start.split('-').reverse().map(Number) as [number,number,number]);
    const endTime=Date.UTC(...end.split('-').reverse().map(Number) as [number,number,number]);
    if(endTime<startTime){await i.reply(ephemeral('End date tidak boleh sebelum start date.'));return;}
    const reason=i.fields.getTextInputValue('reason').trim();
    const secretary=state.roles.Secretary!;
    await (await channel('absence')).send({content:`<@&${secretary}>`,embeds:[memberLog('MEMBER LOG — ABSENCE',
      'Anggota mengirim pengajuan absence di 70s B.M.C.',
      [['Nama',memberName(member)],['Start date',start],['End date',end],['Reason',reason],['Reported to',`<@&${secretary}>`]],
      'Pengajuan absence menunggu ditinjau oleh Secretary.')],allowedMentions:{roles:[secretary],users:[member.id]}});
    await i.reply(ephemeral('Pengajuan absence sudah dikirim.'));return;
  }
  if(id==='mod:submit') {
    if(i.channelId!==state.channels.uploadMod){await i.reply(ephemeral('Channel tidak sesuai.'));return;}
    const member=await getMember(guild,i.user.id);
    if(!member.roles.cache.has(state.roles.Civil!) && !isManager(member)){await i.reply(ephemeral('Verifikasi diperlukan.'));return;}
    const category=i.fields.getStringSelectValues('category')[0]!;
    if(!modOptions.some(([key])=>key===category)){await i.reply(ephemeral('Kategori tidak valid.'));return;}
    const attachment=i.fields.getUploadedFiles('file',true).first();
    if(!attachment){await i.reply(ephemeral('File diperlukan.'));return;}
    await i.deferReply({flags:MessageFlags.Ephemeral});
    const forum=await guild.channels.fetch(state.channels[category]!);
    if(forum?.type!==ChannelType.GuildForum) throw Error('Forum tidak tersedia');
    const download=await fetch(attachment.url,{signal:AbortSignal.timeout(30000)});
    if(!download.ok) throw Error('File tidak dapat diambil');
    const file=Buffer.from(await download.arrayBuffer());
    const description=i.fields.getTextInputValue('description').trim()||'Tanpa deskripsi.';
    const post=await forum.threads.create({name:attachment.name.slice(0,90),
      message:{embeds:[card('Mod komunitas',
        `**File** ${attachment.name}\n**Deskripsi** ${description}\n**Pengirim** <@${i.user.id}>`)],
        files:[{attachment:file,name:attachment.name}],allowedMentions:{parse:[]}}});
    await i.editReply(`Mod diunggah ke <#${post.id}>.`);
    return;
  }
  if (id.startsWith('manual:')) {
    const actor=await getMember(guild,i.user.id);
    if (!isManager(actor)) { await i.reply(ephemeral('Akses ditolak.')); return; }
    await i.deferReply({flags:MessageFlags.Ephemeral});
    const target=await guild.members.fetch(id.slice(7));
    await setName(target,i.fields.getTextInputValue('first'),i.fields.getTextInputValue('last'),
      i.fields.getTextInputValue('surname'));
    await target.roles.add(state.roles.Prospect!);
    await detailedLog('inout','MEMBER MASUK','Anggota ditambahkan ke 70s B.M.C.',
      [['Nama',memberName(target)],['Rank awal',`<@&${state.roles.Prospect}>`],['Ditambahkan oleh',actorName(actor.user)]],
      'Pendaftaran manual sebagai Prospect.');
    await i.editReply('Selesai.'); return;
  }
  if (id.startsWith('rank:')) {
    const [,op,targetId,setRank]=id.split(':');
    const actor=await getMember(guild,i.user.id);
    if (!isManager(actor)) { await i.reply(ephemeral('Akses ditolak.')); return; }
    await i.deferReply({flags:MessageFlags.Ephemeral});
    const member=await guild.members.fetch(targetId!);
    const actorRank=Math.max(...ranks.map((name,index)=>actor.roles.cache.has(state.roles[name]!)?index:-1));
    const current=Math.max(...ranks.map((name,index)=>member.roles.cache.has(state.roles[name]!)?index:-1));
    const next=op==='set'?ranks.indexOf(setRank!):current+(op==='uprank'?1:-1);
    if(member.id===actor.id || member.roles.highest.position>=actor.roles.highest.position ||
      current<0 || next<0 || next>=ranks.length || current>=actorRank || next>=actorRank) {
      await i.editReply('Perubahan rank tidak tersedia untuk anggota ini.'); return;
    }
    const reason=i.fields.getTextInputValue('reason').trim();
    const oldName=ranks[current]!,newName=ranks[next]!;
    await member.roles.add(state.roles[newName]!);
    const obsolete=ranks.filter(n=>n!=='Civil' && n!==newName && member.roles.cache.has(state.roles[n]!)).map(n=>state.roles[n]!);
    if(obsolete.length) await member.roles.remove(obsolete);
    const promoted=next>current;
    await detailedLog('rank',promoted?'PROMOSI':'DEMOSI',
      promoted?'Rank anggota dinaikkan.':'Rank anggota diturunkan.',
      [['Nama',memberName(member)],['Rank sebelumnya',`<@&${state.roles[oldName]}>`],
        ['Rank baru',`<@&${state.roles[newName]}>`],['Alasan',reason],['Diubah oleh',actorName(actor.user)]],
      `${oldName} menjadi ${newName} di 70s B.M.C.`);
    await i.editReply(`${member.user.username}: ${oldName} → ${newName}.`);
    return;
  }
  if (id==='verify:submit' || id==='approach:submit' || id==='manual:submit') {
    const first=cleanName(i.fields.getTextInputValue('first'));
    const last=cleanName(i.fields.getTextInputValue('last'));
    const member=await getMember(guild,i.user.id);
    if (id==='manual:submit' && !isManager(member)) { await i.reply(ephemeral('Akses ditolak.')); return; }
    if (id==='verify:submit' && state.blacklist[i.user.id]) { await i.reply(ephemeral('Verifikasi tidak tersedia.')); return; }
    if (id==='approach:submit' && (!state.open || !member.roles.cache.has(state.roles.Civil!) ||
      Object.values(state.requests).some(r=>r.userId===i.user.id && r.status==='pending'))) {
      await i.reply(ephemeral('Approach tidak tersedia.')); return;
    }
    await i.deferReply({flags:MessageFlags.Ephemeral});
    if (id==='verify:submit') {
      await setName(member,first,last); await member.roles.add(state.roles.Civil!);
    } else if (id==='manual:submit') {
      // Manual registration is linked to a Discord user via the optional user selection flow.
      await i.editReply('Gunakan /add-member untuk memilih anggota dan mengisi nama.'); return;
    } else {
      const parent=await channel('request');
      const thread=await parent.threads.create({name:`approach-${first}-${last}`.slice(0,100),type:ChannelType.PrivateThread,
        invitable:false,autoArchiveDuration:1440});
      await thread.members.add(i.user.id);
      await member.roles.add(state.roles.Hangaround!);
      state.requests[thread.id]={userId:i.user.id,first,last,status:'pending'};
      await saveState(state);
      await thread.send({content:`<@&${state.roles.Management!}>`,
        embeds:[card('Approach baru',`<@${i.user.id}>\nNama: ${first} ${last}\n\n1. Send your /stats and /warn, and briefly tell us about your character development.\n2. Send a photo of your vehicle.`)],
        allowedMentions:{roles:[state.roles.Management!],users:[i.user.id]}});
    }
    await i.editReply('Berhasil.'); return;
  }
  if (id.startsWith('action:')) {
    const [,op,targetId]=id.split(':');
    const actor=await getMember(guild,i.user.id);
    if (!isManager(actor)) { await i.reply(ephemeral('Akses ditolak.')); return; }
    await i.deferReply({flags:MessageFlags.Ephemeral});
    const target=await guild.members.fetch(targetId!);
    const reason=i.fields.getTextInputValue(op==='surname'?'surname':'reason').trim();
    if (op!=='surname' && (target.id===actor.id || isManager(target) || target.roles.highest.position>=actor.roles.highest.position)) {
      await i.editReply('Anggota tidak dapat ditindak.'); return;
    }
    if (op==='surname') {
      const parts=(target.nickname??target.user.username).replace(/"[^"]*"\s*/g,'').trim().split(/\s+/);
      if (parts.length<2) throw Error('Nama depan dan belakang diperlukan');
      await setName(target,parts[0]!,parts.slice(1).join(' '),reason);
    } else if (op==='kick') {
      const rank=ranks.slice().reverse().find(n=>target.roles.cache.has(state.roles[n]!));
      const civil=state.roles.Civil!;
      const exCrew=guild.roles.cache.find(r=>r.name==='Ex-Crew');
      const remove=target.roles.cache.filter(r=>r.id!==guild.id && !r.managed && r.id!==civil).map(r=>r.id);
      if(remove.length) await target.roles.remove(remove,reason);
      if(exCrew) await target.roles.add(exCrew,'Status Ex-Crew setelah kick panel');
      await target.roles.add(civil,'Pertahankan akses Civil setelah kick panel');
      await detailedLog('violations','ANGGOTA DIKELUARKAN','Role anggota dilepas dari server.',
        [['Nama',memberName(target)],['Rank terakhir',rank?`<@&${state.roles[rank]}>`:'—'],
          ['Alasan',reason],['Diproses oleh',actorName(actor.user)]],
        'Semua role utama dilepas. Anggota tetap berada di server sebagai Civil dan Ex-Crew.');
    }
    else if (op==='blacklist') {
      const previousRank=ranks.slice().reverse().find(n=>n!=='Civil' && target.roles.cache.has(state.roles[n]!));
      const civil=state.roles.Civil!;
      const blacklistRole=guild.roles.cache.find(r=>r.name==='Blacklist');
      const remove=target.roles.cache.filter(r=>r.id!==guild.id && !r.managed && r.id!==civil && r.id!==blacklistRole?.id).map(r=>r.id);
      state.blacklist[target.id]={reason,roles:remove};
      if (remove.length) await target.roles.remove(remove);
      await target.roles.add(civil,'Pertahankan akses Civil saat blacklist');
      if(blacklistRole) await target.roles.add(blacklistRole,'Tandai anggota blacklist');
      await saveState(state);
      await detailedLog('blacklistMember','BLACKLIST','Anggota masuk daftar blacklist.',
        [['Nama',memberName(target)],['Alasan',reason],['Ditambahkan oleh',actorName(actor.user)]],
        'Akses anggota dibatasi.');
      if(previousRank) await detailedLog('inout','MEMBER KELUAR','Keanggotaan di 70s B.M.C. berakhir.',
        [['Nama',memberName(target)],['Rank terakhir',`<@&${state.roles[previousRank]}>`],
          ['Alasan',reason],['Diproses oleh',actorName(actor.user)]],
        'Anggota masuk blacklist.');
    } else if (op==='unblacklist') {
      const previous=state.blacklist[target.id];
      const blacklistRole=guild.roles.cache.find(r=>r.name==='Blacklist');
      delete state.blacklist[target.id];
      if(blacklistRole && target.roles.cache.has(blacklistRole.id)) await target.roles.remove(blacklistRole);
      await target.roles.add(state.roles.Civil!);
      if(previous && typeof previous!=='string' && previous.roles.length) await target.roles.add(previous.roles);
      await saveState(state);
      await detailedLog('unblacklist','UNBLACKLIST','Blacklist anggota dicabut.',
        [['Nama',memberName(target)],['Alasan',reason],['Dicabut oleh',actorName(actor.user)]],
        'Akses anggota dipulihkan.');
    } else {
      const warnings=state.warnings[target.id]??[];
      if (op==='unwarn') warnings.pop();
      else if (!warnings.some(w=>w.startsWith(`${op}:`))) warnings.push(`${op}: ${reason}`);
      state.warnings[target.id]=warnings;
      const warningRoles=['Warning 1','Warning 2','Warning 3'];
      await guild.roles.fetch();
      for(let index=0;index<warningRoles.length;index++) {
        const role=guild.roles.cache.find(r=>r.name===warningRoles[index]);
        if (!role) continue;
        const active=warnings.some(w=>w.startsWith(`warn${index+1}:`));
        if (active && !target.roles.cache.has(role.id)) await target.roles.add(role);
        if (!active && target.roles.cache.has(role.id)) await target.roles.remove(role);
      }
      await saveState(state);
      await detailedLog('violations',op==='unwarn'?'WARNING DICABUT':'WARNING DIBERIKAN',
        op==='unwarn'?'Peringatan anggota dicabut.':'Anggota menerima peringatan.',
        [['Nama',memberName(target)],['Tindakan',op==='unwarn'?'Lepas warning':op==='warn1'?'Warn 1':'Warn 2'],
          ['Alasan',reason],['Diproses oleh',actorName(actor.user)]],
        op==='unwarn'?'Role warning terkait telah dilepas.':'Peringatan dicatat untuk anggota.');
    }
    await i.editReply('Selesai.');
  }
}
client.on(Events.InteractionCreate, i=>{ void (async()=>{
  if(await handleSendChat(i,isManager)) return;
  if(await handleGiveaway(i, (m: GuildMember)=>m?.guild?.id===config.guildId && isManager(m))) return;
  await handle(i);
})().catch(async e=>{
  console.error('Interaction gagal:',e instanceof Error ? e.message : 'unknown');
  if (i.isRepliable()) {
    if (i.deferred) await i.editReply('Gagal. Periksa nama dan izin bot.').catch(()=>{});
    else if (!i.replied) await i.reply(ephemeral('Gagal. Periksa nama dan izin bot.')).catch(()=>{});
  }
}); });
async function sendWelcome(m: GuildMember) {
  if(welcomeInProgress.has(m.id)) return;
  welcomeInProgress.add(m.id);
  try {
  state.memberNumbers ??= {};
  state.memberJoinTimes ??= {};
  state.memberNumbers[m.id]=m.guild.memberCount;
  state.memberJoinTimes[m.id]=m.joinedTimestamp??Date.now();
  await saveState(state);
  const ch=await channel('welcome');
  const description=`Kamu anggota ke-${m.guild.memberCount}.\nSilakan verifikasi nama untuk membuka akses.`;
  await ch.send({content:`<@${m.id}>`,embeds:[card('Selamat datang 👋',description)
    .setImage('attachment://discord-welcome-coklat-hd.gif')],files:['assets/discord-welcome-coklat-hd.gif'],allowedMentions:{users:[m.id]}});
  await refreshCount();
  } finally { welcomeInProgress.delete(m.id); }
}
client.on(Events.GuildMemberAdd, m=>{ if(m.guild.id===config.guildId) void sendWelcome(m).catch(e=>console.error('Welcome gagal:',e)); });
async function sendGoodbye(id: string) {
  if(goodbyeInProgress.has(id)) return;
  goodbyeInProgress.add(id);
  try {
  const ordinal=state.memberNumbers?.[id];
  if(state.memberNumbers) delete state.memberNumbers[id];
  if(state.memberJoinTimes) delete state.memberJoinTimes[id];
  await saveState(state);
  const description=`${ordinal ? `Anggota ke-${ordinal} telah keluar.\n` : ''}Terima kasih sudah bergabung.`;
  await (await channel('goodbye')).send({content:`<@${id}>`,embeds:[card('Sampai jumpa 👋',description)
    .setImage('attachment://discord-goodbye-coklat-hd.gif')],files:['assets/discord-goodbye-coklat-hd.gif'],allowedMentions:{users:[id]}});
  await refreshCount();
  } finally { goodbyeInProgress.delete(id); }
}
client.on(Events.GuildMemberRemove, m=>{ if(m.guild.id===config.guildId) void sendGoodbye(m.id).catch(e=>console.error('Goodbye gagal:',e)); });
async function refreshCount() {
  const guild=await client.guilds.fetch(config.guildId);
  const c=await guild.channels.fetch(state.channels.memberCount!);
  if(c?.type===ChannelType.GuildVoice) await c.setName(`👥︱total members：${guild.memberCount}`);
}
async function refreshStructure() {
  const members=await client.rest.get(Routes.guildMembers(config.guildId),{query:new URLSearchParams({limit:'1000'})}) as {user:{id:string};roles:string[]}[];
  const names=['President','Vice President','Sergeant at Arms','Secretary','Treasurer','Road Captain','Full Patch Member','Prospect'];
  const lines=names.map(name=>{
    const roleId=state.roles[name]!;
    const users=members.filter(m=>m.roles.includes(roleId)).map(m=>`<@${m.user.id}>`);
    return `**${name}**\n${users.length ? users.join(', ') : '—'}`;
  });
  const c=await channel('structure');
  const messages=await c.messages.fetch({limit:30});
  const message=messages.find(m=>m.author.id===client.user!.id && m.embeds[0]?.title==='Struktur 70s B.M.C.');
  if(message) await message.edit({embeds:[card('Struktur 70s B.M.C.',lines.join('\n\n'))]});
}
client.on(Events.GuildMemberUpdate,(oldMember,newMember)=>{
  if(newMember.guild.id!==config.guildId) return;
  const had=management.some(id=>oldMember.roles.cache.has(id));
  const has=management.some(id=>newMember.roles.cache.has(id));
  if(had!==has && state.roles.Management) {
    void (has?newMember.roles.add(state.roles.Management):newMember.roles.remove(state.roles.Management))
      .catch(()=>console.error('Sinkron role Management gagal'));
  }
  if(oldMember.roles.cache.size!==newMember.roles.cache.size) void refreshStructure().catch(()=>console.error('Struktur gagal'));
});
client.on(Events.MessageCreate, m=>{
  if(m.guildId!==config.guildId || m.author.bot || !m.attachments.some(a=>a.contentType?.startsWith('image/') || /\.(png|jpe?g|gif|webp)$/i.test(a.name??''))) return;
  if(['1587447379928293387','1587482904689385633'].includes(m.channelId)) {
    void m.startThread({name:`gallery-${m.author.username}`.slice(0,100),autoArchiveDuration:1440}).catch(()=>console.error('Thread gallery gagal'));
  }
});
client.once(Events.ClientReady, ()=>{ console.log('Bot online.');
  startScheduler(client);
  void (async()=>{
    const guild=await client.guilds.fetch(config.guildId);
    const members=await client.rest.get(Routes.guildMembers(config.guildId),{query:new URLSearchParams({limit:'1000'})}) as {user:{id:string};joined_at:string}[];
    state.memberNumbers ??= {};
    state.memberJoinTimes ??= {};
    members.sort((a,b)=>Date.parse(a.joined_at)-Date.parse(b.joined_at)).forEach((m,index)=>{
      if(typeof state.memberNumbers![m.user.id]!=='number') state.memberNumbers![m.user.id]=index+1;
      state.memberJoinTimes![m.user.id] ??= Date.parse(m.joined_at);
    });
    await saveState(state);
    membersInitialized=true;
  })().catch(()=>console.error('Nomor anggota gagal'));
  void refreshCount().catch(()=>console.error('Counter gagal'));
  void refreshStructure().catch(()=>console.error('Struktur gagal'));
  void refreshFinancePanels().catch(()=>console.error('Panel finance gagal'));
});
setInterval(()=>{ void (async()=>{
  if(!client.isReady() || !membersInitialized) return;
  const guild=await client.guilds.fetch(config.guildId);
  const members=await client.rest.get(Routes.guildMembers(config.guildId),{query:new URLSearchParams({limit:'1000'})}) as {user:{id:string};joined_at:string}[];
  state.memberJoinTimes ??= {};
  for(const m of members) {
    const joined=Date.parse(m.joined_at);
    if(!state.memberJoinTimes[m.user.id]) {
      await sendWelcome(await guild.members.fetch(m.user.id));
      continue;
    }
    if(state.memberJoinTimes[m.user.id]!==joined) await sendWelcome(await guild.members.fetch(m.user.id));
  }
  const current=new Set(members.map(m=>m.user.id));
  for(const id of Object.keys(state.memberJoinTimes)) {
    if(!current.has(id)) await sendGoodbye(id);
  }
})().catch(e=>console.error('Cek anggota gagal:',e instanceof Error?e.message:e)); },30000).unref();
for(const signal of ['SIGINT','SIGTERM'] as const) process.once(signal,()=>{client.destroy();process.exit(0);});
async function loginWithRetry() {
  for (;;) {
    try { await client.login(config.token); return; }
    catch (error) {
      console.error('Discord belum tersambung. Coba lagi dalam 15 detik.', error instanceof Error ? error.message : error);
      await new Promise(resolve=>setTimeout(resolve,15000));
    }
  }
}
await loginWithRetry();
