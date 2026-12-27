'use strict';
function makeStudy({random32,topology},parts){
  const seeds=Array.from({length:32},(_,i)=>2010001+i*10007);
  const widths=[16,64,256],types=['real','swap','random'];
  const methods=['raw','lift','proto','nearest',...widths.flatMap(k=>types.map(t=>t+k)),...types.map(t=>t+'Proto')];
  const range=n=>Array.from({length:n},(_,i)=>i);
  function shuffle(xs,r){
    for(let i=xs.length-1;i>0;i--){
      const j=Math.floor((i+1)*r());[xs[i],xs[j]]=[xs[j],xs[i]];
    }
    return xs;
  }
  function dot(x,y){let v=0;for(let i=0;i<x.length;i++)v+=x[i]*y[i];return v;}
  function normalize(x){
    const len=Math.sqrt(dot(x,x));
    if(len>0)for(let j=0;j<x.length;j++)x[j]/=len;
    return x;
  }
  function decode(type,code){
    if(type==='digits')return Float64Array.from(code,c=>parseInt(c,17));
    const view=new DataView(Uint8Array.from(atob(code),c=>c.charCodeAt(0)).buffer);
    return Float64Array.from({length:128},(_,j)=>{
      const x=view.getFloat32(j*4,true);
      return Math.sign(x)*Math.log1p(Math.abs(x));
    });
  }
  function dataset(type,data){
    const gas=type==='gas',n=gas?128:64,C=data.pool.length;
    const mu=new Float64Array(n),scale=new Float64Array(n);
    const cal=data.pool.flatMap(rows=>rows.slice(0,8).map(r=>decode(type,r[3])));
    for(const x of cal)for(let j=0;j<n;j++)mu[j]+=x[j]/cal.length;
    for(const x of cal)for(let j=0;j<n;j++)scale[j]+=(x[j]-mu[j])**2/cal.length;
    for(let j=0;j<n;j++)scale[j]=gas?Math.max(.001,Math.sqrt(scale[j])):1;
    function preprocess(code){
      const x=decode(type,code);
      for(let j=0;j<n;j++){
        const v=(x[j]-mu[j])/scale[j];
        x[j]=gas?Math.max(-5,Math.min(5,v)):v;
      }
      return normalize(x);
    }
    const raw=[],labels=[],codes=[];
    function append(row){
      const id=raw.length;
      raw.push(preprocess(row[3]));labels.push(row[2]);codes.push(row[3]);return id;
    }
    const pool=data.pool.map(rows=>rows.slice(8).map(append));
    const tests={};
    for(const [name,rows] of Object.entries(data))if(name!=='pool')tests[name]=rows.flat().map(append);
    return {type,n,C,mu,scale,pool,tests,raw,labels,codes,preprocess};
  }
  function schedule(data,seed){
    const {C,pool}=data;
    const key=seed+(data.type==='gas'?7000000:0);
    const r=random32(key+11),policy=random32(key+12),ties=random32(key+13);
    const labels=shuffle(range(C),r);
    const old=labels.slice(0,C/2),fresh=labels.slice(C/2);
    const stream=pool.map(ids=>shuffle(ids.slice(),r).slice(0,64));
    const round=(xs,t)=>shuffle(xs.slice(),r).map(c=>stream[c][t]);
    const rounds=(xs,start,count)=>range(count).map(t=>round(xs,start+t));
    const mixed=rounds(labels,0,16),first=rounds(old,0,16),second=rounds(fresh,0,16);
    const changed=shuffle(range(C),r).slice(0,C/2);
    const initial=shuffle(range(C).map(i=>i%3),r);
    const switched=initial.map((a,c)=>changed.includes(c)?(a+1+Math.floor(2*r()))%3:a);
    function bandit(rows){
      return rows.map(block=>block.map(id=>({id,explore:policy()<.2,draw:policy(),tie:policy()})));
    }
    const before=bandit(rounds(labels,0,32)),after=bandit(rounds(changed,32,32));
    const tie=data.raw.map(()=>ties());
    return {seed,key,old,fresh,changed,initial,switched,mixed,first,second,before,after,tie};
  }
  function graph(type,seed){
    const {rows}=topology(parts,type==='swap'?seed+411:null);
    if(type==='random'){
      const r=random32(seed+412);let offset=0,i=0;
      for(const p of parts){
        for(const row of p.inputs){
          const ids=new Set();
          while(ids.size<row.length)ids.add(offset+Math.floor(p.alpn.length*r()));
          rows[i++]=[...ids].sort((a,b)=>a-b);
        }
        offset+=p.alpn.length;
      }
    }
    const ptr=new Uint16Array(rows.length+1),edges=Uint16Array.from(rows.flat());
    rows.forEach((v,i)=>ptr[i+1]=ptr[i]+v.length);
    return {ptr,edges};
  }
  function matrix(n,seed){
    const r=random32(seed+410);
    return Int8Array.from({length:274*n},()=>r()<.5?-1:1);
  }
  function lift(x,mat){
    const y=new Float64Array(274);let j=0;
    for(let i=0;i<274;i++)for(let q=0;q<x.length;q++)y[i]+=mat[j++]*x[q];
    return normalize(y);
  }
  // Bounded heap, weakest item first. Smaller index wins an exact tie.
  function project(x,{edges,ptr},k){
    const top=new Uint16Array(k),scores=new Float64Array(k);let len=0;
    function below(i,j){return scores[i]<scores[j]||(scores[i]===scores[j]&&top[i]>top[j]);}
    function swap(a,b){
      const id=top[a],v=scores[a];top[a]=top[b];scores[a]=scores[b];top[b]=id;scores[b]=v;
    }
    for(let i=0;i<ptr.length-1;i++){
      let v=0;
      for(let e=ptr[i];e<ptr[i+1];e++)v+=x[edges[e]];
      v/=Math.sqrt(ptr[i+1]-ptr[i]);
      if(len<k){
        let t=len++;top[t]=i;scores[t]=v;
        while(t&&below(t,(t-1)>>1)){swap(t,(t-1)>>1);t=(t-1)>>1;}
      }else if(v>scores[0]){
        top[0]=i;scores[0]=v;
        let t=0;
        while(2*t+1<len){
          let b=2*t+1;
          if(b+1<len&&below(b+1,b))b++;
          if(!below(b,t))break;
          swap(t,b);t=b;
        }
      }
    }
    return top.sort();
  }
  function config(m,n){
    const type=types.find(t=>m.startsWith(t));
    const k=type?(parseInt(m.slice(type.length))||64):0;
    const kind=m==='nearest'?'nearest':m.toLowerCase().endsWith('proto')?'proto':'delta';
    return {kind,type,k,dim:k?3715:m==='lift'?274:n,code:type?type+k:m==='lift'?'lift':'raw'};
  }
  function encoder(m,n,seed){
    const cfg=config(m,n),mat=cfg.code==='raw'?null:matrix(n,seed);
    const g=cfg.k?graph(cfg.type,seed):null;
    function encode(x){
      if(!mat)return x;
      const y=lift(x,mat);
      return g?project(y,g,cfg.k):y;
    }
    return {encode,bytes:(mat?.byteLength||0)+(g?g.ptr.byteLength+g.edges.byteLength:0)};
  }
  function choose(scores,draw){
    let best=-Infinity,ties=0;
    for(const v of scores)if(v>best){best=v;ties=1;}else if(v===best)ties++;
    let t=Math.floor(draw*ties);
    for(let i=0;i<scores.length;i++)if(scores[i]===best&&t--===0)return i;
    throw Error('Non-finite prediction');
  }
  function learner(m,n,outputs){
    const {kind,k,dim}=config(m,n),gain=k?1/Math.sqrt(k):1;
    const W=kind==='nearest'?[]:range(outputs).map(()=>new Float64Array(dim));
    const norm=kind==='proto'?new Float64Array(outputs):null;
    const memory=[],y=new Float64Array(outputs);
    function predict(x,draw){
      if(kind==='nearest'){
        if(!memory.length)return Math.floor(outputs*draw);
        let hi=-Infinity,answer=0,ties=0;
        for(const [z,c] of memory){
          const s=dot(z,x);
          if(s>hi){hi=s;answer=c;ties=1;}else if(s===hi)ties++;
        }
        if(ties>1){
          let t=Math.floor(draw*ties);
          for(const [z,c] of memory)if(dot(z,x)===hi&&t--===0)return c;
        }
        return answer;
      }
      for(let c=0;c<outputs;c++){
        const w=W[c];let s=0;
        if(k){for(let j=0;j<k;j++)s+=w[x[j]];s*=gain;}else s=dot(w,x);
        y[c]=norm?(norm[c]?s/norm[c]:-Infinity):s;
      }
      return choose(y,draw);
    }
    function add(c,x,a){
      const w=W[c];
      if(k){for(let j=0;j<k;j++)w[x[j]]+=gain*a;}
      else for(let j=0;j<dim;j++)w[j]+=a*x[j];
      if(norm)norm[c]=Math.sqrt(dot(w,w));
    }
    function store(x,c){
      if(kind==='nearest')memory.push([x.slice(),c]);else add(c,x,1);
    }
    function teach(x,label){
      if(kind!=='delta'){store(x,label);return;}
      predict(x,0);
      for(let c=0;c<outputs;c++)add(c,x,.5*(Number(c===label)-y[c]));
    }
    function reward(x,action,r){
      if(kind!=='delta'){if(r>0)store(x,action);return;}
      predict(x,0);add(action,x,.5*(r-y[action]));
    }
    function bytes(){return W.length*dim*8+(norm?.byteLength||0)+memory.length*(dim*8+1);}
    return {predict,teach,reward,bytes,W,norm,memory};
  }
  return {seeds,widths,types,methods,dataset,schedule,config,matrix,lift,graph,project,encoder,learner,choose};
}
if(typeof module!=='undefined')module.exports=makeStudy(require('../fly-memory/topology'),require('../fly-memory/graph.json'));
