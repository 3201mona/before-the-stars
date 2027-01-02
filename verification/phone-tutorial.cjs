// Run node verification/phone-tutorial.cjs [PATRIOT|BRITISH] [7|8].
// Month fixtures isolate the July and August lessons. No month argument plays from the opening.
'use strict';
const {chromium}=require('playwright'),path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const url=require('node:url').pathToFileURL(path.resolve(__dirname,'../runtime/game.html')).href;
const dir=path.resolve(__dirname,'../validation/lesson'); fs.mkdirSync(dir,{recursive:true});
const shot=process.env.BTS_SCREENSHOTS==='1';
async function run(browser,side,month){
 const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 p.setDefaultTimeout(3700);
 const layout=[],errors=[],seen=new Set(),l=s=>p.locator(s),tap=async s=>l(s).first().tap(),vis=s=>l(s).first().isVisible(),delay=ms=>p.waitForTimeout(ms);
 const snap=id=>shot?p.screenshot({path:path.join(dir,side+'-'+id+'.png')}):null;
 p.on('pageerror',e=>errors.push(e.message)); p.on('console',m=>{if(/tutorial closed/i.test(m.text()))errors.push(m.text())});
 await p.route(/^https?:/,r=>r.abort());
 let last='',repeat=0;
 const volume=()=>p.evaluate(()=>{const s=__phase2UI.getState();return [s.calendar.month,s.runtime_flow_phase,s.factions[s.player_faction]?.commands_remaining]});
 const inspect=async(id,w,h)=>{
   await p.setViewportSize({width:w,height:h});await delay(180);
   const v=await p.evaluate(()=>{
    const root=document.querySelector('#bts-guide[open]');
    if(!root)return {};
    const e=s=>root.querySelector(s);
    const b=s=>{const r=e(s)?.getBoundingClientRect();return r?.width?[r.x,r.y,r.right,r.bottom].map(Math.round):null};
    const r=b('.guide-ring'),box=b('.guide-panel')||b('.guide-strip'),miss=b('.guide-missing');
    const over=r&&box&&box[0]<r[2]-4&&box[2]>r[0]+4&&box[1]<r[3]-4&&box[3]>r[1]+4;
    return {id:root.dataset.step,r,box,miss,over,hit:r?document.elementFromPoint((r[0]+r[2])/2,(r[1]+r[3])/2)?.outerHTML.slice(0,77):null};
   });
   if(v.id!==id)return;
   await snap(id+w);
   const outside=b=>b&&(b[0]<-2||b[1]<-2||b[2]>w+2||b[3]>h+2);
   if(v.miss||v.over||outside(v.r)||outside(v.box)||!v.box){layout.push([id,w]);console.log('LAYOUT',id,w,JSON.stringify(v));}
 };
 try{
  await p.goto(url);
  if(month){
    await p.evaluate(({side,month})=>{
      document.getElementById('game-start-screen').hidden=true;
      const m=structuredClone(__phase2UI.getState());m.calendar.month=month;m.runtime_flow_phase='COMMAND';m.current_faction=side;m.player_faction=side;
      __phase2UI.setState(m);BTSStrategyLesson.enable(side)
    },{side,month});await delay(700);
  }else{
    await tap('[data-start-faction="'+side+'"]');await tap('#tutorial-opt-in');
    for(let i=0;i<6;i++)await tap('#opening-next');
    await l('#adjutant-notice-modal').waitFor({state:'visible'});
    await tap('#adjutant-notice-confirm');
    if(side==='BRITISH'){
      assert.deepEqual(await l('.council-emphasis').allTextContents(),['様々な支援を求める','州票を獲得']);
      await snap('opening');await p.setViewportSize({width:667,height:375});await delay(170);await snap('opening667');await p.setViewportSize({width:390,height:844});
    }
  }
  let idle=0,advanceMonth=0;
  const controls={
   select:'[data-proposal=PAT_BUDGET_SMALL]',submit:'#proposal-detail-submit',personnel:'[data-category=PERSONNEL]',dispatch:'[data-proposal=PAT_GENERAL_DISPATCH]',choice:'[data-category=FOREIGN]',foreign:'[data-foreign-proposal=PAT_DUTCH_TRADE]',
   close:'#political-phase-continue',confirm:'#political-close-execute','cmd-chief':'[data-bts-tutorial-target]','cmd-second':'[data-bts-tutorial-target]',
   'cmd-recruit':'[data-army-action=REGULAR_RECRUITMENT]','cmd-train':'[data-army-action=TRAINING]',
   'cmd-recruit-close':'#army-modal-close','cmd-train-close':'#army-modal-close','cmd-city':'#army-modal-close','cmd-form':'#field-army-formation-global','cmd-reserve':'#field-army-formation-confirm',
   'cmd-order-confirm':'#routine-order-execute','cmd-end':'#next-month','cmd-end-confirm':'#routine-order-execute','cmd-report':'#adjutant-notice-confirm',
   'r9-military':'[data-command-category=military]','r9-garrison':'#garrison-command-global','r9-garrison-input':'#garrison-confirm','r9-confirm':'#routine-order-execute',
   'r9-civil':'[data-command-category=civil]','r9-opinion':'[data-command=OPINION]','r9-none':'#opinion-commander-list button:last-child','r9-large':'[data-opinion-tier=LARGE]',
   'r9-opinion-confirm':'#opinion-execute','r9-report':'#adjutant-notice-confirm','r9-event-report':'#event-notification-confirm'
  };
  for(let step=0;step<360;step++){
    await delay(160);
    const guide=await p.evaluate(()=>document.querySelector('#bts-guide[open]')?.dataset.step);
    if(guide){
      idle=0;
      if(last!==guide)console.log(side,guide,...await volume());
      repeat=last===guide?repeat+1:0;last=guide;
      assert(!guide.includes('unavailable')&&!guide.includes('blocked')&&repeat<7,guide+' stalled');
      if(!seen.has(guide)){
        seen.add(guide);
        const sizes=process.env.BTS_SMALL==='1'?[[320,568],[568,320]]:[[390,844],[667,375]];
        if (side==='PATRIOT'||month) sizes.reverse();
        for(const [w,h] of sizes)await inspect(guide,w,h);
      }
      const current=await p.evaluate(()=>document.querySelector('#bts-guide[open]')?.dataset.step);
      if(current!==guide)continue;
      const target=await vis('#guide-next')?'#guide-next':controls[guide];
      if(!target){
        const report=['#adjutant-notice-confirm','#political-close-execute','#event-notification-confirm'];
        let got=false;for(const s of report)if(await vis(s)){await tap(s);got=true;break;}
        assert(got,'missing control '+guide);continue;
      }
      if(guide==='cmd-reserve')await l('#field-army-formation-commander').selectOption({index:0});
      if(target==='#guide-next')await delay(300);
      if(!await vis(target)){
        await p.waitForFunction(id=>document.querySelector('#bts-guide[open]')?.dataset.step!==id,guide);
        continue;
      }
      // Ending a month can synchronously run the opposing AI before the tap returns.
      if(guide==='cmd-end-confirm')await l(target).first().tap({timeout:15000});
      else await tap(target);
      // Wait for the strategy lesson's polling tick before probing the next button.
      // A first tap may only finish the typewriter. Re-read report controls in the bounded loop.
      if(guide.startsWith('r9-') && target!=='#guide-next' && !guide.endsWith('-report')){
        await p.waitForFunction(id=>document.querySelector('#bts-guide[open]')?.dataset.step!==id,guide);
      }
      if(guide==='r9-council'||guide==='r9-farewell'&&side==='PATRIOT'||month===7&&guide==='r9-farewell'||month===8&&guide==='r9-vote'){
        await delay(250);assert(!await vis('#bts-guide[open]'));break;
      }
      continue;
    }
    let did=false;
    for(const s of ['#event-notification-confirm','#adjutant-notice-confirm','#battle-primary','#routine-order-execute','#political-close-execute']){
      if(await vis(s)&&await l(s).isEnabled()){await tap(s);did=true;break;}
    }
    if(!did){
      const [mo,phase]=await volume();
      if(side==='BRITISH'&&phase==='COMMAND'&&((mo===7&&seen.has('r9-farewell'))||(mo===8&&seen.has('r9-vote')))&&advanceMonth!==mo){
        advanceMonth=mo;await tap('#mobile-dock button:last-child');idle=0;
      }else if(++idle>95)throw Error('idle '+[last,mo,phase]);
    }else idle=0;
  }
  if(!month)assert(seen.has('cmd-end-confirm'));
  if(month!==8)assert(seen.has('r9-garrison-result')&&seen.has('r9-farewell'));
  if(side==='BRITISH'&&month!==7)assert(seen.has('r9-vote')&&(!!month||seen.has('r9-council')));
  assert.deepEqual(errors,[]);
  assert.deepEqual(layout,[]);
  console.log('PASS',side,month||'full');
 }catch(e){console.error('ERROR',last,errors,await volume());await snap('error');throw e}
 finally{await p.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.BTS_CHROMIUM,args:['--mute-audio']});
 try{for(const side of (process.argv[2]?[process.argv[2]]:['BRITISH','PATRIOT']))await run(browser,side,Number(process.argv[3])||0)}
 finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1})
