import { REST, Routes } from 'discord.js';
import { config } from './config.js';
import { commands } from './commands.js';

const rest = new REST({ version: '10' }).setToken(config.token);

try {
  const application = await rest.get(Routes.oauth2CurrentApplication()) as { id: string };
  await rest.put(Routes.applicationGuildCommands(application.id, config.guildId), {
    body: commands.map((command) => command.toJSON()),
  });
  console.log(`Slash commands terdaftar di guild ${config.guildId}.`);
} catch {
  console.error('Deploy command gagal. Periksa token, guild ID, dan akses bot ke server.');
  process.exitCode = 1;
}
