'use strict';
// PyTorch GRU gate order is reset, update, new. Inference for one unpadded sentence.
class Reader {
  constructor(model){
    this.w=model.weights;
    this.ids=new Map(model.vocab.map((word,i)=>[word,i]));
    this.cache=new Map();
  }
  logits(ids){
    const w=this.w;
    const affine=(key,x,bias)=>w[key].map((row,i)=>{
      let sum=w[bias][i];
      for(let j=0;j<x.length;j++)sum+=x[j]*row[j];
      return sum;
    });
    const pass=(suffix,tokens)=>{
      let h=Array(16).fill(0);
      const project=(k,x)=>affine('rnn.weight_'+k+'_l0'+suffix,x,'rnn.bias_'+k+'_l0'+suffix);
      const sig=x=>1/(1+Math.exp(-x));
      return tokens.map(id=>{
        const a=project('ih',w['emb.weight'][id]),b=project('hh',h);
        h=h.map((v,i)=>{
          const r=sig(a[i]+b[i]),z=sig(a[i+16]+b[i+16]);
          return z*v+(1-z)*Math.tanh(a[i+32]+r*b[i+32]);
        });
        return h;
      });
    };
    const f=pass('',ids),b=pass('_reverse',ids.slice().reverse()).reverse();
    return f.map((v,i)=>affine('head.weight',v.concat(b[i]),'head.bias'));
  }
  parse(text){
    const words=text.normalize('NFC').toLowerCase().match(/[\p{L}\p{N}-]+|[^\s]/gu)||[];
    if(!words.length||words.length>32)return null;
    const ids=words.map(w=>this.ids.get(w)??0),pattern=ids.join(',');
    let tags=this.cache.get(pattern);
    if(!tags){
      tags=this.logits(ids).map(row=>row.indexOf(Math.max(...row)));
      if(this.cache.size<1000)this.cache.set(pattern,tags);
    }
    const span=n=>words.filter((_,i)=>tags[i]===n).join(' ');
    const key=span(1),value=span(2),query=span(3);
    if(tags.some((t,i)=>t&&tags[i-1]!==t&&tags.indexOf(t)!==i))return null;
    if(query&&!key&&!value)return {key:query};
    if(!query&&key&&value)return {key,value};
    return null;
  }
}
if(typeof module!=='undefined')module.exports={Reader};
