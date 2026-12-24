'use strict';
// Real, isolated browser session. No player storage or game source changes.
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.wav':'audio/wav','.mp3':'audio/mpeg','.ogg':'audio/ogg'};
const server=http.createServer((req,res)=>{
 let file;try{file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));}catch{return res.writeHead(400).end();}
 if(!file.startsWith(root+path.sep)||file.includes(path.sep+'.git'+path.sep))return res.writeHead(403).end();
 fs.stat(file,(err,st)=>{if(err||!st.isFile())return res.writeHead(404).end();res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);});
});
const out=process.env.BTS_TEST_OUTPUT||path.join(root,'validation','routine');fs.mkdirSync(out,{recursive:true});
const opts=process.env.BTS_CHROMIUM?{executablePath:process.env.BTS_CHROMIUM}:fs.existsSync(chromium.executablePath())?{}:fs.existsSync('/usr/bin/chromium')?{executablePath:'/usr/bin/chromium'}:{};
const saveProjection=s=>({faction:s.military.player_faction,current:s.military.current_faction,phase:s.military.runtime_flow_phase,calendar:s.military.calendar,random:s.military.random,armies:s.military.field_armies,commanders:s.military.commanders,garrisons:s.military.garrisons,battles:s.military.battles,factions:s.military.factions,politics:s.military.political_phase,city:Object.fromEntries(Object.entries(s.city.cities).map(([id,c])=>[id,{politics:c.politics,stockpile:c.stockpile,damage:c.damage,naval:c.naval}])),topology:s.city.topology});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({headless:true,...opts,args:['--no-sandbox','--disable-dev-shm-usage']});
  for(const faction of ['PATRIOT','BRITISH']){
   const context=await browser.newContext({viewport:{width:1365,height:920}}),page=await context.newPage(),errors=[];
   page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:'+server.address().port+'/runtime/game.html',{waitUntil:'load'});
   await page.locator('[data-start-faction="'+faction+'"]').click();
   await page.locator('#opening-confirm-execute').click();
   for(let i=0;i<6;i++)await page.locator('#opening-next').click();
   await page.locator('#adjutant-notice-modal').waitFor({state:'visible'});
   await page.locator('#adjutant-notice-confirm').click();
   await page.waitForFunction(f=>window.BeforeTheStarsSaveSystem&&window.__phase2UI?.getState().player_faction===f, faction);
   if(process.env.BTS_SCREENSHOTS==='1')await page.screenshot({path:path.join(out,'council-'+faction+'.png')});
   const stored=await page.evaluate(async()=>{
    const sys=window.BeforeTheStarsSaveSystem;
    await sys.manualSave();const raw=localStorage.getItem(sys.keys.manual);
    if(!raw)throw Error('manual save was not stored');
    const valid=sys.parseSave(raw);
    const broken=JSON.parse(raw);broken.military.calendar.month=12;
    let rejected=false;try{sys.parseSave(JSON.stringify(broken));}catch(e){rejected=e.message==='SAVE_CHECKSUM_MISMATCH';}
    if(!rejected)throw Error('modified payload accepted');
    const m=window.__phase2UI.getState();m.factions[m.player_faction].treasury+=123;
    window.__phase2UI.setState(m);
    const c=JSON.parse(JSON.stringify(window.__cityCommandUI.getState()));
    const first=Object.keys(c.cities)[0];c.cities[first].stockpile.FOOD+=17;window.__cityCommandUI.setState(c);
    return valid;
   });
   assert.equal(stored.metadata.faction,faction);
   const pending=page.evaluate(()=>window.BeforeTheStarsSaveSystem.manualLoad());
   await page.locator('#official-save-confirm').click();await pending;
   const current=await page.evaluate(()=>window.BeforeTheStarsSaveSystem.buildSave('TEST'));
   assert.deepEqual(saveProjection(current),saveProjection(stored),'restoration of gameplay state '+faction);
   assert.deepEqual(errors,[],'game script errors '+faction);
   console.log('PASS',faction,'manual save/load, altered checksum rejected, gameplay state restored, isolated browser');
   if(process.env.BTS_SCREENSHOTS==='1')await page.screenshot({path:path.join(out,'restore-'+faction+'.png')});
   await context.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
