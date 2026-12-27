'use strict';
function makeBudget(api,previous,graph,random32){
  const modes=['random','cluster','isolated'],n=graph.targets.length;
  function partition(seed){
    const rng=random32(seed+93000),pick=m=>Math.floor(rng()*m);
    const group=new Uint8Array(n),ranges=[[0,graph.split],[graph.split,n]];
    for(const [a,b] of ranges){
      for(let i=a;i<b;i++)group[i]=i%3;
      for(let i=b-1;i>a;i--){
        const j=a+pick(i-a+1);
        [group[i],group[j]]=[group[j],group[i]];
      }
    }
    const random=group.slice(),links=graph.targets.map(()=>[]);
    // Count each directed edge at both ends; a reciprocal pair contributes twice.
    graph.targets.forEach((row,i)=>row.forEach(j=>{links[i].push(j);links[j].push(i);}));
    function gain(i,j){
      let d=0;
      for(const k of links[i])if(k!==j)d+=Number(group[k]===group[j])-Number(group[k]===group[i]);
      return d;
    }
    let exchanges=0,added=0;
    for(let k=0;k<100*n;k++){
      const i=pick(n),[a,b]=ranges[Number(i>=graph.split)],j=a+pick(b-a);
      if(group[i]===group[j])continue;
      const d=gain(i,j)+gain(j,i);
      if(d>0){
        [group[i],group[j]]=[group[j],group[i]];
        exchanges++;added+=d;
      }
    }
    return {random,cluster:group,exchanges,added};
  }
  function network(mode,env,partition){
    if(!modes.includes(mode))throw Error('Unknown group mode');
    const group=mode==='random'?partition.random:partition.cluster;
    const rows=graph.targets.map((row,i)=>mode==='isolated'?[]:row.filter(j=>group[i]===group[j]));
    const {gain,to,ptr}=api.compile(rows);
    const codes=[0,1,2].map(q=>env.inputs.map(row=>row.filter(i=>group[i]===q)));
    let x=new Float64Array(n),next=x.slice(),active=[];
    const stats={edges:to.length,minCode:Math.min(...codes.flat().map(row=>row.length)),
      sizes:[0,1,2].map(q=>group.filter(g=>g===q).length)};
    function reset(){x.fill(0);next.fill(0);active=[];}
    function step([s,a,t,id]){
      const alpha=env.gates[3*s+t][a],candidates=[[],[],[]];
      for(const i of active){
        if(!next[i])candidates[group[i]].push(i);
        next[i]+=.8*x[i];
        for(let e=ptr[i];e<ptr[i+1];e++){
          const j=to[e];
          if(!next[j])candidates[group[j]].push(j);
          next[j]+=gain[j]*x[i];
        }
        x[i]=0;
      }
      active=[];
      for(let q=0;q<3;q++){
        const items=candidates[q];
        for(const i of items)next[i]=(1-alpha[q])*Math.min(1,next[i]);
        for(const i of codes[q][id]){
          if(!next[i])items.push(i);
          next[i]+=alpha[q];
        }
        items.sort((i,j)=>next[j]-next[i]||i-j);
        for(let k=0;k<items.length;k++){
          if(k<42)active.push(items[k]);
          else next[items[k]]=0;
        }
      }
      [x,next]=[next,x];
    }
    function read(q){
      return previous.winner(codes[q].map(row=>row.reduce((sum,i)=>sum+x[i],0)));
    }
    return {reset,step,read,stats,activity:()=>x,group};
  }
  return {partition,network,modes};
}
if(typeof module!=='undefined'){
  const budget=makeBudget(require('../fly-brain-v5/network'),require('../fly-brain-v6/memory'),
    require('../fly-brain-v5/recurrent.json'),require('../fly-memory/topology').random32);
  module.exports=budget;
  if(require.main===module){
    const {setup,predict}=require('./memory'),{pairs}=require('./shifts');
    const {score,hash}=require('./run');
    const runs=require('./models.json').runs.map(model=>{
      const {seed}=model,partition=budget.partition(seed),env=setup(model,'novel');
      const cases={novel:{}},info={};
      for(const n of [24,60]){
        const samples=pairs(seed,'novel',n),models={};
        for(const mode of budget.modes){
          const net=budget.network(mode,env,partition);
          info[mode]=net.stats;
          const answers=samples.map(p=>[predict(net,p.hold),predict(net,p.change)]);
          models[mode]={...score(samples,answers),answers};
        }
        cases.novel[n]={hash:hash(samples),models};
      }
      console.error(seed,'done');
      return {seed,info,exchanges:partition.exchanges,added:partition.added,cases};
    });
    console.log(JSON.stringify({runs}));
  }
}
