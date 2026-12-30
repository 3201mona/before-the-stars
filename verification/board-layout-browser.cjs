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
  const p = await browser.newPage({viewport:{width:side==='PATRIOT'?768:1024,height:side==='PATRIOT'?1024:768},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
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
  const check=async (month,votes)=>{
    await wait('#political-phase-modal');
    const before=await board();
    assert.deepEqual(before.slice(0,5),['POLITICAL',side,month,votes,0]);
    assert.equal(await prompt(),votes?'今季の議案：0/3件提出済み・残り3件':warning);
    assert.equal(await el(budget).isDisabled(),votes===0);
    assert.equal(await el('#pv-assembly-title').innerText(),assembly);
    assert.equal(await el('#political-phase-continue').innerText(),assembly+'を閉会');
    await snap('month-'+month);
    await click('#route-lens-open-political');
    await wait('#route-lens-return-political');
    assert((await title()).endsWith('政治フェーズ'));
    assert(!(await el('#next-month').isVisible()));
    if(month===6)await snap('map');
    await click('[data-info-tab=state]');
    await click('#route-lens-open-command');
    await click('[data-info-tab=city]');
    assert((await title()).endsWith('政治フェーズ'));
    await click('#route-lens-return-political');
    await wait('#political-phase-modal');
    assert.deepEqual(await board(),before);
    if(!votes)assert.equal(await prompt(),warning);
    console.log(side,month,votes,await prompt());
  };
  try {
    await p.goto(url);
    await click('[data-start-faction="'+side+'"]');
    await click('#opening-confirm-execute');
    for(let scene=0;scene<6;scene++)await click('#opening-next');
    await reports();

    await wait('#political-phase-modal');
    await p.setViewportSize({width:600,height:960});
    await p.waitForTimeout(200);
    await snap('council600');
    const councilRect=await el('.political-phase-card').boundingBox();
    assert(councilRect.x>0 && councilRect.x+councilRect.width<600);
    await click('#route-lens-open-political');
    await wait('#route-lens-return-political');
    await click('#route-lens-return-political');
    await wait('#political-phase-modal');
    await p.setViewportSize(patriots?{width:768,height:1024}:{width:1024,height:768});
    await p.waitForTimeout(220);
    await check(6,patriots?4:0);
    if(patriots){
      await click(budget);
      await click('#proposal-detail-submit');
      await reports();
      assert.match(await prompt(),/1\/3件提出済み・残り2件/);
    }
    await click('#political-phase-continue');
    for(let i=0;i<3 && await el('#political-close-confirm-modal').isVisible();i++)await click('#political-close-execute');
    await reports();
    await wait('#next-month');
    const initial=await board();
    assert.equal(initial[0],'COMMAND');
    assert((await title()).endsWith('指令フェーズ'));
    const size=async(width,height)=>{
      await p.setViewportSize({width,height});
      await p.waitForTimeout(200);
    };
    const badge='#board-tools button:first-child', log='#board-tools button:last-child';
    const boxes=()=>p.evaluate(()=>{
      const $=s=>document.querySelector(s);
      const b=s=>$(s).getBoundingClientRect().toJSON();
      return {vw:innerWidth,vh:innerHeight,dw:document.documentElement.scrollWidth,dh:document.documentElement.scrollHeight,
        map:b('#strategy-map-scroll'),hud:b('aside.panel'),btn:b('#next-month'),flag:b('.field-army-marker'),
        overflow:$('aside.panel').scrollWidth-$('aside.panel').clientWidth,
        bar:$('#board-tools').scrollWidth-$('#board-tools').clientWidth};
    });
    for(const [w,h,stack] of [[1024,768,0],[768,1024,1],[820,1180,1],[1180,820,0],
          [960,540,0],[600,960,1],[960,600,0],[720,540,0],[1024,1366,1],[912,1368,1],[1024,768,0]]){
      await size(w,h);
      const m=await boxes(), info=[w,h,JSON.stringify(m)].join(' ');
      await snap('board'+w+'x'+h);
      assert.equal(m.vw,w,info);
      assert(m.dw<=w+1 && m.dh<=h+1 && m.overflow<=1 && m.bar<=1,info);
      assert(m.map.width>=320 && m.map.height>=285 && m.flag.width>=22,info);
      assert(m.btn.right<=w && m.btn.bottom<=h && m.btn.height>=40,info);
      assert(stack?Math.abs(m.hud.top-m.map.bottom)<1:Math.abs(m.hud.left-m.map.right)<1,info);
      assert(!await el('#political-situation-window').isVisible());
      if(w===1024||w===768||w===600||w===720){
        await click(badge);
        const box=await el('#political-situation-window').boundingBox();
        assert(box&&box.x>=0 && box.y>=m.map.y && box.x+box.width<=m.map.right && box.y+box.height<=m.map.bottom,info);
        await click(log);
        assert(!await el('#political-situation-window').isVisible());
        assert(await el('#game-log-scroll').isVisible());
        assert(await el('#game-log-scroll').evaluate(e=>e.clientHeight>90&&Math.abs(e.scrollHeight-e.scrollTop-e.clientHeight)<2));
        await click(log);
        assert(!await el('#game-log').isVisible());
      }
    }
    assert(await el('#board-tools .board-brief b').first().innerText()===await el('#political-trust').textContent());
    for(const tab of ['state','naval','city']){
      await click('[data-info-tab='+tab+']');
      await wait('#'+tab+'-info');
      await snap('tab-'+tab);
    }
    assert.deepEqual(await board(),initial);
    // Pan a real SVG army into view, rotate, and check the actual hit target.
    const chief=await p.evaluate(side=>{
      const s=__phase2UI.getState();
      return Object.values(s.field_armies).find(a=>a.faction===side&&s.commanders[a.commander_id].role==='総司令官');
    },side);
    const flag='.field-army-marker[data-army-id="'+chief.id+'"]';
    await el(flag).evaluate(e=>e.scrollIntoView({block:'center',inline:'center'}));
    await p.waitForTimeout(150);
    await size(768,1024);
    assert(await el(flag).evaluate(e=>{
      const r=e.getBoundingClientRect();
      return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }));
    await click(flag);
    await wait('#commander-name');
    await snap('army-portrait');
    await click('[data-army-action="REGULAR_RECRUITMENT"]');
    await size(1024,768);
    await click('#routine-order-cancel');
    assert.deepEqual(await board(),initial);
    await click('[data-army-action="REGULAR_RECRUITMENT"]');
    await size(768,1024);
    await p.waitForTimeout(1000);
    await snap('recruit-portrait');
    await click('#routine-order-execute');
    await p.waitForFunction(id=>__phase2UI.getState().field_armies[id].acted_this_month,chief.id);
    assert.equal((await board())[5],initial[5]-1);
    await click('#army-modal-close');
    await click('#next-month');
    await size(1024,768);
    await click('#routine-order-cancel');
    assert.equal((await board())[5],initial[5]-1);
    for(const [w,h] of [[1366,768],[1280,800]]){
      await size(w,h);
      assert(!await el('#board-tools').isVisible());
      assert(await el('#political-situation-window').isVisible());
      assert(await el('#game-log').isVisible());
      await snap('base'+w);
    }
    await size(1024,768);
    assert(await el(badge).isVisible());
    assert.equal((await board())[5],initial[5]-1);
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
