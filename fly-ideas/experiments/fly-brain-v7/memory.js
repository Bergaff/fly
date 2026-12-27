'use strict';
function makeSchedule(api,previous,task,graph){
  const modes=['full','shuffle','passive','compact','hard','common','split','single','rule'];
  const slots=[0,1,2],sigmoid=x=>1/(1+Math.exp(-x));
  const {winner}=previous;
  function gate(w,s,a,t){
    const y=w['gate.2.bias'].slice(),weights=w['gate.0.weight'];
    for(let i=0;i<216;i++){
      const row=10*i;
      const h=Math.tanh(w['gate.0.bias'][i]+weights[row+s]+weights[row+3+a]+weights[row+7+t]);
      for(let j=0;j<3;j++)y[j]+=w['gate.2.weight'][j*216+i]*h;
    }
    return y.map(sigmoid);
  }
  function setup(model,list){
    const {seed,weights}=model;
    // Flatten source and shift to reuse the 0.6 recurrent cell without changing its dynamics.
    const gates=Array.from({length:9},(_,i)=>Array.from({length:4},(_,a)=>
      gate(weights.gate,Math.floor(i/3),a,i%3)));
    return {...task.bank(seed,list),weights,gates,full:api.compile(graph.targets),
      shuffle:api.compile(api.rewire(seed).targets)};
  }
  function gru(w){
    const wi=w['rnn.weight_ih_l0'],wh=w['rnn.weight_hh_l0'];
    const bi=w['rnn.bias_ih_l0'],bh=w['rnn.bias_hh_l0'];
    const size=bi.length/3,dim=wi.length/bi.length;
    const h=new Float64Array(size),u=new Float64Array(3*size),v=u.slice();
    function advance(x,output){
      for(let i=0;i<3*size;i++){
        let a=bi[i],b=bh[i];
        for(let j=0;j<dim;j++)a+=wi[i*dim+j]*x[j];
        for(let j=0;j<size;j++)b+=wh[i*size+j]*h[j];
        u[i]=a;v[i]=b;
      }
      for(let i=0;i<size;i++){
        const reset=sigmoid(u[i]+v[i]),keep=sigmoid(u[i+size]+v[i+size]);
        const proposed=Math.tanh(u[i+2*size]+reset*v[i+2*size]);
        output[i]=keep*h[i]+(1-keep)*proposed;
      }
    }
    function logits(q){
      // Answer different queries from the very same hidden state.
      let final=h;
      if(q!==undefined){
        const x=new Float64Array(dim);x[7+q]=1;x[18]=1;
        final=new Float64Array(size);advance(x,final);
      }
      const y=w['out.bias'].slice();
      for(let i=0;i<8;i++)for(let j=0;j<size;j++)y[i]+=final[j]*w['out.weight'][i*size+j];
      return y;
    }
    return {reset:()=>h.fill(0),step:x=>advance(x,h),logits};
  }
  function network(mode,env){
    const {overlap,weights,gates}=env;
    if(!modes.includes(mode))throw Error('Unknown mode');
    if(mode==='single'||mode==='rule'){
      const state=slots.map(()=>-1);
      return {reset(){state.fill(-1);},step(event){
        if(!task.valid(event))return;
        if(mode==='single')state.fill(event[3]);
        else state[event[2]]=event[3];
      },read:q=>state[q]};
    }
    if(mode==='common'||mode==='split'){
      const split=mode==='split',nets=Array.from({length:split?3:1},()=>gru(weights[mode]));
      const x=new Float64Array(split?15:19);
      const logits=q=>split?nets[q].logits():nets[0].logits(q);
      return {reset(){for(const net of nets)net.reset();},step([s,a,t,id]){
        x.fill(0);x[s]=1;x[3+a]=1;
        if(!split)x[7+t]=1;
        x.set(overlap[id],split?7:10);
        nets[split?t:0].step(x);
      },logits,read:q=>winner(logits(q))};
    }
    if(mode==='compact'||mode==='hard'){
      const state=slots.map(()=>new Float64Array(8));
      const logits=q=>state[q].map(v=>10*v);
      return {reset(){for(const row of state)row.fill(0);},step([s,a,t,id]){
        const g=gates[3*s+t][a];
        for(let q=0;q<3;q++){
          const alpha=mode==='hard'?Number(g[q]>=.5):g[q];
          for(let j=0;j<8;j++)state[q][j]=(1-alpha)*state[q][j]+alpha*overlap[id][j];
        }
      },logits,read:q=>winner(logits(q))};
    }
    const nets=slots.map(q=>previous.network(mode,{...env,g:gates.map(row=>row.map(g=>g[q]))}));
    return {reset(){for(const net of nets)net.reset();},step([s,a,t,id]){
      for(const net of nets)net.step([3*s+t,a,id]);
    },read:q=>nets[q].read(),activity:q=>nets[q].activity()};
  }
  function predict(net,events){
    net.reset();
    for(const ev of events)net.step(ev);
    return slots.map(q=>net.read(q));
  }
  return {modes,setup,network,predict,gate};
}
if(typeof module!=='undefined')module.exports=makeSchedule(require('../fly-brain-v5/network'),
  require('../fly-brain-v6/memory'),require('./shifts'),require('../fly-brain-v5/recurrent.json'));
