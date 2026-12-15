'use strict';
// Inference for the first GRU + fly checkpoint. Per-row 8-bit storage.
function decodeWeights(pack) {
  const params={};
  for(const [name,w] of Object.entries(pack.weights)) {
    const bytes=atob(w.data);
    const array=new Float32Array(bytes.length);
    for(let i=0;i<bytes.length;i++) array[i]=(bytes.charCodeAt(i)-128)*w.scale[Math.floor(i/w.width)];
    params[name]=array;
  }
  return params;
}

function linear(x,w,b,rows) {
  const out=new Float64Array(rows);
  for(let i=0;i<rows;i++) {
    let v=b?b[i]:0;
    for(let j=0;j<x.length;j++) v+=w[i*x.length+j]*x[j];
    out[i]=v;
  }
  return out;
}

class CharacterModel {
  constructor(pack,g) {
    this.w=decodeWeights(pack);
    this.vocab=pack.vocab;
    this.g=g;
  }
  logits(text) {
    const w=this.w, g=this.g;
    const h=new Float64Array(64);
    if(!text.length) throw Error('Введите начало строки.');
    for(const ch of text.slice(-64)) {
      const k=this.vocab.indexOf(ch);
      if(k<0) throw Error('Модель не знает символ «'+ch+'». Введите английский текст без цифр.');
      const x=w['embedding.weight'].subarray(k*64,k*64+64);
      const a=linear(x,w['gru.weight_ih_l0'],w['gru.bias_ih_l0'],192);
      const b=linear(h,w['gru.weight_hh_l0'],w['gru.bias_hh_l0'],192);
      for(let j=0;j<64;j++) {
        const r=1/(1+Math.exp(-a[j]-b[j]));
        const z=1/(1+Math.exp(-a[j+64]-b[j+64]));
        const candidate=Math.tanh(a[j+128]+r*b[j+128]);
        h[j]=z*h[j]+(1-z)*candidate;
      }
    }
    const p=linear(h,w['pn.weight'],null,g.columns);
    const v=g.rows.map(row=>{
      let value=0;
      for(const i of row) value+=p[i];
      return value/Math.sqrt(row.length);
    });
    const winners=v.map((_,i)=>i).sort((a,b)=>v[b]-v[a]).slice(0,186);
    const y=Float64Array.from(w['output.bias']);
    for(let j=0;j<65;j++) {
      for(const i of winners) y[j]+=w['output.weight'][v.length*j+i]*Math.max(0,v[i]);
    }
    return y;
  }
  draw(text,rand,temperature) {
    const logits=this.logits(text);
    const max=Math.max(...logits);
    const weights=logits.map(x=>Math.exp((x-max)/temperature));
    let pick=rand()*weights.reduce((a,b)=>a+b,0);
    for(let j=0;j<weights.length;j++) {
      pick-=weights[j];
      if(pick<=0) return this.vocab[j];
    }
    return this.vocab.at(-1);
  }
}
if(typeof module!=='undefined') module.exports={CharacterModel};
