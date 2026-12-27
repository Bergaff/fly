'use strict';
function makeShifts(task,random32){
  const seeds=[7103,7121,7151,7177,7207,7219];
  const shifts=['Утро','День','Вечер'];
  const settings={known:[24],novel:[12,24,60]};
  function pairs(seed,list,length){
    const rng=random32(seed+100000+length*100+(list==='novel'?10000:0));
    const pick=n=>Math.floor(rng()*n);
    function mix(a){
      for(let i=a.length-1;i>0;i--){
        const j=pick(i+1);
        [a[i],a[j]]=[a[j],a[i]];
      }
      return a;
    }
    const event=(type,slot,id)=>{
      const pool=task.types[type];
      return [...pool[pick(pool.length)],slot,id];
    };
    return Array.from({length:96},(_,k)=>{
      const target=k%3;
      const names=mix([0,1,2,3,4,5,6,7]),before=names.slice(0,3),after=before.slice();
      after[target]=names[3];
      const slots=mix(Array.from({length},(_,i)=>i%3));
      const hold=slots.map(q=>event(0,q,pick(8)));
      let edit;
      const writes=shifts.map((_,q)=>{
        const positions=mix(slots.flatMap((s,i)=>s===q?[i]:[]));
        let i=positions[0];
        if(q===target){
          i=Math.min(i,positions[1]);edit=Math.max(positions[0],positions[1]);
        }
        hold[i]=event(1,q,before[q]);
        return i;
      });
      hold[edit]=[2,1,target,names[3]];
      const change=hold.slice();change[edit]=[1,1,target,names[3]];
      return {target,writes,edit,before,after,hold,change};
    });
  }
  return {...task,seeds,shifts,settings,pairs};
}
if(typeof module!=='undefined'){
  const task=makeShifts(require('../fly-brain-v6/task'),require('../fly-memory/topology').random32);
  module.exports=task;
  if(require.main===module)console.log(JSON.stringify({types:task.types,
    banks:task.seeds.map(seed=>[seed,task.bank(seed,'known').overlap])}));
}
