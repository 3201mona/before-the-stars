'use strict';
// Opening C3 -- run locally in a disposable, offline Playwright context.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const url=pathToFileURL(path.resolve(__dirname,'../runtime/game.html')).href;
const viewports=[[1366,768],[1280,720],[1024,768],[960,540],[820,680],[768,1024],[656,650],[600,900],[390,844],[360,720],[320,640],[320,568],[361,700],[375,667],[412,785],[430,932],[451,800],[568,320],[667,375],[740,360],[844,390],[915,412],[960,450]];
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.BTS_CHROMIUM||undefined,
   args:['--mute-audio','--disable-background-networking','--disable-sync','--disable-breakpad','--disable-component-update','--disable-domain-reliability','--no-first-run','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
 for(const side of ['PATRIOT','BRITISH'])for(const guide of [false,true]){
  const p=await browser.newPage({viewport:{width:1366,height:768},offline:true,serviceWorkers:'block',reducedMotion:guide?'reduce':'no-preference'});
  await p.route(/^https?:/,r=>r.abort());
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(8000);
  await p.goto(url);
  const get=s=>p.locator(s),click=s=>get(s).click(),wait=s=>get(s).waitFor({state:'visible'});
  const start=async f=>{await click('[data-start-faction="'+f+'"]');await click(guide?'#tutorial-opt-in':'#opening-confirm-execute');await wait('#opening-reveal:enabled')};
  if(!guide){
    const before=await p.evaluate(()=>JSON.stringify(localStorage));
    await start(side==='PATRIOT'?'BRITISH':'PATRIOT');
    await click('#opening-return-title');await wait('#title-menu');
    assert.equal(await p.evaluate(()=>JSON.stringify(localStorage)),before);
  }
  await start(side);
  assert(await get('#opening-sequence-screen').evaluate(e=>e.classList.contains('establish')&&e.classList.contains('no-caption')&&e.querySelector('.opening-dialogue').getAttribute('aria-hidden')==='true'));
  if(guide){
    if(side==='PATRIOT')await p.keyboard.press('Enter');else await click('#opening-reveal');
    assert(await get('#opening-next').isVisible());
  }else{
    await p.waitForFunction(()=>document.querySelector('#opening-sequence-screen.awaiting:not(.no-caption)'));
  }
  for(let i=0;i<6;i++){
   await wait('#opening-next');
   await p.waitForFunction(()=>document.querySelector('#opening-speaker-portrait').naturalWidth>0);
   const data=await p.evaluate(({side,i})=>{
     const q=s=>document.querySelector(s),scene=BeforeTheStarsOpening.scenes[side][i],txt=q('#opening-speaker-text');
     return [q('#opening-progress').textContent,txt.textContent===scene.text,q('.opening-scene-image.active').naturalWidth>0,q('#opening-speaker-name').textContent,
      Array.from(txt.querySelectorAll('strong')).map(el=>el.textContent),q('#opening-next').textContent];
   },{side,i});
   assert.equal(data[0],(i+1)+' / 6');assert(data[1]&&data[2]);
   assert.equal(data[3],side==='PATRIOT'?'ジョージ・ワシントン':i===5?'トマス・ゲージ':'王党派副官');
   if(side==='PATRIOT'&&i===1)assert.deepEqual(data[4],['「代表なくして課税なし！」']);
   if(side==='PATRIOT'&&i===3)assert.deepEqual(data[4],['我々自身の意志こそが重要なのだ。']);
   if(side==='BRITISH'&&i===2)assert((await get('#opening-speaker-text').textContent()).endsWith('事件は各地に伝えられ、軍への不信が一気に広まったのです。'));
   if(side==='BRITISH'&&i===5)assert.equal(data[4][0],'そうだ、もはや一都市だけの問題ではない。');
   assert.equal(data[5],i===5?'ゲーム開始':'次へ');
   if(guide)for(const [width,height] of viewports){
     await p.setViewportSize({width,height});
     const good=await p.evaluate(async()=>{
       await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
       const d=document.querySelector('.opening-dialogue'),n=document.querySelector('#opening-next').getBoundingClientRect();
       const art=document.querySelector('.opening-scene').getBoundingClientRect();
       const body=d.getBoundingClientRect(),text=document.querySelector('#opening-speaker-text');
       if(text.textContent.includes('見逃さず')){
        const span=[...text.querySelectorAll('.clause')].find(x=>x.textContent.endsWith('見逃さず、'));
        if(!span||span.getBoundingClientRect().height>parseFloat(getComputedStyle(text).lineHeight)+1)return false;
       }
       if(art.height<88||art.width<150||(art.right>body.left+1&&art.bottom>body.top+1))return false;
       return d.scrollHeight<=d.clientHeight+1&&d.scrollWidth<=d.clientWidth+1&&n.right<=innerWidth&&n.bottom<=innerHeight;
     });
     assert(good,side+' scene '+(i+1)+' at '+width);
   }
   if(guide)await p.setViewportSize({width:1366,height:768});
   await click('#opening-next');
  }
  await wait('#adjutant-notice-modal');
  for(let n=0;n<8&&await get('#adjutant-notice-modal').isVisible();n++)await click('#adjutant-notice-confirm');
  await wait('#political-phase-modal');
  assert.equal(await p.evaluate(()=>__phase2UI.getState().player_faction),side);
  if(guide){
   await wait('#bts-guide[open][data-step=welcome]');await click('#guide-next');await wait('#bts-guide[open][data-step=purpose]');
  }else{
   assert.equal(await get('#bts-guide[open]').count(),0);
   const original=await p.evaluate(async()=>{await BeforeTheStarsSaveSystem.manualSave();const s=__phase2UI.getState(),f=s.factions[s.current_faction],value=f.treasury;f.treasury+=93;__phase2UI.setState(s);return value});
   const pending=p.evaluate(()=>BeforeTheStarsSaveSystem.manualLoad());await click('#official-save-confirm');await pending;
   assert.equal(await p.evaluate(()=>{const s=__phase2UI.getState();return s.factions[s.current_faction].treasury}),original);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',side,guide?'reveal, layout, tutorial':'cancel, timing, normal start, manual save/load');
  await p.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,450),e.stack?.split('\n').slice(-3));process.exitCode=1})
