'use strict';
function textMemory({random32,study}){
  const budget=320*1024,header=1024,utf=new TextEncoder();
  const archives=['text','hybrid','index','vector'];
  const methods=[...archives,'free','real','swap','linear','mlp'];
  const normalize=s=>s.toLowerCase().normalize('NFC').replace(/ё/g,'е').replace(/[^а-яa-z0-9]+/g,' ').trim();
  function hash(s,seed=0){
    let h=2166136261^seed;
    for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);
    return mix(h);
  }
  function mix(h){
    h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);
    return (h^(h>>>16))>>>0;
  }
  const fingerprint=s=>hash(s)+'.'+hash(s,328921);
  function features(key){
    const tokens=new Set();
    for(const word of key.split(' ')){
      if(!word)continue;
      tokens.add(hash('='+word));
      const v='^'+word+'$';
      for(const size of [3,4])for(let i=0;i<=v.length-size;i++)tokens.add(hash(v.slice(i,i+size)));
    }
    return Uint32Array.from(tokens).sort();
  }
  function dice(a,b){
    let i=0,j=0,n=0;
    while(i<a.length&&j<b.length){
      if(a[i]<b[j])i++;
      else if(b[j]<a[i])j++;
      else {n++;i++;j++;}
    }
    return 2*n/(a.length+b.length||1);
  }
  function freeGraph(seed){
    const r=random32(seed+490),ptr=Uint16Array.from({length:3716},(_,i)=>6*i),edges=new Uint16Array(3715*6);
    for(let i=0;i<3715;i++){
      const v=new Set();
      while(v.size<6)v.add(Math.floor(274*r()));
      edges.set([...v].sort((a,b)=>a-b),i*6);
    }
    return {ptr,edges};
  }
  function graphFor(m,seed){
    if(['free','hybrid','index'].includes(m))return freeGraph(seed);
    return ['real','swap'].includes(m)?study.graph(m,seed):null;
  }
  function scatter(ids,seed,n,repeats){
    const x=new Int32Array(n);
    for(let j=0;j<ids.length;j++){
      let v=ids[j]^seed;
      for(let t=0;t<repeats;t++){
        v=mix(v+0x9e3779b9);
        x[v%n]+=v>>>31?-1:1;
      }
    }
    return x;
  }
  function encode(m,key,seed,g){
    const ids=features(key);
    if(m==='text')return ids;
    if(g){
      const code=study.project(scatter(ids,seed,274,4),g,64);
      return m==='hybrid'?{ids,code}:code;
    }
    const x=scatter(ids,seed,m==='linear'?5056:512,1);
    if(m==='vector'){
      const v=Int8Array.from(x,a=>Math.max(-127,Math.min(127,a)));
      return {v,len:Math.fround(Math.sqrt(v.reduce((s,n)=>s+n*n,0)))};
    }
    const norm=Math.sqrt(x.reduce((s,v)=>s+v*v,0))||1;
    return Float32Array.from(x,v=>v/norm);
  }
  function similarity(m,a,b,weight){
    if(m==='hybrid')return (1-weight)*dice(a.ids,b.ids)+weight*dice(a.code,b.code);
    if(m!=='vector')return dice(a,b);
    let dot=0;
    for(let i=0;i<512;i++)dot+=a.v[i]*b.v[i];
    return dot/(a.len*b.len||1);
  }
  function entrySize(m,s){
    return 13+({text:0,hybrid:128,index:128,vector:516}[m])+(['text','hybrid'].includes(m)?utf.encode(s).length:0);
  }
  function decision(row,cfg){
    return row.answer>=0&&row.score>=cfg.min&&row.gap>1e-8&&row.gap>=cfg.gap?row.answer:-1;
  }
  function net(m,seed,g,rate){
    const isMLP=m==='mlp',n=g?3715:isMLP?512:5056,h=144;
    const r=random32(seed+31),init=len=>Float32Array.from({length:len},()=>.15*(2*r()-1));
    const W=isMLP?init(16*h):new Float32Array(16*n);
    const U=isMLP?init(h*n):null,b=isMLP?new Float32Array(h):null,c=isMLP?new Float32Array(16):null;
    const hidden=new Float64Array(h),out=new Float64Array(16);
    function forward(x){
      if(isMLP){
        for(let j=0;j<h;j++){
          let v=b[j];for(let i=0;i<n;i++)v+=U[j*n+i]*x[i];hidden[j]=Math.tanh(v);
        }
        let max=-Infinity;
        for(let a=0;a<16;a++){
          let y=c[a];for(let j=0;j<h;j++)y+=W[a*h+j]*hidden[j];
          out[a]=y;max=Math.max(max,y);
        }
        let z=0;
        for(let a=0;a<16;a++)z+=out[a]=Math.exp(out[a]-max);
        for(let a=0;a<16;a++)out[a]/=z;
      }else for(let a=0;a<16;a++){
        let v=0;
        if(g){for(let j=0;j<64;j++)v+=W[a*n+x[j]];v/=8;}
        else for(let j=0;j<n;j++)v+=W[a*n+j]*x[j];
        out[a]=v;
      }
    }
    function write(x,label){
      forward(x);
      if(isMLP){
        const grad=new Float64Array(h);
        for(let a=0;a<16;a++){
          const err=rate*(Number(a===label)-out[a]);c[a]+=err;
          for(let j=0;j<h;j++){grad[j]+=W[a*h+j]*err;W[a*h+j]+=err*hidden[j];}
        }
        for(let j=0;j<h;j++){
          const v=grad[j]*(1-hidden[j]**2);b[j]+=v;
          for(let i=0;i<n;i++)U[j*n+i]+=v*x[i];
        }
      }else for(let a=0;a<16;a++){
        const err=rate*(Number(a===label)-out[a]);
        if(g)for(let j=0;j<64;j++)W[a*n+x[j]]+=err/8;
        else for(let j=0;j<n;j++)W[a*n+j]+=err*x[j];
      }
    }
    function read(x){
      forward(x);
      let score=-Infinity,next=-Infinity,answer=-1;
      for(let a=0;a<16;a++){
        const v=out[a];
        if(v>score){next=score;score=v;answer=a;}else if(v>next)next=v;
      }
      return {answer,score,gap:score-next};
    }
    const arrays=[W,U,b,c].filter(Boolean);
    return {write,read,arrays,bytes:arrays.reduce((s,x)=>s+x.byteLength,0)};
  }
  function create(m,seed,cfg,options={}){
    if(!methods.includes(m))throw Error('Метод не поддерживается');
    const g=graphFor(m,seed),storage=new Map(),network=archives.includes(m)?null:net(m,seed,g,cfg.rate);
    let bytes=header+(g?g.ptr.byteLength+g.edges.byteLength:0)+(network?.bytes||0),evicted=0;
    if(bytes>budget)throw Error('Бюджет превышен');
    const code=key=>encode(m,key,seed,g);
    const get=options.code||code;
    function write(input,label){
      const key=normalize(input);if(!key)throw Error('Пустой ключ');
      if(network){network.write(get(key),label);return;}
      const fp=fingerprint(key),size=entrySize(m,key);
      const prior=storage.get(fp);
      if(prior){prior.label=label;return;}
      if(size+header+(g?g.ptr.byteLength+g.edges.byteLength:0)>budget)throw Error('Слишком длинная запись');
      const value=get(key);
      while(size+bytes>budget){
        const id=storage.keys().next().value;
        bytes-=storage.get(id).size;storage.delete(id);evicted++;
      }
      const payload=m==='text'?key:m==='hybrid'?{key,code:value.code}:value;
      storage.set(fp,{size,label,payload});bytes+=size;
    }
    function read(input){
      const key=normalize(input);
      if(!key)return {answer:-1,score:0,gap:0};
      const x=get(key);
      if(network)return network.read(x);
      let score=-Infinity,next=-Infinity,answer=-1,found;
      for(const [fp,row] of storage){
        const a=row.payload;
        let v;
        if(options.compare)v=options.compare(key,fp,x,a);
        else if(m==='text')v=dice(x,features(a));
        else if(m==='hybrid')v=similarity(m,x,{ids:features(a.key),code:a.code},cfg.weight);
        else v=similarity(m,x,a,cfg.weight);
        if(v>score){next=score;score=v;answer=row.label;found=fp;}else if(v>next)next=v;
      }
      if(!found)return {answer:-1,score:0,gap:0};
      return {answer,score,gap:score-Math.max(next,0),found};
    }
    return {write,read,code,network,storage,info:()=>({bytes,evicted,stored:storage.size})};
  }
  return {methods,archives,normalize,features,hash,dice,fingerprint,freeGraph,graphFor,encode,similarity,entrySize,decision,create,budget,header};
}
if(typeof module!=='undefined')module.exports=textMemory({random32:require('../fly-memory/topology').random32,study:require('../fly-brain-v20/study')});
