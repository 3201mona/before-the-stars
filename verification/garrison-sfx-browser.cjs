'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const url=pathToFileURL(path.resolve(__dirname,'../runtime/game.html')).href;
async function run(browser,side){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,offline:true,reducedMotion:'reduce'});
 page.setDefaultTimeout(7000);
 const errors=[],el=q=>page.locator(q),tap=q=>el(q).tap();
 page.on('pageerror',e=>errors.push(e.message));
 async function reports(){
  const d=el('#adjutant-notice-modal');await d.waitFor();
  for(let k=0;k<20&&await d.isVisible();k++)await tap('#adjutant-notice-confirm');
  assert(!await d.isVisible());
 }
 const counts=()=>page.evaluate(()=>{const s=__phase2UI.getState();return {cmd:s.factions[s.player_faction].commands_remaining,men:Object.values(s.garrisons).reduce((n,g)=>n+g.manpower,0)}});
 const heard=()=>page.evaluate(()=>window.orderSound);
 try{
  await page.goto(url);await tap('[data-start-faction="'+side+'"]');await tap('#opening-confirm-execute');
  for(let k=0;k<6;k++)await tap('#opening-next');
  await reports();await tap('#political-phase-continue');await tap('#political-close-execute');await reports();
  const before=await counts();
  if(!await el('[data-command-category=military]').isVisible())await tap('#mobile-dock button:first-child');
  await tap('#garrison-command-global');
  await page.evaluate(()=>{
   window.orderSound=[];
   for(const event of ['playing','ended','error'])document.addEventListener(event,e=>{
    const a=e.target;if(a instanceof HTMLAudioElement&&a.src.includes('status_up_'))orderSound.push([event,a.volume,a.duration]);
   },true);
  });
  await el('#garrison-troops').fill('100');
  await tap('#garrison-confirm');await tap('#routine-order-cancel');
  assert.deepEqual(await counts(),before);assert.deepEqual(await heard(),[]);
  await tap('#garrison-confirm');
  await page.evaluate(()=>{
   const ui=__cityCommandUI,save=ui.setState;ui.setState=()=>{ui.setState=save;throw Error('test rollback')};
  });
  await tap('#routine-order-execute');
  await el('#garrison-error').waitFor();
  assert.deepEqual(await counts(),before);assert.deepEqual(await heard(),[]);
  await tap('#garrison-confirm');await tap('#routine-order-execute');
  assert.deepEqual(await counts(),{cmd:before.cmd-1,men:before.men+100});
  await page.waitForFunction(()=>orderSound.some(x=>x[0]==='ended'));
  const events=await heard();
  assert.deepEqual(events.map(x=>x[0]),['playing','ended']);assert(events[0][2]>0&&events[0][1]>.01);
  assert.deepEqual(errors,[]);
  console.log('PASS',side,'cancel, rollback, 100 men, command -1, one success SFX',JSON.stringify(events));
 }catch(err){console.log(await page.evaluate(()=>[document.querySelector('#garrison-error')?.textContent,document.querySelector('#routine-order-execute')?.disabled,window.orderSound]));throw err}
 finally{await page.close()}
}
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.BTS_CHROMIUM||undefined,args:['--mute-audio']});
 try{for(const side of ['PATRIOT','BRITISH'])await run(browser,side)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
