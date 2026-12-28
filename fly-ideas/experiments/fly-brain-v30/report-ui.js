'use strict';
function startReport(data,perf,$,el,f,delta){
  const names={text:'Фрагменты текста',hybrid:'Гибрид · 64 клетки',index:'Разреженный индекс',vector:'Векторы · 8 бит',
    real:'MaleCNS · 64',swap:'Перестановка · 64',free:'Случайные связи · 64',linear:'Линейная сеть',mlp:'Перцептрон'};
  const methods=Object.keys(names);
  function table(id,rows){
    const body=$(id).tBodies[0];body.replaceChildren();
    for(const [name,...values] of rows){
      const tr=body.insertRow();if(name==='text')tr.className='chosen';
      tr.insertCell().textContent=names[name]||name;
      for(const v of values)tr.insertCell().textContent=v;
    }
  }
  $('lead').textContent='Фрагменты текста дали '+f(data.overall.text.main.score,2)+'%, векторы '+f(data.overall.vector.main.score,2)+
    '%, гибрид '+f(data.overall.hybrid.main.score,2)+'%. Все три архива вернули обновлённый ответ на каждый точный ключ после 320 записей.';
  $('verdict').textContent='На перефразировках заголовков метод приложения дал '+f(data.news.text.main.alt,2)+
    '%, на новых формулировках вопросов о документах только '+f(data.notes.text.main.alt,2)+
    '%. Сходство фрагментов не гарантирует совпадения смысла. При слабом совпадении уточните вопрос.';
  function show(){
    const a=data[$('domain').value],p=$('phase').value;
    const order=methods.slice().sort((x,y)=>a[y][p].score-a[x][p].score);
    table('stats',order.map(m=>[m,'',...['score','exact','typo','alt','unknown'].map(k=>f(a[m][p][k],2))]));
    order.forEach((m,j)=>{
      const rail=el('div','','rail'),bar=el('i','');
      bar.style.width=a[m][p].score+'%';rail.append(bar);$('stats').tBodies[0].rows[j].cells[1].append(rail);
    });
    table('detail',order.map(m=>[m,f(a[m].immediate),...['updated','stale','stable','wrong','refuse'].map(k=>f(a[m][p][k],2))]));
    $('packed').textContent='Отдельная проверка после первых результатов. На 960 записях 8-битный индекс вытеснил 343 старейшие записи. В тех же условиях 4-битная упаковка сохранила все ключи. Для текущего выбора балл с упаковкой '+f(data.packed[$('domain').value][p].score,2)+'%, без неё '+f(a.vector[p].score,2)+'%.';
  }
  function cost(){
    const d=$('costDomain').value;
    table('cost',methods.map(m=>{
      const r=perf[d][m],a=data[d][m];
      return [m,...['writeUs','updateUs','queryUs'].map(k=>f(r[k],1)),f(a.main.bytes/1024),f(a.stress.bytes/1024),a.stress.stored?a.stress.evicted:'нет очереди'];
    }));
  }
  table('contrast',data.main.slice(0,6).map(r=>[names[r.a]+' / '+names[r.b],delta(r.mean),delta(r.lo)+' … '+delta(r.hi),delta(r.news),delta(r.notes),r.wins]));
  $('phase').onchange=$('domain').onchange=show;$('costDomain').onchange=cost;
  show();cost();
}
