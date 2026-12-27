'use strict';
const {russian,shuffled}=require('../fly-recall/data');
const {random32}=require('../fly-memory/topology');
const {places}=require('../fly-brain/stream');
const {sex}=require('./recall');
const calibration=[4103,4127],test=[4201,4219,4253,4271],noisy=['typo','double','shortTypo'];
const columns=[0,1,2].map(j=>[...new Set(russian().map(k=>k.split(' ')[j]))]);
const [colors,objects,owners]=columns;
const practice='стол стул ключ ремень билет фонарик паспорт планшет конверт компас карандашик барабан плащ прибор нож молоток свисток принтер магнит утюг'.split(' ');
const unfamiliar=[
  'бинт жилет ключик столик стульчик фонарь метр утёнок паспортник совет компот маркер пульт коврик стакан зонт пояс лист сапог кабель',
  'меч зонд стаканчик шлемофон блок куб канал чехол свисток билет прибор ключ альманах пульт телефончик самовар микрофон молоток стол глобус'
].map(s=>s.split(' '));
const follow=[4313,4337,4363,4391];
const freshColors='лазурный гранатовый мятный небесный тёмно-синий янтарный бирюзово-синий сливовый кремовый салатовый малиновый дымчатый изумрудный вишнёвый бежево-серый песочный серебряный пурпурный стальной шоколадный бордово-красный медовый сиренево-синий оливковый'.split(' ');
function generate(seed){
  const tuning=calibration.includes(seed),which=tuning?calibration:follow.includes(seed)?follow:test;
  if(!which.includes(seed))throw Error('Unknown stream');
  const start=which.indexOf(seed)*6,palette=(which===follow?freshColors:colors).slice(start,start+6);
  const items=tuning?practice:objects;
  const rand=random32(seed),mix=a=>shuffled(a,rand),index=n=>Math.floor(rand()*n),pick=a=>a[index(a.length)];
  const range=n=>Array.from({length:n},(_,i)=>i);
  const pairs=mix(items.flatMap(item=>owners.map(owner=>({item,owner}))));
  const singles=[],twins=[],facts=[];
  for(const [i,pair] of pairs.slice(0,704).entries()){
    const n=i<384?1:2;
    for(const color of mix(palette).slice(0,n)){
      const f={...pair,color,key:[color,pair.item,pair.owner].join(' '),place:pick(places)};
      (n===1?singles:twins).push(f);
      facts.push(f);
    }
  }
  const initial=mix(facts).map(f=>f.key+' лежит '+f.place+'.');
  const moved=mix(facts).slice(0,256);
  const edits=moved.map(f=>{
    f.place=pick(places.filter(v=>v!==f.place));
    return f.key+' теперь '+f.place+'.';
  });
  const keys=new Set(facts.map(f=>f.key));
  const unknown=unfamiliar[+!tuning];
  if(keys.size!==1024||unknown.some(w=>items.includes(w)))throw Error('Invalid pool');
  const alphabet='абвгдежзиклмнопрстуфхцчшэюя';
  function typo(w,kind){
    const i=index(w.length);
    if(kind===0)return w.slice(0,i)+w[i]+w.slice(i);
    if(kind===1)return w.slice(0,i)+w.slice(i+1);
    if(kind===2)return w.slice(0,i)+pick([...alphabet].filter(x=>x!==w[i]))+w.slice(i+1);
    const j=pick(range(w.length-1).filter(t=>w[t]!==w[t+1]));
    return w.slice(0,j)+w[j+1]+w[j]+w.slice(j+2);
  }
  function distort(w,i,twice=false){
    for(let n=0;n<100;n++){
      const v=typo(w,i%4);
      const out=twice?typo(v,(i+2)%4):v;
      if(!items.includes(out)&&out.length>1)return out;
    }
    throw Error('Typo generation failed');
  }
  const queries=[];
  function add(group,text,expected,context=null){
    const answer=typeof expected==='string'?{status:expected}:{status:'answer',key:expected.key,value:expected.place};
    queries.push({group,text,answer,context});
  }
  const ask=k=>'Где '+k+'?';
  const pool=mix(facts),single=mix(singles),double=mix(twins);
  const shared=mix(facts.filter(f=>owners.some(a=>a!==f.owner&&keys.has([f.color,f.item,a].join(' ')))));
  if(shared.length<256)throw Error('Too few shared names');
  for(let i=0;i<256;i++){
    const f=pool[i],s=single[i],d=double[i];
    const full=w=>ask([f.color,w,f.owner].join(' '));
    add('exact',ask(moved[i].key),moved[i]);
    add('typo',full(distort(f.item,i)),f);
    add('double',full(distort(f.item,i,true)),f);
    add('short',ask(s.item+' '+s.owner),s);
    add('shortTypo',ask(distort(s.item,i)+' '+s.owner),s);
    const context=pick(facts.filter(x=>x.owner===s.owner&&x.item!==s.item));
    const pronoun='Куда положили '+sex(s.owner)+' '+s.item+'?';
    add('pronoun',pronoun,s,ask(context.key));
    add('noContext',pronoun,'clarify');
    add('ambiguous',ask(d.item+' '+d.owner),'clarify');
    const changedColor=pick(palette.filter(c=>!keys.has([c,f.item,f.owner].join(' '))));
    const changedOwner=pick(owners.filter(a=>!keys.has([f.color,f.item,a].join(' '))));
    add('color',ask([changedColor,f.item,f.owner].join(' ')),'unknown');
    add('owner',ask([f.color,f.item,changedOwner].join(' ')),'unknown');
    add('novel',full(pick(unknown)),'unknown');
    const target=shared[i];
    const prior=pick(facts.filter(x=>x.color===target.color&&x.item===target.item&&x.owner!==target.owner));
    add('otherOwner',ask(target.key),target,ask(prior.key));
  }
  return {initial,edits,queries:mix(queries)};
}
module.exports={generate,calibration,test,noisy,follow};
