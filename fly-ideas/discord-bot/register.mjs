import { REST, Routes } from 'discord.js';
import { commands } from './commands.mjs';
const { DISCORD_TOKEN: token, DISCORD_APPLICATION_ID: app, DISCORD_GUILD_ID: guild } = process.env;
if (!token || !app) { console.error('Укажите DISCORD_TOKEN и DISCORD_APPLICATION_ID в .env'); process.exit(1); }
try {
 const rest = new REST({version:'10'}).setToken(token);
 await rest.put(guild ? Routes.applicationGuildCommands(app, guild) : Routes.applicationCommands(app), {body:commands});
 console.log(guild ? 'Команды зарегистрированы на сервере.' : 'Глобальные команды зарегистрированы; Discord может обновлять их с задержкой.');
} catch (error) { console.error('Не удалось зарегистрировать команды:', error.message); process.exitCode = 1; }
