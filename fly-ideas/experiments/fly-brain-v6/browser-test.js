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
    const checkReply=async name=>assert.equal(await page.textContent('#reply'),name);
    await checkReply('Галина');
    if(process.env.SHOT)await page.screenshot({path:process.env.SHOT,fullPage:true});
    await page.click('#replace');await checkReply('Светлана');
    await page.click('#repeat');await checkReply('Надежда');
    assert.equal(await page.textContent('#live tr:first-child td:last-child'),'Галина');
    await page.click('#cycle');await checkReply('Надежда');
    assert.equal(await page.textContent('#live tr:first-child td:last-child'),'Надежда');
    await page.click('#clear');await checkReply('Нет ответа');
    await page.selectOption('#source','0');await page.click('#append');await checkReply('Светлана');
    await page.selectOption('#name','1');await page.selectOption('#source','2');
    await page.click('#append');await checkReply('Светлана');
    await page.locator('#heat button').nth(5).click();
    await page.click('#append');await checkReply('Надежда');
    await page.click('#undo');await checkReply('Светлана');
    assert.match(await page.textContent('#studyNote'),/745/);
    await page.selectOption('#length','64');assert.match(await page.textContent('#studyNote'),/767/);
    await page.selectOption('#list','known');assert.match(await page.textContent('#studyNote'),/342/);
    await page.selectOption('#kind','cycle');assert.match(await page.textContent('#stressNote'),/334/);
    await page.setViewportSize({width:360,height:800});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=360));
    assert.deepEqual(errors,[]);
    console.log('Offline Chromium OK');
  }finally{await browser.close();}
}
check().catch(err=>{console.error(err);process.exitCode=1;});
