'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {modes,locations}=require('./network');
const {models}=require('./results.json').runs[0];
async function check(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
  try{
    const page=await browser.newPage({offline:true,viewport:{width:1250,height:940}});
    const errors=[];
    page.on('pageerror',err=>{errors.push(err.message);console.error(err.message);});
    page.on('request',req=>errors.push(req.url()));
    await page.setContent(fs.readFileSync('brain.html','utf8'));
    const ready=async()=>{
      assert.deepEqual(errors,[]);
      await page.waitForSelector('#step:enabled',{timeout:10000});
    };
    const reply=async(mode,level,d,i)=>{
      const answer=models[mode].cases[level][d].answers[i];
      assert.equal(await page.textContent('#reply'),locations[answer]??'Нет ответа');
    };
    await ready();
    assert.equal(await page.locator('#track button').count(),25);
    for(const [id,n] of [['study',8],['sweep',6],['pairs',5]])
      assert.equal(await page.locator('#'+id+' tbody tr').count(),n);
    assert.match(await page.textContent('#third'),/640 из 768/);
    if(process.env.SHOT)await page.screenshot({path:process.env.SHOT,fullPage:true});
    for(const mode of modes){
      await page.selectOption('#mode',mode);await ready();
      await reply(mode,'weak',12,3);
    }
    await page.selectOption('#mode','full');await ready();
    await page.selectOption('#person','4');
    await page.selectOption('#level','1');await page.click('#another');
    await reply('full','strong',12,12);
    await page.locator('#track button').nth(24).click();
    await reply('full','strong',24,12);
    await page.click('#step');await reply('full','strong',0,12);
    await page.press('#time','End');await page.click('#play');
    await page.waitForFunction(()=>document.querySelector('#time').value>0);
    await page.click('#play');assert.equal(await page.textContent('#play'),'Проиграть');
    await page.selectOption('#lessons','0');await ready();
    assert.equal(await page.textContent('#reply'),'Нет ответа');
    await page.selectOption('#condition','strong');
    assert.match(await page.textContent('#finding'),/54 из 512/);
    await page.selectOption('#delay','24');
    assert.match(await page.textContent('#second'),/747 из 768/);
    await page.setViewportSize({width:360,height:800});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=360));
    assert.deepEqual(errors,[]);
    console.log('Offline Chromium OK');
  }finally{await browser.close();}
}
check().catch(err=>{console.error(err);process.exitCode=1;});
