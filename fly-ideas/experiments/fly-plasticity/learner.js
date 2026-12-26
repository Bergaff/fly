'use strict';
// The stream evaluator owns the answer key. Learners only see one event at a time.
const rules=['write','reward','forget','both','shuffle','perceptron','softmax','dictionary'];
class Plastic {
  constructor(rule,classes,cells=3715) {
    if(!rules.slice(0,-1).includes(rule))throw Error('Unknown rule');
    this.rule=rule;
    this.classes=classes;
    this.reward=['reward','both','shuffle'].includes(rule);
    this.forget=['forget','both','shuffle'].includes(rule);
    this.weights=new Float32Array(classes*cells);
  }
  read(code) {
    const n=this.classes,w=this.weights,scores=new Float64Array(n);
    for(const i of code) {
      const p=i*n;
      for(let j=0;j<n;j++) scores[j]+=w[p+j];
    }
    let top=-Infinity,next=-Infinity,id=-1;
    for(let j=0;j<n;j++) {
      const v=scores[j]/=code.length;
      if(v>top) {next=top;top=v;id=j;}
      else if(v>next) next=v;
    }
    return {id:top-next>1e-7?id:-1,top,next,scores};
  }
  add(code,id,delta,floor=-Infinity) {
    for(const cell of code) {
      const p=cell*this.classes+id;
      this.weights[p]=Math.max(floor,this.weights[p]+delta);
    }
  }
  // The target label is never provided during a confirmation trial.
  confirm(code,predicted,correct) {
    if(!this.reward||!correct||predicted<0)return false;
    this.add(code,predicted,.25);
    return true;
  }
  write(code,label,replace=false) {
    if(!Number.isInteger(label)||label<0||label>=this.classes)throw Error('Unknown label');
    const before=this.read(code);
    let weakened=false;
    if(this.rule==='softmax') {
      const p=before.scores.map(s=>Math.exp(4*(s-before.top)));
      const total=p.reduce((a,b)=>a+b,0);
      for(let j=0;j<p.length;j++) p[j]=Number(j===label)-p[j]/total;
      for(const i of code) {
        const at=i*this.classes;
        for(let j=0;j<p.length;j++)this.weights[at+j]+=p[j];
      }
    } else if(this.rule==='perceptron') {
      if(before.id!==label) {
        if(before.id>=0)this.add(code,before.id,-1);
        this.add(code,label,1);
      }
    } else {
      if(this.forget&&replace&&before.id>=0&&before.id!==label) {
        this.add(code,before.id,-1.5,0);
        weakened=true;
      }
      this.add(code,label,1);
    }
    return {previous:before.id,weakened};
  }
}
class Dictionary {
  constructor(){this.map=new Map();}
  read(text){return {id:this.map.get(text)??-1};}
  write(text,label) {
    const previous=this.read(text).id;
    this.map.set(text,label);
    return {previous,weakened:false};
  }
  confirm(){return false;}
}
if(typeof module!=='undefined') module.exports={rules,Plastic,Dictionary};
