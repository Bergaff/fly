'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {runs}=require('./results.json'),lists=require('./lists.json');
const {main}=require('./analysis.json');
async function check(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
  try{
    const page=await browser.newPage({offline:true,viewport:{width:1250,height:940}});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.on('request',req=>errors.push(req.url()));
    await page.setContent(fs.readFileSync('brain.html','utf8'));
    assert.deepEqual(errors,[]);
    const rows=['grams','edit','perm','alpn','full','passive','gru'];
    async function verify(){
      const [d,i,k,c,b,j]=await page.evaluate(()=>['dict','seed','sample','damage','who','time'].map(id=>document.getElementById(id).value));
      const data=await page.locator('#live tbody tr').evaluateAll(rs=>rs.map(r=>Array.from(r.cells,x=>x.textContent).slice(1)));
      for(const [z,m] of rows.entries()){
        const code=runs[+d*6+(+i)].main[c][m][k].slice(27*b+3*j,27*b+3*j+3);
        const expected=[...code].map(v=>v==='-'?'Отказ':v==='8'?'Никто':lists[d][+v]);
        assert.deepEqual(data[z+1],expected,[d,i,k,c,b,j,m].join(' '));
      }
    }
    await verify();
    if(process.env.SHOT)await page.screenshot({path:process.env.SHOT,fullPage:true});
    await page.locator('#manual summary').click();await page.fill('#word','Борис');
    assert.equal(await page.textContent('#live tbody tr:nth-child(2) td:nth-child(3)'),'Борис');
    await page.click('#reset');await verify();
    await page.locator('#manual summary').click();
    for(let i=0;i<4;i++){
      await page.locator('#examples button').nth(i).click();await verify();
      await page.selectOption('#who','0');await verify();
      await page.click('#next');await verify();await page.click('#back');await verify();
    }
    for(const i of [2,3,4,5]){
      await page.selectOption('#seed',String(i));
      await page.selectOption('#sample',String(i+10));
      await page.selectOption('#damage',Object.keys(main)[i]);await verify();
    }
    assert.equal(await page.locator('#bars .barRow').count(),15);
    await page.selectOption('#condition','typo50');
    assert.equal(await page.inputValue('#filter'),'typo50');
    assert.equal(await page.textContent('#bars .barRow:first-child b'),'349 / 432');
    await page.selectOption('#pair','2');assert.match(await page.textContent('#difference'),/-177/);
    await page.selectOption('#filter','clean');assert.equal(await page.inputValue('#condition'),'clean');
    assert.equal(await page.textContent('#joint tbody tr:first-child td:nth-child(3)'),'345');
    await page.selectOption('#amp','clean');assert.equal(await page.textContent('#joint tbody tr:first-child td:nth-child(3)'),'346');
    await page.selectOption('#load','48');assert.equal(await page.textContent('#costs tbody tr:first-child td:nth-child(4)'),'156');
    assert.equal(await page.textContent('#scores tbody tr:first-child td:last-child'),'Даниил');
    await page.focus('#tick');await page.keyboard.press('ArrowLeft');
    assert.equal(await page.textContent('#scores tbody tr:first-child td:last-child'),'Данил');
    await page.click('#goTrace');await verify();
    await page.setViewportSize({width:360,height:800});
    await page.locator('#examples button').first().click();await verify();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=360));
    assert.deepEqual(errors,[]);
    console.log('Offline Chromium: live answers match saved codes, overrides, controls and 360px layout OK');
  }finally{await browser.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1;});
