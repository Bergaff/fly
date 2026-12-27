'use strict';
const assert=require('node:assert/strict');
const {random32}=require('../fly-memory/topology');
const news=require('./news.json');
const {normalize}=require('./memory');
const seeds={dev:[3011,3037,3061,3089],test:Array.from({length:12},(_,i)=>310001+i*2029)};
const domains=['news','notes'];
const projects={
  dev:'Сосна Восход Якорь Лотос Облако Астра Парус Роса Каштан Ласточка Дельта Корона Витязь Берег Апрель Чайка Факел Кварц Луна Кедр',
  test:'Искра Север Рубин Орбита Маяк Зенит Заря Вектор Комета Радуга Спутник Волна Горизонт Полюс Сокол Ракета Старт Ритм Альфа Тополь'
};
const items=[
  ['договор','договору','договора'],['отчёт','отчёту','отчёта'],
  ['бюджет','бюджету','бюджета'],['чертёж','чертежу','чертежа']
];
const prompts=[
  (x,p)=>'Где хранится '+x[0]+' по проекту «'+p+'»?',
  (x,p)=>'Кому отправить '+x[0]+' проекта «'+p+'»?',
  (x,p)=>'Кто согласует '+x[0]+' по проекту «'+p+'»?',
  (x,p)=>'Где искать резервную копию '+x[2]+' проекта «'+p+'»?'
];
const paraphrase={
  dev:[(x,p)=>'Проект «'+p+'». Куда положили '+x[0]+'?',
    (x,p)=>'Кто получатель '+x[2]+' по проекту «'+p+'»?',
    (x,p)=>'«'+p+'» — кто должен согласовать '+x[0]+'?',
    (x,p)=>'Проект «'+p+'». Где запасная копия '+x[2]+'?'],
  test:[(x,p)=>'Подскажи, где найти '+x[0]+' для «'+p+'»',
    (x,p)=>'По проекту «'+p+'» на чей адрес переслать '+x[0]+'?',
    (x,p)=>'Чьё одобрение нужно для '+x[2]+' в проекте «'+p+'»?',
    (x,p)=>'Нужен бэкап по '+x[1]+' для «'+p+'». Где посмотреть?']
};
function notes(split){
  const pos=[],neg=[],bg=[];
  const absent=[['протокол','','протокола'],['паспорт','','паспорта'],['план','','плана'],['календарь','','календаря']];
  projects[split].split(' ').forEach((p,i)=>items.forEach((x,j)=>prompts.forEach((f,k)=>{
    const negative=(i+j+2*k)%5===0;
    const query=negative?f(absent[j],p):paraphrase[split][k](x,p);
    (negative?neg:pos).push([f(x,p),query]);
  })));
  for(const place of (split==='dev'?'Казань Тула Уфа Пермь Омск':'Москва Самара Иркутск Томск Калуга').split(' ')){
    for(let i=1;i<=8;i++)for(const x of items)for(const f of prompts)bg.push([f(x,place+' '+i)]);
  }
  return {pos,neg,bg};
}
function corpus(split,domain){
  const {pos,neg,bg}=domain==='notes'?notes(split):news[split];
  assert.deepEqual([pos.length,neg.length,bg.length],[256,64,640]);
  const keys=[...pos,...neg,...bg].map(r=>r[0]);
  const alt=pos.map(r=>r[1]),unknown=neg.map(r=>r[1]);
  return {keys,alt,unknown};
}
function schedule(split,domain,seed){
  const key=seed+(domain==='notes'?2000000:0),r=random32(key+13);
  function shuffle(a){
    for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}
    return a;
  }
  const range=(n,start=0)=>Array.from({length:n},(_,i)=>i+start);
  const a=shuffle(range(256)),b=shuffle(range(64,256));
  const groups=range(4).map(j=>shuffle([...a.slice(64*j,64*j+64),...b.slice(16*j,16*j+16)]));
  const first=shuffle([...groups[0],...groups[1]]),next=groups[2],last=groups[3],background=shuffle(range(640,320));
  const update=shuffle(groups[0].slice()),stable=groups[1],labels=range(960).map(()=>Math.floor(16*r()));
  const revised=labels.slice();
  for(const i of update)revised[i]=(labels[i]+1+Math.floor(15*r()))%16;
  const {keys}=corpus(split,domain),typo=keys.slice(0,320).map(s=>{
    const v=normalize(s),at=[...v].flatMap((c,j)=>/[а-яa-z]/.test(c)&&(/[а-яa-z]/.test(v[j-1]||'')||/[а-яa-z]/.test(v[j+1]||''))?[j]:[]);
    const j=at[Math.floor(at.length*r())];
    return v.slice(0,j)+v.slice(j+1);
  });
  return {seed,first,next,last,update,stable,background,labels,revised,typo};
}
module.exports={corpus,schedule,seeds,domains};
