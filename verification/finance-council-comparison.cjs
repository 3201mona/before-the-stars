'use strict';
// Controlled low-cash council stress, not a historical campaign/win-rate test.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {ctx}=require('./stage3-battle-scenario.cjs');
const P=ctx.PoliticalPhaseEngine,C=ctx.POLITICAL_PHASE_CONFIG,clone=x=>JSON.parse(JSON.stringify(x));
require('../runtime/staged_war_finance_v1.js').attach(P,C);
Object.defineProperty(ctx,'__pendingPoliticalProposalTarget',{configurable:true,get:()=>globalThis.__pendingPoliticalProposalTarget,set:v=>{globalThis.__pendingPoliticalProposalTarget=v;}});
globalThis.PHASE2_CONFIG=ctx.PHASE2_CONFIG;globalThis.COMMANDER_SPECIAL_PORTRAITS_V0_77=ctx.COMMANDER_SPECIAL_PORTRAITS_V0_77;
const scenarios=[
 {id:'early-zero-vote',month:12,votes:0,german:0},
 {id:'early-one-vote',month:12,votes:1,german:0},
 {id:'year-two-one-vote',month:24,votes:1,german:0},
 {id:'year-two-no-vote',month:24,votes:0,german:0},
 {id:'year-four-two-votes-secret',month:48,votes:2,german:25},
 {id:'year-six-four-votes-sustained',month:72,votes:4,german:50},
];
function trial(sc,trust,seed,mode){
 process.env.BTS_FINANCE_MODE=mode;
 let c=clone(ctx.CITY_COMMAND_DATA),m=P.openPoliticalPhase(clone(ctx.PHASE2_STATE_SEED),c,C).state;
 const states=['GA','SC','NC','VA'];
 for(const x of Object.values(c.cities))x.politics.independence_support=states.slice(0,sc.votes).includes(x.state_id)?0:50;
 assert.equal(P.voteTally(c,C).BRITISH,sc.votes);
 const t=1775*12+5+sc.month;m.calendar={...m.calendar,turn_index:sc.month,year:Math.floor(t/12),month:t%12+1};
 m.player_faction=m.current_faction='BRITISH';m.factions.BRITISH.treasury=46;
 m.political_phase.german_auxiliaries.BRITISH=sc.german;m.political_phase.national_budget_value.BRITISH=40;
 m.political_phase.dispatch_candidates.BRITISH=[];
 const before=m.factions.BRITISH.treasury;
 const op=P.openPoliticalPhase(m,c,C);m=op.state;
 m.political_phase.trust_value.BRITISH=trust;m.random={algorithm:'mulberry32',initial_seed:seed,state:seed,calls:0};
 const opening=m.factions.BRITISH.treasury;
 const r=ctx.RoyalistAiTurn.politicalDecisions(m,c);
 const results=r.results||[],cash=r.state.factions.BRITISH.treasury,
 grants=r.state.political_phase?.staged_war_finance_v1?.history?.filter(x=>x.faction==='BRITISH')||[];
 assert(results.length<=3);assert(!grants.some(x=>x.key.startsWith('vote:')));
 return {scenario:sc.id,trust,seed,mode,before,opening,cash,budget_count:results.filter(x=>x.budget_effect).length,budget_grant:results.reduce((a,x)=>a+(x.budget_effect?.military_funds_grant||0),0),other_proposed:results.filter(x=>!x.proposal_id.includes('BUDGET')).length,other_approved:results.filter(x=>!x.proposal_id.includes('BUDGET')&&x.approved).length,proposals:results.map(x=>({id:x.proposal_id,approved:x.approved})),new_grants:grants.map(x=>({key:x.key,amount:x.amount}))};
}
const rows=[];for(const sc of scenarios)for(const trust of [20,35,62])for(const seed of [1,2,3,4,5,6,7,8])for(const mode of ['off','active'])rows.push(trial(sc,trust,seed,mode));
const aggregates=[];for(const sc of scenarios)for(const mode of ['off','active']){
 const a=rows.filter(x=>x.scenario===sc.id&&x.mode===mode);
 aggregates.push({scenario:sc.id,mode,n:a.length,below150:a.filter(x=>x.cash<150).length,below500:a.filter(x=>x.cash<500).length,approvedBudget:a.filter(x=>x.budget_count>0).length,otherProposed:a.reduce((s,x)=>s+x.other_proposed,0),otherApproved:a.reduce((s,x)=>s+x.other_approved,0),meanCash:Math.round(a.reduce((s,x)=>s+x.cash,0)/a.length),meanOpening:Math.round(a.reduce((s,x)=>s+x.opening,0)/a.length)});
}
const out=process.env.BTS_TEST_OUTPUT||path.join(__dirname,'../validation/finance');fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(path.join(out,'council-comparison.json'),JSON.stringify({scenarios,rows,aggregates},null,2));
console.log(JSON.stringify(aggregates));console.log('PASS',rows.length,'controlled council trials');
