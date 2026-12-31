// Real council rules, deterministic rolls, isolated military and port states.
'use strict';
const assert=require('node:assert/strict');
const {ctx}=require('./stage3-battle-scenario.cjs');
const {PoliticalPhaseEngine:P,POLITICAL_PHASE_CONFIG:C,NavalControlEngine:N}=ctx;
const B='BRITISH',id='BRI_EXPEDITION',army='ARM_BRI_EXPEDITION',general='BRI_GENERAL_DISPATCH';
const clone=x=>JSON.parse(JSON.stringify(x));
const submit=(m,c,key=id)=>P.submitProposal(m,c,B,key,C);
const close=(m,c)=>P.resolvePoliticalPhaseClose(m,c,B,C,N);
const next=(m,c)=>{
 const s=clone(m);s.calendar.month+=3;
 return P.openPoliticalPhase(s,c,C).state;
};
function fixture(votes=4,seed=7){
 const c=clone(ctx.CITY_COMMAND_DATA);
 for(const city of Object.values(c.cities))city.politics.independence_support=['GA','NC','SC','VA'].slice(0,votes).includes(city.parent_colony_id)?30:50;
 const m=P.openPoliticalPhase(clone(ctx.PHASE2_STATE_SEED),c,C).state;
 m.player_faction=B;m.current_faction=B;m.random.state=seed;
 assert.equal(P.voteTally(c,C).BRITISH,votes);
 return {m,c};
}
function blocked(m,c,re){
 const snapshot=JSON.stringify([m,c]);assert.throws(()=>submit(m,c),re);
 assert.equal(JSON.stringify([m,c]),snapshot);
}
const rule=P.proposalById(B,id,C);
assert.deepEqual([rule.required_votes,rule.amount,rule.base_approval],[4,4000,55]);
assert(!P.proposalById('PATRIOT',id,C));
assert.deepEqual(Array.from(C.trust_multipliers,t=>P.approvalChance(rule,t.level,C)),[69,63,58,55,41,25,11]);
{
 const {m,c}=fixture(3);blocked(m,c,/STATE_VOTES_INSUFFICIENT/);
}
{
 const {m,c}=fixture(4,1),out=submit(m,c);assert(!out.result.approved);
 assert.equal(out.state.random.calls,m.random.calls+1);
 assert.deepEqual(out.state.political_phase.dispatch_candidates,m.political_phase.dispatch_candidates);
 assert.deepEqual(out.state.political_phase.war_will_value,m.political_phase.war_will_value);
 blocked(out.state,c,/POLITICAL_PROPOSAL_ALREADY_USED/);
 const retry=next(close(out.state,c).state,c);retry.random.state=7;
 assert(submit(retry,c).result.approved);
}
{
 const {m,c}=fixture();
 m.political_phase.dispatch_candidates[B]=m.political_phase.dispatch_candidates[B].filter(a=>a.origin!=='AMERICAN');
 blocked(m,c,/DISPATCH_CANDIDATE_EMPTY/);
}
{
 const {m,c}=fixture(),best=P.expeditionPreview(m,c,C),city=c.cities[best.city_id];
 m.battles.busy={city_id:best.city_id,status:'awaiting_continuation'};
 const alt=P.expeditionPreview(m,c,C);assert(alt.city_id&&alt.city_id!==best.city_id);
 c.cities[alt.city_id].condition.damage_severity=3;
 blocked(m,c,/EXPEDITION_NO_PORT/);delete m.battles.busy;
 const approved=submit(m,c),commander=approved.result.expedition_commander;
 assert(approved.result.approved);assert(!approved.state.field_armies[army]);
 assert.equal(approved.state.political_phase.war_will_value[B],m.political_phase.war_will_value[B]-5);
 assert.deepEqual(approved.state.political_phase.commander_reserves,m.political_phase.commander_reserves);
 assert.equal(approved.state.political_phase.dispatch_candidates[B].length,20);
 assert(!approved.state.political_phase.dispatch_candidates[B].some(x=>x.id===commander.id));
 assert.equal(approved.state.political_phase.proposal_count[B],1);
 assert.equal(approved.state.random.calls,m.random.calls+2);
 city.naval.blockaded_by='PATRIOT';
 const delay=close(clone(approved.state),c);assert(delay.events.some(e=>e.type==='BRITISH_EXPEDITION_DELAYED'));
 assert(!delay.state.field_armies[army]);
 const resumed=next(clone(delay.state),c);blocked(resumed,c,/EXPEDITION_ALREADY_APPROVED/);
 city.naval.blockaded_by=null;
 const landed=close(resumed,c),a=landed.state.field_armies[army];
 assert.equal(a.commander_id,commander.id);assert.equal(a.location_city_id,city.city_id);
 assert.deepEqual(landed.state.random,resumed.random);
 assert.deepEqual(landed.state.political_phase.war_will_value,resumed.political_phase.war_will_value);
 assert.equal(landed.state.commanders[commander.id].assigned_army_id,army);
 assert(!close(clone(landed.state),c).events.some(e=>e.type==='BRITISH_EXPEDITION_ARRIVED'));
 delete landed.state.field_armies[army];delete landed.state.commanders[commander.id];
 const later=next(clone(landed.state),c);
 blocked(later,c,/EXPEDITION_ALREADY_APPROVED/);assert(!close(later,c).state.field_armies[army]);
}
console.log('PASS gate, rejection, retry, unavailable candidates, ports, blockade, deferral, reload, loss');
for(const [delta,arrived] of [[-8,4000],[-3,3600],[0,3000],[3,2200],[8,1400]]){
 const {m,c}=fixture();
 for(const zone of Object.keys(N.ZONES)){
  const diff=delta-N.zoneCalculation(c,zone,'1775-06').difference;
  c.naval_control.zones[zone].factors[diff>=0?'PATRIOT':B].fleet+=Math.abs(diff);
 }
 const preview=P.expeditionPreview(m,c,C),before=clone(c.cities[preview.city_id].politics);
 const out=close(submit(m,c).state,c),a=out.state.field_armies[army];
 assert.equal(preview.arrived,arrived);assert.equal(a.manpower,arrived);assert.equal(a.location_city_id,preview.city_id);
 assert.deepEqual([a.morale,a.training,a.equipment,a.acted_this_month],[68,70,72,false]);
 assert.deepEqual(c.cities[preview.city_id].politics,before);
 assert.deepEqual(out.state.factions[B],m.factions[B]);
 assert.equal(out.state.political_phase.german_auxiliaries[B],m.political_phase.german_auxiliaries[B]);
}
console.log('PASS all five naval stages, no extra cash, commands, manpower, civic or diplomatic effects');
{
 const {m,c}=fixture(),selected=new Set();let joint=0;
 for(let seed=1;seed<=120;seed++){
  m.random.state=seed;const first=submit(m,c);if(!first.result.approved)continue;
  const leader=first.result.expedition_commander;assert.equal(leader.origin,'AMERICAN');selected.add(leader.id);
  const second=submit(first.state,c,general);if(!second.result.approved)continue;
  joint++;assert(!second.state.political_phase.commander_reserves[B].some(x=>x.id===leader.id));
 }
 assert.equal(selected.size,16);assert(joint>0);console.log('PASS distinct candidates',selected.size,'dual approvals',joint);
}
Object.defineProperty(ctx,'__pendingPoliticalProposalTarget',{configurable:true,get:()=>globalThis.__pendingPoliticalProposalTarget,set:v=>globalThis.__pendingPoliticalProposalTarget=v});
{
 const {m,c}=fixture();const plan=s=>ctx.RoyalistAiTurn.politicalDecisions(s,c).results.map(r=>r.proposal_id);
 assert(plan(m).includes(id));
 const done=next(close(submit(m,c).state,c).state,c);assert(!plan(done).includes(id));
 for(const city of Object.values(c.cities))city.naval.blockaded_by='PATRIOT';
 assert(!plan(m).includes(id));
}
console.log('PASS AI considers eligible expedition and excludes unavailable or previously approved orders');
