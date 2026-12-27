'use strict';
function makeTask(api,random32,novel){
  const seeds=[6101,6113,6121,6133,6151,6163],lengths=[12,24,64];
  const sources=['Координатор','Помощник','Гость'];
  const actions=['Назначить','Заменить','Обсудить','Спросить'];
  const lists={known:api.people,novel};
  const valid=([s,a])=>s<2&&a<2;
  const types=[[],[]];
  for(let s=0;s<3;s++)for(let a=0;a<4;a++)types[+valid([s,a])].push([s,a]);
  function bank(seed,list){
    const inputs=api.codes(seed,lists[list]);
    const overlap=inputs.map(row=>inputs.map(other=>row.filter(i=>other.includes(i)).length/64));
    return {inputs,overlap};
  }
  function pairs(seed,list,length){
    const rng=random32(seed+100000+100*length+(list==='novel'?10000:0));
    const pick=n=>Math.floor(rng()*n);
    function event(write,name){
      const pool=types[+write];
      return [...pool[pick(pool.length)],name];
    }
    return Array.from({length:128},()=>{
      let i=pick(length),j=pick(length-1);
      if(j>=i)j++;
      if(j<i)[i,j]=[j,i];
      const first=pick(8),next=(first+1+pick(7))%8;
      const hold=Array.from({length},()=>event(false,pick(8)));
      hold[i]=event(true,first);hold[j]=event(false,next);
      const change=hold.slice();change[j]=event(true,next);
      return {i,j,first,next,hold,change};
    });
  }
  return {seeds,lengths,sources,actions,lists,types,bank,pairs,valid};
}
if(typeof module!=='undefined'){
  const task=makeTask(require('../fly-brain-v5/network'),require('../fly-memory/topology').random32,
    require('../fly-brain-v5/followup').names);
  module.exports=task;
  if(require.main===module)console.log(JSON.stringify({types:task.types,
    banks:task.seeds.map(seed=>[seed,task.bank(seed,'known').overlap])}));
}
