'use strict';
function makeBrain({topology,random32,Layer,Features,grams,Corrected,Ballot},graph){
  function linearCode(tokens){
    return Uint16Array.from(new Set(tokens.map(token=>{
      let h=2166136261;
      for(let j=0;j<token.length;j++)h=Math.imul(h^token.charCodeAt(j),16777619);
      return (h>>>0)%3715;
    })));
  }
  function encoder(layout,seed){
    const features=new Features(seed,274);
    const g=topology(graph,layout==='shuffle'?seed:null);
    if(layout==='random'){
      const rand=random32(seed+1234);
      g.rows=g.rows.map(row=>{
        const inputs=new Set();
        while(inputs.size<row.length)inputs.add(Math.floor(rand()*g.columns));
        return [...inputs].sort((a,b)=>a-b);
      });
    }
    const layer=new Layer(g);
    return key=>layout==='linear'?linearCode(grams(key)):layer.encode(features.encode(grams(key)));
  }
  class Brain {
    constructor(reader,encode,history,{policy='adaptive',plain=false,dictionary=false}={}){
      this.reader=reader;
      this.encode=encode;
      this.policy=policy;
      this.net=dictionary?null:new Corrected(64,plain?'plain':'suppress');
      this.map=dictionary?new Map():null;
      this.labels=[];
      this.p=history.map(n=>(n+1)/82);
      this.writes=0;
    }
    feedback(author,hit){
      if(this.policy==='adaptive')this.p[author]=.92*this.p[author]+.08*Number(hit);
    }
    readKey(key){
      if(this.map)return this.map.get(key)??null;
      const code=this.encode(key),out=this.net.read(code);
      return this.labels[out.id]??null;
    }
    store(key,value,edit){
      if(this.map){
        if(edit&&this.map.get(key)===value)return false;
        this.map.set(key,value);
      }else{
        const code=this.encode(key);
        if(!this.labels.includes(value)){
          if(this.labels.length===64)return false;
          this.labels.push(value);
        }
        const label=this.labels.indexOf(value);
        if(edit&&this.net.read(code).id===label)return false;
        this.net.write(code,label,edit);
      }
      this.writes++;
      return true;
    }
    remember(text){
      const fact=this.reader.parse(text);
      if(!fact?.value)return false;
      return this.store(fact.key,fact.value,false);
    }
    ask(text){
      const q=this.reader.parse(text);
      return q&&!q.value?this.readKey(q.key):null;
    }
    discuss(messages){
      const ballots=new Map(),choices=new Map(),out=[];
      for(const {text,author} of messages){
        const f=this.reader.parse(text);
        if(!f?.value)continue;
        if(!ballots.has(f.key)){
          const method=this.policy==='majority'?'majority':'weighted';
          // Inverse smoothing converts p to the argument expected by fly-trust.
          ballots.set(f.key,new Ballot(method,this.p.map(p=>82*p-1)));
        }
        choices.set(f.key,ballots.get(f.key).report({author,origin:author,value:f.value}));
      }
      for(const [key,value] of choices){
        out.push({key,value,written:value!==null&&this.store(key,value,true)});
      }
      return out;
    }
  }
  return {Brain,encoder};
}
if(typeof module!=='undefined')module.exports=makeBrain({
  ...require('../fly-memory/topology'),...require('../fly-recall/recall'),
  ...require('../fly-plasticity/correction'),...require('../fly-trust/policy')
},require('../fly-memory/graph.json'));
