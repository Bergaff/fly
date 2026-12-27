'use strict';
const {runs}=require('./readout.json'),{pooled}=require('./stats');
for(const d of [24,60])for(const mode of require('./readout').modes){
  const r=pooled(runs,d,mode);
  console.log(d,mode,runs.map(run=>run.cases[d].models[mode].perfect).join(' '),
    ...['perfect','correct','ghost','missing','wrong','refused','hold','clearLater','duplicate'].map(k=>r[k]));
}
