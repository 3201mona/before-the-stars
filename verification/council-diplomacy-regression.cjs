'use strict';
// Exercise the two shipped council planners without exposing test methods in the game.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),vm=require('node:vm');
const q=require('./stage3-battle-scenario.cjs').ctx;
const P=q.PoliticalPhaseEngine,config=q.POLITICAL_PHASE_CONFIG;
const copy=x=>JSON.parse(JSON.stringify(x));
function load(file){
 const ctx={...q};ctx.window=ctx;
 let s=fs.readFileSync(path.resolve(__dirname,'../runtime',file),'utf8');
 const marker='module.exports={plan,execute,approvedEver,';
 assert(s.includes(marker));
 s=s.replace(marker,'module.exports={finalize,plan,execute,approvedEver,')
    .replace("const politics=load('AI_OFFICIAL_CURRENT/political_strategy_official_v1.js');",
             "const politics=window.exam=load('AI_OFFICIAL_CURRENT/political_strategy_official_v1.js');");
 Object.defineProperty(ctx,'__pendingPoliticalProposalTarget',{
  get:()=>globalThis.__pendingPoliticalProposalTarget,set:v=>{globalThis.__pendingPoliticalProposalTarget=v;}
 });
 vm.runInNewContext(s,ctx);
 return ctx.exam;
}
let count=0,skips=0,runs=0;
for(const f of ['BRITISH','PATRIOT']){
 const royal=f==='BRITISH',prefix=royal?'BRI_':'PAT_';
 const ai=load(royal?'royalist_ai_official_browser_v3.js':'patriot_ai_official_browser_v2.js');
 const c=copy(q.CITY_COMMAND_DATA);
 for(const city of Object.values(c.cities)){
  const own=['GA','NY','NC','CT','RI'].includes(city.parent_colony_id);
  city.politics.independence_support=own?(royal?20:80):50;
 }
 const m=P.openPoliticalPhase(copy(q.PHASE2_STATE_SEED),c,config).state;
 assert.equal(P.voteTally(c,config)[f],5);
 const dip=m.political_phase.foreign_intervention.PATRIOT;
 const limits=royal?0:100;
 const budgets=['BUDGET_SMALL','BUDGET_STANDARD','BUDGET_LARGE'].map((name,i)=>({id:prefix+name,score:70-i*10}));
 for(const suffix of ['FRENCH_SUPPORT','SPANISH_AID','DUTCH_TRADE']){
  const id=prefix+suffix,country=P.proposalById(f,id,config).country;
  const rows=[{id,score:120},...budgets];
  for(const n of [0,1,10,24,25,49,50,74,75,85,99,100]){
   dip[country]=n;
   const expected=(n===limits?budgets:rows.slice(0,3)).map(r=>({id:r.id}));
   assert.deepEqual(copy(ai.finalize(rows,m,c,f)),expected,id+' at '+n);
   count++;
   if(n===limits){
    skips++;
    assert.equal(ai.finalize(rows.slice(0,1),m,c,f).length,0);
   }
  }
 }
 function execute(seed){
  const state=copy(m);
  state.random={algorithm:'mulberry32',initial_seed:seed,state:seed,calls:0};
  return ai.execute(state,copy(c),f);
 }
 for(const n of [0,1,99,100]){
  for(const country of Object.keys(dip))dip[country]=n;
  for(const seed of [11,29,47,83,17750614]){
   const result=execute(seed),ids=result.results.map(x=>x.proposal_id);
   assert.equal(ids.length,new Set(ids).size);
   assert(ids.length<=3);
   for(const x of result.results){
    if(P.proposalById(f,x.proposal_id,config).effect_type!=='DIPLOMACY')continue;
    assert.notEqual(n,limits);
    if(x.approved)assert.notEqual(x.foreign_effect.delta,0);
   }
   runs++;
  }
 }
 if(!royal){
  m.political_phase.dispatch_candidates.PATRIOT=m.political_phase.dispatch_candidates.PATRIOT.filter(x=>x.id==='CMD_PAT_DEKALB');
  m.political_phase.commander_reserves.PATRIOT=[];
  Object.assign(dip,{FRANCE:87,SPAIN:0,NETHERLANDS:0});
  assert(ai.plan(m,c,f).some(x=>x.id==='PAT_FRENCH_SUPPORT'));
  const r=execute(3);
  assert.equal(r.state.political_phase.foreign_intervention.PATRIOT.FRANCE,100);
  assert.deepEqual(copy(r.results.map(x=>x.proposal_id)),['PAT_GENERAL_DISPATCH','PAT_THEATER_APPOINTMENT','PAT_SPANISH_AID']);
 }
}
assert.equal(skips,6);
console.log('PASS',count,'diplomacy cases,',skips,'ineffective excluded,',runs,'councils and same-session dispatch');
