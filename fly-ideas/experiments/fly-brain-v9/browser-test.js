'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {runs}=require('./results.json'),task=require('./task');
async function check(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
  try{
    const page=await browser.newPage({offline:true,viewport:{width:1250,height:940}});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.on('request',req=>errors.push(req.url()));
    await page.setContent(fs.readFileSync('brain.html','utf8'));
    assert.deepEqual(errors,[]);
    const rows=['full','guard','alpn','perm','grams','edit','bit','gru'];
    const snapshots=[['typo50',4,1],['clean',4,1],['drop15',0,4],['noise001',0,4],['bits2',0,5]];
    const example=i=>page.locator('#examples button').nth(i).click();
    for(const [i,[c,k,j]] of snapshots.entries()){
      await example(i);
      if(!i&&process.env.SHOT)await page.screenshot({path:process.env.SHOT,fullPage:true});
      const data=await page.locator('#live tbody tr').evaluateAll(rs=>rs.map(r=>Array.from(r.cells,x=>x.textContent).slice(1)));
      for(const [z,m] of rows.entries()){
        const code=runs[0].cases[c].models[m]?.codes[k].slice(27+3*j,30+3*j);
        const expected=code?[...code].map(v=>v==='-'?'Отказ':v==='8'?'Никто':task.names[+v]):['—','—','—'];
        assert.deepEqual(data[z+1],expected);
      }
    }
    await page.click('#end');assert.ok(await page.isDisabled('#next'));
    await page.click('#back');assert.ok(await page.isEnabled('#next'));
    await page.locator('#manual summary').click();await page.fill('#word','миа');
    assert.equal(await page.textContent('#probe tbody tr:nth-child(3) td:nth-child(2)'),'Отказ');
    await page.fill('#word','Мила');await page.selectOption('#expected','0');
    assert.equal(await page.textContent('#probe tbody tr:nth-child(3) td:nth-child(2)'),'Мила');
    assert.equal(await page.locator('#bars .barRow').count(),15);
    await page.selectOption('#condition','noise05');assert.equal(await page.locator('#bars .barRow').count(),12);
    assert.equal(await page.textContent('#joint tbody tr:first-child td:nth-child(3)'),'102');
    await page.selectOption('#amp','clean');assert.equal(await page.textContent('#joint tbody tr:first-child td:nth-child(3)'),'100');
    await page.selectOption('#load','48');assert.equal(await page.textContent('#costs tbody tr:first-child td:nth-child(4)'),'48');
    await page.setViewportSize({width:360,height:800});
    await example(0);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=360));
    assert.deepEqual(errors,[]);
    console.log('Offline Chromium OK, five presets match stored answers');
  }finally{await browser.close();}
}
check().catch(err=>{console.error(err);process.exitCode=1;});
