'use strict';
const {Features,Layer,grams,threshold}=require('../fly-recall/recall');
const {random32,topology}=require('../fly-memory/topology');
const graph=require('../fly-memory/graph.json');
const {Packed:Base,classify}=require('./codes');
const COUNT=85;
function pack(ids) {
  if(ids.length!==COUNT) throw Error('Length');
  const bytes=new Uint8Array(128);
  let i=0;
  for(let j=0;j<COUNT;j+=2){
    const a=ids[j],b=ids[j+1]||0;
    bytes[i++]=a;
    bytes[i++]=(a>>>8)|((b&15)<<4);
    if(j+1<COUNT) bytes[i++]=b>>>4;
  }
  return bytes;
}
function unpack(bytes) {
  const ids=new Uint16Array(COUNT);
  for(let j=0,p=0;j<COUNT;j+=2,p+=3) {
    ids[j]=bytes[p]+((bytes[p+1]&15)<<8);
    if(j+1<COUNT)ids[j+1]=(bytes[p+1]>>>4)+(bytes[p+2]<<4);
  }
  return ids;
}
class Layer85 extends Layer {
  encode(x) {
    const ids=new Uint16Array(COUNT),top=new Float64Array(COUNT).fill(-Infinity);
    for(let i=0,p=0;i<this.size.length;i++) {
      const end=p+this.size[i];let s=0;
      while(p<end)s+=x[this.edges[p++]];
      s*=this.factor[i];
      if(s<=top[COUNT-1])continue;
      let j=COUNT-1;
      while(j>0&&s>top[j-1]){top[j]=top[j-1];ids[j]=ids[j-1];j--;}
      top[j]=s;ids[j]=i;
    }
    return pack(ids.sort());
  }
}
class Encoder128 {
  constructor(seed) {
    this.feat=new Features(seed,274);
    this.other=topology(graph,seed);
    this.fly=new Layer85(topology(graph));this.shuffle=new Layer85(this.other);
  }
  codes(text) {
    const x=this.feat.encode(grams(text));
    return {fly:this.fly.encode(x),shuffle:this.shuffle.encode(x)};
  }
}
class Packed extends Base {
  constructor(name,n) {
    super(name,n);
    this.data=new Uint8Array(n*128);this.stride=128;
  }
  match(q) {
    const hits=new Uint8Array(3715),scores=new Float64Array(this.length),b=this.data;
    for(const i of unpack(q))hits[i]=1;
    for(let i=0,p=0;i<this.length;i++) {
      let count=0;
      const end=p+126;
      while(p<end) {
        const a=b[p++],c=b[p++],d=b[p++];
        count+=hits[a+((c&15)<<8)]+hits[(c>>>4)+(d<<4)];
      }
      count+=hits[b[p]+((b[p+1]&15)<<8)];
      p+=2;
      scores[i]=count/COUNT;
    }
    const r=classify(scores);
    return {...r,value:r.id<0?null:this.labels[r.id]};
  }
}
module.exports={pack,unpack,Encoder128,Packed,threshold,methods:['fly','shuffle']};
