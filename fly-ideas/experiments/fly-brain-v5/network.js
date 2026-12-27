'use strict';
function makeNetwork({create,random32},projection){
  const n=3715,outputs=8,capacity=128;
  const people=['Анна','Мария','Ирина','Вера','Ольга','Елена','Дарья','Юлия'];
  const locations=['в шкафу','на кухне','в машине','в прихожей','на полке','на балконе','в саду','под столом'];
  const modes=['full','passive','dense','noDecay','untrained','shuffle','reset','register'];
  function codes(seed,names=people){
    const encoder=create('base',seed);
    return names.map(name=>encoder.code(name).sort());
  }
  // Directed double-edge swaps preserve source and target degrees and side pairs.
  function rewire(seed){
    const rng=random32(seed+39000);
    const rows=projection.targets.map(row=>new Set(row)),buckets=[[],[],[],[]];
    const side=i=>Number(i>=projection.split);
    rows.forEach((row,i)=>row.forEach(j=>buckets[2*side(i)+side(j)].push([i,j])));
    let swaps=0,common=0;
    for(const edges of buckets){
      const pick=()=>edges[Math.floor(rng()*edges.length)];
      for(let t=0;t<20*edges.length;t++){
        const a=pick(),b=pick(),[i,j]=a,[u,v]=b;
        if(i===v||u===j||rows[i].has(v)||rows[u].has(j))continue;
        rows[i].delete(j);rows[u].delete(v);
        rows[i].add(v);rows[u].add(j);
        a[1]=v;b[1]=j;swaps++;
      }
    }
    const targets=rows.map((row,i)=>{
      common+=projection.targets[i].filter(j=>row.has(j)).length;
      return [...row].sort((a,b)=>a-b);
    });
    return {targets,swaps,common};
  }
  function compile(rows){
    const ptr=new Uint32Array(n+1),to=Uint16Array.from(rows.flat()),degree=new Uint16Array(n);
    for(let i=0;i<n;i++)ptr[i+1]=ptr[i]+rows[i].length;
    for(const j of to)degree[j]++;
    const gain=Float64Array.from(degree,d=>d ? .55/d : 0);
    return {ptr,to,degree,gain};
  }
  function setup(seed,control=true){
    const mix=control?rewire(seed):null;
    return {inputs:codes(seed),real:compile(projection.targets),shuffle:mix?compile(mix.targets):null,
      swaps:mix?.swaps,common:mix?.common};
  }
  // Min-heap. On ties a smaller cell index wins.
  function compete(values,active,size,heap){
    if(size<=capacity)return size;
    const worse=(i,j)=>values[i]<values[j]||(values[i]===values[j]&&i>j);
    for(let k=0;k<size;k++){
      const i=active[k];
      if(k<capacity){
        let p=k;
        while(p>0){
          const u=(p-1)>>1;
          if(!worse(i,heap[u]))break;
          heap[p]=heap[u];p=u;
        }
        heap[p]=i;
      }else if(worse(heap[0],i)){
        values[heap[0]]=0;
        let p=0;
        while(2*p+1<capacity){
          let c=2*p+1;
          if(c+1<capacity&&worse(heap[c+1],heap[c]))c++;
          if(!worse(heap[c],i))break;
          heap[p]=heap[c];p=c;
        }
        heap[p]=i;
      }else values[i]=0;
    }
    active.set(heap);
    return capacity;
  }
  class Memory{
    constructor(mode,env){
      if(!modes.includes(mode))throw Error('Unknown mode');
      this.mode=mode;this.inputs=env.inputs;
      this.keep=mode==='noDecay'?1:.8;
      this.graph=mode==='shuffle'?env.shuffle:env.real;
      if(!this.graph)throw Error('Projection unavailable');
      this.x=new Float64Array(n);this.next=new Float64Array(n);
      this.active=new Uint16Array(n);this.heap=new Uint16Array(capacity);
      this.size=0;this.weights=new Float32Array(n*outputs);
      this.awaiting=null;
    }
    cue(id){
      this.awaiting=null;
      this.x.fill(0);this.size=0;
      for(const i of this.inputs[id]){this.x[i]=1;this.active[this.size++]=i;}
    }
    step(id,strength){
      this.awaiting=null;
      const {x,next,active,mode,graph:{ptr,to,gain}}=this;
      if(mode==='register')return;
      next.fill(0);
      if(mode!=='reset'){
        const keep=this.keep;
        for(let k=0;k<this.size;k++){
          const i=active[k],v=x[i];
          next[i]+=v*keep;
          if(mode!=='passive'){
            for(let e=ptr[i];e<ptr[i+1];e++){
              const j=to[e];
              next[j]+=gain[j]*v;
            }
          }
        }
      }
      if(strength)for(const i of this.inputs[id])next[i]+=strength;
      let count=0;
      for(let i=0;i<n;i++)if(next[i]>0){
        if(next[i]>1)next[i]=1;
        active[count++]=i;
      }
      this.size=mode==='dense'?count:compete(next,active,count,this.heap);
      this.x=next;this.next=x;
    }
    read(){
      const logits=new Float64Array(outputs);
      for(let k=0;k<this.size;k++){
        const i=this.active[k],v=this.x[i]/8;
        for(let j=0;j<outputs;j++)logits[j]+=this.weights[outputs*i+j]*v;
      }
      const top=Math.max(...logits),winner=logits.indexOf(top);
      let second=-Infinity;
      const p=logits.map((v,j)=>{
        if(j!==winner)second=Math.max(second,v);
        return Math.exp(v-top);
      });
      const sum=p.reduce((a,b)=>a+b,0);
      for(let j=0;j<outputs;j++)p[j]/=sum;
      return {id:top-second>1e-7?winner:-1,p,margin:top-second};
    }
    choose(u){
      const {p}=this.read();
      let id=0;
      while(id<outputs-1&&(u-=p[id])>=0)id++;
      this.awaiting={id,p};
      return id;
    }
    feedback(hit){
      if(!this.awaiting||typeof hit!=='boolean')throw Error('One binary reward required after a choice');
      const {id,p}=this.awaiting;
      this.awaiting=null;
      if(this.mode==='untrained')return;
      const rate=2*(Number(hit)-1/outputs);
      for(let k=0;k<this.size;k++){
        const i=this.active[k],alpha=rate*this.x[i]/8;
        for(let j=0;j<outputs;j++)this.weights[outputs*i+j]+=alpha*(Number(j===id)-p[j]);
      }
    }
    activity(){
      let total=0;
      for(let k=0;k<this.size;k++)total+=this.x[this.active[k]];
      return total;
    }
  }
  return {people,locations,modes,Memory,setup,rewire,compile,compete,codes};
}
if(typeof module!=='undefined')module.exports=makeNetwork({...require('../fly-brain-v3/banks'),
  ...require('../fly-memory/topology')},require('./recurrent.json'));
