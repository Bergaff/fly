'use strict';
function makeStress9(base,random32){
  const names=['Мила','Мира','Нина','Зоя','Жанна','Яна','Алёна','Инна'];
  const external=['clean','typo25','typo50','typo100','drop5','drop15'];
  const internal=['noise001','noise05','bits8','bits4','bits2'];
  const conditions=[...external,...internal];
  const alphabet='абвгдеёжзийклмнопрстуфхцчшщъыьэюя';
  const rooms=[1,4,16];
  function scenarios(seed,condition,index=0){
    if(!conditions.includes(condition))throw Error('Unknown condition');
    const rate=Number(condition.replace(/\D/g,''))/100;
    const typo=condition.startsWith('typo')?rate:0,loss=condition.startsWith('drop')?rate:0;
    const key=seed+900000+index*100000;
    const random=random32(key+71000);
    return base.pairs(key,24).slice(0,24).map(p=>{
      const mask=p.hold.map(()=>Array.from({length:5},()=>random()));
      function observed(stream){
        return stream.map(([s,a,t,id],i)=>{
          const [drop,damage,index,operation,letter]=mask[i];
          if(drop<loss)return null;
          let name=names[id]?.toLowerCase()??'';
          if(name&&damage<typo){
            const at=Math.floor(index*name.length),choices=alphabet.replace(name[at],'');
            const ch=operation<.5?'':choices[Math.floor(letter*choices.length)];
            name=name.slice(0,at)+ch+name.slice(at+1);
          }
          return [s,a,t,name];
        });
      }
      return {ends:p.ends,target:p.target,other:p.other,unused:p.unused,names:p.names,
        streams:[observed(p.hold),observed(p.remove)],noiseSeed:Math.floor(random()*2**32)};
    });
  }
  return {names,external,internal,conditions,rooms,scenarios,shifts:base.shifts,actions:base.actions,sources:base.sources};
}
if(typeof module!=='undefined'){
  const base=require('../fly-brain-v8/task');
  module.exports=makeStress9(base,require('../fly-memory/topology').random32);
  if(require.main===module)console.log(JSON.stringify({banks:base.seeds.map(seed=>[seed,
    Array.from({length:9},(_,i)=>Array.from({length:8},(_,j)=>Number(i===j)))])}));
}
