'use strict';
const assert=require('node:assert/strict');
const {ctx}=require('./stage3-battle-scenario.cjs');
const {PoliticalPhaseEngine:P,POLITICAL_PHASE_CONFIG:PC,PatriotAiTurn:ai}=ctx;
const c=structuredClone(ctx.CITY_COMMAND_DATA);
const m=P.ensureState(structuredClone(ctx.PHASE2_STATE_SEED),PC);
m.player_faction='BRITISH';m.current_faction='PATRIOT';
function sync(){
 for(const [id,x] of Object.entries(c.cities))x.politics.military_control=P.militaryControl(m,id,PC);
}
// A2 is for normal planning only. Use the real candidate generator and orders.
sync();
const crisis=ai.operationalCandidates(structuredClone(m),structuredClone(c));
assert(crisis.lifecycle.breakthrough_crisis.active);
assert(!crisis.candidates.some(r=>r.front_plan||r.regional_review||r.relief));
for(const i of ['CLINTON','BURGOYNE'])m.field_armies['ARM_BRI_'+i].location_city_id='VA_04';
sync();
const z=ai.operationalCandidates(m,c);
assert(!z.lifecycle.breakthrough_crisis.active);
const orders=z.candidates.filter(r=>r.action.city==='MA_02'&&r.action.type==='IMPROVE');
for(const kind of ['REGULAR_RECRUITMENT','TRAINING']){
 const row=orders.find(r=>r.action.kind===kind);
 assert(row?.front_plan?.gain>0&&row.front_plan.delta>0);
}
assert(orders.some(r=>r.action.kind==='EQUIPMENT_PURCHASE'));
assert(orders.every(r=>r.action.kind!=='EQUIPMENT_PURCHASE'||!r.front_plan));
assert(z.candidates.some(r=>r.action.origin==='MA_02'&&r.front_plan?.delta<0));
const history=m.ai_strategy_state.PATRIOT.frontForecast;
assert.equal(history.id,'MA_02');
assert.equal(history.prior,null);
const copy=structuredClone(m);
copy.calendar.month++;
ai.operationalCandidates(copy,structuredClone(c));
assert.equal(copy.ai_strategy_state.PATRIOT.frontForecast.prior,history.pressure);
// A3. A smaller detachment can do the same job. Reject an inadmissible substitute.
m.field_armies.extra={...m.field_armies.ARM_PAT_SCHUYLER,id:'extra'};
const fronts=ai.regionalFronts(m,c);
assert.equal(fronts[0].id,'MA_02');
assert(fronts.slice(1).some(x=>x.id==='NY_02'));
for(const field of ['units','ring','zone']){
 const all=fronts.flatMap(x=>x[field]);assert.equal(all.length,new Set(all).size);
}
function moves(admissible){
 const row=(ids,score,pivot,ok)=>({score,action:{type:'MOVE',origin:'NY_02',target:'NY_03',ids,route:'MOVE'},
  departure:{origin_ratio:.6,target_ratio:.3,exchange:{months:5,canHold:1,pivot,forceShare:pivot?1:.36}},
  operational_readiness:{stage:'SUSTAINABLE',admissible:ok}});
 const rows=[row(['ARM_PAT_SCHUYLER','extra'],92,true,true),row(['extra'],84,false,admissible)];
 ai.regionalReview(m,c,rows);return rows[0];
}
assert.equal(moves(true).regional_review.mode,'KEEP_SCREEN');
assert.equal(moves(false).action.ids.length,2);
// Isolate the A5 adapter: recruitment is executable, training/equipment are not
// a one-command recruitment alternative. No scoring or execution on live state.
const modules={},mod={};
ctx.BTSInstallAIShared(modules,{env:{}});
const deps={
 './breakthrough_crisis_v2.js':{directThreat:s=>({origin:'attacker',ratio:s.held ? .70 : 1.4}),nextTurnThreat:()=>({ratio:.8})},
 './logistics_strategy_v1.js':{balanceFor:()=>({months:3})},
 '../runtime/political_phase_engine_v0_77_portraits.js':P,
 '../source_data/political_phase_config_v0_1.json':PC
};
modules['AI_OFFICIAL_CURRENT/front_review_v1.js'](id=>deps[id],mod,{});
for(const [f,id,list] of [
 ['PATRIOT','MA_02',orders],
 ['BRITISH','MA_03',['EQUIPMENT_PURCHASE','REGULAR_RECRUITMENT'].map(kind=>({action:{type:'RECRUIT',city:'MA_03',kind}}))]
]){
const rows=[{score:100,action:{type:'MOVE',origin:id,strategic_reason:'PRESERVE_THREATENED_FIELD_FORCE'}},
 ...list.map(r=>({score:99,action:{...r.action}}))];
const tried=[];
mod.exports(f).reviewMoves(m,c,rows,(state,cities,a)=>{
 tried.push(a.kind);state.held=true;state.factions[f].commands_remaining--;
 return {military:state,cities};
});
assert(tried.length>0&&tried.every(k=>k==='REGULAR_RECRUITMENT'));
assert(rows[0].relief?.credit>0);
assert.equal(m.held,undefined);
}
console.log('PASS shared A2/A3/A5: normal and crisis, front forecast, split force, legal recruitment, isolation');
