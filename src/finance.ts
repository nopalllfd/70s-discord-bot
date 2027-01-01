import { randomUUID } from 'node:crypto';
import { readFile, writeFile, rename } from 'node:fs/promises';
import { card } from './format.js';

export type FinanceKind = 'cash' | 'compo' | 'st' | 'mj' | 'weap';
export type FinanceDirection = 'in' | 'out';
export interface FinanceEntry {
  id: string;
  kind: FinanceKind;
  direction: FinanceDirection;
  amount: number;
  date: string;
  from: string;
  reason: string;
  actorId: string;
  createdAt: string;
}
interface Ledger { entries: FinanceEntry[] }
const path='data/finance.json';
let queue=Promise.resolve();
export async function readLedger():Promise<Ledger> {
  try { return JSON.parse(await readFile(path,'utf8')) as Ledger; }
  catch(e) { if((e as NodeJS.ErrnoException).code==='ENOENT') return {entries:[]}; throw e; }
}
export function totals(entries:FinanceEntry[]) {
  return entries.reduce((sum,e)=>{
    sum[e.kind]+=e.direction==='in'?e.amount:-e.amount;
    return sum;
  },{cash:0,compo:0,st:0,mj:0,weap:0});
}
export function parseAmount(input:string) {
  const digits=input.trim().replace(/^\$/,'').replace(/[.,_\s]/g,'');
  const amount=Number(digits);
  if(!/^\d+$/.test(digits) || !Number.isSafeInteger(amount) || amount<=0) throw Error('Jumlah harus angka bulat lebih dari 0.');
  return amount;
}
export function parseDate(input:string) {
  const value=input.trim();
  if(!/^\d{2}-\d{2}-\d{4}$/.test(value)) throw Error('Tanggal harus DD-MM-YYYY.');
  const [day,month,year]=value.split('-').map(Number) as [number,number,number];
  const date=new Date(Date.UTC(year,month-1,day));
  if(date.getUTCFullYear()!==year || date.getUTCMonth()!==month-1 || date.getUTCDate()!==day) throw Error('Tanggal tidak valid.');
  return value;
}
export function today() {
  const d=new Date();
  return `${String(d.getDate()).padStart(2,'0')}-${String(d.getMonth()+1).padStart(2,'0')}-${d.getFullYear()}`;
}
export async function addEntry(input:Omit<FinanceEntry,'id'|'createdAt'>):Promise<{entry:FinanceEntry;ledger:Ledger}> {
  const task=queue.then(async()=>{
    const ledger=await readLedger();
    const current=totals(ledger.entries);
    if(input.direction==='out' && current[input.kind]<input.amount) throw Error('Saldo tidak cukup.');
    const entry={...input,id:randomUUID(),createdAt:new Date().toISOString()};
    ledger.entries.push(entry);
    await writeFile(path+'.tmp',JSON.stringify(ledger,null,2)+'\n');
    await rename(path+'.tmp',path);
    return {entry,ledger};
  });
  queue=task.then(()=>{},()=>{});
  return task;
}
export const money=(n:number)=>'$'+n.toLocaleString('en-US');
export const itemName:Record<FinanceKind,string>={cash:'Cash',compo:'Component',st:'Steroid',mj:'Marijuana',weap:'Weapon'};
export function storageEmbed(ledger:Ledger) {
  const balance=totals(ledger.entries);
  const recent=ledger.entries.slice(-5).reverse().map(e=>
    `${e.direction==='in'?'Masuk':'Keluar'} ${itemName[e.kind]} ${e.kind==='cash'?money(e.amount):e.amount.toLocaleString('en-US')} · ${e.date}`);
  return card('Storage 70s B.M.C.','Stok berubah otomatis dari transaksi yang dicatat.')
    .addFields(
      {name:'Total Cash',value:money(balance.cash),inline:true},
      {name:'Total Component',value:balance.compo.toLocaleString('en-US'),inline:true},
      {name:'Steroid',value:balance.st.toLocaleString('en-US'),inline:true},
      {name:'Marijuana',value:balance.mj.toLocaleString('en-US'),inline:true},
      {name:'Weapon',value:balance.weap.toLocaleString('en-US'),inline:true},
      {name:'Transaksi terakhir',value:recent.length?recent.join('\n'):'Belum ada transaksi.'},
    );
}
export function cashFlowEmbed(ledger:Ledger) {
  const balance=totals(ledger.entries);
  return card('Cash Flow 70s B.M.C.','Catat pemasukan dan pengeluaran melalui command. Treasurer dan Management dapat mencatat.')
    .addFields(
      {name:'Total Cash',value:money(balance.cash),inline:true},
      {name:'Total Component',value:balance.compo.toLocaleString('en-US'),inline:true},
      {name:'Command',value:'`/addcash` · `/takecash` · `/addcompo` · `/takecompo`'},
    );
}
export function financeLogEmbed(entry:FinanceEntry) {
  const amount=entry.kind==='cash'?money(entry.amount):entry.amount.toLocaleString('en-US');
  return card(`${entry.direction==='in'?'PENAMBAHAN':'PENGAMBILAN'} ${itemName[entry.kind].toUpperCase()}`,
    `Transaksi 70s B.M.C. telah dicatat.\n\n**DETAIL TRANSAKSI**\n`+
    `> **Jumlah** ${amount}\n> **Tanggal** ${entry.date}\n> **Dari / Oleh** ${entry.from}\n`+
    `> **Alasan** ${entry.reason||'—'}\n> **Dicatat oleh** <@${entry.actorId}>`,
    entry.direction==='in'?0x2e7d32:0x9c3030);
}
