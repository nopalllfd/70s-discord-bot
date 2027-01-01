import { SlashCommandBuilder } from 'discord.js';
import { giveawayCommand } from './giveaway-commands.js';

const finance=(name:string,description:string)=>new SlashCommandBuilder().setName(name).setDescription(description)
  .addIntegerOption(o=>o.setName('amount').setDescription('Jumlah').setRequired(true).setMinValue(1))
  .addStringOption(o=>o.setName('from').setDescription('Dari atau oleh siapa').setRequired(true).setMaxLength(100))
  .addStringOption(o=>o.setName('date').setDescription('DD-MM-YYYY, kosong untuk hari ini'))
  .addStringOption(o=>o.setName('reason').setDescription('Alasan opsional').setMaxLength(500));

export const commands = [
  giveawayCommand,
  new SlashCommandBuilder().setName('ping').setDescription('Cek bot.'),
  new SlashCommandBuilder().setName('accept').setDescription('Terima approach di thread.')
    .addStringOption(o => o.setName('surname').setDescription('Nama panggilan opsional').setMaxLength(30)),
  new SlashCommandBuilder().setName('reject').setDescription('Tolak approach di thread.'),
  new SlashCommandBuilder().setName('resolve-link').setDescription('Periksa tujuan akhir tautan pendek.')
    .addStringOption(o=>o.setName('url').setDescription('Tautan HTTP atau HTTPS').setRequired(true))
    .addStringOption(o=>o.setName('passcode').setDescription('Passcode bila diperlukan')),
  finance('addcash','Catat cash masuk.'),
  finance('takecash','Catat cash keluar.'),
  finance('addcompo','Catat component masuk.'),
  finance('takecompo','Catat component keluar.'),
  finance('addst','Catat steroid masuk.'),
  finance('takest','Catat steroid keluar.'),
  finance('addmj','Catat marijuana masuk.'),
  finance('takemj','Catat marijuana keluar.'),
  finance('addweap','Catat weapon masuk.'),
  finance('takeweap','Catat weapon keluar.'),
  new SlashCommandBuilder().setName('absence').setDescription('Ajukan izin tidak hadir.')
];
