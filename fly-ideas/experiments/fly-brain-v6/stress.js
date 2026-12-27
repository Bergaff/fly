'use strict';
function makeStress(memory){
  const modes=['full','shuffle','compact','gru','hard'],delays=[0,24,64,96,128];
  function stream(first,next,change,cycle){
    const others=[];
    for(let i=1;i<8;i++)if((next+i)%8!==first)others.push((next+i)%8);
    return [[0,0,first],[change?0:2,1,next],...Array.from({length:128},(_,i)=>
      [2,0,others[cycle?i%6:0]])];
  }
  function hard(env){
    return memory.network('compact',{...env,g:env.g.map(row=>row.map(v=>Number(v>=.5)))});
  }
  function trial(model){
    const env=memory.setup(model,'novel'),cases={};
    for(const mode of modes){
      const net=mode==='hard'?hard(env):memory.network(mode,env);
      const group=cases[mode]={};
      for(const kind of ['repeat','cycle']){
        const rows=group[kind]={};
        for(const d of delays)rows[d]={n:0,hold:0,change:0,both:0,answers:[]};
        for(let first=0;first<8;first++)for(let next=0;next<8;next++){
          if(first===next)continue;
          const answers=[false,true].map(change=>{
            net.reset();
            const result={};
            stream(first,next,change,kind==='cycle').forEach((event,i)=>{
              net.step(event);
              if(delays.includes(i-1))result[i-1]=net.read();
            });
            return result;
          });
          for(const d of delays){
            const r=rows[d],a=answers[0][d],b=answers[1][d];
            r.n++;r.hold+=+(a===first);r.change+=+(b===next);
            r.both+=+(a===first&&b===next);r.answers.push([a,b]);
          }
        }
      }
    }
    return {seed:model.seed,cases};
  }
  return {modes,delays,stream,hard,trial};
}
if(typeof module!=='undefined'){
  const stress=makeStress(require('./memory'));
  module.exports=stress;
  if(require.main===module){
    const runs=require('./models.json').runs.map(model=>{
      const r=stress.trial(model);
      console.error(model.seed,'done');
      return r;
    });
    console.log(JSON.stringify({runs}));
  }
}
