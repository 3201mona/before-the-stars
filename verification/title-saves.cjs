'use strict';
// Isolated Chrome profile only. No writes to player sessions.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const url=pathToFileURL(path.resolve(__dirname,'../runtime/game.html')).href;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.BTS_CHROMIUM||undefined,headless:true,args:['--disable-background-networking','--disable-component-update','--disable-sync','--disable-breakpad','--no-first-run','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
 const p=await browser.newPage({viewport:{width:1366,height:768},offline:true,serviceWorkers:'block'}),issues=[];
 await p.route(/^https?:/,r=>r.abort());
 p.setDefaultTimeout(6500);
 p.on('pageerror',e=>issues.push(e.message));
 const click=s=>p.locator(s).click(),wait=s=>p.locator(s).waitFor({state:'visible'});
 const shot=async name=>{if(process.env.BTS_TEST_OUTPUT)await p.screenshot({path:path.join(process.env.BTS_TEST_OUTPUT,name+'.png')})};
 const keys=()=>p.evaluate(()=>Object.fromEntries(Object.entries(BeforeTheStarsSaveSystem.keys).map(([k,v])=>[k,localStorage.getItem(v)])));
 const pick=async s=>{await click('[data-start-faction="'+s+'"]');await wait('#opening-confirm-execute')};
 const begin=async s=>{await pick(s);await click('#opening-confirm-execute');await wait('#opening-next')};
 const last=async()=>{for(let n=0;n<5;n++)await click('#opening-next')};
 const finish=async()=>{await last();await click('#opening-next');await wait('#adjutant-notice-confirm');await p.waitForTimeout(250)};
 const home=async()=>{await p.reload();await wait('[data-start-faction="PATRIOT"]')};
 const summarize=async()=>p.evaluate(()=>{const s=__phase2UI.getState();return [s.player_faction,s.current_faction,s.factions[s.player_faction].treasury,s.random.initial_seed,s.runtime_flow_phase]});
 const setFunds=async n=>p.evaluate(n=>{const s=__phase2UI.getState();s.factions[s.player_faction].treasury=n;__phase2UI.setState(s);BeforeTheStarsSaveSystem.autoSave()},n);
 const resume=async kind=>{
  await click('#title-other');await shot('records');await click('[data-record="'+kind+'"]');
  await wait('#official-save-confirm');await Promise.all([p.waitForEvent('load'),click('#official-save-confirm')]);
  await p.waitForFunction(()=>!!window.BeforeTheStarsSaveSystem&&window.__gameStartUI.isActive()===false);await p.waitForTimeout(300);
 };
 await p.goto(url);await wait('#title-menu');assert(!await p.isVisible('#title-other'));assert(!await p.isVisible('#game-continue-button'));
 await p.click('#bgm-toggle-title');assert.equal(await p.innerText('#bgm-toggle-title'),'BGM OFF');await p.click('#bgm-toggle-title');
 await click('#game-open-almanac');await wait('#game-almanac-frame');await click('#game-almanac-close');
 await begin('PATRIOT');await finish();
 await setFunds(1234);await p.evaluate(()=>BeforeTheStarsSaveSystem.manualSave());
 await setFunds(1456);const original=await summarize();await home();const before=await keys();assert(before.manual&&before.auto&&!before.previous);
 await pick('BRITISH');await click('#opening-confirm-cancel');assert.deepEqual(await keys(),before);
 await begin('BRITISH');await click('#opening-next');await click('#opening-return-title');await p.waitForTimeout(250);assert.deepEqual(await keys(),before);
 console.log('PASS cancel from both panels leaves all slots intact');
 await begin('BRITISH');await finish();assert.equal((await summarize())[0],'BRITISH');
 const after=await keys();assert.equal(after.previous,before.auto);assert.equal(after.manual,before.manual);assert.equal(JSON.parse(after.auto).metadata.faction,'BRITISH');
 await setFunds(1888);const british=await summarize();await home();await shot('saves');const second=await keys();
 await click('#title-other');await click('[data-record=previous]');await click('#official-save-cancel');await click('#title-record-back');assert.deepEqual(await keys(),second);
 await resume('previous');assert.deepEqual(await summarize(),original);
 const swapped=await keys();assert.equal(swapped.manual,before.manual);assert.equal(swapped.previous,second.auto);
 await home();await resume('previous');assert.deepEqual(await summarize(),british);
 console.log('PASS both directions, prior auto restored, separate treasury, faction, seed and phase, manual unchanged');
 await home();await resume('manual');assert.equal((await summarize())[2],1234);assert.equal((await keys()).manual,before.manual);
 await home();await click('#game-continue-button');assert.equal((await summarize())[2],1234);
 console.log('PASS resume and manual record');
 await home();const old=await keys();await begin('BRITISH');await last();
 await p.evaluate(()=>{const raw=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===BeforeTheStarsSaveSystem.keys.previous)throw new DOMException('full','QuotaExceededError');return raw.call(this,k,v)}});
 let message='';p.once('dialog',async d=>{message=d.message();await d.accept()});
 await click('#opening-next');await p.waitForTimeout(300);assert.match(message,/中止/);assert.deepEqual(await keys(),old);
 await home();await begin('BRITISH');await finish();assert.equal((await keys()).manual,before.manual);
 console.log('PASS quota refusal preserves all slots, subsequent start possible');
 await home();await p.evaluate(()=>localStorage.removeItem(BeforeTheStarsSaveSystem.keys.auto));await home();
 await begin('BRITISH');await finish();assert.equal((await summarize())[0],'BRITISH');assert.equal((await keys()).manual,before.manual);
 console.log('PASS manual-only old slot does not replace new game');
 await home();await p.evaluate(()=>localStorage.setItem(BeforeTheStarsSaveSystem.keys.auto,'broken'));await home();await begin('PATRIOT');await last();
 p.once('dialog',async d=>{message=d.message();await d.accept()});await click('#opening-next');assert.equal((await keys()).auto,'broken');assert.equal((await keys()).manual,before.manual);
 assert.deepEqual(issues,[]);console.log('PASS damaged autosave protected; no page errors');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.substring(0,700),e.stack?.split('\n').filter(l=>l.includes('title-saves.cjs')).join(' '));process.exitCode=1})
