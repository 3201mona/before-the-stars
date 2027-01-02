'use strict';
// A reproducible engine-level AI-vs-AI campaign probe. This deliberately does
// NOT claim the complete DOM narration, event artwork, or save/load paths run.
// Every monthly checkpoint is emitted immediately and the runner is bounded.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {ctx}=require('./stage3-battle-scenario.cjs');
const vm=require('node:vm');
// The legacy harness loads UMD engines via require, but bundled AIs run in
// a separate VM. Bridge the browser-shared pending proposal target and
// globals so targeted domestic support / appointments are not silently skipped.
Object.defineProperty(ctx,'__pendingPoliticalProposalTarget',{configurable:true,get:()=>globalThis.__pendingPoliticalProposalTarget,set:v=>{globalThis.__pendingPoliticalProposalTarget=v;}});
globalThis.PHASE2_CONFIG=ctx.PHASE2_CONFIG;
globalThis.COMMANDER_SPECIAL_PORTRAITS_V0_77=ctx.COMMANDER_SPECIAL_PORTRAITS_V0_77;
const reliefProbe=process.argv.some(x=>x.startsWith('--relief='))?require('./crisis-relief-trial.cjs'):null;
if(reliefProbe)reliefProbe.install(ctx,()=>({Ai,engine,mode:opts.relief,record:relief.record}));
// Match the actual game.html AI wrapper order, not only the older core bundles.
for(const file of ['retreat_recovery_rule_v1.js','retreat_recovery_ai_guard_v1.js','continuation_battle_ai_v1.js','operation_campaign_ai_v1.js']){
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../runtime',file),'utf8'),ctx,{filename:file});
}
const Maintenance=require('../runtime/blockade_maintenance_controller_v1.js');
const E=ctx.ArmyPhase2Engine,B=ctx.BattleEngine,C=ctx.CityCommandEngine;
const P=ctx.PoliticalPhaseEngine,N=ctx.NavalControlEngine;
const PC=ctx.POLITICAL_PHASE_CONFIG,FC=ctx.PHASE2_CONFIG,CC=ctx.CITY_COMMAND_CONFIG;
const Marker=require('../runtime/battle_army_marker_model_v1.js');
const Route=require('../runtime/strategy_battle_map_model_v1.js');
const CommanderEvents=require('../runtime/commander_event_engine_v0_77_portraits.js');
const clone=o=>JSON.parse(JSON.stringify(o));
const factions=['PATRIOT','BRITISH'];
const other=f=>f==='PATRIOT'?'BRITISH':'PATRIOT';
const Ai={PATRIOT:ctx.PatriotAiTurn,BRITISH:ctx.RoyalistAiTurn};
const period=m=>`${m.calendar.year}-${String(m.calendar.month).padStart(2,'0')}`;
const number=(s,v)=>{const n=Number(v);return Number.isFinite(n)?n:0;};
const opts=Object.fromEntries(process.argv.slice(2).map(arg=>arg.replace(/^--/,'').split('=')));
const seed=number('seed',opts.seed)||11,player=opts.player||'PATRIOT';
assert(['PATRIOT','BRITISH'].includes(player),'invalid player');
const maxMonths=Math.min(60,Math.max(1,Math.trunc(number('months',opts.months)||24)));
const details=opts.details==='1';
const financeMode=opts.finance||'active';
assert(['active','off'].includes(financeMode),'invalid finance mode');
process.env.BTS_FINANCE_MODE=financeMode;
const financeProfile=opts.profile||'current';
require('./finance-balance-variants.cjs').load(financeProfile).attach(P,PC);
const reportDir=path.resolve(opts.out||path.join(__dirname,'results'));
fs.mkdirSync(reportDir,{recursive:true});
if(opts.drill){assert(player==='BRITISH','opening drill requires --player=BRITISH');opts.tag=opts.tag||opts.drill;}
const prefix=`beta10_campaign_${player.toLowerCase()}_seed${seed}${opts.tag?'_'+String(opts.tag).replace(/[^a-z0-9_-]/gi,''):''}`;
if(opts.lesson&&!reliefProbe)throw Error('--lesson requires --relief');
if(opts.july&&(!reliefProbe||opts.lesson!=='1'))throw Error('--july requires --relief and --lesson=1');
const checkpointPath=path.join(reportDir,`${prefix}.jsonl`);
const summaryPath=path.join(reportDir,`${prefix}_summary.json`);
const events=[];let failures=[],counts={},jointRankAttacks=[],battleStats={started:0,resolved:0,continued:0,routed:0,reinforced:0,withdrawn:0},invariantChecks=0;
let m=clone(ctx.PHASE2_STATE_SEED),c=clone(ctx.CITY_COMMAND_DATA);
m=P.ensureState(m,PC);m.random={algorithm:'mulberry32',initial_seed:seed,state:seed,calls:0};
m.player_faction=player;
let startMonth=0;
if(opts.resume){const snapshot=JSON.parse(fs.readFileSync(opts.resume,'utf8'));assert.equal(snapshot.player,player);assert.equal(snapshot.seed,seed);assert.equal(snapshot.finance_mode,financeMode);assert.equal(snapshot.finance_profile,'current');assert.equal(snapshot.m.political_phase?.staged_war_finance_v1?.history?.length||0,0,'resume must predate all grants');m=snapshot.m;c=snapshot.c;startMonth=snapshot.month;assert(Number.isInteger(startMonth)&&startMonth>=0);}
const engine={army:E,battle:B,naval:N,political:P,phaseConfig:FC,politicalConfig:PC,cityConfig:CC};
const relief=reliefProbe?.create(ctx,engine,opts,path.join(reportDir,prefix));
// Optional read-only sampling and the isolated, one-order experiment.
const normalScoring=opts.risk==='initial'?ctx.CommanderSurvivalPolicy.applyRows:null;
if(opts.risk){
 assert(['standard','equal','initial'].includes(opts.risk)&&!reliefProbe,'invalid risk trial');
 if(opts.risk==='equal'||normalScoring)require('./one-action-risk-trial.cjs').install(ctx,Ai,engine,bonus=>
  fs.appendFileSync(path.join(reportDir,prefix+'_bonus.jsonl'),JSON.stringify(bonus)+'\n'));
}
function recordFronts(){
 const battles=Object.values(m.battles||{}).filter(b=>!['resolved','withdrawn'].includes(b.status));
 const positions=Object.values(m.field_armies).filter(a=>a.manpower>0).map(a=>
  [a.faction,a.id,a.location_city_id,a.manpower,Marker.displayLocation(m,a).city_id]);
 const garrisons=Object.entries(m.garrisons||{}).filter(([,g])=>g?.manpower>0).map(([id,g])=>[g.faction,id,g.manpower]);
 return {positions,garrisons,battles:battles.map(b=>b.city_id),control:Object.fromEntries(
  Object.keys(c.cities).map(id=>[id,P.militaryControl(m,id,PC)]))};
}
function sync(){
 const troops=E.logisticsTroopsByCity(m),cons=E.logisticsConsumptionTroopsByCity(m,FC).totals||{};
 for(const [id,city] of Object.entries(c.cities)){
  city.politics.military_control=P.militaryControl(m,id,PC);
  city.garrison={...city.garrison,troops:Number(m.garrisons?.[id]?.manpower)||0};
  city.stationed_field_army_troops=troops[id]||0;
  city.stationed_field_army_consumption_troops=cons[id]||0;
 }
}
function observe(){
 let troops={PATRIOT:0,BRITISH:0},armies={PATRIOT:0,BRITISH:0},reserves={PATRIOT:0,BRITISH:0},occupied={PATRIOT:0,BRITISH:0};
 for(const a of Object.values(m.field_armies||{}))if(a?.manpower>0&&factions.includes(a.faction)){troops[a.faction]+=a.manpower;armies[a.faction]++;}
 for(const a of Object.values(m.commanders||{}))if(factions.includes(a.faction)&&!a.assigned_army_id&&!a.dead)reserves[a.faction]++;
 for(const [id,city] of Object.entries(c.cities)){
  const f=P.militaryControl(m,id,PC);if(occupied[f]!==undefined)occupied[f]++;
 }
 const support=Object.values(c.cities).map(x=>x.politics.independence_support);
 assert(support.every(x=>Number.isFinite(x)&&x>=0&&x<=100),'invalid city support');
 const average=Math.round(support.reduce((sum,x)=>sum+x,0)/support.length*100)/100;
 let star=null,vote=null;
 const s=P.strategicStars(c,m,PC);star={PATRIOT:s.PATRIOT,BRITISH:s.BRITISH,UNCLAIMED:s.UNCLAIMED};
 vote=P.voteTally(c,PC);
 return{period:period(m),support_city_counts:{PATRIOT:support.filter(x=>x>=58).length,NEUTRAL:support.filter(x=>x>=43&&x<58).length,BRITISH:support.filter(x=>x<43).length},support_mean:{PATRIOT:average,BRITISH:Math.round((100-average)*100)/100},...(details?{support_by_city:Object.fromEntries(Object.entries(c.cities).map(([id,x])=>[id,x.politics.independence_support]))}:{}),troops,armies,reserves,occupied,treasury:Object.fromEntries(factions.map(f=>[f,m.factions[f].treasury])),mobilizable:Object.fromEntries(factions.map(f=>[f,m.factions[f].mobilizable_manpower])),war_will:Object.fromEntries(factions.map(f=>[f,m.political_phase?.war_will_value?.[f]??null])),trust:Object.fromEntries(factions.map(f=>[f,m.political_phase?.trust_value?.[f]??null])),battles_active:Object.values(m.battles||{}).filter(b=>!['resolved','withdrawn'].includes(b.status)).length,votes:vote,star,national_budget:m.political_phase?.national_budget_value||null,diplomacy:m.political_phase?.foreign_intervention||null,german:m.political_phase?.german_auxiliaries||null,finance_grants:(m.political_phase?.staged_war_finance_v1?.history||[]).reduce((t,e)=>{t[e.faction]=(t[e.faction]||0)+e.amount;return t;},{PATRIOT:0,BRITISH:0})};
}
function validate(stage){
 const validation=E.validateState(m,Object.keys(c.cities));
 assert.ok(validation.passed,stage+' '+JSON.stringify(validation.errors));invariantChecks++;
 for(const city of Object.values(c.cities))for(const resource of ['FOOD','MATERIALS']){
  assert(Number.isFinite(city.stockpile[resource])&&city.stockpile[resource]>=0,stage+' invalid stockpile '+city.city_id+' '+resource);invariantChecks++;
 }
 const groups=Marker.markerGroups(m),displayed=Object.values(groups).flat().map(x=>x.army.id),seen=new Set(displayed),routes=Route.collectRoutes(m);
 assert.equal(displayed.length,seen.size,stage+' marker duplicated');invariantChecks++;
 for(const a of Object.values(m.field_armies||{})){
  if(Number(a.manpower)<=0)continue;
  const b=m.battles?.[a.battle_id],active=Boolean(b&&!['resolved','withdrawn'].includes(b.status));
  const city=active?b.city_id:a.location_city_id;
  assert.equal(Marker.displayLocation(m,a).city_id,city,stage+' location '+a.id);invariantChecks++;
  assert.ok((groups[city]||[]).some(r=>r.army.id===a.id),stage+' missing flag '+a.id);invariantChecks++;
 }
 for(const r of routes)if(r.battle_id){
  const b=m.battles[r.battle_id];assert.ok(b&&!['resolved','withdrawn'].includes(b.status),stage+' obsolete route');invariantChecks++;
 }
}
function battleAction(f,a){
 let p;if(a.type==='ATTACK'){
  const ids=a.ids||[],roles=ids.map(id=>m.commanders?.[m.field_armies?.[id]?.commander_id]?.role||null);
  p=Ai[f].prepareAttack(m,c,a,engine);
  if(ids.length>1&&!roles.some(role=>role==='総司令官'||role==='方面軍司令官'))jointRankAttacks.push({period:period(m),faction:f,origin:a.origin,target:a.target,ids,roles});
  m=p.state;battleStats.started++;}
 else {const b=m.battles[a.battle_id];if(!b)throw new Error('BATTLE_NOT_FOUND');p={state:m,battle:b};}
 const defender=other(p.battle.attacker_faction),decision=Ai[defender].defenseDecision?.(p,c)||{};
 if(decision.withdraw&&!p.battle.history?.length){
  const wd=B.withdrawDefenderBeforeBattle(m,p.battle.id,c,E,FC,decision.preferredRetreatCityId);
  if(wd.withdrawn){m=wd.state;battleStats.withdrawn++;return{status:'withdrawn',city:p.battle.city_id};}
 }
 if(p.battle.status==='awaiting_continuation'){m=B.continueBattle(m,p.battle.id,E).state;}
 let tactic=a.tactic||'normal_attack';
 const result=B.resolveBattle(m,p.battle.id,tactic,c,FC,E,decision.tactic||'hold_line');
 m=result.state;
 if(result.resolution.decisive)battleStats.resolved++;else battleStats.continued++;
 if(result.resolution.destroyed?.length)battleStats.routed+=result.resolution.destroyed.length;
 sync();
 return{status:result.resolution.band,city:p.battle.city_id,decisive:result.resolution.decisive,attacker_loss:result.resolution.attacker_loss,defender_loss:result.resolution.defender_loss};
}
const drill=opts.drill&&require('./opening-drill.cjs').create(opts.drill,path.join(reportDir,prefix+'_front.jsonl'),engine);
fs.writeFileSync(checkpointPath,''); // This test owns this seed-specific generated output.
function takeTurn(f){
 m.current_faction=f;
 const log=[];const start=Date.now();
 drill?.record(m,c,f+' start');
 let guard=0,failedActions=new Set(),ended=false;
 const limit=Math.min(24,Math.max(12,Object.keys(m.battles||{}).length*2+8));
 while(guard++<limit){
  sync();let a;
  try{a=f==='BRITISH'&&drill?.choose?drill.choose(m,c,Ai[f],log):Ai[f].chooseAction(m,c);}catch(e){failures.push({period:period(m),f,stage:'choose',error:String(e)});break;}
  if(!a){ended=true;break;}
  const key=JSON.stringify([a.type,a.ids,a.army_id,a.city,a.origin,a.target,a.battle_id,a.operation,a.tier]);
  if(failedActions.has(key)){failures.push({period:period(m),f,stage:'no_progress',type:a.type});break;}
  try{
   const before=m.factions[f].commands_remaining;
   const fundsBefore=m.factions[f].treasury;
   const trustBefore=m.political_phase?.trust_value?.[f],willBefore=m.political_phase?.war_will_value?.[f];
   const battleBefore=a.battle_id?JSON.stringify(m.battles[a.battle_id]):null;
   const cityBefore=a.city&&c.cities[a.city]?{support:c.cities[a.city].politics.independence_support,cooperation:c.cities[a.city].politics.public_cooperation}:null;
   let res;
   if(['ATTACK','CONTINUE'].includes(a.type))res=battleAction(f,a);
   else{res=Ai[f].executeNonBattle(m,c,a,engine);m=res.military||res.state;c=res.cities||c;}
   if(a.type==='BATTLE_REINFORCEMENT')battleStats.reinforced++;
   counts[a.type]=(counts[a.type]||0)+1;
   const cityAfter=a.city&&c.cities[a.city]?{support:c.cities[a.city].politics.independence_support,cooperation:c.cities[a.city].politics.public_cooperation}:null;
   drill?.record(m,c,f,a,res?.status);relief?.track(m,c,f,a);
   log.push({type:a.type,...(a.layer_link?{layer_link:a.layer_link}:{}),funds_before:fundsBefore,funds_after:m.factions[f].treasury,reason:a.strategic_reason||null,operational_reason:a.operational_reason||null,readiness:a.readiness_decision?.stage||null,trust_delta:(m.political_phase?.trust_value?.[f]??trustBefore)-trustBefore,war_will_delta:(m.political_phase?.war_will_value?.[f]??willBefore)-willBefore,...(details?{ids:(a.ids||[]).slice(0,20),battle_id:a.battle_id||null,blockers:(a.readiness_decision?.blockers||[]).slice(0,8)}:{}),origin:a.origin||null,target:a.target||a.city||null,route:a.route||null,result:res?.status||res?.kind||null,command_remaining:m.factions[f].commands_remaining,...(cityBefore&&cityAfter?{support_before:cityBefore.support,support_after:cityAfter.support,cooperation_before:cityBefore.cooperation,cooperation_after:cityAfter.cooperation}:{})});
   if(before===m.factions[f].commands_remaining&&!(a.battle_id&&battleBefore!==JSON.stringify(m.battles[a.battle_id]))){
    failures.push({period:period(m),f,stage:'no_progress',type:a.type});break;
   }
  }catch(e){failures.push({period:period(m),f,stage:'execute',type:a.type,target:a.target||a.city,error:String(e)});failedActions.add(key);if(failedActions.size>=3)break;}
 }
 if(!ended&&guard>limit)failures.push({period:period(m),f,stage:'turn_guard',limit});
 return{f,log,duration_ms:Date.now()-start,guard};
}
function monthly(){
 sync();
 m=P.evaluateMonthEnd(m,c,PC).state;
 let r=C.advanceMonth(c,CC);c=r.state;
 m=E.applyLogisticsShortageEffects(m,r.events).state;
 m=P.applyMonthlyShortageWarWill(m,c,r.events,PC).state;
 m=E.advanceMonth(m,FC);
 const special=CommanderEvents.processMonthOpening(m,c,PC);
 m=special.state;c=special.city_state||c;
 sync();
 const nav=Maintenance.monthStart(c,m,period(m),N,E);m=nav.military;c=nav.city;
 if(N.recalculateAll){const n=N.recalculateAll(c,period(m),'軍事支配・港湾網の変化');c=n.state;}
 return{shortages:r.events.filter(e=>(e.type||'').includes('SHORTAGE')).length};
}
function political(){
 if(!FC.time.political_months.includes(m.calendar.month))return[];
 const notices=[];
 try{const opening=P.openPoliticalPhase(m,c,PC);m=opening.state;notices.push({opening:Object.fromEntries(factions.map(f=>{const x=opening.opening_report[f];return[f,{stars_delta:x.strategic_stars_delta,votes_delta:x.state_votes_delta,trust_delta:x.trust_change,trust_battle:x.battle_trust_change,war_will_delta:x.war_will_change}];}))});}catch(e){failures.push({period:period(m),stage:'political_open',error:String(e)});return notices;}
 for(const f of relief?.lesson?[other(player)]:factions){try{const r=Ai[f].politicalDecisions(m,c);m=r.state||m;notices.push({f,proposals:(r.results||[]).map(x=>({id:x.proposal_id,approved:x.approved,grant:x.budget_effect?.military_funds_grant||0,finance_events:x.war_finance_events?.map(e=>({type:e.type,key:e.key,amount:e.amount}))||[]}))});}catch(e){failures.push({period:period(m),f,stage:'political',error:String(e)});}}
 for(const f of factions){try{const r=P.resolvePoliticalPhaseClose(m,c,f,PC,N);m=r.state;c=r.city_state||c;}catch(e){failures.push({period:period(m),f,stage:'political_close',error:String(e)});}}
 return notices;
}
sync();
if(opts.layers)require('./ai-layer-trial.cjs').install(ctx,opts.layers);
const startTime=Date.now();
for(let i=0;i<maxMonths;i++){
 if(i===1&&normalScoring)ctx.CommanderSurvivalPolicy.applyRows=normalScoring;
 const before=observe(),politics=political(),afterPolitics=observe(),actions=[];
 if(relief?.lesson&&!failures.length){
  if(opts.july&&m.calendar.month===7){
   m.current_faction=player;sync();
   const attack=relief.julyAttack(m,c),result=battleAction(player,attack);
   sync();relief.track(m,c,'response',attack);
   relief.record({event:'july',attack,result,lee:m.commanders.CMD_PAT_LEE.status,remaining:m.field_armies.ARM_PAT_LEE?.manpower??null});
  }else{({m,c}=relief.step(m,c));sync();relief.track(m,c,'lesson');}
 }
 for(const f of relief?.lesson?[other(player)]:[player,other(player)]){if(failures.length)break;actions.push(takeTurn(f));}
 sync();
 try{validate('end-'+period(m));}catch(e){failures.push({period:period(m),stage:'invariant',error:String(e)});}
 const fronts=opts.risk?recordFronts():null;
 drill?.record(m,c,'end');relief?.track(m,c,'end');
 const closed=failures.length||jointRankAttacks.length?{skipped:'failed prior stage'}:monthly(),after=observe();relief?.track(m,c,'next');
 try{validate('start-'+period(m));}catch(e){failures.push({period:period(m),stage:'invariant-after-month',error:String(e)});}
 const record={month:i+1+startMonth,...(opts.layers?{layers:opts.layers}:{}),...(fronts?{fronts,risk:opts.risk}:{}),before,afterPolitics,after,politics,actions,closed,failures_so_far:failures.length,elapsed_ms:Date.now()-startTime};
 fs.appendFileSync(checkpointPath,JSON.stringify(record)+'\n');
 console.log('CHECKPOINT',JSON.stringify({month:i+1+startMonth,period:after.period,player,seed,actions:actions.map(x=>({f:x.f,n:x.log.length,types:x.log.map(a=>a.type),duration_ms:x.duration_ms})),active_battles:after.battles_active,stars:after.star,failures:failures.length,elapsed_s:Math.round(record.elapsed_ms/1000)}));
 if(failures.length||jointRankAttacks.length)break;
 if(m.game_conclusion){console.log('GAME_CONCLUSION',JSON.stringify(m.game_conclusion));break;}
}
const completed=fs.readFileSync(checkpointPath,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse).filter(x=>!x.closed?.skipped).length;
if(opts['checkpoint-out']&&!failures.length&&!jointRankAttacks.length){const pathOut=opts['checkpoint-out'],tmp=pathOut+'.tmp';fs.writeFileSync(tmp,JSON.stringify({m,c,month:startMonth+completed,player,seed,finance_mode:financeMode,finance_profile:financeProfile}));fs.renameSync(tmp,pathOut);}
const result={finance_profile:financeProfile,start_month:startMonth,source_commit:opts.base||null,finance_mode:financeMode,...(relief?{relief:opts.relief,lesson:relief.lesson}:{}),mode:relief?'ENGINE_RELIEF_TRIAL':drill?'ENGINE_OPENING_DRILL':'ENGINE_ONLY_AI_VS_AI',drill:opts.drill,limitations:['Uses production engine modules including political phase and commander events, but DOM battle presentation, notifications, human-tactic choice and localStorage persistence are not simulated','Neither side is a human player; player flag only defines action order and UI role','Attacker uses selected tactic when supplied, otherwise normal attack; city opinion/UI battle side effects and full game conclusion flow are not guaranteed; blockade maintenance follows simulated player flag'],player,seed,requested_months:maxMonths,completed_months:completed,duration_ms:Date.now()-startTime,counts,battleStats,jointRankAttacks,invariantChecks,failures,last:observe(),checkpointPath};
fs.writeFileSync(summaryPath,JSON.stringify(result,null,2)+'\n');
console.log('SUMMARY',JSON.stringify(result));
if(failures.length)process.exitCode=2;
if(jointRankAttacks.length)process.exitCode=3;
