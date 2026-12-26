'use strict';
const trustMethods=['freeze','last','majority','weighted','origin'];
function logOdds(correct){
  const p=Math.min(.99,Math.max(.5,(correct+1)/82));
  return Math.log(p/(1-p));
}
// A ballot belongs to just one key. Only the latest report of each author counts.
class Ballot {
  constructor(method,history){
    if(!trustMethods.includes(method))throw Error('Unknown method');
    this.method=method;
    this.weights=history.map(logOdds);
    this.votes=new Map();
  }
  report({author,origin,value}){
    if(this.method==='freeze')return null;
    if(this.method==='last')return value;
    this.votes.set(author,{origin,value});
    const tally=new Map();
    let total=0;
    for(const [id,vote] of this.votes){
      if(this.method==='origin'&&id!==vote.origin)continue;
      const weight=this.method==='majority'?1:this.weights[id];
      const row=tally.get(vote.value)||{score:0,count:0};
      row.count++;
      row.score+=weight;
      total+=weight;
      tally.set(vote.value,row);
    }
    for(const [label,{count,score}] of tally){
      const margin=2*score-total;
      if(count>=2&&(this.method==='majority'?margin>0:margin>=Math.log(4)-1e-12))return label;
    }
    return null;
  }
}
if(typeof module!=='undefined')module.exports={trustMethods,Ballot,logOdds};
