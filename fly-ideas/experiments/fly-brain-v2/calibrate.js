'use strict';
const {calibration}=require('./data');
const {make,query,layouts}=require('./common');
function cutoff(values){
  // Strictly exceed the first excluded observation, even if tied.
  const sorted=values.slice().sort((x,y)=>y-x);
  const x=sorted[Math.floor(.01*sorted.length)];
  return x+Number.EPSILON*Math.max(1,Math.abs(x));
}
function fit(extra=false){
  const out={};
  for(const layout of layouts){
    const groups={near:[],other:[]};
    for(const seed of calibration){
      const {net,data}=make(seed,layout,Infinity,extra);
      for(const [name,keys] of Object.entries(data.unknown))
        for(const key of keys)groups[name].push(query(net,net.reader,key));
    }
    out[layout]={};
    for(const field of ['score','gap']){
      const limits=Object.values(groups).map(rows=>cutoff(rows.map(r=>r.raw===null?0:r[field])));
      const threshold=Math.max(...limits);
      out[layout][field]={threshold,counts:Object.values(groups).map(rows=>rows.filter(r=>r.raw!==null&&r[field]>=threshold).length)};
    }
    console.error(layout,'calibrated');
  }
  return out;
}
if(require.main===module)console.log(JSON.stringify(fit(process.argv.includes('--extra')),null,2));
module.exports={cutoff,fit};
