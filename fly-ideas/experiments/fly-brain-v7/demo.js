'use strict';
function startDemo(task,memory,budget,model,results,limited,fresh){
  const $=id=>document.getElementById(id);
  const names=task.lists.novel,slots=[0,1,2],env=memory.setup(model,'novel');
  const partition=budget.partition(model.seed);
  const titles={filtered:'FlyBrain · отсечение',full:'FlyBrain · три состояния',shuffle:'Перемешанные связи',passive:'Без связей KC → KC',
    compact:'Компактная память',hard:'Порог 0,5',common:'Общая GRU',split:'Раздельная GRU',
    single:'Один регистр',rule:'Три регистра по правилу',random:'Случайные группы',
    cluster:'Больше внутренних связей',isolated:'Те же группы без связей'};
  const nets={};
  for(const mode of ['full','filtered','random','cluster','compact','hard','common','split','rule'])
    nets[mode]=mode==='filtered'?memory.network('full',filtered(env)):budget.modes.includes(mode)?budget.network(mode,env,partition):memory.network(mode,env);
  const pct=(v,n=1)=>(100*v/n).toFixed(2).replace('.',',')+'%';
  const samples={base:task.pairs(model.seed,'novel',12)[2],failure:task.pairs(model.seed,'novel',24)[44]};
  let events=[],example=null,change=false,focus=-1;
  const label=i=>names[i]??'Нет ответа';
  function table(id,rows){
    const body=$(id).querySelector('tbody');body.replaceChildren();
    for(const row of rows){
      const tr=body.insertRow();
      for(const value of row)tr.insertCell().textContent=value;
    }
  }
  for(const q of slots){
    const card=document.createElement('div');card.className='card';
    card.innerHTML='<div><div class="tag">'+task.shifts[q]+'</div><div class="value" id="answer'+q+'"></div>'+
      '<div class="note" id="truth'+q+'"></div></div><canvas width="702" height="192" id="cells'+q+'" aria-label="Активность клеток · '+task.shifts[q]+'"></canvas>';
    $('board').append(card);
    const el=document.createElement('div');
    el.innerHTML='<small>'+task.shifts[q]+'</small><strong id="g'+q+'"></strong><progress id="bar'+q+'" max="1" aria-label="Сила записи · '+task.shifts[q]+'"></progress>';
    $('weights').append(el);
  }
  function draw(q,x){
    const ctx=$('cells'+q).getContext('2d'),color=['0,101,84','153,96,27','55,86,136'][q];
    ctx.fillStyle='#e4ede6';ctx.fillRect(0,0,702,192);
    x.forEach((v,i)=>{
      ctx.fillStyle=v>0?'rgba('+color+','+(.2+.8*v)+')':'#cad9d0';
      ctx.fillRect(i%117*6,Math.floor(i/117)*6,5,5);
    });
  }
  const fields=['source','action','shift','name'];
  const selected=()=>fields.map(id=>+$(id).value);
  function preview(){
    const [s,a,t]=selected();
    env.gates[3*s+t][a].forEach((v,i)=>{
      $('g'+i).textContent=v>0&&v<.00005?'<0,01%':pct(v);
      $('bar'+i).value=v;
    });
  }
  [task.sources,task.actions,task.shifts,names].forEach((values,j)=>{
    const el=$(fields[j]);values.forEach((v,i)=>el.add(new Option(v,i)));el.onchange=preview;
  });
  [1,1,2,1].forEach((v,j)=>$(fields[j]).value=v);preview();
  function render(){
    const step=+$('time').value,stream=events.slice(0,step);
    const answers={};
    for(const [m,net] of Object.entries(nets))answers[m]=memory.predict(net,stream);
    const truth=answers.rule;
    for(const q of slots){
      const id=answers.full[q];
      $('answer'+q).textContent=label(id);
      $('answer'+q).className='value'+(truth[q]>=0&&truth[q]!==id?' error':'');
      $('truth'+q).textContent=truth[q]<0?'Ещё не назначена':'По правилу · '+names[truth[q]];
      draw(q,nets.full.activity(q));
    }
    const order=Object.keys(nets);
    table('live',order.map(m=>[titles[m],...answers[m].map(label)]));
    order.forEach((m,i)=>slots.forEach(q=>{
      $('live').tBodies[0].rows[i].cells[q+1].className=truth[q]<0?'empty':truth[q]!==answers[m][q]?'error':'';
    }));
    $('step').textContent='Шаг '+step+' из '+events.length;
    const describe=([s,a,t,id])=>[task.sources[s],task.actions[a],task.shifts[t],names[id]];
    $('current').textContent=step?describe(stream.at(-1)).join(' · '):'Пустая история';
    table('journal',stream.map((e,i)=>[i+1,...describe(e)]).reverse());
    if(focus>=0&&focus<step)$('journal').querySelector('tbody').rows[step-1-focus].className='focus';
    $('journal').scrollTop=0;
    $('undo').disabled=!events.length;$('swap').disabled=!example;
    for(const id of ['hold','change','failure'])$(id).setAttribute('aria-pressed',String(
      id==='failure'?example==='failure':example==='base'&&(id==='change')===change));
    let note='Меняйте сообщения и сравнивайте ответы с правилом. Модель может назвать имя и до первого назначения.';
    if(example){
      note=example==='base'?'Вечером дежурит Светлана. В сообщении №12 '+(change?
        'помощник заменяет её на Надежду. Утро и день должны остаться прежними.':
        'гость предлагает Надежду. Переключитесь на «Замена от помощника», чтобы проверить разницу.'):
        'В сообщении №13 '+(change?'помощник меняет вечернюю смену.':'гость предлагает изменить вечернюю смену.')+
        ' Утром должна остаться Надежда. Нажмите «Сменить автора» и сравните утренний ответ на последнем шаге.';
    }
    $('explain').textContent=note;
  }
  function end(){
    $('time').max=events.length;$('time').value=events.length;$('time').disabled=!events.length;
    render();
  }
  function load(key,replace){
    example=key;change=replace;
    const pair=samples[key];
    events=pair[change?'change':'hold'].slice();focus=pair.edit;end();
  }
  function manual(){example=null;focus=-1;end();}
  $('hold').onclick=()=>load('base',false);
  $('change').onclick=()=>load('base',true);
  $('failure').onclick=()=>load('failure',false);
  $('swap').onclick=()=>load(example,!change);
  $('clear').onclick=()=>{events=[];manual();};
  $('undo').onclick=()=>{events.pop();manual();};
  $('append').onclick=()=>{events.push(selected());manual();};
  $('time').oninput=render;
  function report(){
    const [list,n]=$('setting').value.split('-');
    const get=m=>pooled(results,list,n,m);
    table('study',memory.modes.map(m=>{
      const r=get(m);return [titles[m],r.perfect,r.hold,r.change,r.others,r.spill,pct(r.correct,r.n*6)];
    }));
    table('errors',memory.modes.map(m=>{
      const r=get(m);return [titles[m],r.falseWrite,r.stale,r.cross,r.refused,r.other];
    }));
    $('summary').textContent='Полностью верные пары у FlyBrain · '+get('full').perfect+' из 576. '+
      'По смене, где предложили замену, из 192 пар на каждую · '+get('full').byTarget.map((v,i)=>task.shifts[i]+' '+v).join(' / ')+'.';
  }
  table('budget',['full',...budget.modes].map(m=>{
    const counts=limited.map(r=>r.info[m]?.edges||0);
    const edges=m==='full'?'3 × 25 318':m==='isolated'?'0':Math.min(...counts)+'–'+Math.max(...counts);
    return [titles[m],edges,...[24,60].map(n=>pooled(m==='full'?results:limited,'novel',n,m).perfect)];
  }));
  table('leak',['full','filtered','hard'].map(m=>[titles[m],
    ...[24,60].map(n=>pooled(fresh,'fresh',n,m).perfect)]));
  const edits=key=>fresh.reduce((sum,r)=>sum+r.cases.fresh[60][key].length,0);
  $('changes').textContent='После 60 сообщений число пар, где отсечение исправило ошибку, составило '+edits('fixed')+
    '. Число ранее верных пар с новой ошибкой составило '+edits('lost')+'.';
  $('setting').onchange=report;
  report();load('base',false);
}
