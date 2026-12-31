// Local-files only check. Independent empty profiles, no HTTP or player storage.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const url=pathToFileURL(path.resolve(__dirname,'../runtime/game.html')).href;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.BTS_CHROMIUM||undefined,headless:true,args:['--disable-background-networking','--disable-component-update','--disable-sync','--disable-breakpad','--no-first-run','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
 for(const [faction,guide] of [['BRITISH',true],['PATRIOT',true],['PATRIOT',false],['BRITISH',false]]){
  const p=await browser.newPage({viewport:{width:1366,height:768},offline:true,serviceWorkers:'block',reducedMotion:guide?'no-preference':'reduce'}),errors=[];
  await p.route(/^https?:/,r=>r.abort());
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(6500);
  const click=s=>p.locator(s).click();
  await p.goto(url);
  await p.locator('#title-menu').waitFor();
  const title=await p.locator('.brand').boundingBox();
  const pick='[data-start-faction="'+faction+'"]';
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  const active=sel=>p.locator(sel).evaluateAll(nodes=>nodes.filter(n=>n.getAnimations().length>0).length);
  const count=await active('.bts-starlight');
  assert.equal(count,guide?13:0);
  assert.equal(await active('.bts-reflection'),0);
  await click(pick);
  assert.equal(await active('.bts-starlight'),0);
  assert.equal(await active('.bts-reflection'),guide?2:0);
  assert.equal(await p.innerText('#tutorial-opt-in'),'チュートリアルから始める');
  await p.locator('#opening-confirm-message').waitFor();await p.waitForTimeout(320);
  assert.deepEqual(await p.locator('.brand').boundingBox(),title);
  // The question and both answers must stay together at each breakpoint.
  const checkAnswers=async()=>p.locator('#opening-confirm-screen .marquis').evaluate(panel=>{
   const box=panel.getBoundingClientRect(),buttons=[...panel.querySelectorAll('[aria-labelledby="opening-question"] button')];
   const visible=el=>{
    const r=el.getBoundingClientRect();
    return r.width>0&&r.height>0&&r.left>=box.left&&r.right<=box.right&&r.top>=box.top&&r.bottom<=box.bottom&&r.bottom<=innerHeight;
   };
   return buttons.length===2&&visible(panel.querySelector('#opening-question'))&&buttons.every(visible)
    &&getComputedStyle(buttons[0]).backgroundColor!==getComputedStyle(buttons[1]).backgroundColor;
  });
  for(const [width,height] of [[1366,768],[390,844],[320,568],[667,375]]){
   await p.setViewportSize({width,height});
   assert(await checkAnswers(),faction+' confirmation '+width+'x'+height);
  }
  await p.setViewportSize({width:1366,height:768});
  await p.keyboard.press('Escape');await p.locator('#title-menu').waitFor();
  await click(pick);await click(guide?'#tutorial-opt-in':'#opening-confirm-execute');
  for(let i=0;i<6;i++)await click('#opening-next');
  const report=p.locator('#adjutant-notice-modal');
  await report.waitFor({state:'visible'});for(let i=0;i<8&&await report.isVisible();i++)await click('#adjutant-notice-confirm');
  await p.locator('#political-phase-modal').waitFor({state:'visible'});
  if(guide){
   await p.locator('#bts-guide[open][data-step=welcome]').waitFor();
   await p.waitForFunction(()=>document.querySelector('#bts-guide img')?.naturalWidth>0);
   assert.match(await p.innerText('#guide-copy'),faction==='PATRIOT'?/自由を求める/:/本当は独立派/);
   if(process.env.BTS_TEST_OUTPUT)await p.screenshot({path:path.join(process.env.BTS_TEST_OUTPUT,'offline-'+faction+'.png')});
   await click('#guide-next');await p.locator('#bts-guide[open][data-step=purpose]').waitFor();
  }else{
   assert.equal(await p.locator('#bts-guide[open]').count(),0);
   await p.evaluate(async()=>{await BeforeTheStarsSaveSystem.manualSave();const s=__phase2UI.getState();s.factions[s.current_faction].treasury+=98;__phase2UI.setState(s)});
   const pending=p.evaluate(()=>BeforeTheStarsSaveSystem.manualLoad());await click('#official-save-confirm');await pending;
   assert(await p.evaluate(()=>{const sys=BeforeTheStarsSaveSystem,save=sys.parseSave(localStorage.getItem(sys.keys.manual)),f=save.metadata.faction;return save.military.factions[f].treasury===__phase2UI.getState().factions[f].treasury}));
  }
  assert.equal(await p.evaluate(()=>__phase2UI.getState().player_faction),faction);
  assert.deepEqual(errors,[]);console.log('PASS',faction,guide?'guide':'regular / manual save and load',count,'star animations');await p.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,600),e.stack?.split('\n').filter(l=>l.includes('title-offline.cjs')));process.exitCode=1})
