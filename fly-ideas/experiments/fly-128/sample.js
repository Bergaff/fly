'use strict';
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const {dataset}=require('../fly-recall/run');
const {russian,english}=require('../fly-recall/data');
const previous=require('../fly-recall/results.json');
const sha=x=>createHash('sha256').update(x).digest('hex');
function split(lang,file) {
  const raw=lang==='en'?fs.readFileSync(file):null;
  if(raw&&sha(raw)!==previous.digest) throw Error('Unexpected corpus version');
  const pool=raw?english(raw.toString('utf8')):russian();
  const used=new Set();
  for(const r of previous.runs.filter(r=>r.lang===lang)) {
    const d=dataset(pool,lang,r.seed);
    if(sha(JSON.stringify(d))!==r.splitHash) throw Error('Failed to reconstruct previous split');
    for(const k of [...d.keys,...d.tune,...d.unknown,...d.queries.flatMap(q=>[q.typo,q.missing,q.cut])]) used.add(k);
  }
  const fresh=pool.filter(x=>!used.has(x));
  const d=dataset(fresh,lang,557);
  const keys=[...d.keys,...d.unknown,...d.tune];
  if(keys.some(x=>used.has(x))||new Set(keys).size!==7168) throw Error('Split overlap');
  return {d,used,fresh:fresh.length,hash:sha(JSON.stringify(d))};
}
module.exports={sha,split};
