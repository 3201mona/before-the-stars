'use strict';
// β22 actual council engine and AI, fixed seeds; no mocked approvals.
const assert=require('node:assert/strict');
const {ctx}=require('./stage3-battle-scenario.cjs');
const P=ctx.PoliticalPhaseEngine,C=ctx.POLITICAL_PHASE_CONFIG,copy=x=>JSON.parse(JSON.stringify(x));
const c=copy(ctx.CITY_COMMAND_DATA);
for(const city of Object.values(c.cities))city.politics.independence_support=/^(RI|CT)_/.test(city.city_id)?20:50;
assert.equal(P.voteTally(c,C).BRITISH,2);
function test(seed,cash,aux,expected,treasury){
 const m=P.openPoliticalPhase(copy(ctx.PHASE2_STATE_SEED),c,C).state;
 m.factions.BRITISH.treasury=cash;m.political_phase.trust_value.BRITISH=30;
 m.political_phase.german_auxiliaries.BRITISH=aux;m.political_phase.dispatch_candidates.BRITISH=[];
 // Keep the original budget-only fixture: no vacancies at the new two-vote threshold.
 for(const v of Object.values(m.commanders).filter(v=>v.faction==='BRITISH'&&v.role==='通常指揮官').slice(0,3))v.role='方面軍司令官';
 m.random={algorithm:'mulberry32',initial_seed:seed,state:seed,calls:0};
 const r=ctx.RoyalistAiTurn.politicalDecisions(m,c);
 assert.deepEqual(copy(r.results.map(x=>[x.proposal_id,x.approved])),expected);
 assert.equal(r.state.factions.BRITISH.treasury,treasury);
 assert.equal(r.state.political_phase.proposal_count.BRITISH,expected.length);
 assert.equal(new Set(r.state.political_phase.proposal_ids_used.BRITISH).size,expected.length);
 assert.equal(r.state.political_phase.proposal_count.PATRIOT,0);
}
const S='BRI_BUDGET_STANDARD',L='BRI_BUDGET_SMALL',A='BRI_ADDITIONAL_MILITARY_SUPPORT_STANDARD',G='BRI_GERMAN_AUXILIARIES';
test(1,200,75,[[S,false],[A,true],[L,true]],500); // emergency spare slot
test(6,200,75,[[S,true],[A,true]],900); // no fallback if approved
test(1,500,75,[[S,false],[A,true]],500); // boundary: not emergency
test(1,200,0,[[S,false],[G,true],[A,true]],200); // never displace other proposals
console.log('PASS 4 β22 real-council budget cases (fallback, approval, cash boundary, occupied third slot)');
