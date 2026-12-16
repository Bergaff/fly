import test from 'node:test';
import assert from 'node:assert/strict';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { fileURLToPath } from 'node:url';

test('SQLite Durable Object atomically caps concurrent requests, persists state and deduplicates retries', async () => {
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,scriptPath:fileURLToPath(new URL('../.wrangler-build/index.js',import.meta.url)),compatibilityDate:'2026-09-18',durableObjects:{FLY_STORE:{className:'FlyStore',useSQLite:true}}}));
 try {
  const ns=await mf.getDurableObjectNamespace('FLY_STORE'),stub=ns.get(ns.idFromName('global'));
  const call=async(path,body)=>{const r=await stub.fetch(`https://internal${path}`,{method:'POST',body:JSON.stringify(body)});assert.equal(r.status,200);return r.json();};
  const base={day:'2026-09-18',scope:'123:456',limit:3};
  const results=await Promise.all(Array.from({length:10},(_,n)=>call('/claim',{...base,id:String(n+1)})));
  assert.equal(results.filter(x=>x.ok).length,3);assert.equal(results.filter(x=>!x.ok).length,7);
  const successIndex=results.findIndex(x=>x.ok);assert.equal((await call('/claim',{...base,id:String(successIndex+1)})).duplicate,true);
  const status=await call('/status',base);assert.equal(status.count,3);assert.equal(status.looks,3);
  assert.equal((await call('/claim',{...base,id:'90',day:'2026-09-19'})).count,1);
  await call('/trace',{scope:base.scope,category:'food',channel:'food_front',dominant:3,variant:1});assert.equal((await call('/status',base)).trace.dominant,3);
 } finally { await mf.dispose(); }
});
