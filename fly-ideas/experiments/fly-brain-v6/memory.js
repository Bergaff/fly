'use strict';
function makeMemory(api,task,graph){
  const modes=['full','shuffle','passive','constant','compact','gru','first','last','rule'];
  const sigmoid=x=>1/(1+Math.exp(-x));
  function gate(w,s,a){
    let out=w['gate.2.bias'][0];
    const weights=w['gate.0.weight'],bias=w['gate.0.bias'],read=w['gate.2.weight'];
    for(let i=0;i<142;i++)out+=read[i]*Math.tanh(bias[i]+weights[i*7+s]+weights[i*7+3+a]);
    return sigmoid(out);
  }
  function gru(w){
    const h=new Float64Array(13),u=new Float64Array(39),v=new Float64Array(39);
    const wi=w['rnn.weight_ih_l0'],wh=w['rnn.weight_hh_l0'];
    const bi=w['rnn.bias_ih_l0'],bh=w['rnn.bias_hh_l0'];
    function reset(){h.fill(0);}
    function step(s,a,z){
      for(let i=0;i<39;i++){
        let x=bi[i]+wi[i*15+s]+wi[i*15+3+a],y=bh[i];
        for(let j=0;j<8;j++)x+=wi[i*15+7+j]*z[j];
        for(let j=0;j<13;j++)y+=wh[i*13+j]*h[j];
        u[i]=x;v[i]=y;
      }
      for(let i=0;i<13;i++){
        const r=sigmoid(u[i]+v[i]),keep=sigmoid(u[i+13]+v[i+13]);
        const proposed=Math.tanh(u[i+26]+r*v[i+26]);
        h[i]=keep*h[i]+(1-keep)*proposed;
      }
    }
    function read(){
      const y=w['out.bias'].slice();
      for(let i=0;i<8;i++)for(let j=0;j<13;j++)y[i]+=h[j]*w['out.weight'][13*i+j];
      return y;
    }
    return {reset,step,read};
  }
  function winner(scores){
    const high=Math.max(...scores),id=scores.indexOf(high);
    return scores.some((v,i)=>i!==id&&high-v<=1e-7)?-1:id;
  }
  function setup(model,list){
    const {seed,weights}=model;
    const g=Array.from({length:3},(_,s)=>Array.from({length:4},(_,a)=>gate(weights.gate,s,a)));
    return {...task.bank(seed,list),weights,g,full:api.compile(graph.targets),
      shuffle:api.compile(api.rewire(seed).targets)};
  }
  function network(mode,env){
    const {inputs,overlap,g,weights}=env;
    if(!modes.includes(mode))throw Error('Unknown mode');
    if(mode==='gru'){
      const model=gru(weights.gru);
      return {reset:model.reset,step:([s,a,id])=>model.step(s,a,overlap[id]),read:()=>winner(model.read())};
    }
    if(['first','last','rule'].includes(mode)){
      let value=-1;
      return {reset(){value=-1;},step(event){
        if(mode==='last'||(mode==='first'&&value<0)||(mode==='rule'&&task.valid(event)))value=event[2];
      },read:()=>value};
    }
    if(mode==='compact'){
      const state=new Float64Array(8);
      return {reset(){state.fill(0);},step([s,a,id]){
        const alpha=g[s][a];
        for(let i=0;i<8;i++)state[i]=(1-alpha)*state[i]+alpha*overlap[id][i];
      },read:()=>winner(state.map(v=>10*v))};
    }
    const {ptr,to,gain}=mode==='shuffle'?env.shuffle:env.full;
    let x=new Float64Array(3715),next=x.slice(),active=new Uint16Array(3715),touched=active.slice(),n=0;
    const heap=new Uint16Array(128);
    function reset(){x.fill(0);next.fill(0);n=0;}
    function step([s,a,id]){
      const alpha=mode==='constant'?.5:g[s][a];
      let m=0;
      // Build the positive support before mixing. The scratch buffer starts at zero.
      for(let k=0;k<n;k++){
        const i=active[k],v=x[i];
        if(!next[i])touched[m++]=i;
        next[i]+=.8*v;
        if(mode!=='passive'){
          for(let e=ptr[i];e<ptr[i+1];e++){
            const j=to[e];
            if(!next[j])touched[m++]=j;
            next[j]+=gain[j]*v;
          }
        }
        x[i]=0;
      }
      for(const i of inputs[id])if(!next[i])touched[m++]=i;
      for(let k=0;k<m;k++){
        const i=touched[k];
        next[i]=(1-alpha)*Math.min(1,next[i]);
      }
      for(const i of inputs[id])next[i]+=alpha;
      let positive=0;
      for(let k=0;k<m;k++)if(next[touched[k]]>0)touched[positive++]=touched[k];
      n=api.compete(next,touched,positive,heap);
      [active,touched]=[touched,active];[x,next]=[next,x];
    }
    function read(){
      return winner(inputs.map(row=>{
        let sum=0;
        for(const i of row)sum+=x[i];
        return sum;
      }));
    }
    return {reset,step,read,activity:()=>x};
  }
  function predict(net,events){
    net.reset();
    for(const ev of events)net.step(ev);
    return net.read();
  }
  return {modes,setup,network,predict,gate,gru,winner};
}
if(typeof module!=='undefined')module.exports=makeMemory(require('../fly-brain-v5/network'),
  require('./task'),require('../fly-brain-v5/recurrent.json'));
