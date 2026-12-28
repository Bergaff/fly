'use strict';
// The same feature extraction, similarities and refusal rule as the benchmark.
// Keep original key/value pairs for editing. No automatic eviction of personal data.
function makeNotebook(api,settings){
  const format='flybrain-notebook-v1',seed=310001;
  const utf=new TextEncoder(),size=s=>utf.encode(s).length;
  function clean(s,limit,name){
    if(typeof s!=='string'||!s.trim())throw Error('Заполните поле «'+name+'».');
    if(s.length>limit)throw Error('Поле «'+name+'» допускает до '+limit+' символов.');
    return s.trim();
  }
  class Notebook{
    constructor(json){
      this.rows=new Map();
      this.graph=api.freeGraph(seed);
      this.used=api.header+this.graph.ptr.byteLength+this.graph.edges.byteLength;
      if(json!==undefined)this.merge(json);
    }
    get size(){return this.rows.size;}
    get capacity(){return api.budget;}
    get bytes(){return this.used;}
    get(key){
      const norm=api.normalize(key);
      const r=this.rows.get(norm)||[...this.rows.values()].find(x=>x.names.some(a=>a.norm===norm));
      return r?{key:r.key,value:r.value,aliases:r.names.slice(1).map(a=>a.text)}:null;
    }
    entries(){return Array.from(this.rows.keys(),k=>this.get(k));}
    exportJSON(){return JSON.stringify({format,records:this.entries()},null,2);}
    merge(json){
      let payload;
      if(typeof json!=='string'||size(json)>4*1024*1024)throw Error('Нужен файл JSON объёмом до 4 МиБ.');
      try{payload=JSON.parse(json);}catch{throw Error('Файл не удалось прочитать как JSON.');}
      if(payload?.format!==format||!Array.isArray(payload.records))throw Error('Нужна резервная копия FlyBrain 3.0.');
      const clone=this.copy();
      for(const row of payload.records){
        if(!row||!['aliases,key,value','key,value'].includes(Object.keys(row).sort().join(',')))throw Error('Повреждённая запись в файле.');
        clone.remember(row.key,row.value,row.aliases);
      }
      this.rows=clone.rows;this.used=clone.used;return payload.records.length;
    }
    copy(){
      const other=Object.create(Notebook.prototype);
      other.rows=new Map(this.rows);other.used=this.used;other.graph=this.graph;
      return other;
    }
    remember(input,answer,aliases=[]){
      const key=clean(input,400,'Вопрос'),value=clean(answer,4000,'Ответ');
      if(!Array.isArray(aliases)||aliases.length>20)throw Error('Допустимо до 20 дополнительных вопросов.');
      const names=[],seen=new Set();let bytes=size(value)+8;
      for(const s of [key,...aliases]){
        const text=clean(s,400,'Вопрос'),norm=api.normalize(text);
        if(!norm||/[\r\n]/.test(text))throw Error('Каждый вопрос должен занимать одну строку и содержать буквы или цифры.');
        if(this.get(norm)||seen.has(norm))throw Error('Вопрос уже есть. Измените запись вместо добавления копии.');
        seen.add(norm);bytes+=api.entrySize('hybrid',norm)+size(text);
        if(this.used+bytes>api.budget)throw Error('Память заполнена. Сохраните копию и освободите место.');
        names.push({norm,text,code:api.encode('index',norm,seed,this.graph)});
      }
      this.rows.set(names[0].norm,{key,value,names,bytes});this.used+=bytes;
    }
    replace(existing,key,value,aliases){
      const original=this.get(existing);
      if(!original)throw Error('Запись не найдена.');
      const clone=this.copy();clone.forget(original.key);
      clone.remember(key,value,aliases===undefined?original.aliases:aliases);
      this.rows=clone.rows;this.used=clone.used;
    }
    forget(key){
      const norm=api.normalize(key),row=this.rows.get(norm);
      if(!row)throw Error('Запись не найдена.');
      this.used-=row.bytes;this.rows.delete(norm);
    }
    query(input,method=settings.app){
      if(!['text','hybrid'].includes(method))throw Error('Недоступный метод.');
      const question=api.normalize(clean(input,400,'Запрос'));
      if(!question)throw Error('Нужны слова или цифры для поиска.');
      const cfg=settings.selected[method],x=api.encode(method,question,seed,this.graph);
      const ranked=[];
      for(const r of this.rows.values()){
        let best=-1,matched;
        for(const a of r.names){
          const ids=api.features(a.norm);
          const score=api.similarity(method,x,method==='text'?ids:{ids,code:a.code},cfg.weight);
          if(score>best){best=score;matched=a;}
        }
        ranked.push({key:r.key,value:r.value,matched:matched.text,score:best,exact:matched.norm===question});
      }
      ranked.sort((a,b)=>b.score-a.score);
      const first=ranked[0],score=first?.score||0,gap=score-(ranked[1]?.score||0);
      const ok=!!first&&api.decision({answer:0,score,gap},cfg)===0;
      const reason=ok?(first.exact?'exact':'similar'):!first?'empty':score<cfg.min?'low':'ambiguous';
      return {answer:ok?first.value:null,source:ok?first.key:null,score,gap,reason,candidates:ranked.slice(0,3)};
    }
  }
  return Notebook;
}
if(typeof module!=='undefined')module.exports=makeNotebook(require('./memory'),require('./selection.json'));
