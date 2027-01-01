import { Client, GatewayIntentBits, ChannelType, PermissionFlagsBits as P, type GuildBasedChannel, type OverwriteResolvable } from 'discord.js';
import { config } from './config.js';
import { readFile, writeFile } from 'node:fs/promises';
import { saveState, type Settings } from './state.js';

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
try {
  await client.login(config.token);
  const guild = await client.guilds.fetch(config.guildId);
  await guild.roles.fetch();
  const names = ['President','Vice President','Sergeant at Arms','Secretary','Treasurer','Road Captain','Full Patch Member','Prospect','Hangaround','Supporter'];
  const roles: Record<string,string> = {};
  for (const name of [...names, 'Civil', 'Blacklist', 'Ex-Crew']) {
    const role = guild.roles.cache.find(r => r.name === name) ?? await guild.roles.create({ name, permissions: [], reason: 'Setup membership' });
    roles[name] = role.id;
  }
  const management = names.slice(0,4).map(n => roles[n]!);
  const channels: Record<string,string> = {
    lobby:'1587402128241074277', welcome:'1587402128241074278', goodbye:'1587421229386698762',
    verification:'1587424687430828155', about:'1587402128241074280', announcement:'1587424960262185030',
    registration:'1587433842103558257', logs:'1587484002623684719', general:'1587438050114273341',
    memberAnnouncement:'1587470970170515537', memberGeneral:'1587482370565476535',
    status:'1587436801138753536', request:'1587437897571639376', structure:'1587424145170374656',
    violations:'1587484976620900582', blacklist:'1587485200152273058', unblacklist:'1587485665191530700',
    inout:'1587485597335818484',
    absence:'1587483647961862294',
  };
  const create = async (key: string, name: string, type: ChannelType.GuildText | ChannelType.GuildCategory | ChannelType.GuildVoice, parent?: string) => {
    const existing = guild.channels.cache.find(c => c.name === name && c.parentId === (parent ?? null));
    const ch = existing ?? await guild.channels.create({ name, type, ...(parent ? { parent } : {}) });
    channels[key] = ch.id;
    return ch;
  };
  await guild.channels.fetch();
  await create('blacklistMember','⛔︱blacklist．member',ChannelType.GuildText,channels.logs);
  await create('rank','📈︱log．rank',ChannelType.GuildText,channels.logs);
  await create('regulation','📜︱regulation',ChannelType.GuildText,channels.registration);
  await create('memberCount','👥︱total members',ChannelType.GuildVoice,channels.lobby);
  const mg = await create('management','Management',ChannelType.GuildCategory);
  for (const [key,name] of Object.entries({
    panelApproach:'📋︱panel．approach', panelMember:'👤︱panel．member',
    panelRank:'📊︱panel．rank', managementChat:'💬︱management．chat',
  })) await create(key,name,ChannelType.GuildText,mg.id);
  const everyone = guild.id;
  const visibleRoles = [roles.Civil!, ...names.map(n=>roles[n]!), ...guild.roles.cache.filter(r=>['Patched member','Treasure','Documenters','Crew 70s.B.M.C'].includes(r.name)).map(r=>r.id)];
  const readable: OverwriteResolvable[] = [
    { id: everyone, deny: [P.ViewChannel] },
    ...visibleRoles.map(id=>({id,allow:[P.ViewChannel,P.ReadMessageHistory]})),
    ...management.map(id=>({id,allow:[P.ViewChannel,P.SendMessages,P.ReadMessageHistory,P.CreatePublicThreads,P.SendMessagesInThreads]})),
  ];
  const readOnly: OverwriteResolvable[] = [
    {id:everyone,deny:[P.ViewChannel]},
    ...visibleRoles.map(id=>({id,allow:[P.ViewChannel,P.ReadMessageHistory],deny:[P.SendMessages,P.CreatePublicThreads,P.SendMessagesInThreads]})),
    ...management.map(id=>({id,allow:[P.ViewChannel,P.ReadMessageHistory,P.SendMessages,P.CreatePublicThreads,P.SendMessagesInThreads]})),
  ];
  const privateAccess: OverwriteResolvable[] = [
    {id:everyone,deny:[P.ViewChannel]},
    ...management.map(id=>({id,allow:[P.ViewChannel,P.SendMessages,P.ReadMessageHistory]})),
  ];
  async function category(id: string, overwrites: OverwriteResolvable[]) {
    const cat = await guild.channels.fetch(id);
    if (!cat || cat.type !== ChannelType.GuildCategory) throw Error('Kategori tidak ditemukan');
    await cat.permissionOverwrites.set(overwrites);
    await guild.channels.fetch();
    for (const child of guild.channels.cache.filter(c=>c.parentId===id).values()) {
      if ('lockPermissions' in child) await child.lockPermissions();
    }
  }
  await category(channels.about!,readOnly);
  await category(channels.announcement!,readOnly);
  await category(channels.registration!,readOnly);
  await category(channels.logs!,readOnly);
  await category(channels.general!,readable);
  await category(channels.memberAnnouncement!,readOnly);
  await category(channels.memberGeneral!,readable);
  await category(channels.management!,privateAccess);
  const lobby = await guild.channels.fetch(channels.lobby!);
  if (lobby?.type === ChannelType.GuildCategory) await lobby.permissionOverwrites.set([{id:everyone,allow:[P.ViewChannel,P.ReadMessageHistory]}]);
  for (const key of ['welcome','goodbye','verification','memberCount']) {
    const ch = await guild.channels.fetch(channels[key]!);
    if (ch && 'permissionOverwrites' in ch) await ch.permissionOverwrites.set([
      {id:everyone,allow:[P.ViewChannel,P.ReadMessageHistory],deny:[P.SendMessages,...(key==='memberCount'?[P.Connect]:[])]},
      ...management.map(id=>({id,allow:[P.ViewChannel,P.SendMessages,P.ReadMessageHistory]})),
    ]);
  }
  const nonVerif=await guild.channels.fetch('1587402128241074279');
  if(nonVerif && 'permissionOverwrites' in nonVerif)
    await nonVerif.permissionOverwrites.set([{id:everyone,allow:[P.ViewChannel,P.SendMessages,P.ReadMessageHistory]}]);
  const request = await guild.channels.fetch(channels.request!);
  if (request && 'permissionOverwrites' in request) await request.permissionOverwrites.edit(roles.Civil!,{ViewChannel:true,SendMessages:false});
  await guild.channels.setPositions([{channel:channels.announcement!,position:1}]);
  let old: Partial<Settings> = {};
  try { old=JSON.parse(await readFile('data/settings.json','utf8')) as Settings; } catch {}
  await saveState({roles,channels,open:old.open??false,requests:old.requests??{},warnings:old.warnings??{},blacklist:old.blacklist??{}});
  console.log('Kategori, role, dan channel disiapkan.');
} finally { client.destroy(); }
