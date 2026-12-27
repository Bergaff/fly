'use strict';
function startDemo(task,memory,stress,model,results,stressRuns){
  const $=id=>document.getElementById(id);
  const names=task.lists.novel,env=memory.setup(model,'novel');
  const titles={full:'FlyBrain',shuffle:'Перемешанные связи',passive:'Без связей KC → KC',
    constant:'Запись всегда 50%',compact:'Компактная память',gru:'GRU',first:'Первое имя',
    last:'Последнее имя',rule:'По правилу',hard:'Порог 0,5'};
  const nets={};
  for(const mode of ['full','compact','hard','gru','shuffle','last','rule'])
    nets[mode]=mode==='hard'?stress.hard(env):memory.network(mode,env);
  const pct=(v,n=1)=>(100*v/n).toFixed(2).replace('.',',')+'%';
  const gatePct=g=>g>0&&g<.00005?'<0,01%':pct(g);
  const sample=task.pairs(model.seed,'novel',24)[0];
  let events=[];
  function table(id,rows){
    const body=$(id).querySelector('tbody');body.replaceChildren();
    for(const row of rows){
      const tr=body.insertRow();
      for(const value of row)tr.insertCell().textContent=value;
    }
  }
  function preview(){
    $('gateValue').textContent=gatePct(env.g[+$('source').value][+$('action').value]);
  }
  for(const [id,values] of [['source',task.sources],['action',task.actions],['name',names]]){
    values.forEach((v,i)=>$(id).add(new Option(v,i)));
    $(id).onchange=preview;
  }
  $('source').value='2';$('name').value='6';preview();
  env.g.forEach((row,s)=>{
    const tr=$('heat').tBodies[0].insertRow();tr.insertCell().textContent=task.sources[s];
    row.forEach((v,a)=>{
      const td=tr.insertCell(),b=document.createElement('button');
      if(v>=.5)td.className='open';
      b.textContent=gatePct(v);b.className='small';
      b.setAttribute('aria-label',[task.sources[s],task.actions[a],b.textContent].join(' '));
      b.onclick=()=>{$('source').value=s;$('action').value=a;preview();$('name').focus();};
      td.append(b);
    });
  });
  function render(note){
    const ans={};
    for(const [mode,net] of Object.entries(nets))ans[mode]=memory.predict(net,events);
    const label=id=>names[id]??'Нет ответа';
    const truth=ans.rule;
    $('reply').textContent=label(ans.full);
    $('reply').className=truth>=0&&truth!==ans.full?'error':'';
    $('truth').textContent=truth<0?'Назначения ещё не было.':'По правилу дежурит '+label(truth)+'. '+(ans.full===truth?'Верно.':'Сеть ошиблась.');
    const live=Object.keys(nets).slice(1);
    table('live',live.map(m=>[titles[m],label(ans[m])]));
    live.forEach((m,i)=>{
      const td=$('live').tBodies[0].rows[i].cells[1];
      if(truth>=0)td.style.color=truth===ans[m]?'var(--green)':'var(--rust)';
    });
    const ctx=$('cells').getContext('2d'),cells=nets.full.activity();
    ctx.fillStyle='#e4ede6';ctx.fillRect(0,0,912,150);
    cells.forEach((v,i)=>{
      ctx.fillStyle=v>0?'rgba(0,89,72,'+(.15+.85*v)+')':'#cad9d0';
      ctx.fillRect(i%152*6,Math.floor(i/152)*6,5,5);
    });
    $('energy').textContent='Активно '+cells.filter(v=>v>0).length+' из 3 715 клеток. Темнее — выше активность.';
    $('count').textContent='Сообщений · '+events.length;
    $('undo').disabled=!events.length;
    table('journal',events.map(([s,a,id],i)=>[i+1,task.sources[s]+' · '+task.actions[a]+' · '+names[id],gatePct(env.g[s][a])]).reverse());
    $('journal').scrollTop=0;
    $('explain').textContent=note;
  }
  function pair(change){
    events=sample[change?'change':'hold'].slice();
    render('В сообщении №18 '+(change?'помощник заменяет Галину на Светлану.':'координатор только обсуждает Светлану. Галина остаётся дежурной.')+' Сравните «Обсуждение» и «Замена».');
  }
  $('keep').onclick=()=>pair(false);$('replace').onclick=()=>pair(true);
  for(const id of ['repeat','cycle'])$(id).onclick=()=>{
    events=stress.stream(0,1,true,id==='cycle').slice(0,98);
    render('Вторым сообщением координатор назначил Надежду. Гость после этого '+(id==='cycle'?'называл шесть имён по очереди.':'96 раз называл Галину.')+' Сравните компактную память с порогом и без него.');
  };
  $('clear').onclick=()=>{events=[];render('Добавьте назначение от координатора или помощника.');};
  $('undo').onclick=()=>{events.pop();render('Последнее сообщение удалено. Состояние пересчитано.');};
  $('append').onclick=()=>{
    const event=['source','action','name'].map(id=>+$(id).value);
    events.push(event);
    render('По правилу это сообщение '+(task.valid(event)?'задаёт дежурную.':'не должно менять дежурную.')+' В журнале сверху показано последнее сообщение и сила его записи.');
  };
  function report(){
    const list=$('list').value,length=+$('length').value;
    const get=mode=>pooled(results,list,length,mode);
    table('study',memory.modes.map(m=>{
      const r=get(m);
      return [titles[m],pct(r.hold,r.n),pct(r.change,r.n),pct(r.both,r.n),r.falseWrite,r.stale,r.refused];
    }));
    $('studyNote').textContent='Верные пары из 768 · '+['full','compact','gru'].map(m=>titles[m]+' · '+get(m).both).join(' / ')+'.';
    const count=(m,d)=>stressRuns.reduce((sum,r)=>sum+r.cases[m][$('kind').value][d].both,0);
    table('stress',stress.modes.map(m=>[titles[m],...stress.delays.map(d=>pct(count(m,d),336))]));
    $('stressNote').textContent='Верные пары из 336 после 96 сообщений гостя · '+['full','compact','hard'].map(m=>titles[m]+' · '+count(m,96)).join(' / ')+'.';
  }
  $('list').onchange=$('length').onchange=$('kind').onchange=report;
  pair(false);report();
}
