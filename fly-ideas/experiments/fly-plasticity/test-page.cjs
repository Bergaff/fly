'use strict';
const fs=require('node:fs');
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {rows,table}=require('./stats');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
  try {
    const page=await browser.newPage({offline:true,viewport:{width:1180,height:940}});
    const errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('request',r=>errors.push(r.url()));
    await page.setContent(fs.readFileSync('learn.html','utf8'));
    if(errors.length)throw Error(errors.join(','));
    const answer=k=>page.locator('[data-method='+k+'] td').nth(1).textContent();
    assert.equal(await answer('both'),'Отказ');
    await page.click('#write');
    await page.click('#confirm');
    await page.click('#confirm');
    assert.equal(await answer('both'),'Барсик');
    await page.fill('#value','Марсик');
    await page.click('#edit');
    assert.equal(await answer('reward'),'Барсик');
    assert.equal(await answer('write'),'Отказ');
    assert.equal(await answer('both'),'Марсик');
    assert.equal(await answer('correction'),'Марсик');
    await page.fill('#value','');
    await page.click('#read');
    assert.equal(await answer('both'),'Марсик');
    await page.click('#noise');
    console.log(await page.innerText('#live'));
    assert.equal(await answer('dictionary'),'Марсик');
    assert.equal(await answer('correction'),'Марсик');
    if(process.env.SHOT)await page.screenshot({path:process.env.SHOT,fullPage:true});
    for(const s of ['holdout','followup','results']) {
      await page.click('[data-set='+s+']');
      const data=require('./'+s+'.json');
      for(const size of [32,128]){
        await page.selectOption('#size',String(size));
        for(const lang of ['ru','en','all']) {
          await page.selectOption('#lang',lang);
          for(const stage of ['main','again','typo']){
            await page.selectOption('#stage',stage);
            const ref=table(rows(data,size,lang),stage);
            const got=await page.locator('#summary tr').evaluateAll(a=>a.map(r=>r.cells[4].textContent));
            assert.deepEqual(got,Object.values(ref).map(r=>r.balanced.toFixed(2).replace('.',',')+'%'));
          }
        }
      }
    }
    await page.fill('#key','<img src=x>');
    await page.fill('#value','<script>');
    await page.click('#write');
    assert.equal(await answer('dictionary'),'<script>');
    page.once('dialog',d=>d.accept());
    await page.click('#reset');
    assert.equal(await answer('both'),'Отказ');
    await page.setViewportSize({width:375,height:720});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=375));
    assert.deepEqual(errors,[]);
    console.log('Offline demo and 54 report views OK');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
