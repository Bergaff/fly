'use strict';
const {experiment}=require('./run');
const {fresh,schedule,encode}=require('./stream');
const {sha}=require('../fly-128/sample');
const {policies,Corrected}=require('./correction');

function main(file) {
  const result={node:process.version,sets:[]};
  for(const lang of ['ru','en']) {
    const {keys,hash}=fresh(lang,file);
    const set={lang,hash,runs:[]};result.sets.push(set);
    for(const seed of [1481,1543,1601]) {
      const bank=encode(keys,lang,seed);
      for(const classes of [32,128]) {
        const plan=schedule(seed,classes);
        const row={seed,classes,streamHash:sha(JSON.stringify(plan)),common:bank.commonEdges,
                   collisions:bank.collisions,models:{}};
        for(const layout of ['real','shuffle']) for(const policy of Object.keys(policies)) {
          row.models[layout+'_'+policy]=experiment(layout,classes,bank,plan,new Corrected(classes,policy));
        }
        set.runs.push(row);
        console.error(lang,seed,classes,'complete');
      }
    }
  }
  return result;
}
if(require.main===module)process.stdout.write(JSON.stringify(main(process.argv[2]))+'\n');
