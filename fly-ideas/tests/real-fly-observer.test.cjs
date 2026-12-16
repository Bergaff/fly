const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const {JSDOM}=require('jsdom');
const logic=require('../real-fly-observer/observer.js');
const media={name:'sample.mp4',size:100,lastModified:1000,kind:'video'};
const entry={actor:'A',action:'wing_extension',visibility:'partial',role:'unknown',start:1,end:2,note:'проверка'};
test('validates events and rejects malformed sessions without inventing evidence',()=>{
 assert.deepEqual(logic.validateEvent(entry),entry);assert.throws(()=>logic.validateEvent({...entry,end:0}));assert.throws(()=>logic.validateEvent({...entry,start:NaN}));assert.throws(()=>logic.validateEvent({...entry,actor:'C'}));
 const p=logic.validateProject({schema:logic.SCHEMA,media,source:'source',events:[entry]});assert.equal(p.fps,null);assert.throws(()=>logic.validateProject({...p,fps:0}));assert.throws(()=>logic.validateProject({...p,media:{...media,kind:'image'}}));assert.equal(logic.sameMedia(media,{...media}),true);assert.equal(logic.sameMedia(media,{...media,size:101}),false);
});
test('CSV includes metadata, escapes quotes and blocks spreadsheet formulas',()=>{
 const csv=logic.toCsv({schema:logic.SCHEMA,media,source:'=cmd()',fps:30,events:[{...entry,note:'"quoted",x'}]});assert.match(csv,/'=cmd\(\)/);assert.match(csv,/""quoted""/);assert.match(csv,/fps/);
});
test('UI adds observations only with selected media and prevents mixing a different recording',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../real-fly-observer/index.html'),'utf8'),script=fs.readFileSync(path.join(__dirname,'../real-fly-observer/observer.js'),'utf8');const dom=new JSDOM(html,{runScripts:'outside-only',url:'https://local.test/'}),w=dom.window,d=w.document;
 w.URL.createObjectURL=()=> 'blob:test';w.URL.revokeObjectURL=()=>{};w.HTMLMediaElement.prototype.pause=function(){};w.confirm=()=>true;w.eval(script);
 d.getElementById('event-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));assert.match(d.getElementById('error').textContent,/Сначала/);
 function choose(f){const input=d.getElementById('media-file');Object.defineProperty(input,'files',{value:[f],configurable:true});input.dispatchEvent(new w.Event('change',{bubbles:true}));}
 choose({name:'a.mp4',size:100,lastModified:1,type:'video/mp4'});d.getElementById('start').value='1';d.getElementById('end').value='2';d.getElementById('event-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));assert.equal(d.getElementById('count').textContent,'1');
 choose({name:'b.mp4',size:101,lastModified:1,type:'video/mp4'});assert.match(d.getElementById('error').textContent,/не совпадает/);assert.equal(d.getElementById('count').textContent,'1');
 d.querySelector('#events button').click();assert.equal(d.getElementById('count').textContent,'0');dom.window.close();
});
