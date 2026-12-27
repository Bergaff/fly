'use strict';
function makeEpisodes(random32){
  const seeds=[5101,5119,5147,5171],delays=[0,2,6,12,24];
  const strengths={silence:0,weak:.2,strong:1};
  const range=n=>Array.from({length:n},(_,i)=>i);
  function mix(values,rand){
    for(let i=values.length-1;i>0;i--){
      const j=Math.floor(rand()*(i+1));
      [values[i],values[j]]=[values[j],values[i]];
    }
    return values;
  }
  function generate(seed){
    const key=mix(range(8),random32(seed+10100)),trainRng=random32(seed+20200);
    const testRng=random32(seed+30300),selection=random32(seed+40400);
    const background=(n,rng)=>range(n).map(()=>Math.floor(8*rng()));
    const train=mix(range(1024).map(i=>({cue:i%8,
      noise:background(delays[Math.floor(i/8)%4],trainRng)})),trainRng)
      .map(row=>({...row,draw:selection()}));
    const test=range(128).map(i=>({cue:i%8,noise:background(24,testRng)}));
    return {key,train,test};
  }
  function trainOne(memory,row,key){
    memory.cue(row.cue);
    for(const id of row.noise)memory.step(id,.2);
    const selected=memory.choose(row.draw);
    const hit=selected===key[row.cue];
    memory.feedback(hit);
    return hit;
  }
  return {seeds,delays,strengths,generate,trainOne};
}
if(typeof module!=='undefined')module.exports=makeEpisodes(require('../fly-memory/topology').random32);
