'use strict';
const {methods}=require('./study');
const {summary,differences,learning,sensitivity}=require('./analysis.json');
const {means,diff}=require('./additional.json');
const cost=require('./performance.json').reports;
const f=x=>x.toFixed(2).replace('.',',');
const out=[];
function table(columns,rows){
  const line=c=>'| '+c.join(' | ')+' |';
  out.push(line(columns),line(columns.map((_,i)=>i?'---:':'---')),...rows.map(line),'');
}
out.push('# FlyBrain 2.0 · Полные результаты','',
  '[Интерпретация и имена методов](README.md) · [Протокол](PLAN.md) · [Повторение](REPRODUCE.md)','',
  'Точность и частоты в процентах. Изменения приведены в процентных пунктах. У каждого домена половина веса. Периоды датчиков усреднены поровну.','',
  '## Разница между real64 и другими методами','',
  'Положительное число означает перевес real64. Процентильный интервал по 10 000 парным выборкам запусков. В основном решении участвуют swap64, random64 и четыре простых контроля. Остальные строки описательные.','');
function diffRows(d){
  table(['Сравнение с','Разница','Низ 95%','Верх 95%','Цифры','Датчики','Победы real64'],
  Object.entries(d).map(([m,x])=>[m,...[x.mean,x.lo,x.hi,x.digits,x.gas].map(f),x.wins]));
}
diffRows(differences);
out.push('## Чувствительность к ширине кода','',
  'Разница исходной проекции и её перестановки при тех же настройках. Вариант Proto использует центры вместо обновления по ошибке.','');
table(['Код','Итог','Низ 95%','Верх 95%','Один пример','После изменения','Сохранённые действия'],
  Object.entries(sensitivity).map(([k,x])=>[k,...[x.score.mean,x.score.lo,x.score.hi,x.mix1.mean,x.after32.mean,x.after32Keep.mean].map(f)]));
const areas={overall:'Общий результат',writers:'Цифры',gas:'Датчики вместе',middle:'Датчики, партии 6 и 7',late:'Датчики, партия 10'};
for(const [t,name] of Object.entries(areas)){
  const sorted=methods.slice().sort((a,b)=>summary[b][t].score-summary[a][t].score);
  out.push('## '+name,'');
  const metrics=(labels,keys)=>table(['Метод',...labels],sorted.map(m=>[m,...keys.map(k=>f(summary[m][t][k]))]));
  metrics(['Итог','1 пример','4 примера','16 примеров','После блоков','До смены','После смены'],['score','mix1','mix4','mix16','last','before32','after32']);
  out.push('### Блоки и отрицательные контроли','',
    'Падение равно разности точности старых классов до и после блока новых. Потеряны — доля всех старых образцов с переходом от верного к неверному ответу. Последние два столбца показывают точность с разрушенными метками или независимой наградой.','');
  metrics(['Старые до','Старые после','Новые','Падение','Потеряны','Случ. метки','Случ. награда'],['old0','old','new','drop','lost','blindLabel','blindReward']);
  out.push('### Кривая обучения с наградой','',
    'В заголовках указано число раундов первой и второй фазы. Замеры проводят на тестовых примерах без исследования действий.','');
  const rounds=[1,4,16,32];
  metrics(['I · 1','I · 4','I · 16','I · 32','II · 1','II · 4','II · 16','II · 32'],['before','after'].flatMap(p=>rounds.map(k=>p+k)));
  out.push('### Адаптация и сохранение','',
    'Два первых столбца относятся к классам с изменением действия, следующие два к остальным. Старый ответ считается на классах со сменой. Последние две колонки показывают процент положительных наград в обучающем потоке с исследованием действий.','');
  metrics(['Меняются до','Меняются после','Те же до','Те же после','Старый ответ','Награды I','Награды II'],['changed0','after32Changed','unchanged0','after32Keep','after32Stale','earnedBefore','earnedAfter']);
}
out.push('## Сбалансированная смена награды','',
  'Отложенные образцы и 24 запуска. Правило меняется у одной тройки. Итог поровну учитывает изменённую и сохранённую группы. В столбцах 1–32 указаны раунды после смены.','');
diffRows(diff);
for(const [t,name] of Object.entries(areas)){
  out.push('### '+name,'');
  table(['Метод','До смены','1','4','16','32','Изменённые','Сохранённые','Старый ответ','Падение на сохранённых'],
    Object.entries(means).map(([m,r])=>[m,...['before','after1','after4','after16','after32','after32Changed','after32Keep','after32Stale','drop'].map(k=>f(r[t][k]))]));
}
for(const [t,title] of [['digits','Цифры'],['gas','Датчики']]){
  out.push('## '+title+' · Затраты и забывание','',
    'После 16 размеченных примеров на класс. Время подготовки в мс, запись и запрос в мкс, память в байтах. Состояние при награде показывает наибольший объём в конце второй фазы из 32 запусков без калибровки и кодировщика.','');
  table(['Метод','Подготовка','Запись','Чтение','Калибровка','Кодировщик','Состояние','Всего','Состояние при награде'],methods.map(m=>{
    const a=cost[t][m];return [m,...[a.setupMs,a.teachUs,a.readUs].map(f),a.calibration,a.encoder,a.state,a.bytes,learning[m][t].maxBandit];
  }));
  out.push('Процент первоначально верных ответов, ставших ошибочными на старых классах после второго блока или на неизменённых привязках после смены. Последние два столбца показывают частоту положительной награды за первые и за последние четыре раунда после смены.','');
  const domain=t==='digits'?'writers':'gas';
  table(['Метод','Забыто в блоках','Забыто при награде','Первые 4','Последние 4'],methods.map(m=>[m,...[learning[m][t].lostPct,learning[m][t].forgotPct,summary[m][domain].firstFour,summary[m][domain].lastFour].map(f)]));
}
console.log(out.join('\n').trim());
