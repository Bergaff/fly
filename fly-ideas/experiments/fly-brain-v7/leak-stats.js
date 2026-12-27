'use strict';
const {example,runs}=require('./leak.json'),{pooled}=require('./stats');
console.log('example',example);
for(const n of [24,60]){
  for(const mode of ['full','filtered','hard']){
    console.log(n,mode,runs.map(r=>r.cases.fresh[n].models[mode].perfect).join(' '),
      JSON.stringify(pooled(runs,'fresh',n,mode)));
  }
  for(const k of ['fixed','lost'])console.log(k,runs.map(r=>r.cases.fresh[n][k].length).join(' '));
}
