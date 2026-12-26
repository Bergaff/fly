'use strict';
// Optional offline UI test. Requires Playwright and a Chromium executable.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
async function check(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
  try{
    const page=await browser.newPage({offline:true,viewport:{width:1250,height:940}});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.on('request',req=>errors.push(req.url()));
    await page.setContent(fs.readFileSync('brain.html','utf8'));
    assert.deepEqual(errors,[]);
    const checkReply=async reply=>assert.equal(await page.textContent('#reply'),reply);
    const enter=async msg=>{await page.fill('#message',msg);await page.press('#message','Enter');};
    await checkReply('Память пуста');
    await page.click('#prompt button');
    await checkReply('в шкафу');
    await page.click('#ask');
    await checkReply('в шкафу');
    await page.click('#discuss');
    await checkReply('в машине');
    if(process.env.SHOT)await page.screenshot({path:process.env.SHOT,fullPage:true});
    const old=await page.textContent('#authors');
    await page.click('#first');
    assert(await page.isDisabled('#first'));
    assert.notEqual(await page.textContent('#authors'),old);
    await page.click('#ask');
    await checkReply('в машине');
    await enter('Где зелёный чемодан?');
    await checkReply('Нет такой записи');
    await enter('Красный мяч лежит на столе.');
    await enter('Красный мяч теперь на кухне.');
    await enter('Где лежит красный мяч?');
    await checkReply('на кухне');
    assert.equal(await page.textContent('#study td:nth-child(2)'),'86,65%');
    await page.selectOption('#regime','stable');
    assert.equal(await page.textContent('#study td:nth-child(2)'),'90,53%');
    await page.setViewportSize({width:360,height:800});
    await page.click('#clear');
    await checkReply('Память пуста');
    await page.click('#ask');
    await checkReply('Нет такой записи');
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=360));
    assert.deepEqual(errors,[]);
    console.log('Offline Chromium OK');
  }finally{await browser.close();}
}
check().catch(err=>{console.error(err);process.exitCode=1;});
