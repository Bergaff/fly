'use strict';
const {rows,table}=require('./stats');
const {policies}=require('./correction');
function compare(group,base,rule) {
  const count={balanced:0,stale:0,both:0,n:group.length};
  for(const row of group) {
    const t=table([row]);
    const higher=t[rule].balanced>t[base].balanced;
    const fewer=t[rule].stale<t[base].stale;
    count.balanced+=higher;count.stale+=fewer;count.both+=higher&&fewer;
  }
  return count;
}
if(require.main===module) {
  for(const n of [32,128]){
    const all=rows(require('./followup.json'),n),t=table(all),a=table(all,'again');
    console.log(n,'old edit new balanced stale again.edit again.stale again.original | better pairs');
    for(const graph of ['real','shuffle']) for(const policy of Object.keys(policies)){
      const k=graph+'_'+policy,s=t[k],r=a[k];
      console.log(k,...[s.old,s.edit,s.N,s.balanced,s.stale,r.edit,r.stale,r.initial].map(x=>x.toFixed(2)),
            compare(all,graph+'_plain',k));
    }
  }
}
module.exports={compare};
