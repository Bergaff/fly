'use strict';
const {Dialogue}=require('./dialogue');
const {generate,follow}=require('./stream');
const {run,digest}=require('./run');
function trial(seed){
  const data=generate(seed),db=new Dialogue(seed);
  const control=run(data,'edit',seed);
  for(const text of [...data.initial,...data.edits])db.write(text);
  const groups={};
  for(const {text,context,answer,group} of data.queries){
    const t=groups[group]??={total:0,correct:0,answer:0,wrong:0,clarify:0,unknown:0,invalid:0,
      confirm:0,yes:0,no:0,after:0,afterWrong:0};
    db.clear();
    if(context)db.ask(context);
    const r=db.ask(text);
    const correct=v=>v.status===answer.status&&(v.status!=='answer'||(v.key===answer.key&&v.value===answer.value));
    t.total++;t[r.status]++;
    t.correct+=+correct(r);
    t.wrong+=+(r.status==='answer'&&!correct(r));
    let result=r;
    // An ideal user's reply is scored separately from the autonomous result.
    if(r.status==='confirm'){
      const yes=answer.status==='answer'&&answer.key===r.key;
      t[yes?'yes':'no']++;
      result=db.ask(yes?'да':'нет');
    }
    t.after+=+correct(result);
    t.afterWrong+=+(result.status==='answer'&&!correct(result));
  }
  return {seed,hash:digest(data),models:{edit:control,dialogue:{groups,bytes:db.bytes,records:db.count}}};
}
if(require.main===module)console.log(JSON.stringify({runs:follow.map(trial)},null,2));
module.exports={trial};
