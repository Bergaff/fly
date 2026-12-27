'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto'),{normalize,fingerprint}=require('./memory');
const {corpus,seeds,schedule,domains}=require('./task');
const hash=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
const digest=f=>hash(fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n'));
function manifest(){
  const files=Object.fromEntries(['task.js','memory.js','news.json','run.js','../fly-brain-v20/study.js','../fly-memory/graph.json','../fly-memory/topology.js'].map(f=>[f,digest(f)]));
  const seen=new Set(),inputs={};
  for(const [split,ids] of Object.entries(seeds)){
    inputs[split]={};
    for(const domain of domains){
      const db=corpus(split,domain);
      for(const value of Object.values(db).flat()){
        const key=normalize(value),fp=fingerprint(key);
        assert(key&&!seen.has(fp),value);seen.add(fp);
      }
      const flows=ids.map(seed=>{
        const s=schedule(split,domain,seed);
        assert.equal(new Set([...s.first,...s.next,...s.last,...s.background]).size,960);
        assert.equal(new Set([...s.update,...s.stable,...s.next,...s.last]).size,320);
        assert.equal(s.update.length,80);assert.equal(s.stable.length,80);
        s.labels.forEach((v,i)=>assert.equal(v!==s.revised[i],s.update.includes(i)));
        const keys=new Set(db.keys.map(normalize));
        s.typo.forEach((q,i)=>{
          assert.equal(normalize(q).length,normalize(db.keys[i]).length-1);
          assert(!keys.has(q));
        });
        return {seed,sha:hash(s)};
      });
      inputs[split][domain]={sha:hash(db),flows};
    }
  }
  return {files,inputs};
}
if(require.main===module)console.log(JSON.stringify(manifest(),null,2));
module.exports={hash,manifest};
