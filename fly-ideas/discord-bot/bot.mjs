import { Client, Events, GatewayIntentBits, PermissionFlagsBits } from 'discord.js';
import { createStore, shouldReact } from './storage.mjs';
import { runArena } from './arena.mjs';

const token = process.env.DISCORD_TOKEN;
if (!token) { console.error('Укажите DISCORD_TOKEN в .env'); process.exit(1); }
const store = createStore(process.env.FLY_STATE_FILE || 'state.json');
const client = new Client({intents:[GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages]});
const note = 'Игровой SIMULATED AGENT: не симуляция мозга и не доказательство зеркальных нейронов.';
const p = n => `${Math.round(n * 100)}%`;
const lastPlay = new Map();
client.once(Events.ClientReady, c => console.log(`Муха на связи: ${c.user.tag}`));
client.on(Events.InteractionCreate, async i => {
 if (!i.isChatInputCommand()) return;
 try {
  if (i.commandName === 'fly-reactions') {
   if (!i.inGuild() || !i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) return await i.reply({content:'Нужно право «Управлять сервером».', ephemeral:true});
   const mode = i.options.getString('mode', true), key = `${i.guildId}:${i.channelId}`;
   if (mode !== 'status') { store.data.channels[key] = {enabled:mode === 'on', lastAt:0}; store.save(); }
   return await i.reply({content:`Реакции в этом канале: ${store.data.channels[key]?.enabled ? 'включены' : 'выключены'}. Не чаще одной за 10 минут; сообщения не читаются.`, ephemeral:true});
  }
  if (i.commandName !== 'fly') return;
  const sub = i.options.getSubcommand(), key = `${i.guildId || 'dm'}:${i.user.id}`;
  const state = store.data.users[key] ||= { fed:0, lastRun:null };
  if (sub === 'help') return await i.reply({content:`Ж-ж! /fly status, feed, play, trace. Администратор включает реакции отдельно в каждом канале: /fly-reactions. Я не пишу сам и не читаю текст сообщений.\n${note}`, ephemeral:true});
  if (sub === 'status') return await i.reply({content:`Ж-ж. Меня покормили ${state.fed} раз. ${state.lastRun ? 'Последняя мини-арена сохранена: /fly trace.' : 'Мини-арены ещё не было: /fly play.'}\n${note}`, ephemeral:true});
  if (sub === 'feed') { state.fed++; store.save(); return await i.reply({content:'Спасибо за угощение! Ж-ж. 🍎', allowedMentions:{parse:[]}}); }
  if (sub === 'trace') {
   const r = state.lastRun;
   if (!r) return await i.reply({content:'Сначала запустите /fly play.', ephemeral:true});
   const dn = r.dn.map((v, n) => `DN_${n}: ${v.toFixed(2)}`).join(' · ');
   return await i.reply({content:`Последний model trace: ${r.scenario}, seed ${r.seed}, шаги ${r.tick}, ${r.goalReached ? 'цель достигнута' : 'лимит шагов'}, столкновения ${r.collisions}.\nВидимость пищи в начале ${p(r.firstVisibility)} · память в конце ${p(r.memory)}\n${dn}\nДействия: ${Object.entries(r.actions).map(([a,n])=>`${a} ${n}`).join(', ')}\nАдаптер ${r.adapter}. Зрительные рефлексы могут переопределять выход графа; trace не доказывает биологическую причинность.`, ephemeral:true});
  }
  if (sub === 'play') {
   if (Date.now() - (lastPlay.get(key) || 0) < 5000) return await i.reply({content:'Мухе нужна короткая пауза. Попробуйте через несколько секунд.', ephemeral:true});
   lastPlay.set(key, Date.now());
   await i.deferReply();
   const result = runArena(i.options.getString('scenario') || 'obstacle');
   state.lastRun = result; store.save();
   return await i.editReply({content:`Ж-ж! ${result.scenario === 'food' ? 'Ищу пищу.' : 'Пища и препятствие.'}\n${result.goalReached ? 'Цель достигнута' : 'За 240 шагов цель не достигнута'} · шагов: ${result.tick} · столкновений: ${result.collisions}\nВидимость пищи в начале: ${p(result.firstVisibility)}. Подробности: /fly trace.\n${note}`, allowedMentions:{parse:[]}});
  }
 } catch (error) {
  console.error('Ошибка команды:', error.message);
  const content = 'Не удалось выполнить команду. Проверьте журнал бота и права записи состояния.';
  try { if (i.deferred || i.replied) await i.editReply({content}); else await i.reply({content, ephemeral:true}); } catch { /* interaction expired */ }
 }
});
client.on(Events.MessageCreate, async message => {
 const key = `${message.guildId}:${message.channelId}`, config = store.data.channels[key];
 if (!shouldReact({enabled:config?.enabled, bot:message.author.bot || Boolean(message.webhookId), guild:message.guildId, channelId:message.channelId, lastAt:config?.lastAt, now:Date.now(), random:Math.random()})) return;
 // Reserve the cooldown synchronously before awaiting the API to prevent bursts.
 config.lastAt = Date.now();
 try { store.save(); await message.react('🪰'); }
 catch (error) { console.error('Не удалось поставить реакцию (проверьте права канала):', error.message); }
});
client.login(token).catch(error => { console.error('Не удалось войти в Discord:', error.message); process.exitCode=1; });
