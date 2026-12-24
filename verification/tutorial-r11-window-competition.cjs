// Controller-level test: real game engines, simulated UI visibility/actions.
// Does not claim browser layout or native DOM event/animation verification.
'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const {ctx}=require('./stage3-battle-scenario.cjs');
const E=ctx.ArmyPhase2Engine,P=ctx.PoliticalPhaseEngine,F=ctx.PHASE2_CONFIG,C=ctx.POLITICAL_PHASE_CONFIG;
const clone=x=>JSON.parse(JSON.stringify(x)), read=f=>fs.readFileSync(__dirname+'/../runtime/'+f,'utf8');
function harness(side,month=6){
 let m=P.ensureState(clone(ctx.PHASE2_STATE_SEED),C),c=clone(ctx.CITY_COMMAND_DATA),selected='MA_02',page,root,painted=[],timers=[],observers=[],frames=[],storage=new Map(),nodes=new Map(),windowListeners={};
 m.player_faction=m.current_faction=side;m.calendar.month=month;m.runtime_flow_phase='COMMAND';m.factions[side].commands_remaining=3;
 function node(q){if(!nodes.has(q)){const n={q,hidden:false,disabled:false,dataset:{},listeners:{},style:{removeProperty(){}},classList:{contains(){return false},remove(){}},getClientRects(){return this.hidden?[]:[{}]},querySelector(){return node(q+' section')},querySelectorAll(){return[]},contains(e){return e===this},setAttribute(){},removeAttribute(){},focus(){},scrollTo(){},addEventListener(k,fn){this.listeners[k]=fn},dispatchEvent(){},click(){let blocked=false;windowListeners.click?.({target:this,preventDefault(){blocked=true},stopImmediatePropagation(){blocked=true}});if(blocked)return;this.onClick?.();this.listeners.click?.({target:this,detail:1});}};nodes.set(q,n)}return nodes.get(q)}
 const $=id=>id==='bts-guide'?root:node('#'+id);
 function hide(id,hidden=true){$(id).hidden=hidden}
 for(const id of ['army-action-confirm','opening-confirm-screen','opening-sequence-screen','stockpile-aid-modal','civil-action-modal','city-navigation-modal','official-save-dialog','abandonment-confirm-modal','patriot-turn','royalist-turn','field-army-modal','field-army-formation','routine-order-confirm','adjutant-notice-modal','event-notification-modal','battle-modal','opening-modal','major-event-modal','naval-operation-modal','opinion-command-modal','political-phase-modal','proposal-detail-modal','political-close-confirm-modal'])hide(id);
 node('.garrison-command').hidden=true;
 function createView(){root={open:true,listeners:{},contains:()=>false,close(){},remove(){root=null},addEventListener(k,fn){this.listeners[k]=fn}};return {root,panel:node('panel'),paint(p){page=p;painted.push(p)},layout(){}};}
 const env={window:null,console,AbortController,CSS:{escape:x=>x},Event:class{},MouseEvent:class{},document:{getElementById:$,querySelector:node},sessionStorage:{getItem:()=>side,removeItem(){}},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},setInterval(fn){timers.push(fn);return timers.length},clearInterval(){},requestAnimationFrame(fn){frames.push(fn);return frames.length},cancelAnimationFrame(){},ResizeObserver:class{observe(){}disconnect(){}},MutationObserver:class{constructor(fn){observers.push(fn)}observe(){}disconnect(){}},addEventListener(k,fn,opts){windowListeners[k]=fn;opts?.signal?.addEventListener('abort',()=>{if(windowListeners[k]===fn)delete windowListeners[k]})},__phase2UI:{getState:()=>m},__cityCommandUI:{getState:()=>c,getSelection:()=>({selectedId:selected}),selectCity:id=>{selected=id}},ArmyPhase2Engine:E,PoliticalPhaseEngine:P,PHASE2_CONFIG:F,POLITICAL_PHASE_CONFIG:C,CITY_COMMAND_DATA:c,BTSTutorial:{createView},__testView:createView};
 env.window=env;vm.createContext(env);
 function load(f,transform=s=>s){vm.runInContext(transform(read(f)),env,{filename:f});}
 function flush(){for(const f of observers)f();for(let i=0;frames.length&&i<10;i++){const list=frames.splice(0);for(const cb of list)cb();}for(const f of timers)f();}
 function click(id){assert(root,'guide missing');root.listeners.click({target:{id},detail:1});flush()}
 function step(id){assert.equal(page?.id,id)}
 function snapshot(){return JSON.stringify([m,c])}
 function regular(id,type){const city=c.cities[m.field_armies[id].location_city_id];m.city_logistics[city.city_id].material_stock=city.stockpile.MATERIALS;m=E.improveFieldArmy(m,id,type,F,city).state;}
 return {env,load,node,$,hide,flush,click,step,snapshot,regular,createView,get m(){return m},set m(v){m=v},get c(){return c},set c(v){c=v},get selected(){return selected},get page(){return page},get root(){return root},timers,painted,windowListeners};
}
const B=ctx.BattleEngine, results=[], opp=s=>s==='PATRIOT'?'BRITISH':'PATRIOT';
function pass(caseName,info={}){results.push({case:caseName,passed:true,...info});console.log('PASS',caseName,JSON.stringify(info));}
function fail(caseName,err){results.push({case:caseName,passed:false,error:err.message});console.log('FAIL',caseName,err.stack);}
function test(name,fn){try{const r=fn();pass(name,r)}catch(e){fail(name,e)}}
const target=s=>s==='PATRIOT'?'VA_05':'VA_04', army=s=>s==='PATRIOT'?'ARM_PAT_LEE':'ARM_BRI_DUNMORE';
const lesson=h=>{h.load('tutorial_strategy_v1.js');h.env.BTSStrategyLesson.enable(h.m.player_faction);h.flush();h.step('r9-intro');};
function attack(h,attacker,attackerId,city){h.m.current_faction=attacker;let a=h.m.field_armies[attackerId];let p=B.prepareBattle(h.m,{origin_city_id:a.location_city_id,city_id:city,attacker_army_ids:[a.id],leader_army_id:a.id,route_type:'LAND_ATTACK'},h.c,F);h.m=p.state;return p;}
function seven(h,side){h.m.calendar.month=7;h.m.player_faction=h.m.current_faction=side;h.m.runtime_flow_phase='COMMAND';h.m.factions[side].commands_remaining=3;}
function explainToWork(h){for(const id of ['map','control','stationed','garrison-explain']){h.click('guide-next');h.step('r9-'+id)}h.click('guide-next');}
function openGarrison(h){h.node('.garrison-command').hidden=false;h.flush();h.step('r9-garrison-input')}
function form(h){openGarrison(h);const city=h.selected,n=Number(h.$('garrison-troops').value);h.m.city_logistics[city].material_stock=h.c.cities[city].stockpile.MATERIALS; const stock=h.c.cities[city].stockpile.MATERIALS;const before=h.m.factions[h.m.player_faction].commands_remaining;const out=E.formGarrison(h.m,city,h.m.player_faction,n,F);h.m=out.state;h.c.cities[city].stockpile.MATERIALS=out.state.city_logistics[city].material_stock;h.node('.garrison-command').hidden=true;h.hide('adjutant-notice-modal',false);h.flush();h.step('r9-report');h.hide('adjutant-notice-modal');h.flush();h.step('r9-garrison-result');assert.match(h.page.text,new RegExp(String(h.m.garrisons[city].manpower)));assert.equal(h.m.factions[h.m.player_faction].commands_remaining,before-1);h.click('guide-next');h.step('r9-support');h.click('guide-next');h.step('r9-review');h.click('guide-next');h.step('r9-recap');h.click('guide-next');h.step('r9-farewell');h.click('guide-next');assert(!h.root);h.flush();assert(!h.root,'garrison guide repeat');return {city,n,stockSpent:stock-h.c.cities[city].stockpile.MATERIALS};}
for(const side of ['PATRIOT','BRITISH']){
 test(side+' enemy assault, real withdrawal, July fallback',()=>{
  const h=harness(side);const enemy=opp(side),city=target(side),dest=side==='PATRIOT'?'MD_03':'NC_04';
  const p=attack(h,enemy,army(enemy),city);
  const out=B.withdrawDefenderBeforeBattle(h.m,p.battle.id,h.c,E,F,dest);
  assert(out.withdrawn);h.m=out.state;assert.equal(E.militaryStatus(h.m,city).control,enemy);
  const retreat=h.m.field_armies[army(side)].location_city_id;assert.equal(retreat,dest);
  seven(h,side);lesson(h);const before=h.snapshot();explainToWork(h);h.step('r9-garrison');
  assert.equal(h.selected,dest);assert.equal(before,h.snapshot(),'guide modified gameplay');
  return {lost:city,retreat,...form(h)};
 });
 test(side+' July ongoing battle / no unsafe garrison',()=>{
  const h=harness(side);let p=attack(h,opp(side),army(opp(side)),target(side));
  seven(h,side);h.hide('battle-modal',false);h.load('tutorial_strategy_v1.js');h.env.BTSStrategyLesson.enable(side);h.flush();assert(!h.root,'guide overlaps with battle window');
  h.hide('battle-modal');h.flush();h.step('r9-intro');const before=h.snapshot();explainToWork(h);h.step('r9-unavailable');h.click('guide-next');assert(!h.root);assert.equal(h.snapshot(),before);return {city:target(side),status:p.battle.status};
 });
 test(side+' no feasible garrison (reserve/cost/stock limit), no command spent',()=>{
  const h=harness(side,7);h.m.factions[side].treasury=0;h.c.cities[target(side)].stockpile.MATERIALS=0;
  lesson(h);const before=h.snapshot();explainToWork(h);h.step('r9-unavailable');h.click('guide-next');assert(!h.root);assert.equal(h.snapshot(),before);
  return {commands:h.m.factions[side].commands_remaining};
 });
 test(side+' own offensive after earlier garrison / no tutorial resurrection',()=>{
  const h=harness(side,7);lesson(h);explainToWork(h);h.step('r9-garrison');const f=form(h);
  const p=attack(h,side,army(side),target(opp(side)));let out=B.withdrawDefenderBeforeBattle(h.m,p.battle.id,h.c,E,F);assert(out.withdrawn);h.m=out.state;h.flush();assert(!h.root);assert.equal(E.militaryStatus(h.m,target(opp(side))).control,side);
  return {garrison:f.city,captured:target(opp(side)),battle:p.battle.id};
 });
}
const GA='GA_04';
function stateGA(h){return P.stateSummaries(h.c,C).find(x=>x.colony_id==='GA')}
function work(h,side,id=GA,tier='LARGE'){h.m.current_faction=side;let o=E.executeOpinionCampaign(h.m,h.c,id,tier,F,null);h.m=o.state;h.c=o.city_state;return o.result;}
function august(h,n=3,funds=2200){h.m.calendar.month=8;h.m.current_faction=h.m.player_faction='BRITISH';h.m.factions.BRITISH.commands_remaining=n;h.m.factions.BRITISH.treasury=funds;}
function advanceVote(h){h.click('guide-next');h.step('r9-detail');h.click('guide-next');}
function fullOpinionFlow(h,expected){
 const before=stateGA(h).opinion,initial=h.m.factions.BRITISH.commands_remaining,spent=h.m.factions.BRITISH.treasury;
 // Production UI defaults to no commander when no friendly army, small tier.
 const modal=h.$('opinion-command-modal'),none=h.node('#opinion-commander-list button:last-child'),large=h.node('[data-opinion-tier="LARGE"]');
 h.$('opinion-commander-list').lastElementChild=none;
 let selectedNone=false,selectedLarge=false;
 none.classList.contains=x=>selectedNone;large.classList.contains=x=>selectedLarge;
 none.onClick=()=>selectedNone=true;large.onClick=()=>selectedLarge=true;
 h.$('opinion-cancel').onClick=()=>{modal.hidden=true;selectedNone=false;selectedLarge=false;};
 h.$('routine-order-cancel').onClick=()=>{h.hide('routine-order-confirm');modal.hidden=false};
 for(let i=0;i<expected;i++){
  h.step('r9-opinion');modal.hidden=false;h.flush();h.step('r9-none');none.click();h.flush();h.step('r9-large');large.click();h.flush();h.step('r9-opinion-confirm');
  // review/cancel before any spend, then reopen actual confirmation simulation
  const state=h.snapshot();modal.hidden=true;h.hide('routine-order-confirm',false);h.flush();h.step('r9-confirm');h.click('guide-strip-back');h.step('r9-opinion-confirm');assert.equal(h.snapshot(),state);modal.hidden=true;h.hide('routine-order-confirm',false);h.flush();h.step('r9-confirm');
  work(h,'BRITISH');h.hide('routine-order-confirm');h.hide('event-notification-modal',false);h.flush();h.step('r9-event-report');h.hide('event-notification-modal');h.flush();
  if(i+1<expected){h.step('r9-opinion-result');h.click('guide-next');selectedNone=false;selectedLarge=false;}
 }
 h.step('r9-vote');assert.equal(stateGA(h).vote,'BRITISH');h.click('guide-next');assert(!h.root);
 assert.equal(initial-h.m.factions.BRITISH.commands_remaining,expected);assert.equal(spent-h.m.factions.BRITISH.treasury,expected*700);
 // A later opposing propaganda can reverse a secured vote; current tally must be reported in September, not stale August claim.
 const gaAfter=stateGA(h).opinion;
 return {before,after:gaAfter,commands:expected,spent:expected*700};
}
test('BRITISH normal Georgia: 2 works, reporting and cancel',()=>{const h=harness('BRITISH',8);august(h);lesson(h);advanceVote(h);return fullOpinionFlow(h,2)});
test('Georgia Patriot campaign raises support; two royalist commands not enough',()=>{
 const h=harness('BRITISH',7);h.m.factions.PATRIOT.treasury=2200;h.m.factions.PATRIOT.commands_remaining=3;
 const a=work(h,'PATRIOT');const b=work(h,'PATRIOT');august(h);lesson(h);const prior=h.snapshot();advanceVote(h);h.step('r9-unavailable');h.click('guide-next');assert(!h.root);assert.equal(h.snapshot(),prior);
 return {patriotChanges:[a.support_change,b.support_change],stateOpinion:stateGA(h).opinion,commands:h.m.factions.BRITISH.commands_remaining};
});
test('Georgia already British vote through earlier campaigns',()=>{
 const h=harness('BRITISH',7);h.m.factions.BRITISH.treasury=2200;h.m.factions.BRITISH.commands_remaining=3;work(h,'BRITISH');work(h,'BRITISH');august(h);lesson(h);const prior=h.snapshot();advanceVote(h);h.step('r9-vote');h.click('guide-next');assert.equal(h.snapshot(),prior);assert(!h.root);
 return {stateOpinion:stateGA(h).opinion,commands:h.m.factions.BRITISH.commands_remaining};
});
test('Georgia previous work means one campaign sufficient',()=>{
 const h=harness('BRITISH',7);h.m.factions.BRITISH.commands_remaining=3;h.m.factions.BRITISH.treasury=2200;work(h,'BRITISH');august(h);lesson(h);advanceVote(h);return fullOpinionFlow(h,1)
});
test('Georgia insufficient resources (one command / cannot secure in two)',()=>{
 const h=harness('BRITISH',8);august(h,1,700);lesson(h);const prior=h.snapshot();advanceVote(h);h.step('r9-unavailable');h.click('guide-next');assert.equal(h.snapshot(),prior);assert(!h.root);return {commands:h.m.factions.BRITISH.commands_remaining,treasury:h.m.factions.BRITISH.treasury};
});
test('Georgia attacked and occupied by Patriot; reduced campaign effect',()=>{
 const h=harness('BRITISH',7);
 // Controlled scenario: deployed Patriot force in adjacent Georgia city.
 h.m.field_armies.ARM_PAT_LEE.location_city_id='GA_03';h.m.field_armies.ARM_BRI_DUNMORE.location_city_id=GA;const p=attack(h,'PATRIOT','ARM_PAT_LEE',GA);
 const o=B.withdrawDefenderBeforeBattle(h.m,p.battle.id,h.c,E,F,'SC_02');assert(o.withdrawn);h.m=o.state;
 assert.equal(E.militaryStatus(h.m,GA).control,'PATRIOT');
 august(h);const planBefore=h.snapshot();lesson(h);advanceVote(h);const plan=h.env.BTSStrategyLesson.opinionPlan(h.m,h.c,GA);assert.equal(h.snapshot(),planBefore);
 if(plan===-1){h.step('r9-unavailable');h.click('guide-next');assert(!h.root);return{control:'PATRIOT',plan,opinion:stateGA(h).opinion};}
 return{control:'PATRIOT',plan,...fullOpinionFlow(h,plan)};
});
test('Georgia August vote lost due to September Patriot counter-campaign; council shows latest',()=>{
 const h=harness('BRITISH',8);august(h);lesson(h);advanceVote(h);fullOpinionFlow(h,2);assert.equal(stateGA(h).vote,'BRITISH');
 h.m.factions.PATRIOT.treasury=2200;h.m.factions.PATRIOT.commands_remaining=3;work(h,'PATRIOT');work(h,'PATRIOT');assert.notEqual(stateGA(h).vote,'BRITISH');
 h.m.calendar.month=9;h.m.current_faction='BRITISH';h.m.runtime_flow_phase='POLITICAL';h.hide('political-phase-modal',false);h.flush();h.step('r9-council');
 const votes=P.voteTally(h.c,C).BRITISH;assert.match(h.page.text,new RegExp(votes+'票'));h.click('guide-next');assert(!h.root);h.flush();assert(!h.root);return{georgia:stateGA(h),votes};
});
test('Patriot August: no royalist tutorial after opponent propaganda',()=>{
 const h=harness('PATRIOT',8);h.m.factions.BRITISH.treasury=2200;h.m.factions.BRITISH.commands_remaining=3;work(h,'BRITISH');h.m.current_faction='PATRIOT';h.load('tutorial_strategy_v1.js');h.env.BTSStrategyLesson.enable('PATRIOT');h.flush();assert(!h.root);return {georgia:stateGA(h)};
});

const blockingWindows=['battle-modal','field-army-modal','field-army-formation','army-action-confirm','opening-confirm-screen','opening-sequence-screen','major-event-modal','naval-operation-modal','stockpile-aid-modal','civil-action-modal','city-navigation-modal','official-save-dialog','proposal-detail-modal','political-close-confirm-modal','abandonment-confirm-modal','patriot-turn','royalist-turn','event-notification-modal','adjutant-notice-modal','routine-order-confirm','opinion-command-modal'];
function enableBoth(h){h.load('tutorial_strategy_v1.js');h.load('tutorial_battle_v1.js');h.env.BTSBattleLesson.enable(h.m.player_faction);}
function battle(h,side){const en=side==='PATRIOT'?'ARM_BRI_HOWE':'ARM_PAT_GREENE',city=side==='PATRIOT'?'MA_02':'MA_03';const p=attack(h,opp(side),en,city);h.m.current_faction=side;return p;}
function clickNative(h){let blocked=false;h.windowListeners.click?.({target:h.$('battle-primary'),preventDefault(){blocked=true},stopImmediatePropagation(){blocked=true}});assert(!blocked,'native battle click suppressed');}
for(const side of ['PATRIOT','BRITISH']){
 test(side+' waits while opponent AI runs even with human current_faction',()=>{
  const h=harness(side,7);let running=true;h.env.__opponentAiTurnUI={isRunning:()=>running};enableBoth(h);const state=h.snapshot();h.flush();assert(!h.root);running=false;h.flush();h.step('r9-intro');assert.equal(state,h.snapshot());
 });
 test(side+' waits for all native windows before starting',()=>{
  for(const id of blockingWindows){const h=harness(side,7);h.hide(id,false);enableBoth(h);h.flush();assert(!h.root,id);h.hide(id);h.flush();h.step('r9-intro');}
  return {windows:blockingWindows.length};
 });
 test(side+' synchronous battle offer yields strategy capture and preserves first battle guide',()=>{
  const h=harness(side,7);enableBoth(h);h.flush();explainToWork(h);h.step('r9-garrison');const p=battle(h,side);
  let running=true;h.env.__opponentAiTurnUI={isRunning:()=>running};h.hide('battle-modal',false);
  // No timer or observer flush: battle offer must synchronously hand off.
  h.env.BTSBattleLesson.offer('defense',{faction:side,role:'defender',canWithdraw:true});h.step('battle-guide-forces');assert(!h.windowListeners.click);
  h.click('guide-next');h.step('battle-guide-defense');h.click('guide-next');assert(!h.root);
  clickNative(h);
  const out=B.withdrawDefenderBeforeBattle(h.m,p.battle.id,h.c,E,F);assert(out.withdrawn);h.m=out.state;h.m.current_faction=side;
  h.hide('battle-modal');h.flush();assert(!h.root,'AI still running');
  h.hide('event-notification-modal',false);running=false;h.flush();assert(!h.root,'report still open');
  h.hide('event-notification-modal');h.flush();h.step('r9-intro');explainToWork(h);h.step('r9-garrison');
 });
 test(side+' immediate native click/keyboard releases capture before polling even if battle lesson disabled',()=>{
  const h=harness(side,7);lesson(h);explainToWork(h);h.step('r9-garrison');h.hide('battle-modal',false);
  let blocked=false;h.windowListeners.keydown({key:'Enter',target:h.$('battle-primary'),preventDefault(){blocked=true},stopImmediatePropagation(){blocked=true}});assert(!blocked);assert(!h.root);clickNative(h);h.flush();assert(!h.root);h.hide('battle-modal');h.flush();h.step('r9-intro');
 });
 test(side+' native click releases capture and synchronous offer yields even without battle lesson eligibility',()=>{
  const h=harness(side,7);lesson(h);explainToWork(h);h.hide('battle-modal',false);clickNative(h);assert(!h.root);
  h.hide('battle-modal');h.flush();h.step('r9-intro');explainToWork(h);h.load('tutorial_battle_v1.js');h.hide('battle-modal',false);
  h.env.BTSBattleLesson.offer('defense',{faction:side,role:'defender',canWithdraw:true});assert(!h.root);assert(!h.windowListeners.click);clickNative(h);
  h.hide('battle-modal');h.flush();h.step('r9-intro');
 });
 test(side+' modal interruption during exit confirmation and observer-driven resume',()=>{
  const h=harness(side,7);lesson(h);h.click('guide-exit');h.step('exit');h.hide('stockpile-aid-modal',false);h.flush();assert(!h.root);h.hide('stockpile-aid-modal');h.flush();h.step('r9-intro');
 });
 test(side+' after interruption choose newly valid retreat city',()=>{
  const h=harness(side,7);lesson(h);explainToWork(h);h.hide('battle-modal',false);h.flush();assert(!h.root);
  const p=attack(h,opp(side),army(opp(side)),target(side)), out=B.withdrawDefenderBeforeBattle(h.m,p.battle.id,h.c,E,F,side==='PATRIOT'?'MD_03':'NC_04');assert(out.withdrawn);h.m=out.state;h.m.current_faction=side;h.hide('battle-modal');h.flush();h.step('r9-intro');
  explainToWork(h);h.step('r9-garrison');assert.equal(h.selected,side==='PATRIOT'?'MD_03':'NC_04');const f=form(h);return f;
 });
 test(side+' after completed garrison and interruption do not spend another command',()=>{
  const h=harness(side,7);lesson(h);explainToWork(h);openGarrison(h);
  const id=h.selected,n=Number(h.$('garrison-troops').value),stock=h.c.cities[id].stockpile.MATERIALS;
  h.m.city_logistics[id].material_stock=stock;h.m=E.formGarrison(h.m,id,side,n,F).state;h.c.cities[id].stockpile.MATERIALS=stock-n;h.node('.garrison-command').hidden=true;
  h.hide('battle-modal',false);h.flush();assert(!h.root);const snapshot=h.snapshot();h.hide('battle-modal');h.flush();h.step('r9-garrison-result');h.click('guide-next');h.step('r9-support');h.click('guide-next');h.step('r9-review');h.click('guide-next');h.step('r9-recap');h.click('guide-next');h.step('r9-farewell');h.click('guide-next');assert(!h.root);h.flush();assert(!h.root);assert.equal(h.snapshot(),snapshot);
 });
 test(side+' old July guide does not reopen next month',()=>{
  const h=harness(side,7);lesson(h);h.hide('battle-modal',false);h.flush();assert(!h.root);h.m.calendar.month=8;h.hide('battle-modal');h.flush();if(side==='BRITISH')h.step('r9-intro');else assert(!h.root);if(side==='BRITISH')assert.match(h.page.title,/州票/);
 });
}
test('BRITISH August interrupted after one work: only one additional campaign',()=>{
 const h=harness('BRITISH',8);august(h);lesson(h);advanceVote(h);work(h,'BRITISH');h.hide('battle-modal',false);h.flush();assert(!h.root);
 h.hide('battle-modal');h.flush();h.step('r9-opinion-result');h.click('guide-next');h.step('r9-opinion');const x=fullOpinionFlow(h,1);assert.equal(h.m.factions.BRITISH.commands_remaining,1);return x;
});
test('BRITISH August interrupted after two works and counterwork: do not ask for third',()=>{
 const h=harness('BRITISH',8);august(h,3,3000);lesson(h);advanceVote(h);work(h,'BRITISH');work(h,'BRITISH');h.hide('battle-modal',false);h.flush();assert(!h.root);
 h.m.factions.PATRIOT.commands_remaining=3;h.m.factions.PATRIOT.treasury=2200;work(h,'PATRIOT');work(h,'PATRIOT');h.m.current_faction='BRITISH';h.hide('battle-modal');h.flush();h.step('r9-opinion-result');const prior=h.snapshot();h.click('guide-next');h.step('r9-unavailable');h.click('guide-next');assert(!h.root);assert.equal(prior,h.snapshot());return {commands:h.m.factions.BRITISH.commands_remaining,ga:stateGA(h).opinion};
});
test('BRITISH September waits for proposal detail then displays current votes',()=>{
 const h=harness('BRITISH',9);h.m.runtime_flow_phase='POLITICAL';h.hide('political-phase-modal',false);h.hide('proposal-detail-modal',false);enableBoth(h);h.flush();assert(!h.root);h.hide('proposal-detail-modal');h.flush();h.step('r9-council');h.click('guide-next');assert(!h.root);
});
console.log('RESULT',results.filter(x=>x.passed).length+'/'+results.length);
if(results.some(x=>!x.passed))process.exitCode=1;
