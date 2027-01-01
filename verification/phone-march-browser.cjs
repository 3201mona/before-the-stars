'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {mk,plans}=require('./stage3-battle-scenario.cjs');
const url=pathToFileURL(path.resolve(__dirname,'../runtime/game.html')).href;
async function test(browser,sc,sea,overlay,width,height){
 const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,offline:true}),errors=[];
 p.setDefaultTimeout(11000);p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,150))});
 const {m,c}=mk(sc,454);
 m.player_faction=m.current_faction=sc.faction==='PATRIOT'?'BRITISH':'PATRIOT';m.runtime_flow_phase='COMMAND';
 const origin=sea?'RI_01':sc.origin;
 m.field_armies[sc.attacker].location_city_id=origin;
 const action={type:'ATTACK',ids:[sc.attacker],leader:sc.attacker,target:sc.target,route:sea?'LANDING_ATTACK':'LAND_ATTACK',origin};
 try{
  await p.goto(url);
  await p.evaluate(({m,c})=>{
   document.getElementById('game-start-screen').hidden=true;
   __cityCommandUI.setState(c);__phase2UI.setState(m);
  },{m,c});
  await p.locator(overlay).tap();
  await p.evaluate(({action,faction})=>{
   const royal=faction==='BRITISH',ai=royal?RoyalistAiTurn:PatriotAiTurn;
   const run=royal?__royalistAiTurnUI:__patriotAiTurnUI;
   // Fix the next order only. Use the real turn, battle preparation, camera and defense UI.
   ai.chooseAction=()=>action;
   const message=document.getElementById((royal?'royalist':'patriot')+'-narration');
   window.steps=[];const start=performance.now();
   new MutationObserver(()=>{if(steps.length<4)steps.push([message.textContent,Math.round(performance.now()-start)])}).observe(message,{childList:true});
   run.run();
  },{action,faction:sc.faction});
  await p.waitForFunction(()=>__enemyAttackIntro.getDiagnostics().status==='moving');
  const get=()=>p.evaluate(()=>{
   const icon=document.querySelector('.enemy-attack-icon'),r=icon.getBoundingClientRect(),box=document.getElementById('strategy-map-scroll').getBoundingClientRect();
   const visible= getComputedStyle(icon).visibility==='visible'&&r.width>0&&r.height>0&&r.left>=box.left-1&&r.top>=box.top-1&&r.right<=box.right+1&&r.bottom<=box.bottom+1;
   return {visible,rect:[r.x,r.y,r.width,r.height].map(Math.round),board:[box.x,box.y,box.width,box.height],transform:icon.getAttribute('transform'),covered:!!document.querySelector('.mobile-info,#board-tools [aria-expanded=true],#royalist-turn:not([hidden]),#patriot-turn:not([hidden])'),steps};
  });
  await p.waitForTimeout(170);const a=await get();
  console.log(sc.faction,action.route,JSON.stringify(a));
  await p.waitForTimeout(770);const b=await get();
  if(process.env.BTS_SCREENSHOTS)await p.screenshot({path:process.env.BTS_SCREENSHOTS+'-'+sc.faction+'-'+width+'.png'});
  assert(a.visible&&b.visible&&!a.covered&&!b.covered,JSON.stringify(b));assert.notEqual(a.transform,b.transform);
  assert.deepEqual(a.steps.slice(0,3).map(x=>x[0]),['・','・・','・・・']);
  await p.locator('#battle-modal').waitFor();
  if(process.env.BTS_SCREENSHOTS)await p.screenshot({path:process.env.BTS_SCREENSHOTS+'-defense-'+width+'.png'});
  const buttons=await p.locator('#battle-modal .battle-actions button:visible').evaluateAll(bs=>bs.map(b=>{
   const box=b.getBoundingClientRect(),top=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2);
   return box.left>=0&&box.top>=0&&box.right<=innerWidth+1&&box.bottom<=innerHeight+1&&b.contains(top);
  }));
  assert(buttons.length&&buttons.every(Boolean),'defense controls in viewport');
  const result=await p.evaluate(()=>__enemyAttackIntro.getDiagnostics());
  assert.equal(result.status,'completed');assert(result.frames>1);assert.deepEqual(errors,[]);
  console.log('PASS',sc.faction,action.route,width,height,result.frames,'frames, defense screen');
 }catch(e){console.log(await p.evaluate(()=>[window.steps,__enemyAttackIntro.getDiagnostics(),document.querySelector('#royalist-narration').textContent,document.querySelector('#patriot-narration').textContent]));throw e}finally{await p.close()}
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.BTS_CHROMIUM||undefined,args:['--mute-audio']});
 try{
  await test(b,plans[1],false,'#mobile-dock button:first-child',390,844);
  await test(b,plans[0],true,'#mobile-dock button:first-child',667,375);
  await test(b,plans[0],false,'#board-tools button:last-child',320,568);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
