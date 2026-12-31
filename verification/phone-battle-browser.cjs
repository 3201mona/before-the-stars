// Real Chromium regression, isolated campaign fixtures. No GitHub requests.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const {mk,tune,plans}=require('./stage3-battle-scenario.cjs');
const root=path.resolve(__dirname,'..');
fs.mkdirSync(path.join(root,'validation'),{recursive:true});
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.mp3':'audio/mpeg','.ogg':'audio/ogg'};
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
 if(!file.startsWith(root+path.sep)||file.includes(path.sep+'.git'+path.sep))return res.writeHead(403).end();
 fs.stat(file,(e,s)=>{if(e||!s.isFile())return res.writeHead(404).end();res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);});
});
async function run(browser,sc,mode){
 const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),errors=[];
 const {m,c}=mk(sc,454),defending=!['attack','landing','joint'].includes(mode);
 m.player_faction=defending?(sc.faction==='PATRIOT'?'BRITISH':'PATRIOT'):sc.faction;
 m.runtime_flow_phase='COMMAND';m.field_armies[sc.attacker].manpower=tune(sc,1.02).manpower;
 if(mode==='garrison')delete m.field_armies[sc.defender];
 if(mode==='no-route'){
  c.topology.edges=c.topology.edges.filter(e=>(e.a===sc.origin&&e.b===sc.target)||(e.b===sc.origin&&e.a===sc.target));
  c.cities[sc.target].geography.is_port=false;
 }
 const args={origin_city_id:sc.origin,city_id:sc.target,attacker_army_ids:[sc.attacker],leader_army_id:sc.attacker,route_type:'LAND_ATTACK'};
 if(mode==='landing'){
  args.route_type='LANDING_ATTACK';args.origin_city_id='RI_01';
  m.field_armies[sc.attacker].location_city_id=args.origin_city_id;
 }
 if(mode==='joint'){
  m.field_armies[sc.attackerHQ].location_city_id=sc.origin;
  m.field_armies[sc.enemyReinforcement].location_city_id=sc.target;
  args.attacker_army_ids.push(sc.attackerHQ);args.leader_army_id=sc.attackerHQ;
 }
 const guide=p.locator('#bts-guide.battle-lesson'),primary=p.locator('#battle-primary');
 p.on('pageerror',e=>errors.push(String(e)));p.on('console',e=>{if(/tutorial closed/i.test(e.text()))errors.push(e.text());});
 p.setDefaultTimeout(6000);
 const gameplay=()=>p.evaluate(()=>JSON.stringify([__phase2UI.getState(),__cityCommandUI.getState()]));
 const notices=async()=>{
   const event=p.locator('#event-notification-confirm');
   for(let i=0;i<10&&!await guide.isVisible()&&await event.isVisible();i++)await event.tap();
 };
 const ack=async id=>{
  await p.waitForSelector('#bts-guide[open][data-step="battle-guide-'+id+'"]');
   assert(!await p.locator('#event-notification-confirm').isVisible(),'report must not cover '+id);
  await p.waitForFunction(()=>document.querySelector('#bts-guide img').naturalWidth>0);
  const before=await gameplay();
  for(const [width,height] of [[390,844],[667,375]]){
   await p.setViewportSize({width,height});
   // The browser reports resize before the lesson's next layout frame.
   await p.waitForFunction(({width,height}) => {
     const ring=document.querySelector('#bts-guide .guide-ring')?.getBoundingClientRect();
     const panel=document.querySelector('#bts-guide .guide-panel')?.getBoundingClientRect();
     return innerWidth===width && innerHeight===height && ring?.width && panel?.width && ring.bottom<=panel.top+1 && ring.right<=width+1;
   },{width,height});
   const panel=await p.locator('#bts-guide .guide-panel').boundingBox(),ring=await p.locator('#bts-guide .guide-ring').boundingBox();
   if(!ring||!panel||ring.y+ring.height>panel.y+1){await p.screenshot({path:path.join(root,'validation/battle-error.png')});console.log(width,height,id,panel,ring);}
   assert(panel&&ring,id+' has visible panel and ring');
   assert(panel.x>=0&&panel.y>=0&&panel.x+panel.width<=width+1&&panel.y+panel.height<=height+1,id+' panel bounds');
   assert(ring.x>=-1&&ring.y>=-1&&ring.x+ring.width<=width+1&&ring.y+ring.height<=height+1,id+' ring bounds');
   assert(ring.y+ring.height<=panel.y+1,id+' no overlap');
   if(process.env.BTS_SCREENSHOTS==='1'){
    const dir=path.join(root,'validation/tutorial-battle');fs.mkdirSync(dir,{recursive:true});
    await p.screenshot({path:path.join(dir,sc.label+'-'+mode+'-'+id+'-'+width+'.png')});
   }
  }
  await p.setViewportSize({width:390,height:844});await p.waitForTimeout(340);await p.locator('#guide-next').tap();
  assert.equal(await gameplay(),before,'acknowledging guide must not change game state');
 };
 try{
  await p.goto('http://127.0.0.1:'+server.address().port+'/runtime/game.html');
  await p.evaluate(({m,c,args,defending})=>{
   // Explicit scenario setup only in the test page; actual render/resolve
   // and all later decisions use the production battle UI and engine.
   document.querySelector('#game-start-screen').hidden=true;
   __cityCommandUI.setState(c);__phase2UI.setState(m);BTSBattleLesson.enable(m.player_faction);
   if(args.route_type==='LANDING_ATTACK'){
    const later=__phase2UI.getState();later.calendar.year=1778;__phase2UI.setState(later);
   }
   if(defending){
    const prepared=BattleEngine.prepareBattle(__phase2UI.getState(),args,__cityCommandUI.getState(),PHASE2_CONFIG);
    __phase2UI.setState(prepared.state);__battleUI.beginDefense(prepared,()=>{},{alertPlayed:true});
   }else{
    // Controlled equal-strength encounter, no AI withdrawal before teaching.
    const ai=m.player_faction==='PATRIOT'?window.RoyalistAiTurn:window.PatriotAiTurn;
    if(ai)ai.defenseDecision=()=>({withdraw:false,tactic:'normal_attack'});
    __battleUI.beginAttack(args);
   }
  },{m,c,args,defending});
  await notices();
  if(defending){
   await guide.waitFor({state:'visible'});
   await ack('forces');await ack(mode==='garrison'?'garrison':'defense');
   await notices();
   if(mode==='no-route')assert(!await p.locator('#battle-secondary').isVisible());
   if(mode!=='garrison')await primary.tap();
  }else{
   await ack('forces');
   if(mode==='joint'){
    const meta=await p.locator('#battle-forces .battle-force-meta').allTextContents();
    assert(meta[0].includes((m.field_armies[sc.attacker].manpower+m.field_armies[sc.attackerHQ].manpower).toLocaleString('en-US')));
    assert(meta[1].includes('8,400')&&meta[1].includes('守備隊'));
   }
  }
  if(mode!=='garrison'){
   await ack('tactics');
   await notices();
   await p.locator('[data-battle-tactic="normal_attack"]').tap();
   await primary.tap(); // formation
  }
  // Native typewriter reports: advance only native controls, never dismiss a
  // tutorial by simulating a battle decision.
  for(let i=0;i<30&&!await guide.isVisible();i++){
   const event=p.locator('#event-notification-confirm');
   if(await event.isVisible())await event.tap();
   else if(await primary.isVisible() && !await primary.evaluate(e=>e.textContent.includes('戦闘を継続')))try{await primary.tap({timeout:800});}catch(e){if(!await guide.isVisible()&&!await event.isVisible())throw e;}
   await p.waitForTimeout(100);
  }
  await ack('result');
  if(await guide.isVisible())await ack(mode==='garrison'?'garrison-continuation':'continuation');
  assert(!await guide.isVisible());
  if(mode==='landing'){
   // A controlled fixture removes first the embarkation port, then all exits.
   const routes=await p.evaluate(({sc,args})=>{
    const s=__phase2UI.getState(),c=__cityCommandUI.getState(),b=s.battles[__battleUI.getBattleId()];
    const retreat=()=>BattleEngine.selectRetreatPlan(s,c,b,sc.faction,ArmyPhase2Engine,[sc.attacker],PHASE2_CONFIG.battle_engine)?.destination_city_id||null;
    const from=retreat();c.cities[args.origin_city_id].geography.is_port=false;c.topology.edges=[];
    const alt=retreat();for(const city of Object.values(c.cities))city.geography.is_port=false;
    __cityCommandUI.setState(c);return [from,alt,retreat()];
   },{sc,args});
   assert.equal(routes[0],args.origin_city_id);assert(routes[1]&&routes[1]!==routes[0]);assert.equal(routes[2],null);
   await notices();
   const before=await gameplay();await p.locator('#battle-secondary').tap();
   await p.waitForFunction(()=>document.querySelector('#battle-typewriter')?.textContent.includes('退路を確保できません'));
   assert.equal(await gameplay(),before);assert(!await p.locator('#battle-secondary').isVisible());
   assert.equal(await primary.textContent(),'戦闘を継続');
   if(process.env.BTS_SCREENSHOTS==='1')await p.screenshot({path:path.join(root,'validation/tutorial-battle/landing-blocked.png')});
   console.log('1778 landing retreat destinations',routes);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',sc.label,mode);
 }catch(e){await p.screenshot({path:path.join(root,'validation/battle-error.png')});throw e}finally{await p.close();}
}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.BTS_CHROMIUM||undefined,args:['--no-sandbox']});
  for(const sc of plans)for(const mode of ['attack','defense','no-route','garrison'])await run(browser,sc,mode);
  for(const mode of ['landing','joint'])await run(browser,plans[0],mode);
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
