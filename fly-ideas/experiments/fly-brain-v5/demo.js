'use strict';
function startDemo(api,events,reports){
  const {modes,people,locations,Memory,setup,compile,rewire}=api;
  const {generate,trainOne,seeds,delays}=events;
  const titles={full:'Полная сеть',passive:'Без обратных связей',dense:'Без конкуренции',
    noDecay:'Без затухания',untrained:'Без обучения',shuffle:'Перемешанные рёбра',
    reset:'Сброс на каждом такте',register:'Регистр первого имени',
    relabeled:'Перенумерация',shuffledNoDecay:'Перемешано без затухания',sum:'Сумма без затухания и связей',
    preserve:'Сохранено число взаимных пар',singlesMoved:'Изменены только одиночные',pairsMoved:'Изменены только пары'};
  const $=id=>document.getElementById(id);
  const pct=(c,n)=>(100*c/n).toFixed(2).replace('.',',')+'%';
  const seed=seeds[0],env=setup(seed,false),sample=generate(seed);
  const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
  let net,series=[],sequence=0,timer=null,ready=false,tick=12,noise=[];
  for(const mode of modes)$('mode').add(new Option(titles[mode],mode));
  people.forEach((v,i)=>$('person').add(new Option(v,i)));
  $('person').value='3';
  function stop(){
    clearInterval(timer);timer=null;
    $('play').textContent=tick===24?'Сначала':'Проиграть';
  }
  function chart(){
    if(!series.length)return;
    const c=$('flow'),w=Math.max(280,c.clientWidth),h=138;
    c.width=w*2;c.height=h*2;
    const ctx=c.getContext('2d');ctx.scale(2,2);
    const x=i=>43+(w-56)*i/24,y=v=>111-v*100;
    ctx.font='12px system-ui';ctx.textAlign='right';ctx.fillStyle='#50686b';
    for(const level of [0,.5,1]){
      ctx.fillText(Math.round(100*level)+'%',37,y(level)+4);
      ctx.strokeStyle='#c2cec6';ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(x(0),y(level));ctx.lineTo(x(24),y(level));ctx.stroke();
    }
    ctx.textAlign='center';
    for(const i of [0,6,12,18,24])ctx.fillText(String(i),x(i),132);
    ctx.beginPath();ctx.moveTo(x(tick),3);ctx.lineTo(x(tick),117);ctx.strokeStyle='#172e32';ctx.stroke();
    for(const [field,color] of [['competitor','#a74620'],['target','#006554']]){
      ctx.beginPath();
      series.forEach((r,i)=>ctx.lineTo(x(i),y(r[field])));
      ctx.lineWidth=2;ctx.strokeStyle=color;ctx.stroke();
      ctx.beginPath();ctx.fillStyle=color;ctx.arc(x(tick),y(series[tick][field]),4,0,Math.PI*2);ctx.fill();
    }
  }
  function show(){
    const row=series[tick],id=+$('person').value,expected=sample.key[id];
    $('time').value=tick;
    $('number').textContent='Поток '+seed+' · эпизод '+(sequence+1);
    $('tick').textContent='Такт '+tick+' · '+(tick===0?'подсказка':+$('level').value?people[noise[tick-1]]:'тишина');
    $('energy').textContent='Активно '+row.count+' · сумма '+row.total.toFixed(1).replace('.',',');
    $('reply').textContent=row.id<0?'Нет ответа':locations[row.id];
    $('reply').className=row.id===expected?'':'error';
    $('truth').textContent=people[id]+' · верное место «'+locations[expected]+'». '+(row.id===expected?'Верно.':row.id<0?'Ничья на выходе.':'Сеть ошиблась.');
    $('hint').textContent='На такте '+tick+' доля правильного выхода '+pct(row.target,1)+'. '+(tick===0?'Первое имя только что подано.':'Чтобы сравнить режимы на той же последовательности, измените устройство памяти.');
    const ctx=$('cells').getContext('2d');
    ctx.fillStyle='#e4ede6';ctx.fillRect(0,0,912,150);
    for(let i=0;i<row.x.length;i++){
      const v=row.x[i];
      ctx.fillStyle=v>0?'rgba(0,89,72,'+(.15+.85*v)+')':'#cad9d0';
      ctx.fillRect((i%152)*6,Math.floor(i/152)*6,5,5);
    }
    for(const [i,b] of [...$('track').children].entries()){
      b.setAttribute('aria-pressed',String(i===tick));b.className=i>tick?'future':'';
    }
    if(!timer)stop();
    chart();
  }
  function replay(){
    if(!ready)return;
    stop();
    const id=+$('person').value,strength=+$('level').value;
    noise=sample.test[sequence*8+id].noise;
    net.cue(id);
    series=[];$('track').replaceChildren();
    for(let t=0;t<=24;t++){
      if(t)net.step(noise[t-1],strength);
      const {id:guess,p}=net.read(),right=sample.key[id];
      series.push({x:net.x.slice(),id:guess,count:net.size,total:net.activity(),
        target:p[right],competitor:Math.max(...p.filter((_,i)=>i!==right))});
      const b=document.createElement('button');
      b.textContent=t===0?'0 · '+people[id]:t+' '+(strength?people[noise[t-1]]:'·');
      b.onclick=()=>{if(ready){stop();tick=t;show();}};
      $('track').append(b);
    }
    show();
  }
  async function train(){
    stop();ready=false;
    const mode=$('mode').value,lessons=mode==='untrained'?0:+$('lessons').value;
    const controls=['person','mode','level','lessons','step','another','play','time'];
    for(const id of controls)$(id).disabled=true;
    $('status').textContent='Подготовка связей и обучение…';
    $('loading').value=0;
    $('reply').textContent='Идёт расчёт';$('truth').textContent='';
    await pause();
    if(mode==='shuffle'&&!env.shuffle)env.shuffle=compile(rewire(seed).targets);
    net=new Memory(mode,env);
    let last=0;
    for(let i=0;i<lessons;i++){
      const hit=trainOne(net,sample.train[i],sample.key);
      if(i>=lessons-128)last+=+hit;
      if(i%64===63){$('loading').value=i+1;await pause();}
    }
    $('status').textContent=lessons?'В конце обучения получено '+last+' верных ответов за последние 128 попыток.':'Без обучения все восемь выходов равны.';
    for(const id of controls)$(id).disabled=false;
    $('lessons').disabled=mode==='untrained';
    ready=true;replay();
  }
  $('mode').onchange=$('lessons').onchange=train;
  $('person').onchange=$('level').onchange=replay;
  $('time').oninput=()=>{stop();tick=+$('time').value;show();};
  $('another').onclick=()=>{sequence=(sequence+1)%16;replay();};
  $('step').onclick=()=>{stop();tick=(tick+1)%25;show();};
  $('play').onclick=()=>{
    if(timer){stop();return;}
    if(tick===24)tick=0;
    $('play').textContent='Пауза';
    timer=setInterval(()=>{tick++;show();if(tick===24)stop();},340);
    show();
  };
  window.addEventListener('resize',chart);
  function table(id,runs,coordinates,main=false){
    const body=$(id).tBodies[0];body.replaceChildren();
    for(const name of Object.keys(runs[0].models)){
      const tr=body.insertRow();tr.insertCell().textContent=titles[name];
      for(const [level,d] of coordinates){
        const r=pooled(runs,name,level,d);
        tr.insertCell().textContent=pct(r.correct,r.n);
      }
      if(main){
        const row=pooled(runs,name,$('condition').value,12);
        tr.insertCell().textContent=row.refused;
        tr.insertCell().textContent=row.different?row.lastWrong+' / '+row.different:'нет помех';
      }
    }
  }
  function summary(){
    const c=$('condition').value,d=+$('delay').value;
    table('study',reports[0],delays.map(t=>[c,t]),true);
    table('sweep',reports[1],[.1,.2,.3,.4,.5,1].map(s=>[s,d]));
    table('pairs',reports[2],[[.2,12],[.2,24],[.3,12],[.3,24]]);
    const text=(runs,names,c,d)=>names.map(name=>{
      const s=pooled(runs,name,c,d);
      return titles[name]+' · '+s.correct+' из '+s.n;
    }).join(' / ')+'.';
    $('finding').textContent='После 12 тактов. '+text(reports[0],['full','shuffle','register'],c,12);
    $('second').textContent='Сила помехи 0,20. '+text(reports[1],['full','shuffle','relabeled'],.2,d);
    $('third').textContent='После 24 тактов при силе 0,20. '+text(reports[2],['full','shuffle','preserve'],.2,24);
  }
  $('condition').onchange=$('delay').onchange=summary;
  summary();train();
}
