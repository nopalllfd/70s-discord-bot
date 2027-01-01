import { DatabaseSync } from 'node:sqlite';
import { mkdir } from 'node:fs/promises';
import pg from 'pg';

const pool = process.env.DATABASE_URL ? new pg.Pool({connectionString:process.env.DATABASE_URL}) : null;
let sqlite;
let ready;
let queue=Promise.resolve();
export function initialize() {
  return ready ??= (async()=>{
    if(pool) {
      await pool.query('CREATE TABLE IF NOT EXISTS giveaway_records (guild_id TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (guild_id,id))');
      await pool.query('CREATE TABLE IF NOT EXISTS giveaway_settings (guild_id TEXT PRIMARY KEY, data TEXT NOT NULL)');
    } else {
      await mkdir('data',{recursive:true});
      sqlite=new DatabaseSync('data/giveaways.sqlite');
      sqlite.exec('CREATE TABLE IF NOT EXISTS giveaway_records (guild_id TEXT NOT NULL,id TEXT NOT NULL,data TEXT NOT NULL,PRIMARY KEY(guild_id,id)); CREATE TABLE IF NOT EXISTS giveaway_settings (guild_id TEXT PRIMARY KEY,data TEXT NOT NULL)');
    }
  })().catch(e=>{ready=undefined;throw e;});
}
async function query(sql,params=[]) {
  await initialize();
  if(pool) return (await pool.query(sql,params)).rows;
  const values=[];
  const statement=sqlite.prepare(sql.replace(/\$(\d+)/g,(_,n)=>{values.push(params[Number(n)-1]);return '?';}));
  if(/^SELECT/i.test(sql)) return statement.all(...values);
  statement.run(...values); return [];
}
export async function list(guild) {
  return (await query('SELECT data FROM giveaway_records WHERE guild_id=$1',[guild])).map(r=>JSON.parse(r.data));
}
export async function get(guild,id) {
  const rows=await query('SELECT data FROM giveaway_records WHERE guild_id=$1 AND id=$2',[guild,id]);
  return rows[0]?JSON.parse(rows[0].data):null;
}
export async function put(g) {
  await query('INSERT INTO giveaway_records (guild_id,id,data) VALUES ($1,$2,$3) ON CONFLICT (guild_id,id) DO UPDATE SET data=excluded.data',[g.guildId,g.id,JSON.stringify(g)]);
}
export async function settings(guild) {
  const rows=await query('SELECT data FROM giveaway_settings WHERE guild_id=$1',[guild]);
  if(rows[0]) return JSON.parse(rows[0].data);
  if(guild===process.env.DISCORD_GUILD_ID) return {
    channelId:process.env.GIVEAWAY_CHANNEL_ID,
    roleId:process.env.GIVEAWAY_ROLE_ID,
  };
  return {};
}
export async function configure(guild,config) {
  await query('INSERT INTO giveaway_settings (guild_id,data) VALUES ($1,$2) ON CONFLICT (guild_id) DO UPDATE SET data=excluded.data',[guild,JSON.stringify(config)]);
}
export function serialize(fn) {
  const task=queue.then(fn);
  queue=task.then(()=>{},()=>{});
  return task;
}
