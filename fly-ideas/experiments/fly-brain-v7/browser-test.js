'use strict';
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
    const checkReply=async(...names)=>assert.deepEqual(await page.locator('#board .value').allTextContents(),names);
    await checkReply('Валерия','Софья','Светлана');
    if(process.env.SHOT)await page.screenshot({path:process.env.SHOT,fullPage:true});
    await page.click('#change');await checkReply('Валерия','Софья','Надежда');
    await page.press('#time','ArrowLeft');await checkReply('Валерия','Софья','Светлана');
    await page.click('#failure');await checkReply('Лариса','Светлана','Татьяна');
    assert.equal(await page.textContent('#live tbody tr:nth-child(2) td:nth-child(2)'),'Надежда');
    assert.equal(await page.textContent('#leak tbody tr:nth-child(1) td:nth-child(3)'),'571');
    assert.equal(await page.textContent('#leak tbody tr:nth-child(2) td:nth-child(3)'),'576');
    await page.click('#swap');await checkReply('Надежда','Светлана','Марина');
    await page.click('#clear');await checkReply('Нет ответа','Нет ответа','Нет ответа');
    for(let i=0;i<3;i++){
      await page.selectOption('#shift',String(i));await page.selectOption('#name',String(i));
      await page.click('#append');
    }
    await checkReply('Лариса','Надежда','Галина');
    await page.selectOption('#source','2');await page.selectOption('#name','3');
    await page.click('#append');await checkReply('Лариса','Надежда','Галина');
    await page.selectOption('#source','0');await page.click('#append');await checkReply('Лариса','Надежда','Татьяна');
    await page.click('#undo');await checkReply('Лариса','Надежда','Галина');
    assert.match(await page.textContent('#summary'),/573/);
    await page.selectOption('#setting','novel-60');assert.match(await page.textContent('#summary'),/558/);
    assert.equal(await page.textContent('#budget tbody tr:nth-child(2) td:nth-child(3)'),'551');
    await page.setViewportSize({width:360,height:800});
    await page.click('#hold');await checkReply('Валерия','Софья','Светлана');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=360));
    assert.deepEqual(errors,[]);
    console.log('Offline Chromium OK');
  }finally{await browser.close();}
}
check().catch(err=>{console.error(err);process.exitCode=1;});
