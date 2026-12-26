'use strict';
const fs=require('node:fs');
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const results=require('./results.json');
const {aggregate}=require('./stats');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
  try {
    const page=await browser.newPage({offline:true,viewport:{width:1180,height:1000}});
    const errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('request',r=>errors.push(r.url()));
    await page.setContent(fs.readFileSync('compare.html','utf8'));
    await page.waitForSelector('#submit:enabled',{timeout:30000});
    assert.equal(await page.locator('#answers canvas').count(),4);
    const {createHash}=require('node:crypto');
    const buf=await page.evaluate(()=>Object.fromEntries(Object.entries(banks).map(([m,b])=>{
      const a=new Uint8Array(b.data.buffer);
      let text='';
      for(let i=0;i<a.length;i+=8192) text+=String.fromCharCode(...a.subarray(i,i+8192));
      return [m,btoa(text)];
    })));
    const digest=Object.fromEntries(Object.entries(buf).map(([m,v])=>
      [m,createHash('sha256').update(Buffer.from(v,'base64')).digest('hex')]));
    for(const [m,d] of Object.entries(digest)) assert.equal(d,results.sets[0].runs[0].records[m].digest);
    if(process.env.SHOT)await page.screenshot({path:process.env.SHOT,fullPage:true});
    await page.click('#extra');
    assert.equal(await page.locator('#table .row').count(),6);
    await page.click('#extra');
    assert.equal(await page.locator('#table .row').count(),4);
    await page.click('#variant [data-kind=clean]');
    assert.equal(await page.locator('#answers .ok').count(),4);
    await page.click('#variant [data-kind=missing]');
    assert.equal(await page.inputValue('#key'),'фонарь игоря');
    await page.click('#next');
    assert.equal(await page.inputValue('#key'),'стакан михаила');
    await page.selectOption('#lang','en');
    await page.selectOption('#seed','701');
    await page.click('#metric [data-kind=typo]');
    const t=aggregate(results,'en',701);
    const pct=(t.fly.typo.correct*100/t.fly.typo.n).toFixed(2).replace('.',',')+'%';
    assert((await page.innerText('#table')).includes(pct));
    await page.fill('#key','бордовый фонарь игоря');
    await page.click('#submit');
    assert((await page.innerText('#answers')).includes('бордовый фонарь игоря'));
    await page.setViewportSize({width:375,height:720});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=375));
    assert.deepEqual(errors,[]);
    console.log('Offline browser and packed buffers verified');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
