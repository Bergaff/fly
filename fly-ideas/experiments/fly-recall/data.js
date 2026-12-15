'use strict';
const shapes='алый белый бежевый бирюзовый бордовый бронзовый голубой жёлтый зелёный золотой коричневый красный лиловый медный оранжевый розовый рыжий светлый серебристый серый синий сиреневый тёмный чёрный'.split(' ');
const objects='альбом блокнот браслет брелок будильник велосипед дневник зонт карандаш кошелёк костюм кубик мяч ноутбук пакет пенал плед портфель рюкзак самокат свитер стакан телефон фонарь чемодан шарф шлем фотоаппарат'.split(' ');
const names='алексея андрея анны антона артёма бориса вадима валерии василия веры виктора галины даниэла дарьи дмитрия евгения елены игоря ирины кирилла ларисы льва максима марины марии михаила надежды никиты ольги павла петра романа светланы сергея софьи татьяны юлии юрия'.split(' ');
function russian() {
  const out=[];
  for(const a of shapes) for(const b of objects) for(const c of names) out.push([a,b,c].join(' '));
  return out;
}
function english(text) {
  const tokens=text.toLowerCase().match(/[a-z]+/g);
  const keys=new Set();
  for(let i=0;i+2<tokens.length;i+=3) {
    const key=tokens.slice(i,i+3).join(' ');
    if(key.length>=15 && key.length<=35) keys.add(key);
  }
  return [...keys].sort();
}
function shuffled(values,rng) {
  const x=Array.from(values);
  for(let i=x.length-1;i>0;i--) {
    const j=Math.floor(rng()*(i+1));
    [x[i],x[j]]=[x[j],x[i]];
  }
  return x;
}
function typo(s,lang,rng) {
  const abc=lang==='ru'?'абвгдеёжзийклмнопрстуфхцчшщъыьэюя':'abcdefghijklmnopqrstuvwxyz';
  let i;
  do {i=Math.floor(rng()*s.length);} while(s[i]===' ');
  const j=(abc.indexOf(s[i])+1+Math.floor(rng()*(abc.length-1)))%abc.length;
  return s.slice(0,i)+abc[j]+s.slice(i+1);
}
const cut=s=>s.slice(0,Math.floor(s.length*.75)).trim();
const missing=s=>s.slice(s.indexOf(' ')+1);
if(typeof module!=='undefined') module.exports={russian,english,shuffled,typo,cut,missing};
