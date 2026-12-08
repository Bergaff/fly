import fs from 'node:fs';
import path from 'node:path';
export function createStore(file) {
 let data = {channels:{}, users:{}};
 try { data = JSON.parse(fs.readFileSync(file, 'utf8')); if (!data.channels || !data.users) throw new Error('Invalid state format'); }
 catch (err) { if (err.code !== 'ENOENT') throw new Error(`Не удалось прочитать состояние ${file}: ${err.message}`); }
 function save() { fs.mkdirSync(path.dirname(path.resolve(file)), {recursive:true}); const tmp = `${file}.tmp`; fs.writeFileSync(tmp, JSON.stringify(data, null, 2), {mode:0o600}); fs.renameSync(tmp, file); }
 return { data, save };
}
export function shouldReact({ enabled, bot, guild, channelId, lastAt, now, random }) {
 return Boolean(enabled && !bot && guild && channelId && now - (lastAt || 0) >= 600_000 && random < .2);
}
