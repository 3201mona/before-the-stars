// Isolated design comparisons. The live bill is tested by expedition-regression.cjs.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {ctx}=require('./stage3-battle-scenario.cjs');
const {PoliticalPhaseEngine:P,POLITICAL_PHASE_CONFIG:C,NavalControlEngine:N,
 BattleEngine:B,PHASE2_CONFIG:G}=ctx;
const side='BRITISH',state=P.ensureState(ctx.PHASE2_STATE_SEED,C),politics=state.political_phase;
const pool=politics.dispatch_candidates[side].filter(a=>!a.diplomatic_link&&a.origin!=='MOHAWK');
const occupied=new Set([...Object.values(state.field_armies).map(a=>a.commander_id),
 ...politics.commander_reserves[side].map(a=>a.id)]);
assert(pool.length&&pool.every(a=>!occupied.has(a.id)));
console.log('normal pool / trial pool / reserves',politics.dispatch_candidates[side].length,pool.length,politics.commander_reserves[side].length);
// Exercise the threshold and the ordinary draw only. This stand-in goes to the
// reserve list, so its state must never be used to simulate arrival or combat.
const cfg=structuredClone(C),trial='BRI_TRIAL_DRAW';
cfg.proposals[side].push({...P.proposalById(side,'BRI_GENERAL_DISPATCH',C),id:trial,required_votes:4,base_approval:55});
const field=structuredClone(ctx.CITY_COMMAND_DATA),sample=structuredClone(state);
sample.political_phase.dispatch_candidates[side]=structuredClone(pool);
for(const city of Object.values(field.cities))city.politics.independence_support=['GA','SC','NC'].includes(city.parent_colony_id)?30:50;
const submit=(s,id=trial)=>P.submitProposal(s,field,side,id,cfg);
assert.equal(P.voteTally(field,cfg)[side],3);
assert.throws(()=>submit(sample),/STATE_VOTES_INSUFFICIENT/);
for(const city of Object.values(field.cities))if(city.parent_colony_id==='VA')city.politics.independence_support=30;
assert.equal(P.voteTally(field,cfg)[side],4);
let passed=0,both=0;
for(let seed=1;seed<=100;seed++){
 sample.random={algorithm:'mulberry32',initial_seed:seed,state:seed,calls:0};
 const first=submit(sample);assert.equal(first.result.chance,58);
 if(!first.result.approved)continue;
 passed++;const second=submit(first.state,'BRI_GENERAL_DISPATCH');
 if(!second.result.approved)continue;
 both++;const ids=second.state.political_phase.commander_reserves[side].map(x=>x.id);
 assert.equal(ids.length,politics.commander_reserves[side].length+2);
 assert.equal(new Set(ids).size,ids.length);
}
assert(passed>0&&passed<100&&both>0);console.log('trial draw approved / both approved (100 seeds)',passed,both);
const strength={morale:68,training:70,equipment:72};
function power(army,general){
 const fixture={field_armies:{unit:{...army,id:'unit',commander_id:general.id}},commanders:{[general.id]:general}};
 return B.basePower(B.forceSummary(fixture,['unit'],null,general.id,G.battle_engine,1,true),G.battle_engine);
}
const howe=state.field_armies.ARM_BRI_HOWE,reference=power(howe,state.commanders[howe.commander_id]);
function index(army){
 const v=pool.map(g=>100*power(army,g)/reference);
 return [Math.min(...v),v.reduce((a,b)=>a+b,0)/v.length,Math.max(...v)].map(x=>+x.toFixed(1));
}
console.log('power index min/mean/max, initial Howe = 100');
console.log('fresh 1000',index({manpower:G.field_army_formation.initial_manpower,...G.field_army_formation.initial_quality[side]}));
// Vary the fleet factors in isolated copies. Use the actual port selection and shipping
// of Regular Reinforcements as a proxy for arrivals, not its manpower credit.
function delivered(manpower,delta){
 const c=N.ensureState(structuredClone(ctx.CITY_COMMAND_DATA));
 for(const id of Object.keys(N.ZONES)){
  const gap=delta-N.zoneCalculation(c,id,'1775-06').difference;
  c.naval_control.zones[id].factors[gap>=0?'PATRIOT':'BRITISH'].fleet+=Math.abs(gap);
 }
 const queued=P.queueOverseasManpower(state,side,manpower,C);
 const e=P.resolvePoliticalPhaseClose(queued,c,side,C,N).events.find(x=>x.type==='OVERSEAS_MANPOWER_DELIVERED');
 assert.equal(e.arrived,Math.floor(manpower*C.overseas_supply.arrival_rates[e.stage.key]));
 return e;
}
for(const [size,base] of [[2500,60],[3000,55],[3500,45],[4000,55]]){
 const rates=C.trust_multipliers.map(t=>P.approvalChance({base_approval:base},t.level,C));
 const p=rates[3]/100;
 const sea=[-8,-3,0,3,8].map(d=>delivered(size,d));
 assert.equal(new Set(sea.map(e=>e.stage.key)).size,5);
 console.log(size,{approval:rates,atLeastOnce:[1,2,4].map(n=>+(100*(1-(1-p)**n)).toFixed(2)),
   arrivals:sea.map(e=>e.arrived),expectedContested:sea[2].arrived*p,
   repeatedYear:4*p*sea[2].arrived,fullPower:index({manpower:size,...strength}),
   contestedPower:index({manpower:sea[2].arrived,...strength})});
}
// Use the active browser's German force configuration for this comparison.
require('node:vm').runInContext(fs.readFileSync(require.resolve('../runtime/political_phase_runtime_patch_v0_72_commanders.js'),'utf8'),ctx);
const german=C.german_auxiliaries.full_force;
console.log('German full force',+(100*power(german,{id:'german',stats:german.stats})/reference).toFixed(1));
console.log('PASS isolated comparison, no campaign win-rate estimate');
