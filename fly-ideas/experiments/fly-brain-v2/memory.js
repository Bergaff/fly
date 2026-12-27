'use strict';
function makeMemory(ReaderBase,BrainBase,random){
  class PhraseReader extends ReaderBase {
    constructor(model){
      super(model);
      const vocabulary=this.ids,groups=Object.entries(model.suffix||{});
      this.ids={get(word){
        if(word.length>3){
          for(const [name,ends] of groups)if(ends.some(s=>word.endsWith(s)))return vocabulary.get(name);
        }
        return vocabulary.get(word);
      }};
    }
  }
  function seedOf(key,seed){
    let h=2166136261^seed;
    for(let i=0;i<key.length;i++)h=Math.imul(h^key.charCodeAt(i),16777619);
    return h>>>0;
  }
  function signs(key){
    const rng=random(seedOf(key,3119));
    return Int8Array.from({length:128},()=>rng()<.5?-1:1);
  }
  class Familiarity {
    constructor(){
      this.weights=new Int16Array(3715*128);
      this.total=new Int32Array(128);
      this.count=0;
    }
    learn(key,code){
      if(this.count>=32767)throw Error('Лимит записей слоя знакомости');
      const target=signs(key);
      this.count++;
      for(let j=0;j<128;j++)this.total[j]+=target[j];
      for(const i of code)for(let j=0;j<128;j++)this.weights[128*i+j]+=target[j];
    }
    score(key,code){
      const target=signs(key);
      let dot=0,common=0;
      for(let j=0;j<128;j++)common+=target[j]*this.total[j];
      for(const i of code)for(let j=0;j<128;j++)dot+=target[j]*this.weights[128*i+j];
      // Subtract expected overlap of independent 64-cell codes.
      const background=64*64/3715;
      return (dot-common*background)/((64-background)*128);
    }
  }
  class Bloom {
    constructor(bytes=2048){this.bits=new Uint8Array(bytes);}
    check(key,write=false){
      const rng=random(seedOf(key,1151));
      for(let i=0;i<11;i++){
        const bit=Math.floor(8*this.bits.length*rng()),mask=1<<(bit%8);
        if(write)this.bits[bit>>3]|=mask;
        else if(!(this.bits[bit>>3]&mask))return false;
      }
      return true;
    }
  }
  class Memory extends BrainBase {
    constructor(reader,encode,threshold){
      super(reader,encode,[76,68,60,52,44]);
      this.trace=new Familiarity();
      this.threshold=threshold;
    }
    store(key,value,edit=false){
      if(!edit&&this.trace.count>=32767)return false;
      const wrote=super.store(key,value,edit);
      if(wrote&&!edit)this.trace.learn(key,this.encode(key));
      return wrote;
    }
    inspect(key){
      const code=this.encode(key);
      const score=this.trace.score(key,code);
      const {id,top,next}=this.net.read(code);
      const raw=this.labels[id]??null;
      return {raw,score,gap:top-next,answer:score>=this.threshold?raw:null};
    }
    readKey(key){return this.inspect(key).answer;}
  }
  return {PhraseReader,Familiarity,Bloom,Memory};
}
if(typeof module!=='undefined')module.exports=makeMemory(require('../fly-brain/reader').Reader,
  require('../fly-brain/brain').Brain,require('../fly-memory/topology').random32);
