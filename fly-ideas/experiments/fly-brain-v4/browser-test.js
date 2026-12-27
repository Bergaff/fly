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
    const checkReply=async expected=>assert.equal(await page.textContent('#answer'),expected);
    const enter=async msg=>{await page.fill('#message',msg);await page.press('#message','Enter');};
    const example=i=>page.click('#quick button:nth-child('+i+')');
    await checkReply('Записано');
    for(let i=1;i<=5;i++){
      await example(i);
      await checkReply(i<=3?'в шкафу':'Не знаю');
      if(i===2&&process.env.SHOT)await page.screenshot({path:process.env.SHOT,fullPage:true});
    }
    await page.click('#forget');await example(3);await checkReply('Уточните владельца');
    await enter('Анны');await checkReply('в шкафу');
    await page.click('#green');await example(1);await checkReply('Уточните цвет');
    await enter('зелёный');await checkReply('на кухне');
    await example(1);await page.click('#choices button:first-child');await checkReply('на кухне');
    await page.click('#maria');await example(5);await checkReply('в машине');
    await enter('Синий зонт Анны теперь на столе.');await checkReply('Место обновлено');
    await example(2);await checkReply('на столе');
    await enter('Где синий зонд Анны?');await checkReply('Подтвердите вещь');
    await page.click('#choices button:last-child');await checkReply('Не знаю');
    await enter('Где синий зонд Анны?');await page.click('#choices button:first-child');await checkReply('на столе');
    await page.selectOption('#group','typo');
    assert.match(await page.textContent('#finding'),/1024 верных/);
    await page.setViewportSize({width:360,height:800});
    await page.click('#reset');await checkReply('Записано');
    await enter('Жёлтый чемодан Анны лежит на диване.');
    await enter('Где чемодан Анны?');await checkReply('на диване');
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=360));
    assert.deepEqual(errors,[]);
    console.log('Offline Chromium OK');
  }finally{await browser.close();}
}
check().catch(err=>{console.error(err);process.exitCode=1;});
