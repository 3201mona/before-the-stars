'use strict';
// Controlled opening: real engine proposal/command results; optional July checkpoint; no UI.
const {ctx}=require('./stage3-battle-scenario.cjs'),vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
Object.defineProperty(ctx,'__pendingPoliticalProposalTarget',{configurable:true,get:()=>globalThis.__pendingPoliticalProposalTarget,set:v=>{globalThis.__pendingPoliticalProposalTarget=v;}});
globalThis.PHASE2_CONFIG=ctx.PHASE2_CONFIG;
globalThis.COMMANDER_SPECIAL_PORTRAITS_V0_77=ctx.COMMANDER_SPECIAL_PORTRAITS_V0_77;
for(const file of ['retreat_recovery_rule_v1.js','retreat_recovery_ai_guard_v1.js','continuation_battle_ai_v1.js','operation_campaign_ai_v1.js']){
 vm.runInContext(fs.readFileSync(__dirname+'/../runtime/'+file,'utf8'),ctx,{filename:file});
}
const E=ctx.ArmyPhase2Engine,B=ctx.BattleEngine,P=ctx.PoliticalPhaseEngine,N=ctx.NavalControlEngine;
const PC=ctx.POLITICAL_PHASE_CONFIG,FC=ctx.PHASE2_CONFIG,CC=ctx.CITY_COMMAND_CONFIG;
const clone=o=>JSON.parse(JSON.stringify(o));
const pat='PATRIOT',bri='BRITISH', ai=ctx.RoyalistAiTurn;
const opts=Object.fromEntries(process.argv.slice(2).map(x=>x.replace(/^--/,'').split('=')));
const seed=+opts.seed||11, supply=opts.bill==='supply';
let m=P.ensureState(clone(ctx.PHASE2_STATE_SEED),PC),c=clone(ctx.CITY_COMMAND_DATA);
m.random={algorithm:'mulberry32',initial_seed:seed,state:seed,calls:0};
m.player_faction=m.current_faction=pat;
const engine={army:E,battle:B,naval:N,political:P,phaseConfig:FC,politicalConfig:PC,cityConfig:CC};
function sync(){
 const troops=E.logisticsTroopsByCity(m),cons=E.logisticsConsumptionTroopsByCity(m,FC).totals||{};
 for(const [id,city] of Object.entries(c.cities)){
  city.politics.military_control=P.militaryControl(m,id,PC);
  city.garrison={...city.garrison,troops:Number(m.garrisons?.[id]?.manpower)||0};
  city.stationed_field_army_troops=troops[id]||0;
  city.stationed_field_army_consumption_troops=cons[id]||0;
 }
}
sync();m=P.openPoliticalPhase(m,c,PC).state;
const approved=[];
for(const id of ['PAT_BUDGET_SMALL','PAT_GENERAL_DISPATCH',supply?'PAT_ADDITIONAL_MILITARY_SUPPORT_SMALL':'PAT_DUTCH_TRADE']){
 if(id.includes('SUPPORT'))globalThis.__pendingPoliticalProposalTarget='MA_02';
 const out=P.submitProposal(m,c,pat,id,PC);m=out.state;approved.push(out.result.approved);
}
m=ai.politicalDecisions(m,c).state;
for(const f of [pat,bri]){const o=P.resolvePoliticalPhaseClose(m,c,f,PC,N);m=o.state;c=o.city_state||c;}
m.current_faction=pat;
if(!opts.pass) for(const [id,kind] of [['ARM_PAT_WASHINGTON','REGULAR_RECRUITMENT'],['ARM_PAT_WARD','TRAINING']]){
 const pos=m.field_armies[id].location_city_id,city=c.cities[pos];m.city_logistics[pos].material_stock=city.stockpile.MATERIALS;
 m=E.improveFieldArmy(m,id,kind,FC,city).state;city.stockpile.MATERIALS=m.city_logistics[pos].material_stock;
}
const reserve=m.political_phase.commander_reserves[pat][+opts.reserve||0];
if(!opts.pass){m=E.formFieldArmyFromReserve(m,'MA_02',reserve.id,FC).state;assert.equal(m.factions[pat].commands_remaining,0);}
m.current_faction=bri;sync();
const bos=m.field_armies.ARM_BRI_GAGE.location_city_id;
const stationed=()=>Object.values(m.field_armies).filter(a=>a.location_city_id===bos&&a.faction===bri&&a.manpower>0&&!a.battle_id);
const home=()=>({armies:stationed().map(a=>a.id),field:stationed().reduce((sum,a)=>sum+a.manpower,0),guard:m.garrisons[bos].manpower,control:P.militaryControl(m,bos,PC)});

// Same opening and both AI layers as the guided game. Only fixture variables change.
const fixture=opts.fixture||'standard';
if(fixture==='pressure'||fixture==='crisis'){
 const x=m.field_armies.ARM_PAT_WASHINGTON;
 x.manpower+=fixture==='pressure'?3800:9200;
}
if(fixture==='shortage'){
 c.cities[bos].stockpile.FOOD=100;
}
if(fixture==='weak'){
 for(const u of Object.values(m.field_armies))if(u.location_city_id==='MA_02')u.manpower=Math.round(u.manpower*.45);
}
if(opts.sea==='lost'){
 for(const z of Object.values(c.naval_control.zones))z.factors.PATRIOT.fleet+=24;
 c=N.recalculateAll(c,'1775-06','fixture').state;
}
if(opts.guard)m.garrisons[bos]={...m.garrisons[bos],faction:bri,manpower:Number(opts.guard)};
sync();
const opts0=ai.Crisis.buildSnapshot(clone(m),clone(c),bri);
const out={arrival:N.seaRouteProfile(c,"NORTH","CENTRAL",bri,"LANDING","1775-06").arrival_rate,fixture,seed,supply,approved,before:home(),threat:opts0.enemyToFriendlyPowerRatio,next:opts0.nextTurnEnemyToFriendlyPowerRatio,orders:[]};
if(opts.rank){
 const plan=ai.operationalCandidates(clone(m),clone(c));
 const rows=plan.candidates;
 out.mode=plan.profile?.[0]?.id;
 const select=r=>{const a=r.action,x=r.combat_value?.departure||r.departure||r.rescue_value?.departure,ex=x?.exchange;
 return {score:+r.score.toFixed(2),op:r.operation,city:a.target||a.city,n:a.ids?.length,ratio:x?.origin_ratio,penalty:x?.penalty,cost:ex?.cost,canHold:ex?.canHold,classification:ex?.classification};};
 out.ranked=rows.slice(0,6).map(select);
 out.landing=rows.filter(r=>r.action?.target==='VA_05'&&r.action.origin===bos&&r.action.ids.length===4).map(select);
}
// A5 can put a single emergency reinforcement before the first sortie.
const juneLimit=opts.full?3:opts.check&&fixture==='weak'?2:1;
for(let i=0;i<juneLimit;i++){
 sync();const a=ai.chooseAction(m,c);
 if(!a)break;
 const rec={army:a.army_id,tier:a.tier,type:a.type,origin:a.origin,target:a.target||a.city,units:a.ids,reason:a.strategic_reason,route:a.route};
 out.orders.push(rec);
 if(a.type==='ATTACK'){
  if(opts.check)assert(B.canCoordinateJointAttack(m,a.ids,a.leader),'illegal group');
  rec.men=a.ids.reduce((n,id)=>n+m.field_armies[id].manpower,0);
  const p=ai.prepareAttack(m,c,a,engine);m=p.state;
  rec.during=home();
  if(!opts.full)break;
  if(opts.defense==='withdraw'){
   const w=B.withdrawDefenderBeforeBattle(m,p.battle.id,c,E,FC);
   if(w.withdrawn){m=w.state;rec.outcome='withdrawn';rec.after=home();continue;}
  }
  const result=B.resolveBattle(m,p.battle.id,a.tactic||'normal_attack',c,FC,E,'hold_line');
  m=result.state;rec.outcome=result.resolution.band;
 }else if(a.type==='BATTLE_REINFORCEMENT'){m=B.reinforceBattle(m,a.battle_id,a.ids,c,E).state;}
 else if(a.type==='CONTINUE'||a.type==='BATTLE_WITHDRAW')break;
 else{const r=ai.executeNonBattle(m,c,a,engine);m=r.military||r.state;c=r.cities||c;}
 rec.after=home();
}
out.remaining=m.factions[bri].commands_remaining;
if(opts.full&&out.remaining===0){
 sync();
 const C=ctx.CityCommandEngine;
 m=P.evaluateMonthEnd(m,c,PC).state;
 const r=C.advanceMonth(c,CC); c=r.state;
 m=E.applyLogisticsShortageEffects(m,r.events).state;
 m=P.applyMonthlyShortageWarWill(m,c,r.events,PC).state;
 m=E.advanceMonth(m,FC);m.current_faction=pat;sync();
 c=N.recalculateAll(c,'1775-07','fixture').state;
 const snap=ai.Crisis.buildSnapshot(clone(m),clone(c),bri);
 out.july={home:home(),homeThreat:ai.Crisis.directThreat(m,c,bri,bos).ratio,hq:snap.hqCityId,threat:snap.enemyToFriendlyPowerRatio,emergency:snap.crisisTriggered};
}
if(opts.check){
 const first=out.orders[0];assert(first);if(opts.full)assert.equal(out.remaining,0);

 if(opts.sea==='lost'){assert(out.arrival<.7);assert(!out.orders.some(x=>x.route==='LANDING_ATTACK'&&x.origin===bos&&x.units.length===4));}
 else if(fixture==='standard'&&!opts.guard&&!opts.pass)assert(out.orders.every(x=>(x.after||x.during||out.before).field>0));
 else if(fixture==='pressure'){
  // A5: the southern crisis can consume an order first. Still require the pre-crisis pivot this month.
  assert(opts.full,'pressure test requires --full=1');
  assert(out.orders.some(x=>x.route==='LANDING_ATTACK'&&x.origin===bos&&x.units.length===4)
    &&out.mode!=='BREAKTHROUGH_CRISIS');
 }
 else if(fixture==='crisis')assert(first.route==='SEA_MOVE'&&first.units.length===4);
 else if(fixture==='weak'){
  // The weak-front test concerns how much of the Boston field force sorties.
  // Permit only the existing Norfolk relief first, with the entire HQ still home.
  const relief=first.type==='FORM'&&first.reason==='REINFORCE_ACTIVE_FRONT'&&first.target==='VA_04'&&first.after.field===out.before.field;
  const strike=out.orders[relief?1:0];
  assert(strike?.type==='ATTACK'&&strike.origin===bos&&strike.units.length>1&&strike.units.length<4);
  assert(strike.during.field>0&&strike.during.control===bri);
 }
}

if(opts.july&&out.july){
 const lee=Object.values(m.field_armies).find(x=>x.commander_id==='CMD_PAT_LEE'&&x.manpower>0&&!x.battle_id);
 out.july.lee=lee?.location_city_id??null; out.july.activePatriots=Object.values(m.field_armies).filter(x=>x.faction===pat).map(x=>[x.commander_id,x.location_city_id,x.manpower]);
 const city=lee?.location_city_id;
 if(city&&P.militaryControl(m,city,PC)===pat){
   m.city_logistics[city].material_stock=c.cities[city].stockpile.MATERIALS;
   for(let n=700;n>=100;n-=100){
    try{
     const g=E.formGarrison(m,city,pat,n,FC);
     m=g.state;c.cities[city].stockpile.MATERIALS=m.city_logistics[city].material_stock;
     out.july.guard=n;break;
    }catch(e){if(n===100)throw e;}
   }
 }
 if(opts.grow){
   const city=c.cities.MA_02;
   for(const id of ['ARM_PAT_WASHINGTON','ARM_PAT_GREENE']){
    m.city_logistics.MA_02.material_stock=city.stockpile.MATERIALS;
    m=E.improveFieldArmy(m,id,'REGULAR_RECRUITMENT',FC,city).state;
    city.stockpile.MATERIALS=m.city_logistics.MA_02.material_stock;
   }
   out.july.growth=true;
 }
 m.current_faction=bri;sync();out.july.response=[];
for(let i=0;i<(opts.full?3:1);i++){
 sync();const a=ai.chooseAction(m,c);
 if(!a)break;
 const rec={army:a.army_id,tier:a.tier,type:a.type,origin:a.origin,target:a.target||a.city,units:a.ids,reason:a.strategic_reason,route:a.route};
 out.july.response.push(rec);
 if(a.type==='ATTACK'){
  if(opts.check)assert(B.canCoordinateJointAttack(m,a.ids,a.leader),'illegal group');
  rec.men=a.ids.reduce((n,id)=>n+m.field_armies[id].manpower,0);
  const p=ai.prepareAttack(m,c,a,engine);m=p.state;
  rec.during=home();
  if(!opts.full)break;
  if(opts.defense==='withdraw'){
   const w=B.withdrawDefenderBeforeBattle(m,p.battle.id,c,E,FC);
   if(w.withdrawn){m=w.state;rec.outcome='withdrawn';rec.after=home();continue;}
  }
  const result=B.resolveBattle(m,p.battle.id,a.tactic||'normal_attack',c,FC,E,'hold_line');
  m=result.state;rec.outcome=result.resolution.band;
 }else if(a.type==='BATTLE_REINFORCEMENT'){m=B.reinforceBattle(m,a.battle_id,a.ids,c,E).state;}
 else if(a.type==='CONTINUE'||a.type==='BATTLE_WITHDRAW')break;
 else{const r=ai.executeNonBattle(m,c,a,engine);m=r.military||r.state;c=r.cities||c;}
 rec.after=home();
}

}
out.georgia=P.stateSummaries(c,PC).find(x=>x.colony_id==='GA');out.end=home();console.log(JSON.stringify(out));
