'use strict';
// Fixed corrections after one supervised step. No prior label is provided.
function makeCorrections(PlasticBase) {
  const policies={plain:[0,0],suppress:[-.5,0],boost:[0,.5],split:[-.25,.25]};
  class Corrected extends PlasticBase {
    constructor(classes,policy) {
      super('softmax',classes);
      if(!Object.hasOwn(policies,policy))throw Error('Unknown correction');
      this.policy=policy;
    }
    write(code,label,replace=false) {
      const r=super.write(code,label,replace);
      if(replace&&r.previous>=0&&r.previous!==label) {
        const [neg,pos]=policies[this.policy];
        if(neg) this.add(code,r.previous,neg);
        if(pos) this.add(code,label,pos);
        r.weakened=neg<0;
      }
      return r;
    }
  }
  return {policies,Corrected};
}
if(typeof module!=='undefined') module.exports=makeCorrections(require('./learner').Plastic);
