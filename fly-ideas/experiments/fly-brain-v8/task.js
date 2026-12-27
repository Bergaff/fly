'use strict';
function makeLifecycle(prior,random32){
  const seeds=[8101,8111,8123,8147,8161,8179],delays=[0,24,60];
  const shifts=['Утро','День','Вечер'],actions=[...prior.actions,'Снять'];
  const {sources,lists}=prior;
  const empty=8;
  const allowed=([s,a])=>s<2&&(a<2||a===4);
  function bank(seed,list){
    const {inputs,overlap}=prior.bank(seed,list);
    return {inputs:[...inputs,[]],overlap:[...overlap,Array(8).fill(0)]};
  }
  function pairs(seed,delay){
    const rng=random32(seed+100000+delay*100),pick=n=>Math.floor(rng()*n);
    function noise(){
      let s,a;
      do{s=pick(3);a=pick(5);}while(allowed([s,a]));
      return [s,a,pick(3),a===4?empty:pick(8)];
    }
    const distract=n=>Array.from({length:n},noise);
    return Array.from({length:96},(_,k)=>{
      const target=k%3,other=(target+1+pick(2))%3,unused=3-target-other;
      const pool=Array.from({length:8},(_,i)=>i);
      const names=Array.from({length:4},()=>pool.splice(pick(pool.length),1)[0]);
      const [a,b,c,d]=names;
      const cmd=(action,t,id)=>[pick(2),action,t,id];
      const steps=[[cmd(0,target,a),cmd(0,other,a)],[cmd(1,target,b)],[cmd(1,target,c)],
        [cmd(1,other,c)],[[2,4,target,empty]],[],[cmd(0,target,d)],[cmd(4,other,empty)],[cmd(4,other,empty)]];
      const hold=[],ends=[];
      steps.forEach((events,i)=>{
        hold.push(...distract(i===5?delay:pick(4)),...events);
        ends.push(hold.length);
      });
      const remove=hold.slice();remove[ends[4]-1]=[1,4,target,empty];
      return {target,other,unused,names,hold,remove,ends};
    });
  }
  return {seeds,delays,actions,shifts,sources,lists,empty,allowed,bank,pairs};
}
if(typeof module!=='undefined'){
  const task=makeLifecycle(require('../fly-brain-v6/task'),require('../fly-memory/topology').random32);
  module.exports=task;
  if(require.main===module)console.log(JSON.stringify({banks:task.seeds.map(seed=>[seed,task.bank(seed,'known').overlap])}));
}
