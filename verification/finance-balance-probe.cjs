'use strict';
// Full six-year political milestone fixture; NOT a naturally simulated campaign.
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const {ctx}=require('./stage3-battle-scenario.cjs');
const C=ctx.POLITICAL_PHASE_CONFIG,base=ctx.PoliticalPhaseEngine;
const {profiles,load}=require('./finance-balance-variants.cjs');
const clone=x=>JSON.parse(JSON.stringify(x)),out=process.env.BTS_TEST_OUTPUT||path.join(__dirname,'../validation/finance/balance_dec10');
const scenarios=[
 {id:'slow',voteAt:[0,9,30,66],france:[18,36,60],german:[24,42,66],starAt:[12,30,48,66]},
 {id:'strong',voteAt:[0,3,9,27],france:[9,18,33],german:[9,18,33],starAt:[6,15,30,45]},
 {id:'no-vote',voteAt:[999,999,999,999],france:[999,999,999],german:[999,999,999],starAt:[999,999,999,999]}
];
const rows=[];
for(const sc of scenarios)for(const name of Object.keys(profiles)){
 // The normal political engine still handles opening/evaluation; the two public
 // milestone queries are controlled independently so all profiles see the same
 // predetermined state progression, not AI-driven consequences.
 const P={...base};let stars={PATRIOT:18,BRITISH:4},votes={PATRIOT:4,BRITISH:0};
 P.strategicStars=()=>stars;P.voteTally=()=>votes;
 load(name).attach(P,C);
 let m=base.ensureState(clone(ctx.PHASE2_STATE_SEED),C),c=clone(ctx.CITY_COMMAND_DATA);
 m.player_faction='PATRIOT';let totals={PATRIOT:0,BRITISH:0},keys=new Set();
 for(let month=0;month<=84;month+=3){
  const t=1775*12+5+month;
  m.calendar={...m.calendar,turn_index:month,year:Math.floor(t/12),month:t%12+1};
  const v=sc.voteAt.filter(x=>x<=month).length;votes={PATRIOT:4,BRITISH:v,NEUTRAL:9-v};
  const st=sc.starAt.filter(x=>x<=month).length;stars={PATRIOT:[18,20,40,60,80][st],BRITISH:[4,10,25,50,75][st]};
  m.political_phase.foreign_intervention.PATRIOT.FRANCE=25*sc.france.filter(x=>x<=month).length;
  m.political_phase.german_auxiliaries.BRITISH=25*sc.german.filter(x=>x<=month).length;
  const before={PATRIOT:m.factions.PATRIOT.treasury,BRITISH:m.factions.BRITISH.treasury};
  const r=P.openPoliticalPhase(m,c,C);m=r.state;
  const grants=r.events.filter(x=>x.type==='STAGED_WAR_FINANCE_GRANT');
  for(const g of grants){const key=g.faction+':'+g.key;assert(!keys.has(key));keys.add(key);assert(!g.key.startsWith('vote:'));totals[g.faction]+=g.amount;}
  for(const f of ['PATRIOT','BRITISH'])assert.equal(m.factions[f].treasury-before[f],grants.filter(x=>x.faction===f).reduce((s,x)=>s+x.amount,0));
  const repeat=P.openPoliticalPhase(m,c,C);assert(!repeat.events.some(e=>e.type==='STAGED_WAR_FINANCE_GRANT'));m=repeat.state;
  rows.push({scenario:sc.id,profile:name,month,grants:grants.map(g=>({f:g.faction,key:g.key,amount:g.amount})),total:{...totals},votes:{...votes},stars:{...stars}});
 }
}
for(const sc of scenarios)for(const f of ['PATRIOT','BRITISH']){
 const at=(p,t)=>rows.find(x=>x.scenario===sc.id&&x.profile===p&&x.month===t).total[f];
 assert.equal(at('delayed',84),at('current',84));
 assert.equal(at('early',84),at('current',84));
 assert(at('reduced',84)<=at('current',84)&&at('increased',84)>=at('current',84));
 if(sc.id==='no-vote')for(const p of Object.keys(profiles))assert.equal(at(p,84),0);
}
fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'milestone-probe.json'),JSON.stringify({scenarios,profiles,rows},null,1));
console.log('PASS',rows.length,'political openings + duplicate openings; no state-vote cash; profile lifetime reconciliation');
for(const sc of scenarios){console.log(sc.id);for(const p of Object.keys(profiles)){console.log(p,...[12,24,36,48,72,84].map(t=>{const a=rows.find(x=>x.scenario===sc.id&&x.profile===p&&x.month===t).total;return a.PATRIOT+'/'+a.BRITISH}))}}
