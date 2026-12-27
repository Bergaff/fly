'use strict';
function startFinal(models,lists,report,cost,trace){
  const $=id=>document.getElementById(id);
  const title={table:'Таблица и правило',direct:'Точное имя',edit:'Одна правка',bit:'Одна правка + флаг',
    grams:'Фрагменты букв',random:'Случайный код',alpn:'Вход ALPN',perm:'Переставленный вход',
    full:'FlyBrain',guard:'FlyBrain + флаг',shuffle:'Перемешанные KC',passive:'KC без связей',
    cross:'FlyBrain с переставл. входом',gru:'GRU с одной правкой',gruFly:'GRU с ALPN'};
  const labels={all:'Все шесть условий',clean:'Без искажений',typo25:'Опечатки 25%',typo50:'Опечатки 50%',typo100:'Опечатки 100%',drop5:'Потери 5%',drop15:'Потери 15%'};
  const {main,paired,joint}=report;
  const int=x=>x.toLocaleString('ru-RU'),signed=x=>x>0?'+'+x:String(x);
  const decimal=(x,n=1)=>x.toFixed(n).replace('.',',');
  const el=(tag,text,cl)=>{const a=document.createElement(tag);a.textContent=text;if(cl)a.className=cl;return a;};
  function options(id,values){
    for(const [key,name] of Object.entries(values))$(id).add(new Option(name,key));
  }
  function table(id,rows){
    const body=$(id).tBodies[0];body.replaceChildren();
    for(const row of rows){
      const tr=body.insertRow();
      for(const value of row)tr.insertCell().textContent=value;
    }
  }
  const taskFor=d=>makeStress9(base,random32,lists[d]);
  const modes=Object.keys(title),usesGraph=makeLab(taskFor(0),services).usesGraph;
  const fmt=m=>int(main.all[m].perfect);
  $('headline').textContent='Простая память по фрагментам букв решила '+fmt('grams')+' из '+int(main.all.grams.n)+
    ' предъявлений. Лучший вариант с графом решил '+fmt('perm')+', полная FlyBrain '+fmt('full')+
    '. На этих расписаниях исходная схема связей не дала преимущества.';
  for(const id of ['condition','filter'])options(id,labels);
  options('pair',paired.all.map(({a,b})=>title[a]+' / '+title[b]));
  function compare(){
    const c=$('condition').value,p=paired[c][+$('pair').value],a=main[c][p.a],b=main[c][p.b];
    $('versus').textContent=int(a.perfect)+' и '+int(b.perfect)+' из '+int(a.n);
    $('matrix').replaceChildren();$('legend').replaceChildren();
    for(const [n,t] of [[p.wins,'только первый метод'],[p.losses,'только второй'],[p.both,'оба'],[p.neither,'ни один']]){
      const cell=el('div','');cell.style.flexGrow=n;$('matrix').append(cell);
      const entry=el('span','');entry.append(el('b',int(n)),t);$('legend').append(entry);
    }
    $('difference').textContent=title[p.a]+' относительно второго метода. Разница по полностью верным парам '+signed(p.delta)+
      ' ('+(p.delta>0?'+':'')+decimal(p.delta*100/a.n,2)+' п. п.). Первый метод впереди в '+p.seed.filter(x=>x>0).length+' из 6 запусков.';
    $('deltas').replaceChildren(el('p','По запускам · '+p.seed.map((n,i)=>models[i].seed+' ('+signed(n)+')').join(' · '),'note'),
      el('p','По словарям · '+p.list.map((n,i)=>(i+1)+' ('+signed(n)+')').join(' · ')+'. Положительное число означает перевес первого метода.','note'));
  }
  function ranking(c){
    $('condition').value=$('filter').value=c;
    compare();
    const sorted=modes.slice().sort((a,b)=>main[c][b].perfect-main[c][a].perfect);
    $('bars').replaceChildren();
    for(const m of sorted){
      const r=main[c][m],row=el('div','','barRow'+(usesGraph(m)?' fly':''));
      const rail=el('div','','rail'),bar=el('div','','bar');
      bar.style.width=100*r.perfect/r.n+'%';rail.append(bar);
      row.append(el('span',title[m]),rail,el('b',int(r.perfect)+' / '+int(r.n)));$('bars').append(row);
    }
    table('errors',sorted.map(m=>[title[m],...['correct','wrong','ghost','missing','refused','now','later'].map(k=>int(main[c][m][k]))]));
  }
  function noise(){
    const r=joint[$('amp').value];
    table('joint',['grams','perm','alpn','full'].map(m=>[title[m],r[m].perfect,r[m+'Safe'].perfect,int(r[m].ghost),int(r[m+'Safe'].ghost)]));
  }
  function resources(){
    const n=$('load').value;
    table('costs',modes.slice().sort((a,b)=>cost[a].load[n].ms-cost[b].load[n].ms).map(m=>{
      const r=cost[m].load[n];return [title[m],decimal(cost[m].setupMs,3),decimal(r.ms,4),int(r.total),int(r.workspace)];
    }));
  }
  $('pair').onchange=compare;
  for(const id of ['condition','filter'])$(id).onchange=()=>ranking($(id).value);
  $('amp').onchange=noise;$('load').onchange=resources;
  ranking('all');noise();resources();
  const live=['grams','edit','perm','alpn','full','passive','gru'];
  const stages=['Две смены','Замена','Вторая замена','Одно имя','Отмена','После паузы','Новая запись','Снятие','Повтор снятия'];
  const examples=[
    ['Опечатка в «Вадим»',1,0,0,'typo50',1,3],
    ['FlyBrain точнее',0,0,8,'typo50',1,6],
    ['Пропуск отмены',2,0,6,'drop15',1,4],
    ['Ошибка без опечаток',1,1,3,'clean',1,5]
  ];
  const selectors=['dict','seed','sample','damage','who','time'];
  options('dict',lists.map((a,i)=>(i+1)+' · '+a[0]));
  options('seed',models.map(m=>m.seed));options('sample',Array.from({length:24},(_,j)=>j+1));
  options('damage',Object.fromEntries(Object.entries(labels).slice(1)));
  let last,env,task,current,raw;
  const cache=new Map();
  function draw(x){
    const ctx=$('cells').getContext('2d');
    ctx.fillStyle='#e4ede6';ctx.fillRect(0,0,702,192);
    x.forEach((v,i)=>{
      ctx.fillStyle=v>0?'rgba(0,101,84,'+(.18+.82*v)+')':'#cad9d0';
      ctx.fillRect(i%117*6,Math.floor(i/117)*6,5,5);
    });
    $('mass').textContent='Активно '+int(x.filter(Boolean).length)+' из 3 715 клеток. Яркость передаёт активность в модели. Положение условное.';
  }
  function compute(){
    const j=+$('time').value,k=+$('who').value,end=current.ends[j],source=raw.streams[k].slice(0,end);
    const events=current.streams[k].slice(0,end),lastCmd=source.at(-1),v=events.at(-1);
    const edit=events.findLastIndex(e=>e&&e[3]),word=$('word').value.trim().toLowerCase();
    if(edit>=0&&word)events[edit]=[...events[edit].slice(0,3),word];
    $('word').disabled=edit<0;$('word').placeholder=edit>=0?current.streams[k][edit][3]:'Нет имени';
    $('override').textContent=edit<0?'Имён пока нет.':'Сообщение '+(edit+1)+'. '+(word?'Идёт ручная проверка. Эталон сохранён.':'Пустое поле сохраняет полученную строку.');
    const expected=[8,8,8],names=task.names.map(n=>n.toLowerCase());
    for(const [s,a,t,w] of source)if(s<2&&(a<2||a===4))expected[t]=a===4?8:names.indexOf(w);
    const name=i=>i===8?'Никто':task.names[i]??'Отказ';
    $('step').textContent='Точка '+(j+1)+' / 9 · шаг '+end;
    $('stage').textContent=stages[j];$('back').disabled=j===0;$('next').disabled=j===8;
    const [s,a,t,w]=lastCmd;
    $('incoming').textContent=j===5?'Прошло 24 сообщения':!v?'Сообщение потеряно':task.actions[a]+(events.at(-1)[3]?' «'+events.at(-1)[3]+'»':'');
    $('trace').textContent='В исходной истории на шаге '+end+' · '+task.sources[s]+' · '+task.shifts[t]+' · '+task.actions[a]+(w?' «'+w+'»':'');
    const focus=j===5?current.target:t;
    $('focus').textContent='FlyBrain · '+task.shifts[focus].toLowerCase();
    const rows=live.map(m=>{
      const net=env[m].room($('damage').value);
      net.reset(current.noiseSeed);
      for(const event of events)net.step(event,cache.get(m));
      if(m==='full')draw(net.activity(focus));
      return [0,1,2].map(q=>net.read(q));
    });
    table('live',[['По исходной истории',...expected.map(name)],...rows.map((r,i)=>[title[live[i]],...r.map(name)])]);
    rows.forEach((r,i)=>r.forEach((x,q)=>$('live').tBodies[0].rows[i+1].cells[q+1].className=x<0?'tie':x!==expected[q]?'error':''));
    table('log',source.map(([s,a,t,w],i)=>[i+1,task.sources[s],task.shifts[t],task.actions[a],w||'·',events[i]?(events[i][3]||'без имени'):'пропуск']));
    $('steps').scrollTop=$('steps').scrollHeight;
  }
  function refresh(){
    $('word').value='';
    const d=+$('dict').value,i=+$('seed').value,p=+$('sample').value,key=d+'-'+i;
    if(last!==key){
      task=taskFor(d);
      const lab=makeLab(task,services);
      env=Object.fromEntries(live.map(m=>[m,lab.prepare(models[i],m)]));
      for(const m of live)cache.set(m,new Map());
      last=key;
    }
    const stream=100000000+10000000*d+1000000*i;
    current=task.scenarios(stream,$('damage').value)[p];raw=task.scenarios(stream,'clean')[p];
    $('names').textContent=task.names.join(' · ');
    [...$('examples').children].forEach((b,z)=>b.setAttribute('aria-pressed',String(selectors.every((id,h)=>$(id).value===String(examples[z][h+1])))));
    compute();
  }
  function preset(x){selectors.forEach((id,j)=>$(id).value=examples[x][j+1]);refresh();}
  examples.forEach(([text],i)=>{const b=el('button',text);b.onclick=()=>preset(i);$('examples').append(b);});
  for(const id of selectors.slice(0,-1))$(id).onchange=refresh;
  $('time').oninput=refresh;
  $('back').onclick=()=>{$('time').stepDown();refresh();};
  $('next').onclick=()=>{$('time').stepUp();refresh();};
  $('word').oninput=compute;$('reset').onclick=refresh;
  $('events').ontoggle=()=>$('steps').scrollTop=$('steps').scrollHeight;
  function chart(){
    const tick=+$('tick').value,svg=$('plot');
    const x=t=>42+(t-28)*28,y=v=>150-(v-1.4)*250;
    function put(tag,attr,text){
      const o=document.createElementNS('http://www.w3.org/2000/svg',tag);
      for(const [k,v] of Object.entries(attr))o.setAttribute(k,v);
      if(text)o.textContent=text;
      svg.append(o);
    }
    svg.replaceChildren();
    for(const n of [1.4,1.6,1.8,1.9]){
      put('line',{x1:42,y1:y(n),x2:378,y2:y(n),stroke:'#ccd9d1'});
      put('text',{x:6,y:y(n)+4,'font-size':13,fill:'#50686b'},decimal(n));
    }
    for(const t of [28,30,32,34,36,38,40])put('text',{x:x(t)-8,y:171,'font-size':13,fill:'#50686b'},String(t));
    put('line',{x1:x(tick),x2:x(tick),y1:10,y2:150,stroke:'#263c40','stroke-dasharray':'4 3'});
    const values=trace.full.filter(r=>r.tick>=28);
    for(const [j,color] of ['#006554','#a74620'].entries()){
      put('polyline',{points:values.map(r=>x(r.tick)+','+y(r.scores[j])).join(' '),fill:'none',stroke:color,'stroke-width':2.5});
      for(const r of values)put('circle',{cx:x(r.tick),cy:y(r.scores[j]),r:tick===r.tick?4.5:2.5,fill:color});
    }
    $('tickLabel').textContent=tick;
    table('scores',['full','passive'].map(m=>{
      const r=trace[m].find(v=>v.tick===tick);
      return [title[m],...r.scores.map(n=>decimal(n,5)),lists[1][r.answer]];
    }));
  }
  $('tick').oninput=chart;chart();
  $('goTrace').onclick=()=>{preset(3);$('stories').scrollIntoView();};
  preset(0);
}
