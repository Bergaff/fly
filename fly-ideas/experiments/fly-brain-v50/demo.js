'use strict';
// Interactive adaptation with the published wiring. Independent teaching stream and PRNG.
function drawingNetwork(parts){
  const widths=[16,8,32,64], cap=32, cells=3715, channels=274,dim=256,classes=4;
  function generator(seed){
    return function(){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return seed/4294967296;
    };
  }
  let offset=0;
  const rows=parts.flatMap(p=>{
    const group=p.inputs.map(a=>a.map(v=>v+offset));
    offset+=p.alpn.length;
    return group;
  });
  const prng=generator(518101),projection=Int8Array.from({length:dim*channels},()=>prng()<.5?-1:1);
  function rank(pixels){
    const x=new Int32Array(channels);
    for(let i=0;i<dim;i++)if(pixels[i])for(let j=0;j<channels;j++)x[j]+=projection[i*channels+j];
    const activation=rows.map(a=>a.reduce((s,j)=>s+x[j],0)/Math.sqrt(a.length));
    return Array.from({length:cells},(_,i)=>i).sort((a,b)=>activation[b]-activation[a]).slice(0,64);
  }
  function model(){
    const random=generator(518102),weights=Array.from({length:classes},()=>new Float32Array(cells));
    const seen=new Set(),buffer=[],losses=widths.map(()=>0);
    const choose=a=>a[Math.floor(random()*a.length)];
    let count=0,last=null;
    const k=()=>widths[losses.indexOf(Math.min(...losses))];
    function scores(ids){
      const size=Math.sqrt(ids.length);
      return weights.map(w=>ids.reduce((s,i)=>s+w[i],0)/size);
    }
    function error(ids,label){
      return scores(ids).reduce((s,v,j)=>s+(v-Number(j===label))**2,0);
    }
    function update(row){
      const p=scores(row.ids);
      for(let j=0;j<classes;j++){
        const step=.5*(Number(row.label===j)-p[j])/Math.sqrt(row.ids.length);
        for(const i of row.ids)weights[j][i]+=step;
      }
    }
    function victim(){
      const counts=weights.map((_,j)=>buffer.filter(a=>a.label===j).length);
      const group=choose(counts.flatMap((v,i)=>v===Math.max(...counts)?[i]:[]));
      const slice=buffer.filter(r=>r.label===group);
      let pairs=[],best=-1;
      for(let j=0;j<slice.length;j++)for(let i=0;i<j;i++){
        const a=slice[i],b=slice[j],n=a.ids.filter(id=>b.ids.includes(id)).length;
        const sim=n*n/(a.ids.length*b.ids.length);
        if(sim>best){best=sim;pairs=[];}
        if(sim===best)pairs.push([a,b]);
      }
      return choose(choose(pairs));
    }
    function predict(pixels){
      if(!pixels.some(Boolean))return {guess:null,ids:[]};
      const ids=rank(pixels).slice(0,k()),p=scores(ids);
      const sorted=Array.from(seen).sort((a,b)=>p[b]-p[a]||a-b);
      return {ids,guess:sorted.length?sorted[0]:null};
    }
    function teach(pixels,label){
      if(pixels.length!==dim||!pixels.some(Boolean)||!Number.isInteger(label)||label<0||label>=classes)throw Error('Нужны рисунок и правильный класс.');
      const order=rank(pixels),ids=order.slice(0,k());
      const added={seq:++count,label,ids,pixels:Array.from(pixels)};
      widths.forEach((v,i)=>losses[i]=.95*losses[i]+.05*error(order.slice(0,v),label));
      seen.add(label);
      update(added);
      const pool=buffer.slice(),candidates=[];
      while(pool.length&&candidates.length<8)candidates.push(...pool.splice(Math.floor(random()*pool.length),1));
      const replay=candidates.sort((a,b)=>error(b.ids,b.label)-error(a.ids,a.label))[0]||added;
      update(replay);
      buffer.push(added);
      const dropped=buffer.length>cap?victim():null;
      if(dropped)buffer.splice(buffer.indexOf(dropped),1);
      last={added,replay,dropped,next:k()};
      return last;
    }
    return {teach,predict,buffer,k,get last(){return last;},get count(){return count;},get seen(){return seen.size;}};
  }
  function pattern(label,n=0){
    const a=Array(dim).fill(0);
    const shapes=[[[3,3],[12,3],[12,12],[3,12],[3,3]],[[7,2],[13,13],[2,13],[7,2]],
                  [[3,3],[12,12],null,[12,3],[3,12]],[[2,8],[13,8],null,[8,2],[8,13]]];
    for(let i=1;i<shapes[label].length;i++){
      const p=shapes[label][i-1],q=shapes[label][i];
      if(p&&q)for(let s=0;s<=32;s++){
        const x=Math.round(p[0]+s*(q[0]-p[0])/32)+n%3-Number(n>0);
        const y=Math.round(p[1]+s*(q[1]-p[1])/32)+(n?Math.floor(n/3)%3-1:0);
        a[y*16+x]=1;
        if(n>8)a[y*16+x+1]=1;
      }
    }
    return a;
  }
  return {model,pattern};
}
if(typeof module!=='undefined')module.exports=drawingNetwork;
