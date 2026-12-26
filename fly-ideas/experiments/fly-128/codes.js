'use strict';
// Dependencies can be supplied from the local offline page as well as Node.
function codecs({Features,grams,Layer,threshold},{random32,topology},graph) {
  const size=128, methods=['fly','shuffle','quant','bits'];
  function encode4(x) {
    const n=i=>Math.max(-7,Math.min(7,Math.round(x[i]/.025)))+7;
    const out=new Uint8Array(size);
    for(let i=0;i<size;i++) out[i]=n(i*2)|(n(i*2+1)<<4);
    return out;
  }
  function planes(seed) {
    const rand=random32(seed^0x5461a51);
    return Int8Array.from({length:274*1024},()=>rand()<.5?-1:1);
  }
  function signs(x,matrix) {
    const result=new Uint32Array(32);
    for(let b=0,p=0;b<1024;b++) {
      let dot=0;
      for(let j=0;j<274;j++) dot+=x[j]*matrix[p++];
      if(dot>=0) result[b>>>5]|=1<<(b&31);
    }
    return result;
  }
  class Encoder128 {
    constructor(seed) {
      this.feat=new Features(seed,274);
      this.graph=topology(graph);
      this.other=topology(graph,seed);
      this.fly=new Layer(this.graph);
      this.shuffle=new Layer(this.other);
      this.matrix=planes(seed);
    }
    codes(text) {
      if(!text.trim()) throw Error('Empty key');
      const x=this.feat.encode(grams(text));
      return {fly:this.fly.encode(x),shuffle:this.shuffle.encode(x),quant:encode4(x),bits:signs(x,this.matrix)};
    }
  }
  const dot=new Int16Array(65536),norm=new Int16Array(256);
  for(let i=0;i<256;i++) {
    for(let j=0;j<256;j++)
      dot[256*i+j]=((i&15)-7)*((j&15)-7)+((i>>>4)-7)*((j>>>4)-7);
    norm[i]=dot[257*i];
  }
  function popcount(x) {
    x-=x>>>1 & 0x55555555;
    x=(x&0x33333333)+(x>>>2&0x33333333);
    return (((x+(x>>>4))&0x0f0f0f0f)*0x01010101)>>>24;
  }
  function scoreAll(name,bank,q) {
    const out=new Float64Array(bank.byteLength/size);
    if(name==='quant') {
      let q2=0;
      const lookup=new Int16Array(128*256);
      for(let j=0;j<128;j++) {
        q2+=norm[q[j]];
        lookup.set(dot.subarray(256*q[j],256*(q[j]+1)),j*256);
      }
      for(let i=0,k=0;i<out.length;i++) {
        let v=0,s=0;
        for(let j=0;j<128;j++) {
          const x=bank[k++]; v+=lookup[(j<<8)+x]; s+=norm[x];
        }
        out[i]=s*q2?v/Math.sqrt(s*q2):0;
      }
    } else if(name==='bits') {
      for(let i=0,k=0;i<out.length;i++) {
        let d=0;
        for(let j=0;j<32;j++) d+=popcount(bank[k++]^q[j]);
        out[i]=1-d/1024;
      }
    } else {
      const match=new Uint8Array(3715);
      for(const id of q) match[id]=1;
      for(let i=0,k=0;i<out.length;i++) {
        let s=0;
        for(let j=0;j<64;j++) s+=match[bank[k++]];
        out[i]=s/64;
      }
    }
    return out;
  }
  function classify(scores) {
    let first=-Infinity,second=-Infinity,id=-1;
    for(let i=0;i<scores.length;i++) {
      if(scores[i]>first) { second=first;first=scores[i];id=i; }
      else if(scores[i]>second) second=scores[i];
    }
    const gap=Math.round((first-second)*1e7)/1e7;
    return {id:gap>0?id:-1,gap,first,second};
  }
  class Packed {
    constructor(name,count) {
      if(!methods.includes(name)) throw Error('Invalid method');
      this.name=name;
      const A=name==='quant'?Uint8Array:name==='bits'?Uint32Array:Uint16Array;
      this.stride=size/A.BYTES_PER_ELEMENT;
      this.data=new A(count*this.stride);
      this.labels=new Uint16Array(count);
      this.length=0;
    }
    add(q,value) {
      if(q.byteLength!==size || q.constructor!==this.data.constructor || this.length>=this.labels.length)
        throw Error('Invalid packed code or capacity');
      this.data.set(q,this.length*this.stride);
      this.labels[this.length++]=value;
    }
    match(q) {
      const r=classify(scoreAll(this.name,this.data.subarray(0,this.length*this.stride),q));
      return {...r,value:r.id<0?null:this.labels[r.id]};
    }
    replace(q,value) {
      let id=-1;
      search: for(let i=0;i<this.length;i++) {
        const pos=i*this.stride;
        for(let j=0;j<this.stride;j++) if(this.data[pos+j]!==q[j]) continue search;
        if(id!==-1) return false;
        id=i;
      }
      if(id<0) return false;
      this.labels[id]=value;
      return true;
    }
  }
  return {methods,Encoder128,encode4,planes,signs,scoreAll,classify,Packed,threshold,size};
}
if(typeof module!=='undefined') module.exports=codecs(require('../fly-recall/recall'),
  require('../fly-memory/topology'),require('../fly-memory/graph.json'));
