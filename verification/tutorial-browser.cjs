// Local development regression. No publication, no existing browser profile.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const shots = path.join(__dirname,'../validation/tutorial');
const url = process.env.BTS_TEST_URL || pathToFileURL(path.join(__dirname,'../index.html')).href;
const take = async (p,name) => {
  if (process.env.BTS_SCREENSHOTS!=='1') return;
  fs.mkdirSync(shots,{recursive:true});
  await p.screenshot({path:path.join(shots,name+'.png')});
};
async function run(browser,side,mode) {
  const p = await browser.newPage({viewport:{width:1366,height:768}});
  try {
    const errors = [];
    p.on('pageerror',e=>errors.push(String(e)));
    p.on('console',m=>{ if(/tutorial closed/i.test(m.text())) errors.push(m.text()); });
    p.on('requestfailed',r=>{if (/\.(png|css|js)(\?|$)/.test(r.url()) && r.failure()?.errorText!=='net::ERR_ABORTED') errors.push(r.url())});
    p.setDefaultTimeout(7000);
    const click = id => p.locator('#'+id).click();
    const step = id => p.waitForSelector('#bts-guide[open][data-step="'+id+'"]');
    const start = () => p.locator('[data-start-faction="'+side+'"]').click();
    const council = p.locator('#political-phase-modal'), report = p.locator('#adjutant-notice-modal');
    const snapshot = () => p.evaluate(()=>JSON.stringify([__phase2UI.getState(),__cityCommandUI.getState()]));
    await p.emulateMedia({reducedMotion:mode==='exit'?'reduce':'no-preference'});
    await p.goto(url);
    await p.locator('a[href="runtime/game.html"]').click();
    await start();
    const option = p.locator('#tutorial-opt-in');
    assert.equal(await option.isChecked(), false);
    await option.check();
    await click('opening-confirm-cancel');
    await start();
    assert.equal(await option.isChecked(),false);
    if (mode!=='normal') await option.check();
    if (mode==='full') await take(p,side+'-start');
    await click('opening-confirm-execute');
    if (mode==='exit') {
      await click('opening-return-title');
      await start();
      assert.equal(await option.isChecked(),false);
      await option.check(); await click('opening-confirm-execute');
    }
    for(let i=0;i<6;i++) await click('opening-next');
    await report.waitFor({state:'visible'});
    assert.equal(await p.locator('#bts-guide').count(),0);
    for(let i=0;i<8 && await report.isVisible();i++) await click('adjutant-notice-confirm');
    await council.waitFor({state:'visible'});
    // Force boundary results only in isolated pages. The full and supply
    // playthroughs use the unmodified campaign and the actual vote rolls.
    if (mode==='denied' || mode==='approved') await p.evaluate(mode=>{
      for(const bill of POLITICAL_PHASE_CONFIG.proposals.PATRIOT)
        if (['PAT_BUDGET_SMALL','PAT_GENERAL_DISPATCH','PAT_DUTCH_TRADE'].includes(bill.id))
          bill.base_approval=mode==='denied'?0:100;
    },mode);
    const before = await snapshot();
    if(mode!=='normal'){
      await step('welcome');
      await p.waitForFunction(()=>document.querySelector('#bts-guide img').naturalWidth>0);
      const greeting = await p.locator('#guide-copy').innerText();
      assert.match(greeting,/ンふぅ/);
      assert.match(greeting,side==='PATRIOT'?/自由を求める/:/本当は独立派/);
      assert(!await report.isVisible());
      const checkCentered = async () => {
        const panel = await p.locator('.guide-panel').boundingBox();
        const {width,height} = p.viewportSize();
        assert(Math.abs(panel.x+panel.width/2-width/2)<1 && Math.abs(panel.y+panel.height/2-height/2)<1);
        assert(panel.y>=0 && panel.x>=0);
        assert.equal(await p.locator('.guide-label').innerText(),'チュートリアル');
        assert(await p.locator(".guide-label svg").evaluate(el=>getComputedStyle(el).backgroundColor==="rgba(0, 0, 0, 0)"));
      };
      await checkCentered();
      if(mode==='full') await take(p,side+'-welcome');
      await p.setViewportSize({width:960,height:540});
      await checkCentered();
      await p.setViewportSize({width:1366,height:768});
      await p.keyboard.press('Escape'); await step('exit');
      await click('guide-back'); await step('welcome');
      await click('guide-next'); await step('purpose'); await click('guide-back'); await step('welcome');
      for (const id of ['purpose','chief','control','stars','recap','phases','agenda','votes','required','approval',side==='PATRIOT'?'select':'close']){
        await click('guide-next'); await step(id);
        if (['purpose','chief','control','recap'].includes(id)) await checkCentered();
        const words = {chief:'敵の総司令官', control:'100名以上', stars:'★100以上', recap:'敵の総司令官を倒す',
          agenda:'軍資金や物資', votes:side==='PATRIOT'?'4票':'0票', required:'1票', approval:'議会の信任', select:'選択',close:'本国議会を閉会'};
        assert(!(await p.locator('#guide-copy').innerText()).includes('**'));
        if (words[id]) {
          const terms = await p.locator('#guide-copy strong').evaluateAll(nodes=>nodes.map(n=>({
            word:n.textContent, bold:Number(getComputedStyle(n).fontWeight)>=700,
            distinct:getComputedStyle(n).color!==getComputedStyle(n.parentElement).color
          })));
          assert(terms.some(t=>t.word===words[id] && t.bold && t.distinct),id);
        }
        if(id==='phases'){
          assert.equal(await p.locator('#guide-progress').innerText(),'7 / 11');
          assert.deepEqual(await p.locator('#guide-copy strong').allTextContents(),['政治フェーズ','指令フェーズ','毎月']);
          assert.match(await p.locator('#guide-copy').innerText(),/3・6・9・12月/);
          if(mode==='full'){
            await take(p,side+'-phases');
            await click('guide-back'); await step('recap');
            await click('guide-next'); await step('phases');
          }
        }
        if(id==='select') assert.match(await p.locator('#guide-copy').innerText(),/第1案/);
        if(id==='agenda'){
          // A temporarily absent target must never block the next action.
          await p.evaluate(()=>document.querySelector('#pv-category-tabs').style.display='none');
          await p.waitForSelector('.guide-missing');
          await p.evaluate(()=>document.querySelector('#pv-category-tabs').style.removeProperty('display'));
          await p.waitForSelector('.guide-ring');
        }
        if(id==='votes'){
          assert.match(await p.locator('#guide-copy').innerText(),side==='PATRIOT'?/4票/:/0票/);
          await p.evaluate(()=>window.__politicalTabsUI.refresh());
        }
        if(id==='control') assert.match(await p.locator('#guide-copy').innerText(),/100名/);
        const budget = '[data-proposal="'+(side==='PATRIOT'?'PAT':'BRI')+'_BUDGET_SMALL"]';
        const target = {stars:'#pv-strategic',agenda:'#pv-category-tabs',votes:'#pv-votes',required:'.proposal-row:has('+budget+')',approval:'.proposal-row:has('+budget+') .proposal-chance',phases:'#political-phase-title',select:budget,close:'#political-phase-continue'}[id];
        if (target) {
          if(!['exit','full'].includes(mode)) continue;
          const sweep = await p.locator('.guide-sweep rect').evaluate(el=>el.getAnimations().map(a=>{
            const frames=a.effect.getKeyframes();
            return [a.effect.getTiming().iterations,parseFloat(frames.at(-1).strokeDashoffset),a.effect.getTiming().duration];
          }));
          assert.deepEqual(sweep, mode==='exit'?[]:[[1,-1000,1150]]);
          if(id==='stars' && mode==='full'){
            await p.waitForTimeout(1250);
            await p.evaluate(()=>window.dispatchEvent(new Event('resize')));
            await p.waitForTimeout(80);
            assert(await p.locator('.guide-sweep rect').evaluate(el=>!el.getAnimations().length && getComputedStyle(el).opacity==='0'));
          }
          for(const [width,height] of [[1366,768],[1920,1080],[1024,768],[960,540],[1366,768]]){
            await p.setViewportSize({width,height});
            await p.waitForTimeout(110);
            const result = await p.evaluate(selector=>{
              const ring = document.querySelector('.guide-ring'),panel = document.querySelector('.guide-panel').getBoundingClientRect();
              const r = ring.getBoundingClientRect(),t = document.querySelector(selector).getBoundingClientRect();
              return {aligned:!ring.hidden && getComputedStyle(ring).borderColor!==getComputedStyle(document.querySelector(".political-phase-card")).borderColor && Math.abs(r.left+7-t.left)<1 && Math.abs(r.top+7-t.top)<1 && Math.abs(r.width-t.width-14)<1 && (r.bottom<=panel.top || r.top>=panel.bottom),r,t,panel};
            },target);
            if(mode==='full' && (width===1366||width===960)) await take(p,side+'-'+id+'-'+width);
            const {r,panel} = result;
            assert(panel.top>=0 && panel.bottom<=height && Math.max(panel.top-r.bottom,r.top-panel.bottom)>15, id+' spacing');
            if(id!=='votes'){
              const middle=(height-panel.height)/2;
              const expected=panel.bottom<r.top?Math.min(middle,r.top-16-panel.height):Math.max(middle,r.bottom+16);
              assert(Math.abs(panel.top-expected)<1,id+' centered');
            }
            assert(result.aligned,side+' '+id+' '+width+' '+JSON.stringify(result));
          }
        }
        if(mode==='full' && id==='control') await take(p,side+'-control');
        if(mode==='exit' && id==='stars') break;
      }
      if(mode==='exit'){
        await click('guide-exit'); await step('exit'); await click('guide-next');
      }
    }
    assert.equal(await snapshot(),before);
    if (mode==='normal'||mode==='exit') {
      assert.equal(await p.locator('#bts-guide').count(),0);
      if(side==='PATRIOT'){
        await p.locator('[data-proposal=PAT_BUDGET_SMALL]').click();
        await click('proposal-detail-cancel');
      } else assert(await p.locator('[data-proposal=BRI_BUDGET_SMALL]').isDisabled());
      await click('political-phase-continue'); await click('political-close-cancel');
      assert(await council.isVisible());
    } else {
      const patriot=side==='PATRIOT';
      const state=()=>p.evaluate(()=>__phase2UI.getState());
      const proposal=p.locator('[data-proposal=PAT_BUDGET_SMALL]');
      const money=(await state()).factions[side].treasury;
      const city = () => p.evaluate(()=>__cityCommandUI.getState().cities[document.getElementById('proposal-target-select').value]);
      let destination;
      const checkAction=async (id,button)=>{
        await step(id);
        assert(!await p.locator('#guide-next').isVisible());
        for(const [width,height] of [[1366,768],[960,540]]) {
          await p.setViewportSize({width,height});
          await p.waitForTimeout(120);
          assert(await p.locator(button).evaluate(el=>{
            const r=el.getBoundingClientRect(),box=document.querySelector('.guide-ring').getBoundingClientRect();
            return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el &&
              box.left<=r.left && box.right>=r.right && box.top<=r.top && box.bottom>=r.bottom &&
              box.top>=0 && box.bottom<=innerHeight;
          }),id+' button obscured at '+width);
        }
        if(mode==='full'||mode==='supply') await take(p,side+'-'+id+'-action');
      };
      const dismissReports=async()=>{
        const titles=new Set();
        for(let i=0;i<10 && await report.isVisible();i++){
          await step('report');
          assert(!await p.locator('.guide-panel').isVisible());
          titles.add(await p.locator('#adjutant-notice-title').innerText());
          await click('adjutant-notice-confirm');
        }
        assert(!await report.isVisible());
        return [...titles];
      };
      const stop=async()=>{
        await click('guide-leave'); await step('exit'); await click('guide-next');
        assert.equal(await p.locator('#bts-guide').count(),0);
      };
      if(patriot) {
        await checkAction('select','[data-proposal=PAT_BUDGET_SMALL]');
        await click('political-phase-continue');
        assert(!(await p.locator('#political-close-confirm-modal').isVisible()));
        await proposal.click(); await checkAction('submit','#proposal-detail-submit');
        await click('guide-strip-back'); await step('select');
        assert.equal(await snapshot(),before);
        await proposal.click(); await step('submit');
        await click('guide-leave'); await step('exit'); await click('guide-back'); await step('submit');
        if(mode==='exitDetail'){
          await stop(); await click('proposal-detail-cancel');
          assert.equal(await snapshot(),before);
        } else {
          await click('proposal-detail-submit'); await step('report');
          const denied=mode==='denied', after=await state(), politics=after.political_phase;
          assert.equal(politics.proposal_count[side],1);
          assert.deepEqual(politics.proposal_ids_used[side],['PAT_BUDGET_SMALL']);
          assert.equal(politics.proposal_history.at(-1).approved,!denied);
          assert.equal(after.factions[side].treasury,money+(denied?0:300));
          if(mode==='exitReport'){
            await stop(); assert(await report.isVisible());
            for(let i=0;i<4&&await report.isVisible();i++) await click('adjutant-notice-confirm');
            assert(await council.isVisible());
            assert.equal((await state()).political_phase.proposal_count[side],1);
            assert(await proposal.isDisabled());
          } else {
            assert.deepEqual(await dismissReports(),['議案審議結果']);
            const personnel = '[data-category=PERSONNEL]', dispatch = '[data-proposal=PAT_GENERAL_DISPATCH]';
            const foreign = '[data-category=FOREIGN]', supply = '[data-category=SUPPLY]';
            const trade = '[data-foreign-proposal=PAT_DUTCH_TRADE]';
            const support = '[data-proposal=PAT_ADDITIONAL_MILITARY_SUPPORT_SMALL]';
            const copy = () => p.locator('#guide-copy').innerText();
            await checkAction('personnel',personnel);
            assert.match(await copy(),denied?/否決/:/可決.*3,000.*3,300.*良かったですねぇ/);
            assert.match(await copy(),/次の議案.*予備役の指揮官.*人事関連/s);
            if(denied) assert.doesNotMatch(await copy(),/良かった|増えました/);
            await p.locator(personnel).click(); await checkAction('dispatch',dispatch);
            await click('guide-back'); await step('personnel');
            await p.locator(personnel).click(); await step('dispatch');
            const first = await snapshot(), initial = politics.commander_reserves.PATRIOT.length;
            await p.locator(dispatch).click(); await step('submit');
            await click('guide-strip-back'); await step('dispatch');
            assert.equal(await snapshot(),first);
            await p.locator(dispatch).click(); await step('submit');
            await click('proposal-detail-submit');
            const notices = await dismissReports();
            await checkAction('choice',foreign); await checkAction('choice',supply);
            assert.match(await copy(),/最後の議案.*3議案まで.*対外国交渉.*軍需物資支援/s);
            const two = (await state()).political_phase, general = two.proposal_history.at(-1);
            assert.equal(two.proposal_count.PATRIOT,2);
            assert.equal(general.proposal_id,'PAT_GENERAL_DISPATCH');
            if(denied || mode==='approved') assert.equal(general.approved,!denied);
            assert.equal(two.commander_reserves.PATRIOT.length,initial+Number(general.approved));
            assert((await copy()).includes(two.commander_reserves.PATRIOT.length+'名'));
            if(general.approved) {
              assert(notices.includes(general.commander_event.title || '新任指揮官着任'));
              assert((await copy()).includes(general.commander_event.commander_name));
            } else assert.match(await copy(),/否決/);
            const second = await snapshot();
            await p.locator(personnel).click(); await step('choice');
            const supplies = mode==='supply';
            await p.locator(supplies?foreign:supply).click();
            await step(supplies?'foreign':'supply');
            await click('guide-back'); await step('choice');
            const third = supplies?support:trade, branch = supplies?'supply':'foreign';
            await p.locator(supplies?supply:foreign).click(); await checkAction(branch,third);
            await p.locator(third).click(); await step('submit');
            await click('guide-strip-back'); await step(branch);
            assert.equal(await snapshot(),second);
            await p.locator(third).click(); await checkAction('submit','#proposal-detail-submit');
            if(supplies) {
              const select = p.locator('#proposal-target-select');
              await select.click(); await p.keyboard.press('Escape'); await step('submit');
              await select.selectOption({index:1});
              destination = await city();
              assert.equal(destination.city_name,'プリマス');
              await take(p,'support-city');
            }
            await click('proposal-detail-submit'); await dismissReports(); await step('limit');
            const three=(await state()).political_phase, last=three.proposal_history.at(-1);
            assert.equal(three.proposal_count.PATRIOT,3);
            assert.deepEqual(three.proposal_ids_used.PATRIOT,['PAT_BUDGET_SMALL','PAT_GENERAL_DISPATCH',
              supplies?'PAT_ADDITIONAL_MILITARY_SUPPORT_SMALL':'PAT_DUTCH_TRADE']);
            if(denied || mode==='approved' || supplies) assert.equal(last.approved,!denied);
            if(!last.approved) assert.match(await copy(),/否決/);
            else if(supplies) assert((await copy()).includes(destination.city_name));
            else {
              assert.equal(last.foreign_effect.country,'NETHERLANDS');
              assert((await copy()).includes(last.foreign_effect.before+'から'+last.foreign_effect.after));
            }
            assert.match(await copy(),/3件提出済み.*残り0件.*今季はもう議案を出せません/);
            assert.doesNotMatch(await copy(),/大陸会議を閉会/);
            const counter = p.locator('#pv-proposal-prompt'), complete = await snapshot();
            assert.match(await counter.innerText(),/3\/3件提出済み・残り0件/);
            for(const [width,height] of [[1366,768],[960,540]]) {
              await p.setViewportSize({width,height});
              await p.waitForTimeout(155);
              assert(await counter.evaluate(el=>{
                const box=el.getBoundingClientRect(), r=document.querySelector('.guide-ring').getBoundingClientRect();
                const panel=document.querySelector('.guide-panel').getBoundingClientRect();
                return Math.abs(box.left-r.left-7)<1 && Math.abs(box.top-r.top-7)<1 &&
                  Math.abs(box.width+14-r.width)<1 && r.top>=0 && r.bottom+15<=panel.top && panel.bottom<=innerHeight;
              }), 'proposal counter '+width);
              await take(p,mode+'-limit-'+width);
            }
            await click('guide-next'); await step('close');
            assert.equal(await copy(),'「大陸会議を閉会」を押して、指令フェーズへ進みましょう。');
            assert.equal(await snapshot(),complete);
            console.log(mode,'reserves',initial,'->',two.commander_reserves.PATRIOT.length,last.effect_detail);
          }
        }
      } else {
        assert(await p.locator('[data-proposal=BRI_BUDGET_SMALL]').isDisabled());
        assert.equal((await state()).political_phase.proposal_count[side],0);
      }
      if(!['exitReport','exitDetail'].includes(mode)) {
        await checkAction('close','#political-phase-continue');
        const submitted=await snapshot();
        await click('political-phase-continue'); await checkAction('confirm','#political-close-execute');
        await click('political-close-cancel'); await step('close');
        assert.equal(await snapshot(),submitted);
        await click('political-phase-continue'); await step('confirm');
        if(mode==='exitConfirm'){
          await stop(); await click('political-close-cancel');
          assert(await council.isVisible()); assert.equal(await snapshot(),submitted);
        } else {
          for(let i=0;i<3 && await p.locator('#political-close-confirm-modal').isVisible();i++)
            await click('political-close-execute');
          await step('report');
          assert.equal((await state()).runtime_flow_phase,'COMMAND');
          assert.deepEqual(await dismissReports(),['今回の議会審議結果','指令フェーズ']);
          await step('command');
          assert.match(await p.locator('#guide-copy').innerText(), /政治フェーズ.*指令フェーズ/);
          await take(p,side+'-command'); await click('guide-next');
          assert(!await council.isVisible());
          assert.equal((await state()).political_phase.proposal_count[side],patriot?3:0);
          if(destination) {
            const actual=await city();
            assert.equal(actual.stockpile.FOOD,destination.stockpile.FOOD+450);
            assert.equal(actual.stockpile.MATERIALS,destination.stockpile.MATERIALS+150);
          }
          assert(await p.locator('#next-month').isEnabled());
          await step('cmd-count');
          if (['full','supply','denied','approved'].includes(mode)) await commandRun(p,side,mode,step,click,snapshot,take);
          else {
            await click('guide-exit'); await step('exit'); await click('guide-next');
          }
          await take(p,side+'-free');
        }
      }
    }
    assert.equal(await p.locator('#bts-guide').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS',side,mode);
  } finally {await p.close();}
}

async function commandRun(p,side,mode,step,click,snapshot,take){
  const state=()=>p.evaluate(()=>__phase2UI.getState());
  const counter=async n=>assert.equal((await state()).factions[side].commands_remaining,n);
  const initial=await state(), chief=Object.values(initial.field_armies).find(a=>a.faction===side&&initial.commanders[a.commander_id].role==='総司令官');
  const second=Object.values(initial.field_armies).find(a=>a.commander_id===(side==='PATRIOT'?'CMD_PAT_WARD':'CMD_BRI_DUNMORE'));
  const marker=a=>p.locator('.field-army-marker[data-army-id="'+a.id+'"]');
  const copy=()=>p.locator('#guide-copy').innerText();
  const ring=async (selector,label)=>{
    const loc=p.locator(selector);
    const result=await loc.evaluate(e=>{
      const r=e.getBoundingClientRect(),g=document.querySelector('.guide-ring'),b=g.getBoundingClientRect(), panel=document.querySelector('.guide-panel');
      const p=panel.getBoundingClientRect(), fits=b.left<=r.left&&b.right>=r.right&&b.top<=r.top&&b.bottom>=r.bottom&&b.top>=0&&b.left>=0&&b.bottom<=innerHeight+1&&b.right<=innerWidth+1;
      const overlap=!panel.hidden&&p.left<r.right&&p.right>r.left&&p.top<r.bottom&&p.bottom>r.top;
      return {ok:!g.hidden&&fits&&!overlap,hidden:g.hidden,fits,overlap,target:r.toJSON(),ring:b.toJSON(),panel:p.toJSON(),viewport:[innerWidth,innerHeight],scroll:[scrollX,scrollY]};
    });
    assert(result.ok,label+' ring bounds or panel overlap '+JSON.stringify(result));
  };
  const shot=async (stepName,target,small=true)=>{
    await p.setViewportSize({width:1366,height:768});
    await p.waitForTimeout(120);
    if(target)await ring(target,stepName+' 1366');
    await take(p,side+'-'+mode+'-'+stepName);
    if(small){
      await p.setViewportSize({width:960,height:540});await p.waitForTimeout(120);
      await take(p,side+'-'+mode+'-'+stepName+'-960');
      if(target)await ring(target,stepName+' 960');
      await p.setViewportSize({width:1366,height:768});await p.waitForTimeout(120);
    }
  };
  const confirmOrder=async (back)=>{
    await step('cmd-order-confirm');
    assert(!await p.locator('.guide-panel').isVisible());
    const before=await snapshot();
    await click('guide-strip-back'); await step(back);
    assert.equal(await snapshot(),before,'cancel must not run order');
  };
  await counter(3); await shot('count','#phase2-current');
  await click('guide-next'); await step('cmd-chief');
  await click('guide-back'); await step('cmd-count'); await click('guide-next'); await step('cmd-chief');
  await shot('chief','.field-army-marker[data-army-id="'+chief.id+'"]');
  // An unrelated command must be blocked during guided selection.
  const before=await snapshot();
  await p.locator('#next-month').click({force:true});
  assert.equal(await snapshot(),before); assert(!await p.locator('#routine-order-confirm').isVisible());
  await marker(chief).click(); await step('cmd-recruit');
  await click('guide-strip-back'); await step('cmd-chief');
  await marker(chief).click(); await step('cmd-recruit');
  assert.match(await p.locator('#commander-name').innerText(),new RegExp(initial.commanders[chief.commander_id].name));
  await p.locator('[data-army-action="REGULAR_RECRUITMENT"]').click(); await confirmOrder('cmd-recruit');
  await p.locator('[data-army-action="REGULAR_RECRUITMENT"]').click(); await step('cmd-order-confirm');
  await shot('recruit-confirm','#routine-order-execute');
  await click('routine-order-execute'); await step('cmd-recruit-result'); await counter(2);
  let s=await state();
  assert(s.field_armies[chief.id].manpower>chief.manpower);
  assert(s.field_armies[chief.id].acted_this_month);
  assert(s.action_log.some(a=>a.type==='ARMY_IMPROVED'&&a.army_id===chief.id&&a.improvement==='REGULAR_RECRUITMENT'));
  assert.match(await copy(),/2コマンド/); await shot('recruited','#army-manpower');
  await click('guide-next'); await step('cmd-recruit-close'); await click('army-modal-close'); await step('cmd-second');
  await shot('second','.field-army-marker[data-army-id="'+second.id+'"]');
  await marker(second).click(); await step('cmd-train');
  await p.locator('[data-army-action="TRAINING"]').click(); await confirmOrder('cmd-train');
  await p.locator('[data-army-action="TRAINING"]').click(); await step('cmd-order-confirm');
  await click('routine-order-execute'); await step('cmd-train-result'); await counter(1);
  s=await state(); assert(s.field_armies[second.id].training>second.training); assert(s.field_armies[second.id].acted_this_month);
  assert.match(await copy(),/1コマンド/); await shot('trained','#army-training');
  await click('guide-next'); await step('cmd-city'); await click('army-modal-close'); await step('cmd-form-map');
  await click('guide-next'); await step('cmd-form'); await click('guide-back'); await step('cmd-form-map'); await click('guide-next'); await step('cmd-form');
  await shot('formation','#field-army-formation-global');
  await click('field-army-formation-global'); await step('cmd-reserve');
  await click('guide-strip-back'); await step('cmd-form');
  await click('field-army-formation-global'); await step('cmd-reserve');
  const reserves=p.locator('#field-army-formation-commander');
  const options=await reserves.locator('option').count(); assert(options>0);
  await reserves.selectOption({index:options-1}); const chosen=await reserves.inputValue();
  await shot('reserve','#field-army-formation-confirm');
  await click('field-army-formation-confirm'); await confirmOrder('cmd-reserve');
  assert.equal(await reserves.inputValue(),chosen);
  await click('field-army-formation-confirm'); await step('cmd-order-confirm');
  await click('routine-order-execute'); await step('cmd-formed');
  assert.match(await copy(),/駐留中の将軍/);await shot('formed','#city-army-summary');
  await click('guide-next'); await step('cmd-zero'); await counter(0);
  s=await state(); const army=Object.values(s.field_armies).find(a=>a.commander_id===chosen);
  assert(army); assert.equal(army.location_city_id,side==='PATRIOT'?chief.location_city_id:second.location_city_id);
  assert.equal(army.manpower,1000); assert.equal(Object.keys(s.field_armies).length,Object.keys(initial.field_armies).length+1);
  assert(!s.political_phase.commander_reserves[side].some(c=>c.id===chosen));
  assert.equal(s.political_phase.commander_reserves[side].length,initial.political_phase.commander_reserves[side].length-1);
  assert.match(await copy(),/0／3/); assert.match(await p.locator('#phase2-current').innerText(),/0／3/);
  await shot('zero','#phase2-current');
  await click('guide-next'); await step('cmd-end'); await shot('end','#next-month');
  await click('next-month'); await step('cmd-end-confirm');
  await click('routine-order-cancel'); await step('cmd-end'); await counter(0);
  // Confirm month end. The game, not the tutorial, owns AI and any battle reports.
  await click('next-month'); await step('cmd-end-confirm');
  await click('routine-order-execute');
  await p.waitForFunction(()=>!document.querySelector('#bts-guide.command-lesson'));
  console.log('COMMAND PASS',side,mode,'3→2→1→0', 'recruit',chief.manpower,'→',s.field_armies[chief.id].manpower,
    'training',second.training,'→',s.field_armies[second.id].training,'formed',chosen,army.manpower,army.location_city_id);
  // The opponent may initiate battle and require human decisions before July.
  // Inspect the real flow, without bypassing the engine or injecting states.
  for(let i=0;i<160;i++){
    if(await p.locator('#bts-guide.battle-lesson').isVisible()) {
      await take(p,side+'-'+mode+'-'+await p.locator('#bts-guide').getAttribute('data-step'));
      await p.locator('#guide-next').click();continue;
    }
    const now=await state();
    if(now.calendar.month===7){console.log('JULY PASS',side,mode);return;}
    if(now.game_conclusion){console.log('GAME CONCLUDED',side,mode,JSON.stringify(now.game_conclusion));return;}
    for(const id of ['event-notification-confirm','adjutant-notice-confirm','battle-primary']){
      const b=p.locator('#'+id);
      if(await b.isVisible()&&await b.isEnabled()) { try{await b.click({timeout:1500});}catch(e){if(!await p.locator('#bts-guide.battle-lesson').isVisible())throw e;} break; }
    }
    await p.waitForTimeout(250);
  }
  console.log('MONTH FLOW',side,mode,JSON.stringify(await p.evaluate(()=>({
    calendar:__phase2UI.getState().calendar,
    dialogs:[...document.querySelectorAll('[id$="-modal"],[id$="-confirm"],[id$="-screen"]')].filter(e=>e.getClientRects().length).map(e=>e.id)
  }))));
  throw new Error('June month-end did not reach July within bounded UI playthrough');
}
(async()=>{
  const browser = await chromium.launch({executablePath:process.env.BTS_CHROMIUM||undefined,args:['--no-sandbox']});
  try {
    const cases = ['full','exit','normal'].flatMap(mode=>['PATRIOT','BRITISH'].map(side=>[side,mode]));
    cases.push(['PATRIOT','supply'],['PATRIOT','approved'],['PATRIOT','denied'],['PATRIOT','exitDetail'],['PATRIOT','exitReport'],['BRITISH','exitConfirm']);
    for(const [side,mode] of cases) {
      if(process.argv[2] && !process.argv.slice(2).includes(mode)) continue;
      await run(browser,side,mode);
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
