'use strict';
function makeBanks({random32,topology,grams},parts){
  const limit=1024*1024,cells=3715,classes=64;
  const variants={
    base:{},split:{split:true},thin:{k:16},splitThin:{k:16,split:true},
    byte:{byte:true},four:{byte:true,copies:4},shuffle:{byte:true,copies:4,shuffle:true},
    random:{random:true},full:{table:'full'},finger:{table:'finger'}
  };
  const extra={base:variants.base,four:variants.four,scatter:{byte:true,copies:4,scatter:true},
    randomFour:{byte:true,copies:4,random:true},compact:{table:'compact'}};
  function hashKey(key,seed){
    let h=2166136261^seed;
    for(let i=0;i<key.length;i++)h=Math.imul(h^key.charCodeAt(i),16777619);
    return h>>>0;
  }
  function mix(h){
    h=Math.imul(h^(h>>>16),0x7feb352d);
    h=Math.imul(h^(h>>>15),0x846ca68b);
    return (h^(h>>>16))>>>0;
  }
  function route(key){return mix(hashKey(key,5831))&3;}
  function input(key,seed){
    const x=new Float64Array(274);
    for(const word of grams(key)){
      const rng=random32(hashKey(word,seed));
      for(let j=0;j<x.length;j++)x[j]+=Math.fround(2*rng()-1);
    }
    const length=Math.hypot(...x)||1;
    return Float32Array.from(x,v=>v/length);
  }
  class Graph{
    constructor(seed,shuffle){
      const g=topology(parts,shuffle?seed:null);
      this.edges=Uint16Array.from(g.rows.flat());
      this.ptr=new Uint16Array(cells+1);
      for(let i=0;i<cells;i++)this.ptr[i+1]=this.ptr[i]+g.rows[i].length;
    }
    best(x,bank=-1,k=64){
      const ids=new Uint16Array(k),top=new Float64Array(k).fill(-Infinity);
      const {ptr,edges}=this;
      for(let i=bank<0?0:bank;i<cells;i+=bank<0?1:4){
        let s=0;
        for(let j=ptr[i];j<ptr[i+1];j++)s+=x[edges[j]];
        s*=1/Math.sqrt(ptr[i+1]-ptr[i]);
        if(s<=top[k-1])continue;
        let t=k-1;
        while(t>0&&s>top[t-1]){
          top[t]=top[t-1];ids[t]=ids[t-1];t--;
        }
        top[t]=s;ids[t]=i;
      }
      return ids;
    }
    get bytes(){return this.edges.byteLength+this.ptr.byteLength;}
  }
  function randomCode(key,seed){
    const rng=random32(hashKey(key,seed+9876)),ids=new Set();
    while(ids.size<64)ids.add(Math.floor(rng()*cells));
    return Uint16Array.from(ids);
  }
  function scatter(key,code){
    const h=hashKey(key,7477);
    return Uint16Array.from(code,i=>i+cells*(mix(h^Math.imul(i+1,0x9e3779b1))&3));
  }
  class Filter{
    constructor(){this.bits=new Uint8Array(48*1024);}
    check(key,add=false){
      const rng=random32(hashKey(key,1151));
      for(let i=0;i<8;i++){
        const bit=Math.floor(rng()*this.bits.length*8),mask=1<<(bit%8);
        if(add)this.bits[bit>>3]|=mask;
        else if(!(this.bits[bit>>3]&mask))return false;
      }
      return true;
    }
  }
  class Matrix{
    constructor(cfg,seed){
      this.cfg=cfg;this.seed=seed;
      this.graph=cfg.random?null:new Graph(seed,cfg.shuffle);
      this.filter=new Filter();
      this.scale=cfg.byte?16:1;
      const Type=cfg.byte?Int8Array:Float32Array;
      this.weights=new Type((cfg.copies||1)*cells*classes);
      this.clips=0;
    }
    get bytes(){return this.weights.byteLength+(this.graph?.bytes||0)+this.filter.bits.byteLength;}
    code(key){
      const {cfg,seed}=this;
      if(cfg.random)return randomCode(key,seed);
      const ids=this.graph.best(input(key,seed),cfg.split?route(key):-1,cfg.k||64);
      return cfg.scatter?scatter(key,ids):ids;
    }
    bank(key){return this.cfg.scatter?null:(this.cfg.split||this.cfg.copies?route(key):0);}
    offset(key){return this.cfg.copies&&!this.cfg.scatter?route(key)*cells*classes:0;}
    predict(code,offset){
      const scores=new Float64Array(classes),w=this.weights;
      for(const i of code){
        const p=offset+i*classes;
        for(let j=0;j<classes;j++)scores[j]+=w[p+j];
      }
      let top=-Infinity,next=-Infinity,id=-1;
      for(let j=0;j<classes;j++){
        const value=scores[j]/=code.length*this.scale;
        if(value>top){next=top;top=value;id=j;}
        else if(value>next)next=value;
      }
      return {id:top-next>1e-7?id:-1,top,scores};
    }
    read(key,code){
      if(!this.filter.check(key))return -1;
      return this.predict(code||this.code(key),this.offset(key)).id;
    }
    write(key,label,edit=false,code){
      if(!Number.isInteger(label)||label<0||label>=classes)throw Error('Invalid label');
      this.filter.check(key,true);
      code=code||this.code(key);
      const offset=this.offset(key),{scores,top,id}=this.predict(code,offset);
      if(edit&&id===label)return true;
      let total=0;
      for(let j=0;j<classes;j++)total+=scores[j]=Math.exp(4*(scores[j]-top));
      for(let j=0;j<classes;j++)scores[j]=Number(j===label)-scores[j]/total;
      const w=this.weights;
      if(this.cfg.byte){
        if(edit&&id>=0)scores[id]-=.5;
        for(let j=0;j<classes;j++)scores[j]=Math.round(16*scores[j]);
        for(const i of code){
          const p=offset+i*classes;
          for(let j=0;j<classes;j++){
            const v=w[p+j]+scores[j];
            if(v>127||v< -128)this.clips++;
            w[p+j]=Math.min(127,Math.max(-128,v));
          }
        }
      }else{
        for(const i of code){
          const p=i*classes;
          for(let j=0;j<classes;j++)w[p+j]+=scores[j];
          if(edit&&id>=0)w[p+id]-=.5;
        }
      }
      return true;
    }
  }
  // One byte per lower-case Russian letter and space. Escape other UTF-16 units.
  function pack(key){
    const data=[];
    for(let i=0;i<key.length;i++){
      const c=key.charCodeAt(i);
      if(c>=1072&&c<=1103)data.push(1+c-1072);
      else if(c===1105)data.push(33);
      else if(c===32)data.push(34);
      else data.push(35,c>>>8,c&255);
    }
    return data;
  }
  class Table{
    constructor(full,compact){
      this.full=full;
      this.size=0;this.end=0;
      this.compact=compact;
      this.a=compact?new Uint8Array(3*65536):new Uint32Array(65536);
      if(full)this.data=new Uint8Array(limit-this.a.byteLength);
      else{
        this.b=new Uint32Array(65536);
        this.values=new Uint8Array(65536);
      }
    }
    get bytes(){return this.a.byteLength+(this.full?this.data.byteLength:this.b.byteLength+this.values.byteLength);}
    pointer(slot){
      if(!this.compact)return this.a[slot];
      const i=slot*3;
      return this.a[i]|(this.a[i+1]<<8)|(this.a[i+2]<<16);
    }
    point(slot,value){
      if(!this.compact){this.a[slot]=value;return;}
      const i=slot*3;
      this.a[i]=value;this.a[i+1]=value>>>8;this.a[i+2]=value>>>16;
    }
    find(key,label){
      const write=label!==undefined;
      const a=hashKey(key,7321),b=hashKey(key,9631);
      const bytes=this.full?pack(key):null;
      for(let i=0,slot=mix(a)&65535;i<65536;i++,slot=(slot+1)&65535){
        if(this.full){
          let p=this.pointer(slot)-1;
          if(p<0){
            if(!write||bytes.length>255||this.end+2+bytes.length>this.data.length)return -1;
            p=this.end;
            this.point(slot,p+1);
            this.data[p]=bytes.length;
            this.data.set(bytes,p+2);
            this.end+=bytes.length+2;
            this.size++;
          }else{
            if(this.data[p]!==bytes.length)continue;
            let j=0;
            while(j<bytes.length&&this.data[p+2+j]===bytes[j])j++;
            if(j!==bytes.length)continue;
          }
          if(write)this.data[p+1]=label;
          return this.data[p+1];
        }
        if(!this.values[slot]){
          if(!write)return -1;
          this.size++;this.a[slot]=a;this.b[slot]=b;
        }else if(this.a[slot]!==a||this.b[slot]!==b)continue;
        if(write)this.values[slot]=label+1;
        return this.values[slot]-1;
      }
      return -1;
    }
    read(key){return this.find(key);}
    write(key,label){
      if(!Number.isInteger(label)||label<0||label>=classes)throw Error('Invalid label');
      return this.find(key,label)>=0;
    }
  }
  function create(name,seed){
    const cfg=variants[name]||extra[name];
    const store=cfg.table?new Table(cfg.table!=='finger',cfg.table==='compact'):new Matrix(cfg,seed);
    if(store.bytes>limit)throw Error('Memory budget exceeded');
    return store;
  }
  return {variants,extra,create,route,input,limit,pack,scatter};
}
if(typeof module!=='undefined')module.exports=makeBanks({...require('../fly-memory/topology'),
  grams:require('../fly-recall/recall').grams},require('../fly-memory/graph.json'));
