'use strict';
const {Brain,encoder}=require('./brain');
const {Reader}=require('./reader');
const {generate,sentence}=require('./stream');
const {russian,shuffled}=require('../fly-recall/data');
const {random32}=require('../fly-memory/topology');
function transfer(){
  const s=generate(2371,true),reader=new Reader(require('./reader.json'));
  const net=new Brain(reader,encoder('real',2371),s.history);
  for(const {text} of s.initial)net.remember(text);
  const known=new Set(s.keys);
  const unseen=shuffled(russian().filter(k=>!known.has(k)),random32(2372)).slice(0,1024);
  const rows=[];
  for(const pattern of ['где K ?','где спрятан K ?','куда положили K ?','unknown']){
    let parsed=0,correct=0,answered=0;
    const unknown=pattern==='unknown',keys=unknown?unseen:s.keys;
    for(const [i,key] of keys.entries()){
      const q=sentence(unknown?'где K ?':pattern,key);
      const p=reader.parse(q),a=net.ask(q);
      parsed+=+(p?.key===key&&!p.value);
      answered+=+(a!==null);
      correct+=+(unknown?a===null:a===s.old[i]);
    }
    rows.push({pattern,total:keys.length,parsed,correct,answered});
  }
  return rows;
}
if(require.main===module)console.log(JSON.stringify(transfer()));
module.exports={transfer};
