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
  const p = await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce'});
  p.setDefaultTimeout(6000);
  await p.route(/^https?:/,r=>r.abort());
  const errors = [];
  p.on('pageerror',e=>errors.push(e.message));
  const patriots=side==='PATRIOT', assembly=patriots?'大陸会議':'本国議会';
  const budget='[data-proposal="'+(patriots?'PAT':'BRI')+'_BUDGET_SMALL"]';
  const el=s=>p.locator(s), click=s=>el(s).click(), wait=s=>el(s).waitFor({state:'visible'});
  const prompt=()=>el('#pv-proposal-prompt').innerText();
  const title=()=>el('#phase2-phase-title').innerText();
  const board=()=>p.evaluate(()=>{
    const s=__phase2UI.getState(), f=s.current_faction;
    return [s.runtime_flow_phase,f,s.calendar.month,__politicalPhaseUI.getSummary().votes[f],
      s.political_phase.proposal_count[f],s.factions[f].commands_remaining,s.factions[f].treasury];
  });
  const snap=async name=>{
    if(process.env.BTS_SCREENSHOTS!=='1')return;
    const dir=path.resolve(__dirname,'../validation/council');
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
    await check(6,patriots?4:0);
    if(patriots){
      await click(budget);
      await click('#proposal-detail-submit');
      await reports();
      assert.match(await prompt(),/1\/3件提出済み・残り2件/);
    }
    await click('#political-phase-continue');
    assert.equal(await el('#political-close-title').innerText(),assembly+'閉会の確認');
    await click('#political-close-cancel');
    await click('#political-phase-continue');
    await click('#political-close-execute');
    assert.equal(await el('#political-close-confirm-modal').isVisible(),false);
    await reports();
    await wait('#next-month');
    assert.equal((await board())[0],'COMMAND');
    assert((await title()).endsWith('指令フェーズ'));
    await snap('command');
    // Later councils are controlled fixtures. Use actual population-weighted tally.
    for(const [month,votes] of [[9,patriots?0:1],[12,patriots?1:0],[3,patriots?0:1]]){
      await p.evaluate(({month,votes,side})=>{
        const c=structuredClone(__cityCommandUI.getState());
        for(const city of Object.values(c.cities)){
          const own=votes && (city.parent_colony_id||city.state_id)==='GA';
          city.politics.independence_support=own?(side==='PATRIOT'?70:30):50;
        }
        __cityCommandUI.setState(c);
        const m=__phase2UI.getState();
        m.calendar.month=month;m.calendar.year=month===3?1776:1775;
        m.runtime_flow_phase='POLITICAL';
        __phase2UI.setState(m);
        __politicalPhaseUI.open();
      },{month,votes,side});
      await reports();
      await check(month,votes);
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
