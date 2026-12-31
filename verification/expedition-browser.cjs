// Local Chrome, isolated profiles. Only the votes and initial dice state are fixtures.
'use strict';
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const output=path.resolve(__dirname,'../validation/expedition');
fs.mkdirSync(output,{recursive:true});
async function campaign(browser,width,height){
 const p=await browser.newPage({viewport:{width,height},hasTouch:width<800}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(6500);
 const l=s=>p.locator(s),click=s=>l(s).click(),visible=s=>l(s).isVisible();
 const snap=async tag=>{if(process.env.BTS_SCREENSHOTS==='1')await p.screenshot({path:path.join(output,width+'-'+tag+'.png')});};
 const notice='#adjutant-notice-modal',tab='#pv-category-tabs [data-category="PERSONNEL"]',button='[data-proposal="BRI_EXPEDITION"]';
 const reports=async()=>{
  let text='';
  for(let i=0;i<20&&await visible(notice);i++){
   const msg=await l(notice).innerText();text+=msg;
   if(msg.includes('遠征軍')&&msg.includes('到着率')){
    const line=l(notice).getByText(/本国遠征軍.*率いる.*到着率/);
    await line.scrollIntoViewIfNeeded();
    const box=await line.boundingBox();assert(box&&box.y>=0&&box.y+box.height<=height);
    await snap('arrival');
   }
   await click('#adjutant-notice-confirm');
  }
  assert(!await visible(notice));return text;
 };
 const restore=async phase=>{
  console.log(width,'saving',phase);
  await p.evaluate(()=>{window.testSave=BeforeTheStarsSaveSystem.manualSave();});
  if(phase==='command')await click('#official-save-confirm');
  await p.evaluate(async()=>{
   const sys=BeforeTheStarsSaveSystem;await window.testSave;sys.parseSave(localStorage.getItem(sys.keys.manual));
   const m=__phase2UI.getState();m.political_phase.proposal_history=[];__phase2UI.setState(m);
  });
  await p.evaluate(()=>{window.testLoad=BeforeTheStarsSaveSystem.manualLoad();});
  await l('#official-save-confirm').waitFor({state:'visible'});
  await click('#official-save-confirm');
  await l('#official-save-confirm').waitFor({state:'hidden'});
  await p.evaluate(()=>window.testLoad);
  console.log(width,'restored',phase);
  await reports();
  assert.equal(await p.evaluate(()=>__phase2UI.getState().political_phase.proposal_history.filter(r=>r.proposal_id==='BRI_EXPEDITION'&&r.approved).length),1);
 };
 try{
  await p.goto(pathToFileURL(path.resolve(__dirname,'../runtime/game.html')).href);
  await click('[data-start-faction="BRITISH"]');await click('#opening-confirm-execute');
  for(let n=0;n<6;n++)await click('#opening-next');
  await l(notice).waitFor({state:'visible'});await reports();
  await click(tab);assert(await l(button).isDisabled());
  await p.evaluate(()=>{
   const c=structuredClone(__cityCommandUI.getState()),m=__phase2UI.getState();
   for(const city of Object.values(c.cities))city.politics.independence_support=['GA','SC','NC','VA'].includes(city.parent_colony_id)?30:50;
   m.random.state=7;__cityCommandUI.setState(c);__phase2UI.setState(m);__politicalPhaseUI.render();
  });
  await click(tab);assert(await l(button).isEnabled());await l(button).scrollIntoViewIfNeeded();await snap('list');
  await click(button);
  assert.match(await l('#proposal-detail-effect').innerText(),/4,000.*名/s);assert.match(await l('#proposal-detail-effect').innerText(),/入港見込み/);
  assert.equal(await l('#proposal-detail-chance').innerText(),'58％');
  await snap('preview');await click('#proposal-detail-submit');
  await l(notice).waitFor({state:'visible'});await snap('passed');assert.match(await reports(),/可決/);
  await restore('council');await click(tab);assert(await l(button).isDisabled());await snap('pending');
  await click('#political-phase-continue');
  for(let i=0;i<3&&await visible('#political-close-confirm-modal');i++)await click('#political-close-execute');
  await l(notice).waitFor({state:'visible'});const text=await reports();assert.match(text,/本国遠征軍.*到着率/s);
  await l(width<800?'#mobile-dock button:last-child':'#next-month').waitFor({state:'visible'});
  assert.equal(await p.evaluate(()=>__phase2UI.getState().runtime_flow_phase),'COMMAND');
  const army=()=>p.evaluate(()=>__phase2UI.getState().field_armies.ARM_BRI_EXPEDITION);
  const arrived=await army();assert(arrived?.manpower>0);
  await restore('command');assert.deepEqual(await army(),arrived);
  await snap('map');assert.deepEqual(errors,[]);
  console.log('PASS browser',width,arrived.commander_id,arrived.location_city_id,arrived.manpower);
 }catch(e){console.error(errors);await snap('error');throw e;}finally{await p.close();}
}
const timeout=setTimeout(()=>{console.error('Browser check exceeded 90 seconds');process.exit(1);},90000);
(async()=>{
 const b=await chromium.launch({executablePath:process.env.BTS_CHROMIUM,args:['--mute-audio']});
 try{for(const [w,h] of [[1366,768],[390,844],[667,375]])await campaign(b,w,h);}
 finally{await b.close();clearTimeout(timeout);}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
