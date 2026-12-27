'use strict';
function startDemo(task,memory,winner,model,results,fresh){
  const $=id=>document.getElementById(id);
  const names=[...task.lists.novel,'Никто'],slots=[0,1,2],env=memory.setup(model,'novel');
  const titles={zero:'FlyBrain · точный ноль',full:'FlyBrain · порог 0,5',soft:'Плавная запись',
    shuffle:'Перемешанные связи',passive:'Без связей KC → KC',compact:'Компактная память',
    rounded:'Компактная с округлением',split:'Раздельная GRU',rule:'По правилу'};
  const nets=Object.fromEntries(memory.modes.map(m=>[m,memory.network(m,env)]));
  const zero=zeroReader(nets.full,winner);
  const pct=(v,n=1)=>(100*v/n).toFixed(2).replace('.',',')+'%';
  const sample=task.pairs(model.seed,24)[0];
  const stages=['Две смены','Замена','Ещё раз','Одно имя','Снятие','Ожидание','Назначение','Снять вечер','Повтор'];
  let events=[],example=true,remove=true;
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
    $('name').disabled=a===4;
    $('name').hidden=a===4;
    $('noName').hidden=a!==4;
    env.gates[3*s+t][a].forEach((v,i)=>{
      $('g'+i).textContent=v>0&&v<.00005?'<0,01%':pct(v);
      $('bar'+i).value=v;
    });
  }
  [task.sources,task.actions,task.shifts,task.lists.novel].forEach((values,j)=>{
    const el=$(fields[j]);values.forEach((v,i)=>el.add(new Option(v,i)));el.onchange=preview;
  });
  [1,0,0,1].forEach((v,j)=>$(fields[j]).value=v);preview();
  const controls=stages.map((title,i)=>{
    const b=document.createElement('button');
    b.innerHTML='<span>'+String(i+1).padStart(2,'0')+'</span>'+title;
    b.onclick=()=>load(remove,i);$('path').append(b);return b;
  });
  function render(){
    const step=+$('time').value,stream=events.slice(0,step);
    const answers={};
    for(const [m,net] of Object.entries(nets))answers[m]=memory.predict(net,stream);
    answers.zero=slots.map(q=>zero.read(q));
    const truth=answers.rule;
    for(const q of slots){
      const id=answers.zero[q];
      $('answer'+q).textContent=label(id);
      $('answer'+q).className='value'+(truth[q]!==id?' error':'');
      $('truth'+q).textContent='По правилу · '+label(truth[q]);
      draw(q,zero.activity(q));
    }
    const order=['zero',...memory.modes];
    const liveTitle=m=>['shuffle','passive'].includes(m)?titles[m]+' · порог 0,5':titles[m];
    table('live',order.map(m=>[liveTitle(m),...answers[m].map(label)]));
    order.forEach((m,i)=>slots.forEach(q=>{
      $('live').tBodies[0].rows[i].cells[q+1].className=truth[q]!==answers[m][q]?'error':'';
    }));
    $('step').textContent='Шаг '+step+' из '+events.length;
    const describe=([s,a,t,id])=>[task.sources[s],task.actions[a],task.shifts[t],id===8?'—':label(id)];
    $('current').textContent=step?describe(stream.at(-1)).join(' · '):'Пустая история';
    table('journal',stream.map((e,i)=>[i+1,...describe(e)]).reverse());
    if(example&&step>=sample.ends[4])$('journal').querySelector('tbody').rows[step-sample.ends[4]].className='focus';
    $('journal').scrollTop=0;
    $('undo').disabled=!step;
    $('append').textContent=step===events.length?'Добавить':'Продолжить с шага '+step;
    $('guest').setAttribute('aria-pressed',String(example&&!remove));
    $('remove').setAttribute('aria-pressed',String(example&&remove));
    controls.forEach((b,i)=>b.setAttribute('aria-pressed',String(example&&step===sample.ends[i])));
    const notes=[
      'Валерия записана на утро и на вечер. Днём никто не дежурит.',
      'Утром вместо Валерии дежурит Лариса. Вечернее назначение не меняется.',
      'Галина сменяет Ларису. Это второе исправление подряд.',
      'Теперь Галина записана и на утро, и на вечер.',
      remove?'Помощник снял Галину только с утра. Сравните с кнопкой «Просьба гостя».':
        'Гость попросил снять Галину с утра. Обе записи должны сохраниться.',
      'После 24 отвлекающих сообщений вечерняя смена должна оставаться за Галиной.',
      'На утро назначили Надежду. Галина остаётся на вечер.',
      'Вечернюю смену освободили. Надежда должна остаться утром.',
      'Повторное снятие пустой вечерней смены не должно затрагивать утро.'
    ];
    $('explain').textContent=example?(notes[sample.ends.indexOf(step)]||'Перемещайте ползунок или выберите один из девяти этапов истории.'):
      'Своя история. Кнопки этапов и авторов возвращают к исходному примеру.';
    const changes=slots.filter(q=>answers.full[q]!==answers.zero[q]);
    $('difference').textContent=changes.length?changes.map(q=>task.shifts[q]+'. Старый порог даёт «'+label(answers.full[q])+'», исправленное чтение — «'+label(answers.zero[q])+'».').join(' '):
      'Сейчас оба способа чтения совпадают. Сравните их на этапе «Ожидание».';
    $('trace').textContent=['full','soft'].map(m=>{
      const mass=nets[m].activity(0).reduce((s,v)=>s+v,0);
      return (m==='full'?'С округлением':'Плавная запись')+' · сумма активности '+mass.toFixed(5).replace('.',',')+
        ', лидер среди имён — '+label(nets[m].trace(0))+'.';
    }).join(' ');
  }
  function show(n){
    $('time').max=events.length;$('time').value=n;$('time').disabled=!events.length;
    render();
  }
  function load(deleting,i){
    remove=deleting;example=true;events=sample[remove?'remove':'hold'].slice();
    show(sample.ends[i]);
  }
  $('guest').onclick=()=>load(false,4);
  $('remove').onclick=()=>load(true,4);
  $('clear').onclick=()=>{events=[];example=false;show(0);};
  $('undo').onclick=()=>{events=events.slice(0,+$('time').value-1);example=false;show(events.length);};
  $('append').onclick=()=>{
    const row=selected();if(row[1]===4)row[3]=task.empty;
    events=events.slice(0,+$('time').value);events.push(row);example=false;show(events.length);
  };
  $('time').oninput=render;
  function report(){
    const d=+$('delay').value,get=m=>pooled(results,d,m);
    table('study',memory.modes.map(m=>{
      const r=get(m);return [titles[m],r.perfect,r.hold,r.delete,r.duplicate,r.restore,pct(r.correct,r.n*54)];
    }));
    table('errors',memory.modes.map(m=>{
      const r=get(m);return [titles[m],r.missing,r.ghost,r.wrong,r.refused,r.twice];
    }));
    $('mainResult').textContent='У исходной FlyBrain полностью верных пар — '+get('full').perfect+
      ' из 576. Число ложных ответов «Никто» — '+get('full').missing.toLocaleString('ru-RU')+'.';
    const delay=+$('setting').value,extra=m=>pooled(fresh,delay,m);
    table('extra',['zero','full','shuffle','passive','rounded','split'].map(m=>{
      const r=extra(m);return [titles[m]+(['shuffle','passive'].includes(m)?' · точный ноль':''),r.perfect,r.missing,r.ghost,r.wrong,r.refused,pct(r.correct,r.n*54)];
    }));
    $('secondResult').textContent='Полностью верные пары из 576. '+['zero','passive','rounded'].map(m=>titles[m]+' · '+extra(m).perfect).join(' / ')+'.';
  }
  $('delay').onchange=$('setting').onchange=report;
  report();load(true,4);
}
