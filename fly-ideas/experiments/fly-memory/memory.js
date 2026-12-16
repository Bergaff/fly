'use strict';
// Key features are pseudorandom. Strings are treated as identifiers, not sentences.
function streamFor(text,seed) {
  let a=0x9e3779b9^seed, b=0x85ebca6b^seed;
  for (let i=0;i<text.length;i++) {
    const x=text.charCodeAt(i);
    a=Math.imul(a^x,0x01000193);
    b=Math.imul(b^x,0x5bd1e995);
  }
  function mix(x) {
    x=Math.imul(x^x>>>16,0x7feb352d);
    x=Math.imul(x^x>>>15,0x846ca68b);
    return (x^x>>>16)>>>0;
  }
  a=mix(a); b=mix(b);
  return () => {
    a=(a+0x9e3779b9)|0;
    b=(b+0x85ebca6b)|0;
    return ((mix(a)^mix(b))>>>0)/4294967296;
  };
}

const K=12;
class Encoder {
  constructor(g,seed,uniform=false) {
    this.seed=seed;
    this.uniform=uniform;
    this.n=g.rows.length;
    this.x=new Float64Array(g.columns);
    this.edges=Uint16Array.from(g.rows.flat());
    this.deg=g.rows.map(r=>r.length);
    this.factor=this.deg.map(k=>1/Math.sqrt(k));
    this.values=new Float64Array(K);
    if(this.n<K || this.n>65535) throw Error('Unsupported layer size');
  }
  encode(key) {
    const rand=streamFor(key,this.seed);
    const code=new Uint16Array(K);
    if(this.uniform) {
      for(let j=0;j<K;j++) {
        let v;
        do {v=Math.floor(rand()*this.n);} while(code.subarray(0,j).includes(v));
        code[j]=v;
      }
      return code;
    }
    const {x,edges,deg,factor,values}=this;
    for(let i=0;i<x.length;i++) x[i]=rand()*2-1;
    values.fill(-Infinity);
    for(let i=0,p=0;i<this.n;i++) {
      let v=0;
      const end=p+deg[i];
      while(p<end) v+=x[edges[p++]];
      v*=factor[i];
      if(v<=values[K-1]) continue;
      let j=K-1;
      while(j>0 && v>values[j-1]) {
        values[j]=values[j-1]; code[j]=code[j-1]; j--;
      }
      values[j]=v; code[j]=i;
    }
    return code;
  }
}

class Memory {
  constructor(n,size=7000) {
    this.rows=Array.from({length:n},()=>new Map());
    this.score=new Float64Array(size);
    this.visited=new Uint32Array(size);
  }
  change(code,value,delta) {
    if(!Number.isInteger(value) || value<0 || value>=this.score.length) throw Error('Value out of range');
    for(const i of code) {
      const row=this.rows[i];
      const count=(row.get(value)||0)+delta;
      if(count>0) row.set(value,count);
      else row.delete(value);
    }
  }
  read(code) {
    const {score,visited,rows}=this;
    let used=0;
    for(const i of code) {
      for(const [v,count] of rows[i]) {
        if(score[v]===0) visited[used++]=v;
        score[v]+=count;
      }
    }
    let top=-1, best=0, second=0;
    for(let i=0;i<used;i++) {
      const v=visited[i], s=score[v]; score[v]=0;
      if(s>best) { second=best; best=s; top=v; }
      else if(s>second) second=s;
    }
    return {value:best>=K && best>second ? top : -1,best,second};
  }
  write(code,value,replace=false) {
    if(!Number.isInteger(value) || value<0 || value>=this.score.length) throw Error('Value out of range');
    if(replace) {
      const old=this.read(code).value;
      if(old!==-1) this.change(code,old,-1);
    }
    this.change(code,value,1);
  }
}
// Equivalent dense storage for the 256-label stress test.
class DenseMemory extends Memory {
  constructor(n,size) {
    super(n,size);
    this.rows=Array.from({length:n},()=>new Uint32Array(size));
  }
  change(code,value,delta) {
    for(const i of code) {
      const row=this.rows[i];
      row[value]=Math.max(0,row[value]+delta);
    }
  }
  read(code) {
    const {score,rows}=this;
    score.fill(0);
    for(const i of code) {
      const row=rows[i];
      for(let j=0;j<score.length;j++) score[j]+=row[j];
    }
    let top=-1,best=0,second=0;
    for(let i=0;i<score.length;i++) {
      if(score[i]>best) { second=best; best=score[i]; top=i; }
      else if(score[i]>second) second=score[i];
    }
    return {value:best>=K && best>second ? top : -1,best,second};
  }
}
if(typeof module!=='undefined') module.exports={K,Encoder,Memory,DenseMemory};
