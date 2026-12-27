'use strict';
function startDemo(bankApi,dataApi,reader,reports,places){
  const $=id=>document.getElementById(id);
  const number=x=>x.toLocaleString('ru-RU');
  const pct=(x,n)=>(100*x/n).toFixed(2).replace('.',',')+'%';
  const titles={base:'Общая сеть',split:'Четыре части',thin:'Общая · 16 клеток',splitThin:'Части · 16 клеток',
    byte:'Одна матрица int8',four:'Четыре матрицы int8',shuffle:'Перемешанные связи',
    random:'Случайный код',full:'Полные названия',finger:'Два отпечатка',
    scatter:'Независимые строки',randomFour:'Случайный код × 4',compact:'Точная таблица'};
  const seed=3301,source=dataApi.stream(seed),keys=['base','split','four','scatter','randomFour','compact'];
  const judge=new Map();
  let labels,stores,cursor,focus,first,busy=false,stop=false;
  const feedback=msg=>$('feedback').textContent=msg;
  const buttons=()=>Array.from(document.querySelectorAll('#levels button'));
  function buttonsState(){
    for(const b of [...buttons(),...document.querySelectorAll('#prompt button,#reset,#message')])b.disabled=busy;
    for(const b of buttons())b.disabled=busy||cursor>=source.keys.length;
    $('pause').disabled=!busy;
  }
  function draw(){
    const body=$('live').tBodies[0];
    body.replaceChildren();
    $('watch').textContent='Где '+focus+'?';
    for(const [name,store] of stores){
      const id=store.read(focus),expected=judge.get(focus);
      const tr=body.insertRow();
      tr.insertCell().textContent=titles[name];
      tr.insertCell().textContent=labels[id]??'Не знаю';
      const cell=tr.insertCell();
      cell.textContent=expected===undefined?'Нет эталона':id===expected?'Верно':id===-1?'Отказ':'Ошибка';
      cell.className=expected===undefined?'':id===expected?'ok':'error';
    }
    $('progress').value=cursor;
    $('bartext').textContent='Фоновых записей '+number(cursor)+' из 32 768';
  }
  function submit(text){
    const p=reader.parse(text);
    if(!p||(!p.value&&!/(где|куда)/i.test(text))||(p.value&&text.includes('?'))){
      feedback('Не удалось разобрать фразу. Попробуйте «Зонт лежит в шкафу» или «Где зонт?».');return;
    }
    if(p.value){
      if(!labels.includes(p.value)){
        if(labels.length>=64){feedback('Все 64 места уже заняты. Начните заново.');return;}
        labels.push(p.value);
      }
      const edit=judge.has(p.key),label=labels.indexOf(p.value);
      let failures=0;
      for(const [,store] of stores)failures+=+!store.write(p.key,label,edit);
      judge.set(p.key,label);
      if(!first)first=p.key;
      feedback((edit?'Исправление':'Запись')+' · '+p.key+' → '+p.value+'.'+(failures?' Не приняли запись '+failures+'.':''));
    }else{
      const answer=labels[judge.get(p.key)];
      feedback(answer?'Проверяем ответ по вашему сообщению. Верное место «'+answer+'».':'Вы не сообщали место этой вещи. Ответ может быть догадкой или результатом фоновой записи.');
    }
    focus=p.key;draw();
  }
  function reset(){
    stores=keys.map(name=>[name,bankApi.create(name,seed)]);
    first=null;cursor=0;labels=places.slice();judge.clear();
    $('message').value=$('message').defaultValue;
    submit($('message').value);
    buttonsState();
  }
  function writeBackground(i,edit){
    // Prefix a colliding background item so it never rewrites a user's fact.
    let key=source.keys[i];
    while(judge.has(key))key='фон '+key;
    const label=edit?source.truth[i]:source.old[i];
    const x=bankApi.input(key,seed),graph=stores[0][1].graph,base=graph.best(x);
    const split=graph.best(x,bankApi.route(key));
    const codes={base,split,four:base,scatter:bankApi.scatter(key,base)};
    for(const [name,store] of stores)store.write(key,label,edit,codes[name]);
  }
  const yieldUI=()=>new Promise(resolve=>setTimeout(resolve,0));
  async function fill(blocks){
    if(busy)return;
    const target=Math.min(32768,cursor+blocks*1024);
    busy=true;stop=false;buttonsState();
    try{
      while(cursor<target&&!stop){
        const start=cursor;
        feedback('Заполняется блок '+(1+start/1024)+'. Остановка возможна после каждого полного блока.');
        for(let i=start;i<start+1024;i++){
          writeBackground(i,false);
          if(i%64===63){$('progress').value=i+1;await yieldUI();}
        }
        for(const [j,i] of source.blocks[start/1024].edits.entries()){
          writeBackground(i,true);
          if(j%64===63)await yieldUI();
        }
        cursor+=1024;
        draw();await yieldUI();
      }
      feedback((stop?'Остановлено. ':'')+'Проверено после '+number(cursor)+' фоновых записей. Из них перемещено '+number(cursor/4)+'.');
    }finally{busy=false;buttonsState();}
  }
  $('prompt').onsubmit=e=>{e.preventDefault();if(!busy)submit($('message').value);};
  $('ask').onclick=()=>{const q='Где '+first+'?';$('message').value=q;submit(q);};
  $('reset').onclick=reset;
  $('pause').onclick=()=>{stop=true;feedback('Завершаю текущий блок.');};
  for(const b of buttons())b.onclick=()=>fill(Number(b.dataset.count||32));
  let step=3;
  const levels=dataApi.checkpoints;
  const rows=()=>reports[+$('series').value].runs;
  function graph(){
    const name=$('method').value;
    const series=levels.map((_,i)=>summary(rows(),i)[name]);
    const canvas=$('chart'),ctx=canvas.getContext('2d');
    const width=Math.max(300,Math.round(canvas.clientWidth||800)),height=238;
    canvas.width=width*2;canvas.height=height*2;canvas.style.height=height+'px';
    ctx.scale(2,2);
    ctx.font='13px system-ui';ctx.textAlign='center';
    const y=x=>192-151*x;
    for(const n of [0,.5,1]){
      ctx.fillStyle='#50686b';ctx.fillText(Math.round(n*100)+'%',18,y(n)+4);
      ctx.strokeStyle='#c2cec6';ctx.beginPath();ctx.moveTo(40,y(n));ctx.lineTo(width,y(n));ctx.stroke();
    }
    const group=(width-40)/4,bw=Math.min(group*.33,50);
    series.forEach((s,i)=>{
      const x=40+group*(i+.5);
      for(const [j,color] of ['#006554','#a74620'].entries()){
        const v=(j?s.last:s.first)/s.firstTotal,at=x+(j?1:-1)*(bw/2+1);
        ctx.fillStyle=color;ctx.fillRect(at-bw/2,y(v),bw,192-y(v));
        if(width>550)ctx.fillText(Math.round(100*v)+'%',at,y(v)-6);
      }
      ctx.fillStyle='#172e32';ctx.fillText(number(levels[i]),x,214);
    });
    const final=series.at(-1);
    $('caption').textContent='При 32 768 записях первый блок сохранил '+pct(final.first,final.firstTotal)+' верных ответов, последний набрал '+pct(final.last,final.firstTotal)+'. Из '+number(final.initial)+' изначально верных ответов первого блока потеряно '+number(final.lost)+'.';
  }
  function study(){
    const table=summary(rows(),step),body=$('study').tBodies[0];
    body.replaceChildren();
    for(const [name,s] of Object.entries(table)){
      const tr=body.insertRow();
      if(name===$('method').value)tr.className='main';
      for(const value of [titles[name],pct(s.correct,s.n),pct(s.first,s.firstTotal),pct(s.last,s.firstTotal),
        pct(s.changed,s.n/4),number(s.falseAnswers),number(s.bytes)])tr.insertCell().textContent=value;
    }
    for(const [i,b] of [...$('checks').children].entries())b.setAttribute('aria-pressed',String(step===i));
    const compare=$('series').value==='0'?['base','split','four']:['four','scatter','randomFour'];
    $('finding').textContent='Точность на первых 1 024 вещах. '+compare.map(n=>titles[n]+' · '+pct(table[n].first,table[n].firstTotal)).join(' / ')+'.';
    graph();
  }
  function choose(){
    $('method').replaceChildren();
    for(const name of Object.keys(rows()[0].results))$('method').add(new Option(titles[name],name));
    $('method').value=$('series').value==='0'?'four':'scatter';study();
  }
  for(const [i,n] of levels.entries()){
    const b=document.createElement('button');b.textContent=number(n);
    b.onclick=()=>{step=i;study();};$('checks').append(b);
  }
  $('series').onchange=choose;
  $('method').onchange=study;
  window.addEventListener('resize',graph);
  reset();choose();
}
