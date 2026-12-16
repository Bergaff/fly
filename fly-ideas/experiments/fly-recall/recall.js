'use strict';
const prng=typeof module==='undefined'?random32:require('../fly-memory/topology.js').random32;
const K=64;
function normalize(s) {
  return s.toLowerCase().normalize('NFC').trim().replace(/\s+/gu,' ');
}
function grams(s) {
  const tokens=new Set();
  for(const word of normalize(s).split(' ')) {
    const chars=['^',...word,'$'];
    for(let i=1;i<chars.length;i++) {
      tokens.add(chars[i-1]+chars[i]);
      if(i>1) tokens.add(chars[i-2]+chars[i-1]+chars[i]);
    }
  }
  return [...tokens].sort();
}
function hash(text,seed) {
  let h=2166136261^seed;
  for(let i=0;i<text.length;i++) h=Math.imul(h^text.charCodeAt(i),16777619);
  return h>>>0;
}
class Features {
  constructor(seed,n) {
    this.seed=seed;
    this.n=n;
    this.cache=new Map();
  }
  encode(words) {
    const out=new Float64Array(this.n);
    for(const w of words) {
      let row=this.cache.get(w);
      if(!row) {
        const rand=prng(hash(w,this.seed));
        row=Float32Array.from({length:this.n},()=>2*rand()-1);
        if(this.cache.size<10000) this.cache.set(w,row);
      }
      for(let j=0;j<this.n;j++) out[j]+=row[j];
    }
    const length=Math.hypot(...out)||1;
    return Float32Array.from(out,v=>v/length);
  }
}
class Layer {
  constructor(g) {
    this.edges=Uint16Array.from(g.rows.flat());
    this.size=g.rows.map(r=>r.length);
    this.factor=this.size.map(n=>1/Math.sqrt(n));
    this.values=new Float64Array(K);
  }
  encode(x) {
    const code=new Uint16Array(K),top=this.values;
    top.fill(-Infinity);
    for(let j=0,p=0;j<this.size.length;j++) {
      let s=0;
      const end=p+this.size[j];
      while(p<end) s+=x[this.edges[p++]];
      s*=this.factor[j];
      if(s<=top[K-1]) continue;
      let i=K-1;
      while(i>0 && s>top[i-1]) {
        top[i]=top[i-1];code[i]=code[i-1]; i--;
      }
      top[i]=s;code[i]=j;
    }
    return code.sort();
  }
}
function rank(scores) {
  let best=0,second=0,id=-1;
  for(let i=0;i<scores.length;i++) {
    const s=scores[i];
    if(s>best) { second=best;best=s;id=i; }
    else if(s>second) second=s;
  }
  const gap=Math.round((best-second)*1e7)/1e7;
  return {id:gap>0?id:-1,best,second,gap};
}
// Sparse inverted index. Tokens are literal n-grams or indices of active KCs.
class Sparse {
  constructor() {
    this.postings=new Map();
    this.norm=[];
  }
  add(row) {
    const i=this.norm.length;
    this.norm.push(1/Math.sqrt(row.length));
    for(const a of row) {
      if(!this.postings.has(a)) this.postings.set(a,[]);
      this.postings.get(a).push(i);
    }
  }
  query(row) {
    const scores=new Float64Array(this.norm.length);
    for(const a of row) {
      const ids=this.postings.get(a);
      if(ids) for(const i of ids) scores[i]++;
    }
    const scale=1/Math.sqrt(row.length);
    for(let i=0;i<scores.length;i++) scores[i]*=scale*this.norm[i];
    return rank(scores);
  }
}
class Dense {
  constructor(n,d) {
    this.data=new Float32Array(n*d);
    this.d=d;
    this.count=0;
  }
  add(row) {this.data.set(row,this.count++*this.d);}
  query(row) {
    const scores=new Float64Array(this.count);
    const {d,data}=this;
    for(let i=0,p=0;i<this.count;i++) {
      let s=0;
      for(let j=0;j<d;j++) s+=row[j]*data[p++];
      scores[i]=s;
    }
    return rank(scores);
  }
}
class Exact {
  constructor() {this.map=new Map();}
  add(key) {this.map.set(key,this.map.size);}
  query(key) {
    const id=this.map.get(key)??-1,score=Number(id>=0);
    return {id,best:score,second:0,gap:score};
  }
}
function threshold(gaps) {
  if(!gaps.length) throw Error('Empty calibration');
  return [...gaps].sort((a,b)=>b-a)[Math.floor(gaps.length/100)];
}
const methods=['dictionary','grams','dense','fly','shuffle'];
class Bank {
  constructor(real,shuffled,seed,n) {
    this.features=new Features(seed,real.columns);
    this.fly=new Layer(real);
    this.shuffle=new Layer(shuffled);
    this.index={dictionary:new Exact(),grams:new Sparse(),dense:new Dense(n,real.columns),
                fly:new Sparse(),shuffle:new Sparse()};
    this.labels=Object.fromEntries(methods.map(m=>[m,[]]));
  }
  codes(text) {
    const key=normalize(text);
    if(!key) throw Error('Empty key');
    const words=grams(key),x=this.features.encode(words);
    return {dictionary:key,grams:words,dense:x,fly:this.fly.encode(x),shuffle:this.shuffle.encode(x)};
  }
  add(text,value) {
    const codes=this.codes(text);
    if(this.index.dictionary.map.has(codes.dictionary)) throw Error('Duplicate');
    for(const m of methods) {
      this.index[m].add(codes[m]);this.labels[m].push(value);
    }
    return codes;
  }
  query(text) {
    const codes=this.codes(text),results={};
    for(const m of methods) {
      const r=this.index[m].query(codes[m]);
      results[m]={...r,value:r.id===-1?null:this.labels[m][r.id]};
    }
    return results;
  }
  replace(text,value) {
    const results=this.query(text);
    const changed={};
    for(const m of methods) {
      const {id,best}=results[m];
      changed[m]=id!==-1 && Math.abs(best-1)<1e-6;
      if(changed[m]) this.labels[m][id]=value;
    }
    return changed;
  }
}
if(typeof module!=='undefined') module.exports={normalize,grams,Features,Layer,rank,Sparse,Dense,
                                               Exact,threshold,methods,Bank,K};
