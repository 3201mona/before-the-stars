'use strict';
const {ctx}=require('./stage3-battle-scenario.cjs'),assert=require('node:assert/strict');
const P=ctx.PoliticalPhaseEngine,C=ctx.POLITICAL_PHASE_CONFIG,copy=x=>JSON.parse(JSON.stringify(x));
Object.defineProperty(ctx,'__pendingPoliticalProposalTarget',{configurable:true,get:()=>globalThis.__pendingPoliticalProposalTarget,set:v=>{globalThis.__pendingPoliticalProposalTarget=v}});
const F='BRITISH',T='BRI_THEATER_APPOINTMENT';
for(const [id,f,v] of [[T,F,2],['PAT_THEATER_APPOINTMENT','PATRIOT',4],['BRI_GENERAL_DISPATCH',F,2],['PAT_GENERAL_DISPATCH','PATRIOT',2]])assert.equal(P.proposalById(f,id,C).required_votes,v);
for(const votes of [1,2]){
 const c=copy(ctx.CITY_COMMAND_DATA);
 for(const city of Object.values(c.cities))city.politics.independence_support=['RI','CT'].slice(0,votes).includes(city.city_id.slice(0,2))?20:50;
 assert.equal(P.voteTally(c,C)[F],votes);
 const m=P.openPoliticalPhase(copy(ctx.PHASE2_STATE_SEED),c,C).state;
 m.random={algorithm:'mulberry32',initial_seed:11,state:11,calls:0};
 m.political_phase.commander_reserves[F].length=0;
 const result=ctx.RoyalistAiTurn.politicalDecisions(m,c);
 const ids=result.results.map(r=>r.proposal_id);
 console.log(votes,ids);
 assert.equal(ids.includes(T),votes===2);assert.equal(ids.includes('BRI_GENERAL_DISPATCH'),votes===2);
 globalThis.__pendingPoliticalProposalTarget='CMD_BRI_HOWE';
 try{
 if(votes===1)assert.throws(()=>P.submitProposal(m,c,F,T,C),/STATE_VOTES_INSUFFICIENT/);
 else {
 let passed=false;
 for(let seed=1;seed<15&&!passed;seed++){
 const state=copy(m);state.random.state=seed;
 const r=P.submitProposal(state,c,F,T,C);
 if(r.result.approved){assert.equal(r.state.commanders.CMD_BRI_HOWE.role,'方面軍司令官');passed=true;}
 }
 assert(passed);
 }
 }finally{globalThis.__pendingPoliticalProposalTarget=null;}
}
console.log('PASS personnel votes, AI and appointment');
