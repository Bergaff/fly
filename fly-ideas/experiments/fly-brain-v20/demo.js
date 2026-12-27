'use strict';
function startDemo(api,source,report,extra,cost){
  const $=id=>document.getElementById(id);
  const title={real64:'MaleCNS · 64',swap64:'Перестановка · 64',random64:'Случайный · 64',
    raw:'Прямой вход',lift:'Проекция · 274',nearest:'Ближайший пример',proto:'Центры классов',
    realProto:'MaleCNS + центры',swapProto:'Перестановка + центры',randomProto:'Случайный + центры',
    dense:'MaleCNS · все клетки',free64:'Без графа мухи · 64'};
  for(const k of [16,256])for(const t of api.types)title[t+k]=title[t+'64'].replace('64',k);
  const areas={overall:'Общий результат',writers:'Цифры · новые авторы',gas:'Датчики · оба периода',middle:'Датчики · партии 6 и 7',late:'Датчики · партия 10'};
  const metrics={score:'Итог',mix1:'Один пример',mix16:'16 примеров',last:'Два блока',before32:'До смены',after32:'После смены'};
  const {summary,differences}=report;
  const f=(n,d=1)=>n.toFixed(d).replace('.',','),int=n=>n.toLocaleString('ru-RU'),delta=n=>(n>0?'+':'')+f(n,2);
  function options(id,values){for(const [k,v] of Object.entries(values))$(id).add(new Option(v,k));}
  function table(id,rows){
    const body=$(id).tBodies[0];body.replaceChildren();
    for(const [m,...cells] of rows){
      const tr=body.insertRow();if(m==='real64')tr.className='focus';
      tr.insertCell().textContent=title[m];
      for(const value of cells)tr.insertCell().textContent=value;
    }
  }
  options('scope',areas);options('area',areas);options('sort',metrics);
  options('agent',Object.fromEntries(['real64',...api.methods.filter(m=>m!=='real64')].map(m=>[m,title[m]])));
  const d=api.dataset('digits',source),s=api.schedule(d,api.seeds[0]);
  const actions=['А','Б','В'];
  const candidates=['real64','swap64','random64','raw','nearest','real16','real256','realProto'];
  options('liveMethod',Object.fromEntries(candidates.map(m=>[m,title[m]])));
  const A=summary.real64.overall;
  $('subtitle').textContent='После смены награды исходный граф дал '+f(A.after32)+'% верных ответов, переставленный граф '+f(summary.swap64.overall.after32)+'%, прямой вход '+f(summary.raw.overall.after32)+'%. Проверяем, за счёт чего сеть меняет старые ассоциации.';
  const graph=$('learning');
  function put(tag,attrs,text){
    const a=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [k,v] of Object.entries(attrs))a.setAttribute(k,v);
    if(text!==undefined)a.textContent=text;graph.append(a);
  }
  function chart(){
    const t=$('area').value,main=$('agent').value,part=$('slice').value;
    const series=[...new Set([main,'raw','swap64','real64'])];
    const colors=['#006554','#a74620','#476695','#92712a'];
    graph.replaceChildren();$('legend').replaceChildren();
    const x=i=>64+110*i+(i>=4?25:0),y=v=>209-v*1.72;
    const text=(x,y,v,color='#50686b')=>put('text',{x,y,fill:color,'text-anchor':'middle','font-size':14},v);
    for(const n of [0,20,40,60,80,100]){
      put('line',{x1:42,y1:y(n),x2:890,y2:y(n),stroke:'#d3dfd8'});text(20,y(n)+5,n);
    }
    text(225,18,'Первое правило');text(675,18,'Новое правило для части классов');
    put('line',{x1:461,x2:461,y1:23,y2:215,stroke:'#6f8680','stroke-dasharray':'4 4'});
    put('line',{x1:42,x2:890,y1:y(100/3),y2:y(100/3),stroke:'#9ba79e','stroke-dasharray':'3 5'});
    const rounds=[1,4,16,32,1,4,16,32];
    rounds.forEach((v,i)=>text(x(i),232,v));
    function val(m,i){
      const r=summary[m][t];
      if(i<4&&part)return i===3?r[part==='Keep'?'unchanged0':'changed0']:null;
      return r[(i<4?'before':'after')+rounds[i]+part];
    }
    for(const [j,m] of series.entries()){
      const line=document.createElement('span'),icon=document.createElement('i');
      icon.style.background=colors[j];line.append(icon,title[m]+' · '+f(val(m,7))+'%');$('legend').append(line);
    }
    for(let j=0;j<series.length;j++){
      const m=series[j],points=[];
      for(let i=0;i<8;i++){
        const v=val(m,i);if(v===null)continue;
        points.push(x(i)+','+y(v));
        const dot=document.createElementNS('http://www.w3.org/2000/svg','title');
        dot.textContent=title[m]+' · '+f(v,2)+'%';
        put('circle',{cx:x(i),cy:y(v),r:j===0?4.5:3.5,fill:colors[j]});
        graph.lastChild.append(dot);
      }
      put('polyline',{points:points.join(' '),fill:'none',stroke:colors[j],'stroke-width':j===0?4:2,'stroke-dasharray':j===2?'6 5':'none'});
    }
    $('finding').textContent=title[main]+'. Перед сменой '+f(val(main,3))+'%, через один раунд '+f(val(main,4))+'%, через 32 раунда '+f(val(main,7))+'%.'+
      (part?' Для подгрупп исходная точка записана в конце первой фазы.':'')+
      (Math.abs(val('real64',7)-val('swap64',7))<1?' Линии исходной сети и перестановки почти совпадают в конце опыта.':'');
  }
  function ranking(){
    const t=$('scope').value,k=$('sort').value;
    const modes=api.methods.slice().sort((a,b)=>summary[b][t][k]-summary[a][t][k]);
    table('ranking',modes.map(m=>[m,'',...Object.keys(metrics).map(s=>f(summary[m][t][s]))]));
    modes.forEach((m,i)=>{
      const cells=$('ranking').tBodies[0].rows[i].cells,box=document.createElement('div'),bar=document.createElement('div');
      box.className='bar';bar.style.width=summary[m][t][k]+'%';box.append(bar);cells[1].append(box);
      cells[2+Object.keys(metrics).indexOf(k)].className='chosen';
    });
    table('contrast',modes.map(m=>[m,...['old0','old','new','drop'].map(k=>f(summary[m][t][k]))]));
  }
  function performanceTable(){
    const c=cost[$('hardware').value];
    table('cost',api.methods.slice().sort((a,b)=>c[a].readUs-c[b].readUs).map(m=>{
      const r=c[m];return [m,f(r.teachUs,2),f(r.readUs,2),int(r.bytes),int(r.state)];
    }));
  }
  for(const id of ['area','scope'])$(id).onchange=()=>{
    $('area').value=$('scope').value=$(id).value;chart();ranking();
  };
  $('agent').onchange=$('slice').onchange=chart;$('sort').onchange=ranking;$('hardware').onchange=performanceTable;
  table('intervals',['swap64','random64','raw','lift','proto','nearest'].map(m=>{
    const v=differences[m];return [m,delta(v.mean),delta(v.lo)+' … '+delta(v.hi),delta(v.digits),delta(v.gas),v.wins];
  }));
  $('verdict').textContent=(report.specific?'Критерий специфического вклада выполнен.':'Специфический вклад исходных связей не подтверждён.')+
    ' Требовалось выиграть у двух случайных графов минимум 2 п. п., с нижней границей выше нуля и положительной разницей на обеих задачах.';
  table('extra',Object.entries(extra.means).map(([m,{overall:r}])=>[m,...['before','after1','after32Changed','after32Keep','after32'].map(k=>f(r[k]))]));
  $('extraVerdict').textContent='Отбор 64 клеток вместе с бинаризацией и нормировкой изменил балл относительно непрерывного графа на '+delta(extra.diff.dense.mean)+' п. п. По сравнению с сетью без данных мухи разница составила '+delta(extra.diff.free64.mean)+' п. п.';
  chart();ranking();performanceTable();

  let chosen=s.changed[0],sample=0,model,bank,net,shown,phase,decisions;
  const ids=d.tests.writers;
  function paint(canvas,id){
    const ctx=canvas.getContext('2d');
    [...d.codes[id]].forEach((v,j)=>{
      const a=parseInt(v,17)/16;
      ctx.fillStyle='rgb('+Math.round(227-208*a)+','+Math.round(236-154*a)+','+Math.round(228-151*a)+')';
      ctx.fillRect(j%8,j>>3,1,1);
    });
  }
  function train(){
    const m=$('liveMethod').value,round=+$('timeline').value;
    if(model!==m){
      model=m;const enc=api.encoder(m,d.n,s.seed),cache=new Map();
      bank=id=>{if(!cache.has(id))cache.set(id,enc.encode(d.raw[id]));return cache.get(id);};
    }
    net=api.learner(m,d.n,3);
    const counts=[0,0],correct=[0,0];decisions={};
    for(let i=0;i<round;i++){
      const after=i>=32,steps=(after?s.after:s.before)[i%32];
      const rule=after?s.switched:s.initial,p=+after;
      for(const e of steps){
        const x=bank(e.id),c=d.labels[e.id],a=e.explore?Math.floor(e.draw*3):net.predict(x,e.tie);
        const r=a===rule[c]?1:-1;net.reward(x,a,r);
        counts[p]++;correct[p]+=+(r===1);decisions[c]={a,r,i};
      }
    }
    phase=round>32?s.switched:s.initial;
    $('epoch').textContent='Раунд '+round+' / 64';
    $('phase').textContent=round>32?'После смены':'До смены';
    $('reward').textContent='Положительные награды до смены '+correct[0]+' из '+counts[0]+
      (round>32?', после смены '+correct[1]+' из '+counts[1]:'')+'. Меняются правила для цифр '+s.changed.join(', ')+'.';
    read();
  }
  function read(){
    shown=[];$('digits').replaceChildren();let correct=0;
    for(let c=0;c<10;c++){
      const id=ids[c*128+sample],x=bank(id),a=net.predict(x,s.tie[id]);
      shown.push(a);correct+=+(a===phase[c]);
      const btn=document.createElement('button'),pic=document.createElement('canvas'),cap=document.createElement('span');
      pic.width=pic.height=8;paint(pic,id);
      btn.setAttribute('aria-label','Разобрать цифру '+c);
      btn.classList.toggle('miss',a!==phase[c]);btn.classList.toggle('active',c===chosen);
      cap.textContent=actions[a]+' / '+actions[phase[c]];btn.append(pic,cap);
      btn.onclick=()=>{chosen=c;read();};$('digits').append(btn);
    }
    $('matches').textContent='Ответ / цель · верно '+correct+' из 10 · набор '+(sample+1)+' из 128';
    const id=ids[chosen*128+sample],e=decisions[chosen];
    paint($('example'),id);
    $('caption').textContent='Цифра '+chosen+' · ответ '+actions[shown[chosen]];
    $('target').textContent='Цель '+actions[phase[chosen]]+'. '+(s.initial[chosen]===s.switched[chosen]?'Правило сохраняется.':
      'Смена '+actions[s.initial[chosen]]+' → '+actions[s.switched[chosen]]+'.');
    $('last').textContent=e?'Последнее обучение на этом классе · раунд '+(e.i+1)+', действие '+actions[e.a]+', награда '+(e.r>0?'+1':'−1')+'.':'Обучение ещё не началось.';
    const x=bank(id),cfg=api.config(model,d.n);
    $('codes').hidden=!cfg.k;
    $('what').textContent=cfg.k?'Входной код · '+cfg.k+' из 3 715 клеток':'Прямое представление · 64 числа';
    $('encoding').textContent=cfg.k?'Зелёным показаны выбранные клетки. Их расположение условно. При обучении меняются веса от этих клеток к выбранному действию.':'Используется нормированная яркость пикселей. Граф мухи отключён.';
    if(cfg.k){
      const ctx=$('codes').getContext('2d');ctx.fillStyle='#e4ede6';ctx.fillRect(0,0,702,192);
      const active=new Set(x);
      for(let j=0;j<3715;j++){ctx.fillStyle=active.has(j)?'#006554':'#c6d6cc';ctx.fillRect(j%117*6,(j/117|0)*6,5,5);}
    }
  }
  $('liveMethod').onchange=train;$('timeline').oninput=train;
  $('another').onclick=()=>{sample=(sample+1)%128;read();};
  for(const b of $('stageControls').children)b.onclick=()=>{$('timeline').value=b.dataset.step;train();};
  train();
}
