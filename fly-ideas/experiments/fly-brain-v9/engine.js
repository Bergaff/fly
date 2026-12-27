'use strict';
function makeLab(task,{random32,topology,grams,banks,parts,graph,api,mem,winner}){
  const modes={
    table:{code:'exact',rule:true},direct:{code:'exact'},edit:{code:'edit'},bit:{code:'edit',flag:true},
    grams:{code:'grams'},random:{code:'random'},alpn:{code:'alpn'},perm:{code:'perm'},
    full:{code:'alpn',rec:'real'},guard:{code:'alpn',rec:'real',flag:true},
    shuffle:{code:'alpn',rec:'shuffle'},passive:{code:'alpn',rec:'none'},cross:{code:'perm',rec:'real'},
    gru:{code:'edit',gru:true},gruFly:{code:'alpn',gru:true}
  };
  const names=task.names.map(s=>s.toLowerCase()),slots=[0,1,2];
  const usesGraph=m=>['alpn','perm'].includes(modes[m].code);
  const available=(m,c)=>task.external.includes(c)||(!modes[m].rule&&!modes[m].gru);
  function distance(a,b){
    const row=Array.from({length:b.length+1},(_,i)=>i);
    for(let i=0;i<a.length;i++){
      let d=row[0];row[0]=i+1;
      for(let j=0;j<b.length;j++){
        const prev=row[j+1];
        row[j+1]=Math.min(row[j]+1,prev+1,d+Number(a[i]!==b[j]));d=prev;
      }
    }
    return row[b.length];
  }
  function lookup(word,kind){
    if(kind==='exact')return names.indexOf(word);
    const ds=names.map(v=>distance(v,word)),best=Math.min(...ds);
    return best<=1&&ds.indexOf(best)===ds.lastIndexOf(best)?ds.indexOf(best):-1;
  }
  function encoder(kind,seed){
    let code,bytes=0,scratch=0;
    if(kind==='alpn'||kind==='perm'){
      const {rows}=topology(parts,kind==='perm'?seed:null);
      const offsets=new Uint16Array(3716),edges=Uint16Array.from(rows.flat());
      rows.forEach((r,i)=>offsets[i+1]=offsets[i]+r.length);
      bytes=edges.byteLength+offsets.byteLength;
      scratch=274*12+64*10;
      code=word=>{
        const x=banks.input(word,seed),ids=new Uint16Array(64),top=new Float64Array(64).fill(-Infinity);
        for(let i=0;i<3715;i++){
          let v=0;
          for(let j=offsets[i];j<offsets[i+1];j++)v+=x[edges[j]];
          v*=1/Math.sqrt(offsets[i+1]-offsets[i]);
          if(v<=top[63])continue;
          let k=63;
          while(k>0&&v>top[k-1]){top[k]=top[k-1];ids[k]=ids[k-1];k--;}
          top[k]=v;ids[k]=i;
        }
        return ids.sort();
      };
    }else if(kind==='random'){
      code=word=>{
        let h=2166136261^(seed+9876);
        for(let i=0;i<word.length;i++)h=Math.imul(h^word.charCodeAt(i),16777619);
        const rng=random32(h>>>0),ids=new Set();
        while(ids.size<64)ids.add(Math.floor(rng()*3715));
        return Uint16Array.from(ids).sort();
      };
      scratch=128;
    }else if(kind==='grams')code=grams;
    const refs=code?names.map(code):[];
    bytes+=refs.reduce((sum,row)=>sum+(row.byteLength??row.join('').length*2),0);
    function encode(word,forGru=false){
      if(!word)return {ids:[],scores:new Float64Array(8),id:8};
      if(!code){
        const id=lookup(word,kind),scores=new Float64Array(8);
        if(id>=0)scores[id]=1;
        else if(!forGru)scores.fill(1);
        return {scores,id};
      }
      const ids=code(word),scores=Float64Array.from(refs,row=>{
        let shared=0;
        for(const v of row)shared+=+ids.includes(v);
        return 2*shared/(row.length+ids.length);
      });
      if(!forGru&&!scores.some(Boolean))scores.fill(1);
      return {ids,scores};
    }
    return {refs,encode,bytes,scratch};
  }
  const sigmoid=x=>1/(1+Math.exp(-x));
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
  function stateGraph(conn){
    const x=new Float64Array(3715),next=x.slice(),active=new Uint16Array(3715),heap=new Uint16Array(128);
    let count=0;
    function reset(){x.fill(0);count=0;}
    function step(ids,write,levels,at,value){
      if(write){
        for(let j=0;j<count;j++)x[active[j]]=0;
        count=0;
        for(const i of ids){x[i]=1;active[count++]=i;}
      }else{
        let n=0;
        // The previous and next supports may overlap, so accumulate each destination once.
        const dest=nextIds;
        for(let k=0;k<count;k++){
          const i=active[k],v=x[i];
          if(!next[i])dest[n++]=i;
          next[i]+=.8*v;
          if(conn)for(let e=conn.ptr[i];e<conn.ptr[i+1];e++){
            const j=conn.to[e];
            if(!next[j])dest[n++]=j;
            next[j]+=conn.gain[j]*v;
          }
          x[i]=0;
        }
        for(let k=0;k<n;k++){const i=dest[k];x[i]=Math.min(1,next[i]);next[i]=0;}
        count=api.compete(x,dest,n,heap);
        active.set(dest.subarray(0,count));
      }
      if(levels){
        let n=0;
        for(let k=0;k<count;k++){
          const i=active[k];x[i]=Math.round(x[i]*levels)/levels;
          if(x[i])active[n++]=i;
        }
        count=n;
      }
      if(value){
        const i=Math.floor(at*x.length);
        if(!x[i])active[count++]=i;
        x[i]=Math.min(1,x[i]+value);
      }
    }
    const nextIds=active.slice();
    return {x,step,reset,blank:()=>count===0,
      stored:x.byteLength+active.byteLength+4,temp:next.byteLength+heap.byteLength+nextIds.byteLength};
  }
  function prepare(model,mode){
    const cfg=modes[mode],{seed}=model;
    const enc=encoder(cfg.code,seed);
    const gates=cfg.rule||cfg.gru?null:Array.from({length:9},(_,i)=>
      Array.from({length:5},(_,a)=>Uint8Array.from(mem.gate(model.weights.gate,Math.floor(i/3),a,i%3),v=>+(v>=.5))));
    const weights=cfg.gru?(mode==='gruFly'?model.original:model.weights.split):model.weights.gate;
    const conn=cfg.rec==='real'?api.compile(graph.targets):cfg.rec==='shuffle'?api.compile(api.rewire(seed).targets):null;
    const dictionary=names.join('').length*2;
    const parameters=cfg.rule?0:Object.values(weights).reduce((s,w)=>s+w.length,0);
    const fixed=dictionary+enc.bytes+parameters*8+(gates?135:0)+
      (conn?Object.values(conn).reduce((s,v)=>s+v.byteLength,0):0);
    function room(condition,protect=cfg.flag){
      const gr=cfg.gru?slots.map(()=>gru(weights)):null;
      const channels=cfg.rec?slots.map(()=>stateGraph(conn)):null;
      const occupied=protect?new Uint8Array(3):null;
      const table=cfg.rule?new Int8Array(3):null;
      const rows=gr||table||channels?null:slots.map(()=>new Float64Array(8));
      const levels=condition.startsWith('bits')?2**Number(condition.slice(4))-1:0;
      const amp=condition==='noise001'?.001:condition==='noise05'?.05:0;
      let rng;
      function reset(key){
        rng=random32(key);
        if(occupied)occupied.fill(0);
        if(table)table.fill(8);
        for(const q of slots){
          if(gr)gr[q].reset();
          if(channels)channels[q].reset();
          if(rows)rows[q].fill(0);
        }
      }
      function step(event,cache){
        if(!event)return;
        const [s,a,t,word]=event;
        if(table){
          if(s<2&&(a<2||a===4))table[t]=word?lookup(word,'exact'):8;
          return;
        }
        const g=gates?.[3*s+t][a];
        let input;
        if(gr||g.some(Boolean)){
          input=cache?.get(word);
          if(!input){input=enc.encode(word,cfg.gru);cache?.set(word,input);}
        }
        if(gr){
          const x=new Float64Array(16);x[s]=1;x[3+a]=1;x.set(input.scores,8);
          gr[t].step(x);return;
        }
        for(let q=0;q<3;q++){
          const at=amp?rng():0,value=amp?rng()*amp:0;
          if(occupied&&g[q])occupied[q]=Number(!!word);
          if(channels)channels[q].step(input?.ids,g[q],levels,at,value);
          else{
            const row=rows[q];
            if(g[q])row.set(input.scores);
            if(levels)for(let i=0;i<8;i++)row[i]=Math.round(row[i]*levels)/levels;
            if(value){const i=Math.floor(at*8);row[i]=Math.min(1,row[i]+value);}
          }
        }
      }
      function read(q){
        if(table)return table[q];
        if(gr)return winner(gr[q].logits());
        if(occupied?!occupied[q]:channels?channels[q].blank():!rows[q].some(Boolean))return 8;
        if(rows)return winner(rows[q].map(v=>10*v));
        const x=channels[q].x;
        return winner(enc.refs.map(code=>10*code.reduce((v,i)=>v+x[i],0)/64));
      }
      const stored=table?3:gr?3*23*8:3*(channels?channels[0].stored:8*8)+(occupied?3:0);
      const temp=gr?3*2*69*8+128:channels?channels[0].temp*3:0;
      return {reset,step,read,stored,temp,logits:q=>gr[q].logits(),activity:q=>channels?.[q].x};
    }
    return {room,enc,gates,fixed,parameters};
  }
  return {modes,usesGraph,available,prepare,lookup,encoder};
}
if(typeof module!=='undefined'){
  const task=require('./task'),top=require('../fly-memory/topology');
  module.exports=makeLab(task,{...top,grams:require('../fly-recall/recall').grams,banks:require('../fly-brain-v3/banks'),
    parts:require('../fly-memory/graph.json'),graph:require('../fly-brain-v5/recurrent.json'),api:require('../fly-brain-v5/network'),
    mem:require('../fly-brain-v8/memory'),winner:require('../fly-brain-v6/memory').winner});
}
