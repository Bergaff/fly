'use strict';
const fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict');
const {hash}=require('./inputs');
const {analyze}=require('./analyze'),{summarize}=require('./extra-stats');
function repeat(folder){
  console.log('Расчёт на одном основном потоке. Ctrl+C для остановки. Повторный запуск продолжит с последнего завершённого опыта.');
  console.log('Папка сохранений',folder);
  const a=require('./run').execute(folder),b=require('./extension').execute(folder);
  const stats=analyze(a),extra=summarize(b);
  const lines=['FlyBrain 2.0', 'Node '+process.version,
    'Основная серия SHA-256 по JSON '+hash(a),'Дополнительная серия SHA-256 по JSON '+hash(b)];
  for(const [name,r] of Object.entries(stats.summary))lines.push(name+' '+r.overall.score.toFixed(3)+'%');
  for(const [name,r] of Object.entries(extra.means))lines.push('Доп. '+name+' '+r.overall.after32.toFixed(3)+'%');
  const same=hash(a)===hash(require('./scores.json'))&&hash(b)===hash(require('./extra.json'));
  lines.push(same?'Все записи совпали с опубликованными.':'Есть различия с публикацией. Оригиналы не изменены.');
  const report=path.join(folder,'report-'+Date.now()+'.txt');
  fs.writeFileSync(report,'\ufeff'+lines.join('\r\n')+'\r\n',{flag:'wx'});
  console.log(lines.join('\n'),report);
  assert(same,'Сверьте версию Node.js, файлы и отчёт.');
}
if(require.main===module)repeat(process.argv[2]||path.join(__dirname,'local-runs'));
