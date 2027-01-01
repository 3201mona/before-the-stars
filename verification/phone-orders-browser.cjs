'use strict';
// Touch the on-screen buttons directly. Locator.tap() can auto-scroll and hide a clipping bug.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const url=pathToFileURL(path.resolve(__dirname,'../runtime/game.html')).href;
const sizes=[[390,844],[320,568],[375,667],[360,740],[412,915],[430,932],[568,320],[667,375],[844,390],[915,412],[959,519],[720,540],[768,1024],[1280,720]];
async function test(browser,side){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,offline:true,reducedMotion:'reduce'});
 page.setDefaultTimeout(8000);
 const errors=[],el=q=>page.locator(q),tap=q=>el(q).tap(),wait=q=>el(q).waitFor();
 page.on('pageerror',e=>errors.push(e.message));
 const commands=()=>page.evaluate(()=>{const s=__phase2UI.getState();return s.factions[s.player_faction].commands_remaining});
 async function resize(width,height){
  await page.setViewportSize({width,height});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
 }
 async function point(q){
  const pos=await el(q).evaluate(b=>{
   const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,c=b.closest('section,#map-command-popup,#garrison-editor');
   const ok=r.width>0&&r.height>=39&&r.left>=0&&r.top>=0&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5
    &&b.contains(document.elementFromPoint(x,y))&&c.scrollWidth<=c.clientWidth+1;
   return {ok,x,y,size:[innerWidth,innerHeight],bottom:r.bottom,overflow:c.scrollWidth-c.clientWidth};
  });
  assert(pos.ok,side+' '+q+' '+JSON.stringify(pos));return pos;
 }
 async function hit(q){const {x,y}=await point(q);await page.touchscreen.tap(x,y)}
 async function reports(){
  const d=el('#adjutant-notice-modal');await d.waitFor();
  for(let k=0;k<20&&await d.isVisible();k++)await tap('#adjutant-notice-confirm');
  assert(!await d.isVisible());
 }
 async function dismissEvents(){
  const modal=el('#event-notification-modal');
  for(let n=0;n<12&&await modal.isVisible();n++)await tap('#event-notification-confirm');
  assert(!await modal.isVisible());
 }
 const info='#mobile-dock button:first-child',ok='#naval-operation-execute',cancel='#naval-operation-cancel',modal='#naval-operation-modal';
 const op=k=>'[data-naval-operation="'+k+'"]';
 async function check(width,height){
  await resize(width,height);await point(ok);await point(cancel);
 }
 try{
  await page.goto(url);await tap('[data-start-faction="'+side+'"]');await tap('#opening-confirm-execute');
  for(let k=0;k<6;k++)await tap('#opening-next');
  await reports();await tap('#political-phase-continue');await tap('#political-close-execute');await reports();
  const initial=await commands();assert.equal(initial,3);
  async function menu(){
   if(!await el('[data-command-category=military]').isVisible())await tap(info);
  }
  async function buttons(primary,back){
   await wait(primary);
   for(const size of [[320,568],[568,320],[844,390],[390,844]]){
    await resize(...size);await point(primary);await point(back);
   }
  }
  // Select a visible candidate on the SVG by touch, even with a flag above it.
  async function destination(type){
   await menu();await tap('[data-command='+type+']');
   assert(await el('#map-wrap').isVisible(),type+' must reveal the board');
   const coords=await page.evaluate(()=>{
    const ids=new Set(__cityCommandUI.getSelection().candidates.map(id=>'unit-'+id));
    const box=document.getElementById('strategy-map-scroll').getBoundingClientRect();
    for(let y=box.top+10;y<box.bottom-25;y+=5)for(let x=10;x<box.right-10;x+=5){
     if(ids.has(document.elementFromPoint(x,y)?.id))return [x,y];
    }
   });
   assert(coords,'no visible '+type+' destination');await page.touchscreen.tap(...coords);
   await buttons('#command-execute','#command-popup-cancel');
   await resize(568,320);await hit('#command-execute');
   if(type==='MOVE'){
    await wait('#abandonment-confirm-execute');await hit('#abandonment-confirm-execute');
    assert(!await el('#abandonment-confirm-execute').isVisible(),'one tap must advance to the final confirmation');
   }
   await buttons('#routine-order-execute','#routine-order-cancel');await hit('#routine-order-cancel');
   if(await el('#command-popup-cancel').isVisible())await hit('#command-popup-cancel');
   assert.equal(await commands(),initial);
  }
  if(side==='PATRIOT'){
   for(const type of ['ATTACK','MOVE','TRANSPORT'])await destination(type);
   for(const [open,prefix] of [['garrison-command-global','garrison'],['field-army-formation-global','field-army-formation']]){
    await menu();await tap('#'+open);
    await buttons('#'+prefix+'-confirm','#'+prefix+'-close');await hit('#'+prefix+'-confirm');
    await buttons('#routine-order-execute','#routine-order-cancel');await hit('#routine-order-cancel');
    if(await el('#'+prefix+'-close').isVisible())await hit('#'+prefix+'-close');
   }
   if(!await el('#map-wrap').isVisible())await tap(info);
   await el('.field-army-marker[data-army-id="ARM_PAT_WASHINGTON"]').first().tap();
   for(const type of ['TRAINING','EQUIPMENT_PURCHASE','REGULAR_RECRUITMENT','FORCED_CONSCRIPTION','FORCED_REQUISITION']){
    await tap('[data-army-action='+type+']');
    if(type==='EQUIPMENT_PURCHASE'){
     await buttons('[data-equipment-gain="10"]','#army-equipment-cancel');await hit('[data-equipment-gain="10"]');
    }
    await buttons('#routine-order-execute','#routine-order-cancel');await hit('#routine-order-cancel');
   }
   await tap('#army-modal-close');assert.equal(await commands(),initial);
   console.log('PASS',side,'5 military orders and 5 field army orders');
  }
  await menu();await tap('[data-command-category=civil]');
  // Give the currently selected friendly city damage to make repairs available.
  await page.evaluate(()=>{
   const ui=__cityCommandUI,s=structuredClone(ui.getState());
   s.cities[ui.getSelection().selectedId].condition.damage_severity=2;
   ui.setState(s);
  });
  for(const [open,confirm,back] of [
   ['[data-civil-command=STOCKPILE_AID]','#stockpile-aid-confirm','#stockpile-aid-cancel'],
   ['[data-civil-command=REPAIR]','#civil-action-confirm','#civil-action-cancel'],
   ['[data-civil-command=SECURITY]','#civil-action-confirm','#civil-action-cancel'],
   ['[data-command=OPINION]','#opinion-execute','#opinion-cancel']]){
   await tap(open);await wait(confirm);
   for(const [w,h] of [[320,568],[568,320],[844,390]]){
    await resize(w,h);await point(confirm);await point(back);
   }
   await el(back).evaluate(b=>{const c=b.closest('section');c.scrollTop=c.scrollHeight});
   await point(confirm);await hit(back);assert(!await el(confirm).isVisible());assert.equal(await commands(),initial);
   await resize(390,844);
  }
  await tap('[data-info-tab=naval]');
  for(const type of ['PATROL','COASTAL_GUARD','SHIPPING_DISRUPTION','PRIVATEERING']){
   await tap(op(type));await wait(modal);await point(ok);await point(cancel);
   if(type==='PRIVATEERING'){
    await page.waitForFunction(()=>document.querySelector('#naval-operation-message').firstElementChild.textContent.endsWith('。'));
    for(const size of sizes)await check(...size);
   }
   await check(568,320);
   await el(ok).evaluate(b=>{const c=b.closest('section');c.scrollTop=c.scrollHeight});
   if(side==='BRITISH'&&type==='PRIVATEERING')await hit('[data-naval-foreign-target=FRANCE]');
   await hit(cancel);assert(!await el(modal).isVisible());assert.equal(await commands(),initial);
   await resize(390,844);
   if(!await el(op(type)).isVisible()){await tap(info);await tap('[data-info-tab=naval]')}
  }
  await tap(op('PRIVATEERING'));await check(390,844);await hit(ok);
  assert(!await el(modal).isVisible());assert.equal(await commands(),initial-1);
  assert(await el(op('PRIVATEERING')).isDisabled());await dismissEvents();
  console.log('PASS',side,'privateering, naval and civil orders');
  // Isolated fixture for the targeting and monthly maintenance variants of the same modal.
  await page.evaluate(f=>{
   const ui=__cityCommandUI,s=structuredClone(ui.getState()),factors=s.naval_control.zones.NORTH.factors;
   factors[f].fleet=50;factors[f==='PATRIOT'?'BRITISH':'PATRIOT'].fleet=0;
   ui.setState(s);ui.renderNavalInfo();
  },side);
  await tap(op('BLOCKADE'));await check(568,320);
  assert(await el(ok).isDisabled());
  await el('[data-naval-target-city]').first().tap();assert(await el(ok).isEnabled());await hit(ok);
  assert.equal(await commands(),initial-2);await dismissEvents();
  await page.evaluate(f=>{
   const ui=__cityCommandUI,s=structuredClone(ui.getState());
   const city=Object.values(s.cities).find(c=>c.naval?.blockaded_by===f);
   city.naval.blockade_pending_period='1775-06';ui.setState(s);ui.processMonthlyBlockadeMaintenance();
  },side);
  await wait(modal);assert.match(await el(ok).innerText(),/維持/);
  await check(320,568);await check(667,375);await hit(cancel);
  assert(!await el(modal).isVisible());assert.equal(await commands(),initial-2);
  assert.deepEqual(errors,[]);console.log('PASS',side,'blockade selection and release');
 }finally{await page.close()}
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.BTS_CHROMIUM||undefined,args:['--mute-audio']});
 try{for(const side of ['PATRIOT','BRITISH'])await test(b,side)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
