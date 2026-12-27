'use strict';
const {spawnSync}=require('node:child_process');
const assert=require('node:assert/strict');
const fs=require('node:fs');
function repeat(){
  console.log('Повторяем 18 комбинаций. Расчёт использует один основной поток. Для остановки нажмите Ctrl+C.');
  const result=spawnSync(process.execPath,['run.js'],{cwd:__dirname,encoding:'utf8',
    stdio:['ignore','pipe','inherit'],maxBuffer:16*1024*1024});
  if(result.error)throw result.error;
  if(result.status!==0)throw Error('Расчёт прерван или не завершён.');
  verify(result.stdout);
}
function verify(text){
  const original=fs.readFileSync(require.resolve('./results.json'),'utf8').replace(/\r\n/g,'\n');
  if(text.replace(/\r\n/g,'\n')!==original)throw Error('Ответы отличаются от опубликованных. Исходные данные сохранены.');
  const {main,decisions}=require('./analyze').analyze(JSON.parse(text),require('./performance.json').reports);
  assert.deepEqual(main,require('./analysis.json').main);
  console.log('Все 2 659 392 ответа совпали. Полностью решённые пары из',main.all.grams.n);
  for(const [m,name] of Object.entries({grams:'Фрагменты букв',perm:'Переставленный вход',alpn:'Вход ALPN',full:'FlyBrain'})){
    console.log(name,main.all[m].perfect);
  }
  console.log('Критерии с опубликованными замерами CPU прошли',Object.keys(decisions).filter(k=>decisions[k].pass).length,'из 3.');
}
if(require.main===module)repeat();
module.exports={verify};
