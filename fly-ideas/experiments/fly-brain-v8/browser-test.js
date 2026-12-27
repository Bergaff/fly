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
    const stage=i=>page.locator('#path button').nth(i-1).click();
    await checkReply('Никто','Никто','Галина');
    if(process.env.SHOT)await page.screenshot({path:process.env.SHOT,fullPage:true});
    await page.click('#guest');await checkReply('Галина','Никто','Галина');
    await page.click('#remove');await page.press('#time','ArrowLeft');await checkReply('Галина','Никто','Галина');
    await stage(6);await checkReply('Никто','Никто','Галина');
    await stage(7);await checkReply('Надежда','Никто','Галина');
    await stage(9);await checkReply('Надежда','Никто','Никто');
    await stage(1);await checkReply('Валерия','Никто','Валерия');
    await page.click('#clear');await checkReply('Никто','Никто','Никто');
    await page.click('#append');await checkReply('Надежда','Никто','Никто');
    await page.selectOption('#shift','2');await page.click('#append');
    await checkReply('Надежда','Никто','Надежда');
    await page.selectOption('#source','2');await page.selectOption('#action','4');
    assert.ok(await page.locator('#name').isDisabled());
    await page.click('#append');await checkReply('Надежда','Никто','Надежда');
    await page.selectOption('#source','1');await page.click('#append');await checkReply('Надежда','Никто','Никто');
    await page.click('#undo');await checkReply('Надежда','Никто','Надежда');
    await page.selectOption('#delay','0');assert.match(await page.textContent('#mainResult'),/4 из 576/);
    await page.selectOption('#setting','60');
    assert.equal(await page.textContent('#extra tbody tr:nth-child(3) td:nth-child(2)'),'57');
    await page.setViewportSize({width:360,height:800});
    await page.click('#remove');await checkReply('Никто','Никто','Галина');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=360));
    assert.deepEqual(errors,[]);
    console.log('Offline Chromium OK');
  }finally{await browser.close();}
}
check().catch(err=>{console.error(err);process.exitCode=1;});
