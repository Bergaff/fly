'use strict';
function startDemo(task,lab,model,results,joint,cost){
  const $=id=>document.getElementById(id);
  const title={table:'Таблица и правило',direct:'Точное имя',edit:'Одна правка',bit:'Одна правка + флаг',
    grams:'Фрагменты букв',random:'Случайный код',alpn:'Вход ALPN',perm:'Переставленный вход',
    full:'FlyBrain',guard:'FlyBrain + флаг',shuffle:'Перемешанные KC',passive:'KC без связей',
    cross:'FlyBrain с переставл. входом',gru:'GRU с одной правкой',gruFly:'GRU с ALPN'};
  const labels={clean:'Без искажений',typo25:'Опечатки · 25%',typo50:'Опечатки · 50%',typo100:'Опечатки · 100%',
    drop5:'Потеря сообщений · 5%',drop15:'Потеря сообщений · 15%',noise001:'Шум до 0,001',noise05:'Шум до 0,05',
    bits8:'Состояние · 8 бит',bits4:'Состояние · 4 бита',bits2:'Состояние · 2 бита'};
  const modes=Object.keys(lab.modes),live=['full','guard','alpn','perm','grams','edit','bit','gru'];
  const prepared=Object.fromEntries(live.map(m=>[m,lab.prepare(model,m)]));
  const names=[...task.names,'Никто'];
  const label=i=>names[i]??'Отказ';
  const int=x=>x.toLocaleString('ru-RU'),ms=x=>x.toFixed(3).replace('.',',');
  const examples=[
    ['Опечатка','typo50',4,7,'Сравните, как модели распознали сокращённое или изменённое имя. Для чистого сравнения выберите «Без искажений».'],
    ['Без искажений','clean',4,7,'Те же назначения без опечаток. Ползунок меняет число уже обработанных сообщений.'],
    ['Пропуск отмены','drop15',0,9,'Команда снять утреннюю дежурную не дошла. У модели нет признака того, что сообщение пропало.'],
    ['Фоновый шум','noise001',0,9,'Сравните FlyBrain с флагом и без него. Работа с именем одинакова. Отличается только проверка, занята ли смена.'],
    ['Два бита','bits2',0,33,'Значения округляются до четырёх уровней после каждого сообщения. Это отдельный тест без опечаток и шума.']
  ];
  let picked,sample,clean;
  function table(id,rows){
    const body=$(id).querySelector('tbody');body.replaceChildren();
    for(const row of rows){
      const tr=body.insertRow();
      for(const value of row)tr.insertCell().textContent=value;
    }
  }
  function draw(x){
    const ctx=$('cells').getContext('2d');ctx.fillStyle='#e4ede6';ctx.fillRect(0,0,702,192);
    x.forEach((v,i)=>{
      ctx.fillStyle=v>0?'rgba(0,101,84,'+(.18+.82*v)+')':'#cad9d0';
      ctx.fillRect(i%117*6,Math.floor(i/117)*6,5,5);
    });
    $('mass').textContent='Активно '+x.filter(Boolean).length+' из 3 715 клеток. Яркость точек отражает активность. Положение условное.';
  }
  function show(){
    const step=+$('time').value,stream=sample.streams[1],raw=clean.streams[1],condition=examples[picked][1];
    const expected=[8,8,8];
    for(const [s,a,t,w] of raw.slice(0,step)){
      if(s<2&&(a<2||a===4))expected[t]=a===4?8:task.names.findIndex(n=>n.toLowerCase()===w);
    }
    const focus=step?raw[step-1][2]:0;
    $('step').textContent='Шаг '+step+' из '+stream.length;
    $('back').disabled=!step;$('next').disabled=$('end').disabled=step===stream.length;
    $('focus').textContent='Активность FlyBrain · '+task.shifts[focus].toLowerCase();
    const current=stream[step-1],source=raw[step-1];
    $('author').textContent=step?task.shifts[focus]+' · '+task.sources[source[0]]:'';
    $('incoming').textContent=step?(current?task.actions[current[1]]+(current[3]?' «'+current[3]+'»':''):'Сообщение потеряно'):'Начало истории';
    $('trace').textContent=!step?'До первого назначения все смены свободны.':
      !current?'В исходной истории была команда «'+task.actions[source[1]]+'»'+(source[3]?' для имени «'+source[3]+'»':'')+'.':
      current[3]!==source[3]?'Исходное имя «'+source[3]+'». Модель увидела только «'+current[3]+'».':
      'Сообщение получено без изменения текста. '+(condition.startsWith('noise')?'Помеха добавлена в память.':'');
    const answers=live.map(m=>{
      if(!lab.available(m,condition))return null;
      const net=prepared[m].room(condition);
      net.reset(sample.noiseSeed);
      for(let j=0;j<step;j++)net.step(stream[j]);
      if(m==='full')draw(net.activity(focus));
      return [0,1,2].map(q=>net.read(q));
    });
    table('live',[['По исходной истории',...expected.map(label)],...live.map((m,i)=>
      [title[m],...(answers[i]?.map(label)??['—','—','—'])])]);
    answers.forEach((a,i)=>a?.forEach((v,q)=>{
      $('live').tBodies[0].rows[i+1].cells[q+1].className=v<0?'tie':v!==expected[q]?'error':'';
    }));
  }
  function load(i){
    picked=i;
    const [,condition,k,start,note]=examples[i];
    sample=task.scenarios(model.seed,condition)[k];clean=task.scenarios(model.seed,'clean')[k];
    $('case').textContent='Поток '+model.seed+' · пара '+(k+1);
    $('scenario').textContent=note;
    $('time').max=sample.streams[1].length;$('time').value=start;
    Array.from($('examples').children).forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));
    show();
  }
  examples.forEach(([text],i)=>{
    const b=document.createElement('button');b.textContent=text;b.onclick=()=>load(i);$('examples').append(b);
  });
  $('time').oninput=show;
  $('back').onclick=()=>{$('time').stepDown();show();};
  $('next').onclick=()=>{$('time').stepUp();show();};
  $('end').onclick=()=>{$('time').value=$('time').max;show();};
  function probe(){
    const word=$('word').value.toLowerCase().trim();
    if(!word){table('probe',[['Введите имя','—','—']]);return;}
    const order=['full','grams','edit','alpn','perm','gru'];
    table('probe',order.map(m=>{
      const net=prepared[m].room('clean');net.reset(0);net.step([0,0,0,word]);const first=net.read(0);
      for(let i=0;i<24;i++)net.step([2,2,0,'мила']);
      return [title[m],label(first),label(net.read(0))];
    }));
    for(const tr of $('probe').tBodies[0].rows)for(const cell of [...tr.cells].slice(1))
      cell.className=cell.textContent===names[+$('expected').value]?'':'error';
  }
  $('dictionary').textContent='Список кандидаток — '+task.names.join(', ')+'.';
  task.names.forEach((v,i)=>$('expected').add(new Option(v,i)));
  $('expected').value=2;$('expected').onchange=$('word').oninput=probe;
  function report(){
    const c=$('condition').value;
    $('bars').replaceChildren();
    const rows=modes.filter(m=>lab.available(m,c)).map(m=>[m,pooled(results,c,m)]).sort((a,b)=>b[1].perfect-a[1].perfect);
    for(const [m,r] of rows){
      const row=document.createElement('div');row.className='barRow'+(lab.usesGraph(m)?' fly':'');
      row.innerHTML='<span>'+title[m]+'</span><div class="rail"><div class="bar" style="width:'+100*r.perfect/r.n+'%"></div></div><b>'+r.perfect+' / '+r.n+'</b>';
      $('bars').append(row);
    }
    table('errors',rows.map(([m,r])=>[title[m],r.correct,r.ghost,r.missing,r.wrong,r.refused]));
    $('finding').textContent='Верные пары у FlyBrain в каждом из шести запусков по 24 пары · '+
      results.map(r=>r.cases[c].models.full.perfect).join(' / ')+'.';
  }
  function stress(){
    const c=$('amp').value;
    table('joint',['grams','alpn','perm','full'].map(m=>{
      const safe=pooled(joint,c,m+'Safe');
      return [title[m],pooled(joint,c,m).perfect,safe.perfect,safe.lost,safe.recovered];
    }));
  }
  function costs(){
    table('costs',modes.map(m=>{
      const a=cost[m],r=a.load[$('load').value];
      return [title[m],ms(a.setupMs),ms(r.ms),int(r.state),int(r.total)];
    }));
  }
  for(const [id,keys] of [['condition',task.conditions],['amp',['clean','noise001','noise05']]])
    for(const k of keys)$(id).add(new Option(id==='amp'&&k==='clean'?'Без шума':labels[k],k));
  $('condition').value='typo50';$('amp').value='noise05';
  $('condition').onchange=report;$('amp').onchange=stress;$('load').onchange=costs;
  load(0);probe();report();stress();costs();
}
