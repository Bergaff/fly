'use strict';
function makeDialogue({Store,decide,sex}){
  function doubled(typed,known){
    if(typed.length!==known.length+1)return false;
    for(let i=1;i<typed.length;i++)if(typed[i-1]===typed[i]&&typed.slice(0,i)+typed.slice(i+1)===known)return true;
    return false;
  }
  class Dialogue extends Store{
    constructor(seed){super('edit',seed);this.pending=null;}
    clear(){this.pending=null;this.context=null;}
    write(text){this.clear();return super.write(text);}
    parseQuestion(text){
      const q=super.parseQuestion(text);
      const short=text.trim().toLowerCase().match(/^где\s+([а-яё-]+)\s+([а-яё-]+)\s*\??$/u);
      if(short&&q.asked===short[2]&&(this.roles[this.find(short[1])]&2)&&(this.roles[this.find(short[2])]&4)){
        return {color:'',item:short[1],owner:short[2],pronoun:false,asked:short[1]+' '+short[2]};
      }
      return q;
    }
    ask(text){
      const word=text.toLowerCase().trim().replace(/[.!]$/,'');
      const pending=this.pending;
      this.pending=null;
      if(pending&&pending.status==='confirm'&&['да','нет'].includes(word)){
        if(word==='нет'){this.clear();return {status:'unknown',reason:'предложение отклонено'};}
        const response=super.ask('Где '+pending.key+'?');
        return {...response,confirmed:true};
      }
      if(pending?.subject&&/^[а-яё-]+$/u.test(word)&&sex(word)===pending.pronoun){
        return this.ask('Где '+pending.subject+' '+word+'?');
      }
      if(pending?.choices&&/^[а-яё-]+$/u.test(word)){
        const matches=pending.choices.filter(key=>key.split(' ').includes(word));
        if(matches.length===1)return super.ask('Где '+matches[0]+'?');
      }
      const hit=this.probe(text);
      const result=decide(hit);
      this.clear();
      if(result.status==='answer'){
        const item=hit.key.split(' ')[1];
        if(!hit.exact&&!doubled(hit.q.item,item)){
          this.pending={status:'confirm',key:hit.key};
          return {...this.pending};
        }
        if(!hit.q.pronoun&&hit.q.owner)this.context=hit.owner;
      }else if(result.reason==='уточните владельца'&&!result.choices){
        const m=text.toLowerCase().trim().match(/(?:^|\s)(её|ее|его)\s+([а-яё-]+(?:\s+[а-яё-]+)?)\??$/u);
        if(m)this.pending={subject:m[2],pronoun:m[1].replace('ее','её')};
      }else if(result.choices)this.pending={status:'clarify',choices:result.choices.slice()};
      return result;
    }
  }
  return {Dialogue,doubled};
}
if(typeof module!=='undefined')module.exports=makeDialogue(require('./recall'));
