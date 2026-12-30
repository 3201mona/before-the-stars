// Run with Node + Playwright in an isolated profile. No live saves or network.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const url = pathToFileURL(path.resolve(__dirname,'../runtime/game.html')).href;
const warning = '今季の議案：州票不足のため提出できません';
async function test(browser,side) {
  const p = await browser.newPage({viewport:{width:side==='PATRIOT'?390:667,height:side==='PATRIOT'?844:375},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  p.setDefaultTimeout(6000);
  await p.route(/^https?:/,r=>r.abort());
  const errors = [];
  p.on('pageerror',e=>errors.push(e.message));
  const patriots=side==='PATRIOT', assembly=patriots?'大陸会議':'本国議会';
  const budget='[data-proposal="'+(patriots?'PAT':'BRI')+'_BUDGET_SMALL"]';
  const el=s=>p.locator(s), click=s=>el(s).tap(), wait=s=>el(s).waitFor({state:'visible'});
  const prompt=()=>el('#pv-proposal-prompt').innerText();
  const title=()=>el('#phase2-phase-title').innerText();
  const board=()=>p.evaluate(()=>{
    const s=__phase2UI.getState(), f=s.current_faction;
    return [s.runtime_flow_phase,f,s.calendar.month,__politicalPhaseUI.getSummary().votes[f],
      s.political_phase.proposal_count[f],s.factions[f].commands_remaining,s.factions[f].treasury];
  });
  const snap=async name=>{
    if(process.env.BTS_SCREENSHOTS!=='1')return;
    const dir=path.resolve(__dirname,'../validation/screens');
    fs.mkdirSync(dir,{recursive:true});
    await p.screenshot({path:path.join(dir,side+'-'+name+'.png')});
  };
  const reports=async()=>{
    const dialog=el('#adjutant-notice-modal');
    await wait('#adjutant-notice-modal');
    for(let n=0;n<16 && await dialog.isVisible();n++)await click('#adjutant-notice-confirm');
    assert(!await dialog.isVisible());
  };
  try {
    await p.goto(url);
    await click('[data-start-faction="'+side+'"]');
    await click('#opening-confirm-execute');
    for(let scene=0;scene<6;scene++)await click('#opening-next');
    await reports();

    await wait('#political-phase-modal');
    const before=await board();
    assert.deepEqual(before.slice(0,5),['POLITICAL',side,6,patriots?4:0,0]);
    assert.equal(await el('#pv-assembly-title').innerText(),assembly);
    assert.equal(await el(budget).isDisabled(),!patriots);
    if(!patriots)assert.equal(await prompt(),warning);
    await snap('m-council');
    const info='#mobile-dock button:first-child',next='#mobile-dock button:last-child';
    const size=async(width,height)=>{
      await p.setViewportSize({width,height});await p.waitForTimeout(230);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&innerWidth===visualViewport.width));
    };
    await click('#route-lens-open-political');
    await wait(next);assert.match(await el(next).innerText(),/議会へ戻る/);
    await click(info);
    assert(!await el('#next-month').isVisible());
    await click('[data-info-tab=state]');
    await click('[data-info-tab=naval]');
    await click('[data-info-tab=city]');
    await click('#route-lens-open-command');
    await snap('m-routes');
    await click(next);
    await wait('#political-phase-modal');
    assert.deepEqual(await board(),before);
    if(patriots){
      await click(budget);await snap('m-budget');await click('#proposal-detail-submit');
      await reports();assert.match(await prompt(),/1\/3件/);
    }
    await click('#political-phase-continue');await click('#political-close-cancel');
    await click('#political-phase-continue');
    for(let i=0;i<3 && await el('#political-close-confirm-modal').isVisible();i++)await click('#political-close-execute');
    await reports();await wait(next);
    const initial=await board();
    assert.equal(initial[0],'COMMAND');assert.equal(initial[5],3);
    const chief=await p.evaluate(side=>{
      const s=__phase2UI.getState();
      return Object.values(s.field_armies).find(a=>a.faction===side&&s.commanders[a.commander_id].role==='総司令官');
    },side);
    const flag='.field-army-marker[data-army-id="'+chief.id+'"]';
    for(const [w,h] of [[390,844],[844,390],[320,568],[360,740],[667,375],[375,667],[412,915],[915,412]]){
      await size(w,h);
      const map=await el('#strategy-map-scroll').boundingBox();
      const isVisible=await el(flag).evaluate(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))});
      assert(isVisible,side+' '+w+' chief');
      assert(Math.abs(map.height-(h-102))<=1&&map.width===w,w+' viewport');
      await snap('m-map'+w);
      await click(info);
      await wait('aside.panel');
      const dim=await el('aside.panel').evaluate(e=>[e.clientWidth,e.scrollWidth]);
      assert.equal(dim[0],dim[1]);
      console.log(side,w,h,'map',map.height,'panel',...dim);
      await snap('m-panel'+w);
      await click(info);
      await click('#board-tools button:first-child');
      const status=await el('#political-situation-window').boundingBox();
      assert(status.x>=0&&status.x+status.width<=w+1&&status.y+status.height<=map.y+map.height+1);
      await click('#board-tools button:last-child');await wait('#game-log-scroll');
      await click('#board-tools button:last-child');
    }
    await size(390,844);
    const coordinate=()=>el('#strategy-map-scroll').evaluate(e=>[e.scrollLeft,e.scrollTop]);
    await el('#strategy-map-scroll').evaluate(e=>{e.scrollLeft=25;e.scrollTop=130});
    await p.waitForTimeout(100);const moved=await coordinate();
    await click(info);await click('[data-info-tab=state]');await click('[data-info-tab=city]');await click(info);
    assert.deepEqual(await coordinate(),moved);
    await click('#mobile-date');await p.waitForTimeout(120);
    assert.notDeepEqual(await coordinate(),moved);
    await click(flag);
    await wait('#army-modal-close');
    for(const [w,h] of [[667,375],[360,740],[390,844]]){
      await size(w,h);await snap('m-army'+w);
      assert(await el('#field-army-modal .field-army-card').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'overflow in army '+w);
    }
    await click('[data-army-action=REGULAR_RECRUITMENT]');await wait('#routine-order-execute');
    await size(667,375);await p.waitForTimeout(900);await snap('m-confirm667');await click('#routine-order-cancel');
    assert.deepEqual(await board(),initial);
    await click('[data-army-action=REGULAR_RECRUITMENT]');await size(360,740);await p.waitForTimeout(1000);
    await snap('m-confirm360');await click('#routine-order-execute');
    await p.waitForFunction(id=>__phase2UI.getState().field_armies[id].acted_this_month,chief.id);
    assert.equal((await board())[5],2);
    await click('#army-modal-close');
    await click(next);await size(844,390);await click('#routine-order-cancel');
    assert.equal((await board())[5],2);
    await size(768,1024);assert(!await el(info).isVisible());assert(await el('#next-month').isVisible());
    await size(1366,768);assert(!await el('#board-tools').isVisible());assert(await el('#next-month').isVisible());
    await size(390,844);assert(await el(info).isVisible());
    assert.equal((await board())[5],2);

    const city=await el('#city-title').textContent();
    const tap=await p.evaluate(()=>{
      const b=document.getElementById('strategy-map-scroll').getBoundingClientRect();
      for(let y=b.top+150;y<b.bottom-80;y+=13)for(let x=32;x<b.right-32;x+=12){
        const node=document.elementFromPoint(x,y);
        if(node?.id?.startsWith('unit-') && node.dataset.name && node.dataset.name!==document.getElementById('city-title').textContent)
          return [x,y,node.dataset.name];
      }
    });
    assert(tap,'another city must be visible');
    await p.touchscreen.tap(tap[0],tap[1]);
    await p.waitForTimeout(170);
    assert.notEqual(await el('#city-title').textContent(),city);
    assert.equal(await el('#mobile-dock b').textContent(),await el('#city-title').textContent());
    await click(info);await snap('m-selected');await click(info);
    if(process.argv.includes('--month')){
      await click(next);await click('#routine-order-execute');
      for(let i=0;i<100;i++){
        const now=await board();
        if(now[2]===7)break;
        for(const modal of ['#event-notification-confirm','#adjutant-notice-confirm','#battle-primary']){
          const control=el(modal);
          if(await control.isVisible() && await control.isEnabled()){
            await control.tap({timeout:2200});break;
          }
        }
        await p.waitForTimeout(280);
      }
      assert.equal((await board())[2],7);
      await snap('m-july');
      console.log(side,'July');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',side);
  } catch(e) {await snap('error');throw e;}
  finally {await p.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.BTS_CHROMIUM||undefined,
    args:['--disable-background-networking','--disable-component-update','--disable-sync','--mute-audio']});
  try {for(const side of ['PATRIOT','BRITISH'])await test(browser,side);}
  finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
