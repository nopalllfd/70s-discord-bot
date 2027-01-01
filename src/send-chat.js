import {ActionRowBuilder,ButtonBuilder,ButtonStyle,ChannelSelectMenuBuilder,ChannelType,ModalBuilder,TextInputBuilder,TextInputStyle,MessageFlags,PermissionFlagsBits} from 'discord.js';
import {card} from './format.js';
export const sendChatPanel=()=>({embeds:[card('Send Chat','Pilih channel dan tulis pesan untuk dikirim oleh bot. Setiap pesan menandai @everyone.')],components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('sendchat:open').setLabel('Send Chat').setStyle(ButtonStyle.Primary))]});
export async function handleSendChat(i,isManager){
 if(!i.inGuild()||!('customId' in i)||!i.customId.startsWith('sendchat:')) return false;
 const member=await i.guild.members.fetch(i.user.id);
 if(!isManager(member)){await i.reply({content:'Khusus management.',flags:MessageFlags.Ephemeral});return true;}
 if(i.isButton()&&i.customId==='sendchat:open'){
  await i.reply({content:'Pilih channel tujuan.',flags:MessageFlags.Ephemeral,components:[new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId('sendchat:channel').setPlaceholder('Channel tujuan').setChannelTypes(ChannelType.GuildText))]});return true;
 }
 if(i.isChannelSelectMenu()){
  const field=(id,label,max,style)=>new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(id).setLabel(label).setRequired(true).setMaxLength(max).setStyle(style));
  await i.showModal(new ModalBuilder().setCustomId('sendchat:submit:'+i.values[0]).setTitle('Send Chat').addComponents(field('title','Judul',200,TextInputStyle.Short),field('message','Pesan',4000,TextInputStyle.Paragraph)));return true;
 }
 if(i.isModalSubmit()){
  await i.deferReply({flags:MessageFlags.Ephemeral});
  const target=await i.guild.channels.fetch(i.customId.split(':')[2]);
  if(target?.type!==ChannelType.GuildText||!target.permissionsFor(member)?.has(PermissionFlagsBits.ViewChannel)||!target.permissionsFor(member)?.has(PermissionFlagsBits.SendMessages)){
   await i.editReply('Kamu tidak memiliki akses kirim ke channel tersebut.');return true;
  }
  await target.send({content:'@everyone',allowedMentions:{parse:['everyone']},embeds:[card(i.fields.getTextInputValue('title'),i.fields.getTextInputValue('message'))]});
  await i.editReply('Pesan terkirim ke <#'+target.id+'>.');return true;
 }
 return true;
}
