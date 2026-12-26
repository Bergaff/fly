'use strict';
const {random32}=require('../fly-memory/topology');
const {russian,shuffled}=require('../fly-recall/data');
const patterns=require('./patterns.json');
const places=[
  'на столе','на полке','на балконе','на кухне','на диване','на стуле','на окне','на тумбе',
  'в шкафу','в ящике','в коридоре','в гостиной','в спальне','в прихожей','в сумке','в машине',
  'в гараже','в саду','в кладовой','в подвале','в коробке','в комнате','в рюкзаке','в пакете',
  'у окна','у входа','у лифта','у стены','под столом','под диваном','под креслом','под стулом',
  'на верхней полке','на нижней полке','на кухонном столе','на письменном столе',
  'в синей коробке','в красной коробке','в правом ящике','в левом ящике',
  'у синей двери','у красной двери','у большого окна','у старого шкафа',
  'под белым столом','под круглым столом','под маленьким стулом','под большим креслом'
];
const rates=[.95,.85,.75,.65,.55];
const range=n=>Array.from({length:n},(_,i)=>i);
const seenWrite=patterns.train.filter(p=>p.includes('V'));
const seenAsk=patterns.train.filter(p=>!p.includes('V'));
function sentence(pattern,key,value=''){
  return pattern.replace('K',key).replace('V',value).replace(/ ([.,?])/g,'$1');
}
function generate(seed,drift){
  const rand=random32(seed+10000);
  const pick=a=>a[Math.floor(rand()*a.length)];
  const mix=a=>shuffled(a,rand);
  const history=rates.map(p=>range(80).filter(()=>rand()<p).length);
  const keys=mix(russian()).slice(0,1024);
  const old=keys.map(()=>pick(places));
  const other=old.map(v=>pick(places.filter(x=>x!==v)));
  const initial=mix(range(1024)).map(i=>({i,text:sentence(pick(seenWrite),keys[i],old[i])}));
  const truth=old.slice(),blocks=[];
  for(let block=0;block<32;block++){
    const order=mix(range(32)),discussions=[],audits=[];
    const audited=new Set(mix(range(32)).slice(0,3));
    for(const j of order){
      const i=block*32+j;
      const changed=j<16;
      if(changed)truth[i]=other[i];
      const messages=mix(range(5)).map(author=>{
        const good=rand()<rates[drift&&block>=8?4-author:author];
        const value=good?truth[i]:(changed?old[i]:other[i]);
        const novel=rand()<.5;
        const text=sentence(pick(novel?patterns.testWrite:seenWrite),keys[i],value);
        if(audited.has(j))audits.push({author,good});
        return {author,text,value,novel};
      });
      discussions.push({i,messages});
    }
    blocks.push({discussions,audits});
  }
  const questions=mix(range(1024)).map(i=>{
    const novel=i%2===0;
    return {i,novel,text:sentence(pick(novel?patterns.testAsk:seenAsk),keys[i])};
  });
  return {history,keys,old,truth,initial,blocks,questions};
}
module.exports={generate,places,sentence};
