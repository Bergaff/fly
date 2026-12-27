'use strict';
const {main,paired,protection,joint}=require('./analysis.json');
const cost=require('./performance.json').reports;
const keys=Object.keys(main.all).sort((a,b)=>main.all[b].perfect-main.all[a].perfect);
const f=(n,d=2)=>n.toFixed(d).replace('.',',');
const delta=x=>x>0?'+'+x:String(x);
const vector=xs=>xs.map(delta).join(' / ');
function table(labels,rows,last=false){
  const line=arr=>console.log('| '+arr.join(' | ')+' |');
  line(labels);line(labels.map((_,i)=>i?'---:':'---'));
  for(const row of rows)line(row);
  if(!last)console.log('');
}
console.log('# FlyBrain 1.0 · Таблицы итоговой проверки\n');
console.log('[Выводы и обозначения](README.md) · [Машиночитаемые результаты](analysis.json) · [Генератор таблиц](tables.js)\n');
console.log('## Полностью верные пары\n\nВ каждом условии 432 пары. Всего 2 592 предъявления.\n');
table(['Метод','Всего','Чисто','25%','50%','100%','Потери 5%','Потери 15%'],keys.map(m=>[m,...Object.values(main).map(x=>x[m].perfect)]));
for(const c of ['all','typo50']){
  console.log('## '+(c==='all'?'Все условия':'Опечатки с вероятностью 50%')+'\n');
  console.log('Указано число предъявлений, где справился только первый или только второй метод, а также число совпадений по успеху и неудаче. Разность равна результату первого за вычетом второго. Порядок запусков 8101, 8111, 8123, 8147, 8161, 8179. Порядок словарей соответствует [спискам](lists.json).\n');
  table(['Сравнение','Только первый','Только второй','Оба','Ни один','Разность','По запускам','По словарям'],
    paired[c].map(r=>[r.a+' / '+r.b,r.wins,r.losses,r.both,r.neither,delta(r.delta),vector(r.seed),vector(r.list)]));
  console.log('На метод приходится '+main[c].grams.n*54+' ответов. Три последних столбца описывают разрешённую отмену и не прибавляются к остальным ошибкам. Возврат означает имя через 24 шага после правильного ответа «Никто» сразу после отмены.\n');
  table(['Метод','Верно','Чужое имя','Имя на пустом месте','Ложное «Никто»','Отказ','Имя сразу','Через 24 шага','Возврат'],
    keys.map(m=>[m,...['correct','wrong','ghost','missing','refused','now','later','revived'].map(k=>main[c][m][k])]));
}
console.log('## Совместная нагрузка\n\nОтдельные 432 пары с опечатками 50%. Разности по запускам и словарям показывают эффект флага на одном уровне шума. Последние два столбца сравнивают защищённую модель с ней же без шума.\n');
for(const [c,level] of Object.entries({clean:'0',noise001:'0,001',noise05:'0,05'})){
  console.log('### Амплитуда до '+level+'\n');
  table(['Метод','Без флага','С флагом','Только с флагом','Только без','По запускам','По словарям','Утрачено','Восстановлено'],
    protection[c].map(({flag:r,noise})=>[r.b,joint[c][r.b].perfect,joint[c][r.a].perfect,r.wins,r.losses,vector(r.seed),vector(r.list),noise.losses,noise.wins]));
}
console.log('## Нагрузка на CPU\n\nПодготовка и время на историю в мс. Размеры в байтах. Коэффициенты показывают отношение к grams при том же числе записей. Буферы оценены отдельно от постоянных данных.\n');
for(const n of [3,12,48]){
  console.log('### Число записей '+n+'\n');
  const b=cost.grams.load[n];
  table(['Метод','Подготовка','История','Время ×','Данные','Данные ×','Буферы'],keys.map(m=>{
    const a=cost[m].load[n];
    return [m,f(cost[m].setupMs,4),f(a.ms,4),f(a.ms/b.ms),a.total,f(a.total/b.total,3),a.workspace];
  }),n===48);
}
