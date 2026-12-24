'use strict';
// Controlled opening: real engine proposal/command results; no July progression or UI.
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
const out={seed,supply,pass:!!opts.pass,rerank:opts.rerank||null,approved,reserve:reserve.name,before:home(),orders:[]};
if(opts.rank){
 const rows=ai.operationalCandidates(clone(m),clone(c)).candidates;
 console.error(JSON.stringify(rows.map(r=>({score:r.score,op:r.operation,a:r.action,combat:r.combat_value}))));
}
for(let i=0;i<(opts.full?3:1);i++){
 sync();
 // Isolated policy probe. Only re-rank current candidate lists; not the full AI wrapper.
 let a;
 if(opts.rerank){
  const rows=ai.operationalCandidates(m,c).candidates;
  const noCover=x=>x.origin===bos && ['ATTACK','MOVE'].includes(x.type) &&
    stationed().every(u=>x.ids.includes(u.id)) && (opts.rerank==='field'||m.garrisons[bos].manpower<100);
  const threatening=Object.values(m.field_armies).filter(u=>u.location_city_id==='MA_02'&&u.faction===pat).reduce((v,u)=>v+u.manpower,0);
  // Illustrative proxy ONLY: nearest front by raw manpower, not a game-rule threshold.
  const score=r=>{
   const x=r.action;
   if(x.origin!==bos||!['ATTACK','MOVE'].includes(x.type))return r.score;
   const remaining=stationed().filter(u=>!x.ids.includes(u.id)).reduce((v,u)=>v+u.manpower,0);
   if(opts.rerank==='screen'&&remaining===0)return -Infinity;
   if(opts.rerank==='cover'&&(remaining*1.30<threatening||x.ids.includes('ARM_BRI_GAGE')))return -Infinity;
   return r.score-(noCover(x)?60:0);
  };
  a=rows.filter(r=>score(r)>0).sort((x,y)=>score(y)-score(x))[0]?.action;
 }else a=ai.chooseAction(m,c);
 if(!a)break;
 const rec={type:a.type,origin:a.origin,target:a.target||a.city,units:a.ids,reason:a.strategic_reason,route:a.route};
 out.orders.push(rec);
 if(a.type==='ATTACK'){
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
console.log(JSON.stringify(out));
