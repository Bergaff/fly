'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
  try {
    const page=await browser.newPage({viewport:{width:1180,height:875},offline:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('request',r=>{if(!r.url().startsWith('file:')) errors.push(r.url());});
    await page.setContent(fs.readFileSync(path.resolve(__dirname,'demo.html'),'utf8'));
    const answer=()=>page.innerText('#answer');
    await page.click('#put');
    await page.click('#noise');
    await page.fill('#val','not the answer');
    await page.click('#get');
    assert.equal(await answer(),'Барсик');
    await page.fill('#val','Марсик');
    await page.click('#replace');
    await page.fill('#val','');
    await page.click('#get');
    assert.equal(await answer(),'Марсик');
    if(process.env.SHOT) await page.screenshot({path:process.env.SHOT});
    await page.fill('#key','item-717');
    await page.click('#get');
    assert.equal(await answer(),'значение-717');
    await page.fill('#key','другой ключ');
    await page.click('#get');
    assert.equal(await answer(),'Нет уверенного ответа');
    page.once('dialog',dialog=>dialog.accept());
    await page.click('#clear');
    await page.fill('#key','мой кот');
    await page.click('#get');
    assert.equal(await answer(),'Нет уверенного ответа');
    await page.click('#ltab');
    await page.click('#generate');
    await page.waitForSelector('#generate:enabled');
    const text=await page.textContent('#textout');
    assert.equal(text.length,96+(await page.inputValue('#prompt')).length);
    console.log(JSON.stringify(text));
    await page.fill('#prompt','Кот');
    await page.click('#generate');
    assert.match(await page.textContent('#err'),/не знает/);
    await page.setViewportSize({width:375,height:720});
    for(const id of ['#mtab','#ltab']) {
      await page.click(id);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=375));
    }
    assert.deepEqual(errors,[]);
    console.log('Offline demo OK');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
