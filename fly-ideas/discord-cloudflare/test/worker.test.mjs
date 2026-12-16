import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import worker,{validSignature,validateAttachment,fetchImage} from '../src/index.ts';
import {parseVision,chooseReaction} from '../src/model.ts';
globalThis.crypto ||= webcrypto;
const enc=new TextEncoder();
const sign=async (key,body,time)=>Buffer.from(await crypto.subtle.sign('Ed25519',key,enc.encode(time+body))).toString('hex');
const keyPair=await crypto.subtle.generateKey('Ed25519',true,['sign','verify']);
const pub=Buffer.from(await crypto.subtle.exportKey('raw',keyPair.publicKey)).toString('hex');
const attachment={url:'https://cdn.discordapp.com/attachments/1/2/pic.png',size:8,content_type:'image/png'};
const png=new Uint8Array([137,80,78,71,13,10,26,10]);
test('signature verification rejects tampering and stale timestamps',async()=>{
 const body='{"type":1}',time=String(Math.floor(Date.now()/1000)),sig=await sign(keyPair.privateKey,body,time);
 assert.equal(await validSignature(enc.encode(body).buffer,sig,time,pub),true);
 assert.equal(await validSignature(enc.encode(body+' ').buffer,sig,time,pub),false);
 assert.equal(await validSignature(enc.encode(body).buffer,sig,'1',pub),false);
});
test('images only from allowed Discord hosts with bounded payload and valid magic',async()=>{
 assert.equal(validateAttachment(attachment),true);
 for(const a of [{...attachment,url:'https://cdn.discordapp.com.evil.test/a'}, {...attachment,size:3*1024*1024},{...attachment,content_type:'video/mp4'}]) assert.equal(validateAttachment(a),false);
 assert.equal((await fetchImage(attachment,async()=>new Response(png))).mime,'image/png');
 await assert.rejects(fetchImage(attachment,async()=>new Response('not image')));
 await assert.rejects(fetchImage(attachment,async()=>new Response(null,{status:302,headers:{location:'https://evil.test'}})));
});
test('AI output is untrusted and graph genuinely affects variant',()=>{
 assert.equal(parseVision('bad'),null);
 assert.deepEqual(parseVision('{"category":"food","description":"@everyone яблоко"}'),{category:'food',description:'＠everyone яблоко'});
 const r=chooseReaction('food',0); assert.equal(r.variant,r.dominant%3); assert.equal(chooseReaction('food',1).variant,(r.variant+1)%3); assert.equal(r.channel,'food_front');
});
test('signed look defers and passes image to AI, tracks quota and patches ephemeral reply',async()=>{
 const stores=[]; let aiCall,patched;
 const stub={async fetch(url,init){ stores.push(url); if(url.endsWith('/claim')) return Response.json({ok:true,count:1,limit:10,priorCount:0}); return Response.json({ok:true}); }};
 const env={DISCORD_PUBLIC_KEY:pub,DAILY_LOOK_LIMIT:'10',FLY_STORE:{idFromName:()=>1,get:()=>stub},AI:{async run(model,params){aiCall={model,params};return {response:'{"category":"food","description":"На фото яблоко."}'};}}};
 const original=globalThis.fetch;
 globalThis.fetch=async (url,init)=>{ if(String(url).startsWith('https://cdn.discordapp.com/')) return new Response(png); if(String(url).startsWith('https://discord.com/api/')) {patched=JSON.parse(init.body); return new Response(null,{status:204});} throw Error('unexpected'); };
 try {
  const interaction={type:2,id:'123',application_id:'456',token:'token',guild_id:'789',member:{user:{id:'234'}},data:{name:'fly-look',options:[{type:11,name:'photo',value:'33'}],resolved:{attachments:{33:attachment}}}};
  const body=JSON.stringify(interaction),time=String(Math.floor(Date.now()/1000)),signature=await sign(keyPair.privateKey,body,time);let pending;
  const response=await worker.fetch(new Request('https://worker.test/',{method:'POST',body,headers:{'x-signature-ed25519':signature,'x-signature-timestamp':time}}),env,{waitUntil(p){pending=p}});
  assert.deepEqual(await response.json(),{type:5,data:{flags:64}}); await pending;
  assert.equal(aiCall.model,'@cf/meta/llama-3.2-11b-vision-instruct'); assert.match(aiCall.params.messages[1].content[1].image_url.url,/^data:image\/png;base64,/); assert.match(patched.content,/яблоко/); assert.deepEqual(patched.allowed_mentions,{parse:[]}); assert.ok(stores.some(x=>x.endsWith('/claim')));
 } finally { globalThis.fetch=original; }
});
test('exhausted quota never calls AI',async()=>{
 let pending,called=0,patched=''; const stub={async fetch(){return Response.json({ok:false,count:10,limit:10});}};
 const env={DISCORD_PUBLIC_KEY:pub,DAILY_LOOK_LIMIT:'10',FLY_STORE:{idFromName:()=>1,get:()=>stub},AI:{async run(){called++;}}};const original=globalThis.fetch;
 globalThis.fetch=async (url,init)=>{if(String(url).startsWith('https://cdn.discordapp.com/')) return new Response(png); patched=JSON.parse(init.body).content;return new Response(null,{status:204});};
 try {const i={type:2,id:'123',application_id:'456',token:'token',user:{id:'234'},data:{name:'fly-look',options:[{name:'photo',type:11,value:'33'}],resolved:{attachments:{33:attachment}}}}; const body=JSON.stringify(i),time=String(Math.floor(Date.now()/1000)),signature=await sign(keyPair.privateKey,body,time);await worker.fetch(new Request('https://worker.test/',{method:'POST',body,headers:{'x-signature-ed25519':signature,'x-signature-timestamp':time}}),env,{waitUntil(p){pending=p}});await pending;assert.equal(called,0);assert.match(patched,/лимит/);} finally{globalThis.fetch=original;}
});
