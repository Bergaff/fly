'use strict';
function makeMemory8(api,previous,task,graph){
  const modes=['full','soft','shuffle','passive','compact','rounded','split','rule'];
  const slots=[0,1,2],sigmoid=x=>1/(1+Math.exp(-x));
  const {winner}=previous;
  function gate(w,s,a,t){
    const y=w['gate.2.bias'].slice(),weights=w['gate.0.weight'];
    for(let i=0;i<203;i++){
      const row=11*i;
      const h=Math.tanh(w['gate.0.bias'][i]+weights[row+s]+weights[row+3+a]+weights[row+8+t]);
      for(let j=0;j<3;j++)y[j]+=w['gate.2.weight'][j*203+i]*h;
    }
    return y.map(sigmoid);
  }
  function setup(model,list){
    const {seed,weights}=model;
    const gates=Array.from({length:9},(_,i)=>Array.from({length:5},(_,a)=>
      gate(weights.gate,Math.floor(i/3),a,i%3)));
    return {...task.bank(seed,list),weights,gates,full:api.compile(graph.targets),
      shuffle:api.compile(api.rewire(seed).targets)};
  }
  function gru(w){
    const wi=w['rnn.weight_ih_l0'],wh=w['rnn.weight_hh_l0'];
    const bi=w['rnn.bias_ih_l0'],bh=w['rnn.bias_hh_l0'];
    const size=bi.length/3,dim=wi.length/bi.length;
    const h=new Float64Array(size),u=new Float64Array(3*size),v=u.slice();
    function step(x){
      for(let i=0;i<3*size;i++){
        let a=bi[i],b=bh[i];
        for(let j=0;j<dim;j++)a+=wi[i*dim+j]*x[j];
        for(let j=0;j<size;j++)b+=wh[i*size+j]*h[j];
        u[i]=a;v[i]=b;
      }
      for(let i=0;i<size;i++){
        const reset=sigmoid(u[i]+v[i]),keep=sigmoid(u[i+size]+v[i+size]);
        const proposed=Math.tanh(u[i+2*size]+reset*v[i+2*size]);
        h[i]=keep*h[i]+(1-keep)*proposed;
      }
    }
    function logits(){
      const y=w['out.bias'].slice();
      for(let i=0;i<y.length;i++)for(let j=0;j<size;j++)y[i]+=h[j]*w['out.weight'][i*size+j];
      return y;
    }
    return {reset:()=>h.fill(0),step,logits};
  }
  function network(mode,env){
    const {overlap,weights,gates}=env;
    if(!modes.includes(mode))throw Error('Unknown mode');
    if(mode==='rule'){
      const state=slots.map(()=>task.empty);
      return {reset(){state.fill(task.empty);},step(event){
        if(task.allowed(event))state[event[2]]=event[3];
      },read:q=>state[q]};
    }
    if(mode==='split'){
      const nets=slots.map(()=>gru(weights.split)),x=new Float64Array(16);
      const logits=q=>nets[q].logits();
      return {reset(){for(const net of nets)net.reset();},step([s,a,t,id]){
        x.fill(0);x[s]=1;x[3+a]=1;x.set(overlap[id],8);
        nets[t].step(x);
      },logits,read:q=>winner(logits(q))};
    }
    const alpha=v=>mode==='soft'||mode==='compact'?v:Number(v>=.5);
    function reader(scores){
      const logits=q=>[...scores(q),.5].map(v=>10*v);
      return {logits,read:q=>winner(logits(q)),trace:q=>winner(Array.from(scores(q)))};
    }
    if(mode==='compact'||mode==='rounded'){
      const state=slots.map(()=>new Float64Array(8));
      return {reset(){for(const row of state)row.fill(0);},step([s,a,t,id]){
        for(let q=0;q<3;q++){
          const g=alpha(gates[3*s+t][a][q]);
          for(let j=0;j<8;j++)state[q][j]=(1-g)*state[q][j]+g*overlap[id][j];
        }
      },...reader(q=>state[q]),activity:q=>state[q]};
    }
    // A cancellation has an empty input code. With g=1 the selected KC row is zeroed.
    const nets=slots.map(q=>previous.network(mode==='soft'?'full':mode,
      {...env,g:gates.map(row=>row.map(g=>alpha(g[q])))}));
    const codes=env.inputs.slice(0,8);
    function scores(q){
      const x=nets[q].activity();
      return codes.map(code=>code.reduce((v,i)=>v+x[i],0)/code.length);
    }
    return {reset(){for(const net of nets)net.reset();},step([s,a,t,id]){
      for(const net of nets)net.step([3*s+t,a,id]);
    },...reader(scores),activity:q=>nets[q].activity()};
  }
  function predict(net,events){
    net.reset();
    for(const ev of events)net.step(ev);
    return slots.map(q=>net.read(q));
  }
  return {modes,setup,network,predict,gate};
}
if(typeof module!=='undefined')module.exports=makeMemory8(require('../fly-brain-v5/network'),
  require('../fly-brain-v6/memory'),require('./task'),require('../fly-brain-v5/recurrent.json'));
