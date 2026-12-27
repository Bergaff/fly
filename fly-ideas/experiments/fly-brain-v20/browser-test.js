'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {data}=require('./inputs'),api=require('./study');
const scores=require('./scores.json');
async function check(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
  try{
    const page=await browser.newPage({offline:true,viewport:{width:1250,height:940}});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.on('request',req=>errors.push(req.url()));
    await page.setContent(fs.readFileSync('brain.html','utf8'));
    assert.deepEqual(errors,[]);
    if(process.env.SHOT)await page.screenshot({path:process.env.SHOT,fullPage:true});
    const d=data.digits,s=api.schedule(d,api.seeds[0]);
    async function verify(m,stage){
      await page.selectOption('#liveMethod',m);
      await page.locator('[data-step="'+stage+'"]').click();
      const net=api.learner(m,d.n,3),enc=api.encoder(m,d.n,s.seed);
      const points=scores.runs[0].tasks.digits[m].rewards;
      for(let i=0;i<stage;i++){
        const key=i<32?'before':'after',target=i<32?s.initial:s.switched;
        let wins=0;
        for(const e of s[key][i%32]){
          const x=enc.encode(d.raw[e.id]),a=e.explore?Math.floor(3*e.draw):net.predict(x,e.tie);
          const ok=a===target[d.labels[e.id]];
          net.reward(x,a,ok?1:-1);wins+=+ok;
        }
        assert.equal(wins,points[key][i%32]);
      }
      const expected=Array.from({length:10},(_,c)=>{
        const id=d.tests.writers[c*128],a=net.predict(enc.encode(d.raw[id]),s.tie[id]);
        return 'АБВ'[a]+' / '+'АБВ'[(stage>32?s.switched:s.initial)[c]];
      });
      assert.deepEqual(await page.locator('#digits span').allTextContents(),expected);
    }
    for(const n of [0,1,32,33,64])await verify('real64',n);
    for(const m of ['nearest','raw','random64','swap64','realProto','real16','real256'])await verify(m,64);
    await page.click('#another');assert.match(await page.textContent('#matches'),/набор 2 /);
    await page.locator('#digits button').first().click();assert.match(await page.textContent('#caption'),/Цифра 0/);
    await page.selectOption('#area','late');await page.selectOption('#slice','Changed');
    assert.equal(await page.inputValue('#scope'),'late');
    assert.equal(await page.locator('#learning polyline').count(),3);
    await page.selectOption('#scope','gas');await page.selectOption('#sort','mix1');
    assert.equal(await page.locator('#ranking tbody tr').count(),16);
    assert.equal(await page.locator('#extra tbody tr').count(),5);
    await page.selectOption('#hardware','gas');
    assert.equal(await page.locator('#cost tbody tr').count(),16);
    await page.setViewportSize({width:360,height:800});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=360));
    assert.deepEqual(errors,[]);
    console.log('Offline Chromium, 8 methods, 12 live checkpoints, reward sequences, charts and 360px OK');
  }finally{await browser.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1;});
