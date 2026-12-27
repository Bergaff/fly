'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
async function check(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
  try{
    const page=await browser.newPage({offline:true,viewport:{width:1250,height:940}});
    const errors=[];
    page.on('pageerror',err=>{errors.push(err.message);console.error(err.message);});
    page.on('request',req=>errors.push(req.url()));
    await page.setContent(fs.readFileSync('brain.html','utf8'));
    assert.deepEqual(errors,[]);
    const checkAll=async expected=>assert.deepEqual(await page.locator('#live td:nth-child(2)').allTextContents(),Array(6).fill(expected));
    const enter=async msg=>{await page.fill('#message',msg);await page.press('#message','Enter');};
    await checkAll('в шкафу');
    await enter('Синий зонт Анны теперь в машине.');
    await enter('Куда положили синий зонт Анны?');
    await checkAll('в машине');
    await enter('Где красный зонт Анны?');
    await checkAll('Не знаю');
    await page.click('#ask');await checkAll('в машине');
    await page.click('#reset');
    await page.click('[data-count="4"]');
    await page.waitForSelector('#reset:enabled',{timeout:90000});
    assert.equal(await page.inputValue('#message'),'Синий зонт Анны лежит в шкафу.');
    assert.equal(await page.locator('#progress').evaluate(el=>el.value),4096);
    assert.equal(await page.textContent('#live tr:last-child td:nth-child(2)'),'в шкафу');
    if(process.env.SHOT)await page.screenshot({path:process.env.SHOT,fullPage:true});
    await page.click('#fill');await page.click('#pause');
    await page.waitForSelector('#reset:enabled',{timeout:60000});
    const filled=await page.locator('#progress').evaluate(el=>el.value);
    assert(filled>4096&&filled%1024===0&&filled<32768);
    if(process.env.FULL){
      await page.click('#fill');
      await page.waitForSelector('#reset:enabled',{timeout:240000});
      assert.equal(await page.locator('#progress').evaluate(el=>el.value),32768);
      assert.equal(await page.textContent('#live tr:last-child td:nth-child(2)'),'в шкафу');
      console.log('32768 background records:',await page.locator('#live td:nth-child(2)').allTextContents());
    }
    assert.equal(await page.textContent('#study tr.main td:nth-child(2)'),'55,11%');
    await page.selectOption('#series','1');
    assert.equal(await page.textContent('#study tr.main td:nth-child(2)'),'77,53%');
    await page.selectOption('#method','compact');
    assert.equal(await page.textContent('#study tr.main td:nth-child(2)'),'100,00%');
    await page.click('#checks button:nth-child(1)');
    await page.setViewportSize({width:360,height:800});
    await page.click('#reset');await checkAll('в шкафу');
    await enter('Жёлтый чемодан Анны лежит на диване.');
    await enter('Где спрятан жёлтый чемодан Анны?');
    await checkAll('на диване');
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=360));
    assert.deepEqual(errors,[]);
    console.log('Offline Chromium OK');
  }finally{await browser.close();}
}
check().catch(err=>{console.error(err);process.exitCode=1;});
