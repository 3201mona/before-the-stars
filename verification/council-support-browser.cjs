'use strict';
// Use real UI controls in fresh, local Chrome contexts. Observe engine calls without changing their results.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const url=pathToFileURL(path.resolve(__dirname,'../runtime/game.html')).href;
const out=process.env.BTS_TEST_OUTPUT||path.resolve(__dirname,'../validation/council-support');
async function check(browser,side,capped=false){
 const page=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];
 const opponent=side==='BRITISH'?'PATRIOT':'BRITISH',label=capped?'near-cap':side;
 page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(16000);
 const click=s=>page.locator(s).click(),visible=s=>page.locator(s).isVisible();
 const notice='#adjutant-notice-modal';
 async function dismiss(){
  await page.locator(notice).waitFor({state:'visible'});
  for(let n=0;n<18&&await visible(notice);n++)await click('#adjutant-notice-confirm');
  assert(!await visible(notice));
 }
 const read=()=>page.evaluate(()=>{
  const m=__phase2UI.getState(),city=__cityCommandUI.getState().cities.MA_02;
  return {phase:m.runtime_flow_phase,stock:city.stockpile,pending:m.political_phase.pending_effects,
   mobilizable:m.factions.PATRIOT.mobilizable_manpower,spanish:m.political_phase.foreign_effects_applied.SPAIN_FULL,
   proposals:m.political_phase.proposal_history.map(x=>[x.proposal_id,x.approved]),
   audit:window.closeAudit,logs:window.closeLogs,calls:m.random.calls};
 });
 try{
  await page.goto(url);
  await click('[data-start-faction="'+side+'"]');await click('#opening-confirm-execute');
  for(let n=0;n<6;n++)await click('#opening-next');
  await dismiss();
  await page.evaluate(capped=>{
   const m=__phase2UI.getState();
   m.random={algorithm:'mulberry32',initial_seed:17750614,state:17750614,calls:0};
   __phase2UI.setState(m);
   if(capped){
    const c=structuredClone(__cityCommandUI.getState()),x=c.cities.MA_02;
    x.stockpile.FOOD=x.capacity.FOOD-15;x.stockpile.MATERIALS=x.capacity.MATERIALS-5;
    __cityCommandUI.setState(c);
    // A support request already approved before the stores filled.
    const state=__phase2UI.getState();
    state.political_phase.pending_effects.PATRIOT.domestic_support.push({city_id:'MA_02',food:1200,materials:450});
    state.political_phase.pending_effects.PATRIOT.mobilization=500;
    state.political_phase.foreign_intervention.PATRIOT.SPAIN=100;
    __phase2UI.setState(state);
   }
   window.closeAudit=[];window.closeLogs=[];
   const engine=PoliticalPhaseEngine,close=engine.resolvePoliticalPhaseClose;
   engine.resolvePoliticalPhaseClose=function(...args){
    const result=close.apply(this,args);
    closeAudit.push({f:args[2],events:result.events.map(x=>x.type)});
    return result;
   };
   const add=__cityCommandUI.addLog;
   __cityCommandUI.addLog=function(...args){closeLogs.push(args[0]);return add.apply(this,args)};
  },capped);
  const before=await read();
  await click('#political-phase-continue');await click('#political-close-cancel');
  assert.deepEqual(await read(),before);
  await click('#political-phase-continue');
  await click('#political-close-execute');
  assert.equal(await visible('#political-close-confirm-modal'),false,'One click closes the council even while the adjutant is speaking');
  await page.locator(notice).waitFor({state:'visible'});
  const after=await read();
  assert.equal(after.phase,'COMMAND');
  assert.deepEqual(after.audit.map(x=>x.f),[side,opponent]);
  for(const who of [side,opponent]){
   const pending=after.pending[who];
   assert.equal(pending.domestic_support.length,0);assert.equal(pending.mobilization,0);
   assert.equal(pending.overseas_manpower,0);assert.equal(pending.overseas_supply.FOOD+pending.overseas_supply.MATERIALS,0);
  }
  if(side==='BRITISH'){
   if(capped){
    assert(after.spanish);
    assert.equal(after.mobilizable-before.mobilizable,3500);
    assert(after.audit[1].events.includes('SPANISH_MANPOWER_SUPPORT'));
    assert(after.audit[1].events.includes('MANPOWER_MOBILIZED'));
   }else{
    assert(after.proposals.some(([id,ok])=>id==='PAT_ADDITIONAL_MILITARY_SUPPORT_STANDARD'&&ok));
    assert.equal(after.audit[1].events.filter(e=>e==='DOMESTIC_SUPPLY_SUPPORT_DELIVERED').length,1);
   }
   assert.equal(after.stock.FOOD-before.stock.FOOD,capped?15:1200);
   assert.equal(after.stock.MATERIALS-before.stock.MATERIALS,capped?5:450);
   assert.doesNotMatch(await page.locator(notice).innerText(),/ウスター|追加軍需支援/);
   assert.doesNotMatch(after.logs.join(' '),/ウスター|追加軍需支援/);
  }else assert(after.audit[1].events.includes('OVERSEAS_SUPPLY_DELIVERED'));
  await page.locator('#political-close-execute').dispatchEvent('click');
  assert.deepEqual(await read(),after);
  if(process.env.BTS_SCREENSHOTS==='1'){
   fs.mkdirSync(out,{recursive:true});
   await page.screenshot({path:path.join(out,label+'-close.png')});
  }
  await dismiss();
  const saved=await page.evaluate(async()=>{
   const sys=BeforeTheStarsSaveSystem;
   await sys.manualSave();
   const data=sys.parseSave(localStorage.getItem(sys.keys.manual));
   return {stock:data.city.cities.MA_02.stockpile,pending:data.military.political_phase.pending_effects};
  });
  assert.deepEqual(saved,{stock:after.stock,pending:after.pending});
  if(side==='BRITISH'&&!capped){
   const loading=page.evaluate(()=>BeforeTheStarsSaveSystem.manualLoad());
   await click('#official-save-confirm');await loading;
   const restored=await read();
   assert.deepEqual(restored.stock,after.stock);assert.deepEqual(restored.pending,after.pending);
   assert.deepEqual(restored.audit,after.audit);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',label,JSON.stringify({from:before.stock,to:after.stock,settlements:after.audit}));
 }finally{await page.close()}
}
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.BTS_CHROMIUM||undefined,args:['--mute-audio']});
 try{await check(browser,'BRITISH');await check(browser,'PATRIOT');await check(browser,'BRITISH',true)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
