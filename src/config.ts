import 'dotenv/config';

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} belum diisi di .env.`);
  return value;
}

export const config = {
  token: required('DISCORD_TOKEN'),
  guildId: required('DISCORD_GUILD_ID'),
};

if (!/^\d{17,20}$/.test(config.guildId)) {
  throw new Error('DISCORD_GUILD_ID harus berupa ID Discord yang valid.');
}
