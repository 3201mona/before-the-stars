'use strict';
const assert=require('node:assert/strict'),{ctx}=require('./stage3-battle-scenario.cjs');
const P=ctx.PoliticalPhaseEngine,C=ctx.POLITICAL_PHASE_CONFIG;
require('../runtime/staged_war_finance_v1.js').attach(P,C);
const clone=x=>JSON.parse(JSON.stringify(x));
const city=clone(ctx.CITY_COMMAND_DATA);
function newGame(){const m=P.ensureState(clone(ctx.PHASE2_STATE_SEED),C);m.player_faction='PATRIOT';return m;}
function nextQuarter(m){const t=Number(m.calendar.turn_index)||0;m.calendar.turn_index=t+3;const val=(1775*12+5+t+3);m.calendar.year=Math.floor(val/12);m.calendar.month=val%12+1;return m;}
function open(m){return P.openPoliticalPhase(m,city,C).state;}
function val(m,f){return m.factions[f].treasury;}
function flags(m,f){return m.political_phase.staged_war_finance_v1?.paid?.[f]||{};}
let count=0;function test(name,fn){try{fn();count++;console.log('PASS',name);}catch(e){console.error('FAIL',name,e.stack);process.exitCode=1;}}
test('Opening once, no double grants/recovery',()=>{
 let m=newGame();m=open(m);const before=clone(m);m=open(m);assert.equal(val(m,'PATRIOT'),val(before,'PATRIOT'));assert.equal(m.political_phase.national_budget_value.PATRIOT,before.political_phase.national_budget_value.PATRIOT);
});
test('Foreign stage secret / sustained / full one-time grant',()=>{
 let m=open(newGame());const base=val(m,'PATRIOT');m.political_phase.foreign_intervention.PATRIOT.FRANCE=25;nextQuarter(m);m=open(m);assert.equal(val(m,'PATRIOT')-base,1000);assert.equal(m.political_phase.staged_war_finance_v1.bonus.PATRIOT,null);
 m.political_phase.foreign_intervention.PATRIOT.FRANCE=50;nextQuarter(m);m=open(m);assert.equal(val(m,'PATRIOT')-base,2800);assert.equal(m.political_phase.staged_war_finance_v1.bonus.PATRIOT.stage,2);
 let start=m.political_phase.national_budget_value.PATRIOT;nextQuarter(m);m.political_phase.national_budget_value.PATRIOT=50;m=open(m);assert.equal(m.political_phase.national_budget_value.PATRIOT,56);
 const stamp=val(m,'PATRIOT');m=open(m);assert.equal(val(m,'PATRIOT'),stamp);
 m.political_phase.foreign_intervention.PATRIOT.FRANCE=75;nextQuarter(m);m=open(m);assert.equal(val(m,'PATRIOT')-base,5100);assert.equal(m.political_phase.staged_war_finance_v1.bonus.PATRIOT.stage,3);
 m.political_phase.national_budget_value.PATRIOT=50;nextQuarter(m);m=open(m);assert.equal(m.political_phase.national_budget_value.PATRIOT,58);
});
test('Only one budget boost across concurrent diplomacy',()=>{
 let m=open(newGame());m.political_phase.foreign_intervention.PATRIOT.FRANCE=50;m.political_phase.foreign_intervention.PATRIOT.SPAIN=50;nextQuarter(m);m=open(m);m.political_phase.national_budget_value.PATRIOT=0;nextQuarter(m);m=open(m);assert.equal(m.political_phase.national_budget_value.PATRIOT,6);
});
test('Grant bookkeeping survives JSON save/load and stage oscillation',()=>{
 let m=open(newGame());m.political_phase.foreign_intervention.PATRIOT.FRANCE=25;nextQuarter(m);m=open(m);const amount=val(m,'PATRIOT');m=JSON.parse(JSON.stringify(m));m.political_phase.foreign_intervention.PATRIOT.FRANCE=20;nextQuarter(m);m=open(m);m.political_phase.foreign_intervention.PATRIOT.FRANCE=25;nextQuarter(m);m=open(m);assert.equal(val(m,'PATRIOT'),amount);
});
test('Budget recovery bonus expires and does not renew',()=>{
 let m=open(newGame());m.political_phase.foreign_intervention.PATRIOT.FRANCE=50;nextQuarter(m);m=open(m);
 const rec=m.political_phase.staged_war_finance_v1;let gains=0;
 for(let j=0;j<12;j++){nextQuarter(m);m.political_phase.national_budget_value.PATRIOT=50;m=open(m);if(m.political_phase.national_budget_value.PATRIOT===56)gains++;}
 assert.equal(gains,8);assert.equal(m.political_phase.staged_war_finance_v1.bonus.PATRIOT.remaining,0);
});
test('Defeat-side diplomacy neither pays Patriot nor boosts Britain',()=>{
 let m=open(newGame()),cash=val(m,'PATRIOT');m.political_phase.foreign_intervention.PATRIOT.FRANCE=20;nextQuarter(m);m=open(m);assert.equal(val(m,'PATRIOT'),cash);assert.equal(m.political_phase.staged_war_finance_v1.bonus.BRITISH,null);
});
test('Legacy saves with achieved diplomacy do not retro-pay',()=>{
 let m=newGame();m.political_phase.foreign_intervention={PATRIOT:{FRANCE:75,SPAIN:50,NETHERLANDS:25}};
 m.political_phase.last_opened={year:1775,month:6};m.political_phase.evaluation_snapshot={PATRIOT:{strategic_stars:52,state_votes:5},BRITISH:{strategic_stars:24,state_votes:2}};
 nextQuarter(m);const cash=val(m,'PATRIOT');m=open(m);assert.equal(val(m,'PATRIOT'),cash);
});
test('British first state vote grants no direct cash',()=>{
 let m=open(newGame()),c=clone(city);for(const x of Object.values(c.cities))if(x.state_id==='GA')x.politics.independence_support=10;
 const amount=val(m,'BRITISH');nextQuarter(m);m=P.openPoliticalPhase(m,c,C).state;assert.equal(val(m,'BRITISH')-amount,0);m=P.openPoliticalPhase(m,c,C).state;assert.equal(val(m,'BRITISH')-amount,0);
});
test('Political time grant requires diplomacy progress',()=>{
 let m=open(newGame());m.calendar.turn_index=24;m.calendar.year=1777;m.calendar.month=6;
 const cash=val(m,'PATRIOT');m=open(m);assert.equal(val(m,'PATRIOT'),cash);
 m.political_phase.foreign_intervention.PATRIOT.FRANCE=25;nextQuarter(m);m=open(m);
 assert.equal(val(m,'PATRIOT')-cash,1800);
});
test('Real proposal engine emits German milestone grant once',()=>{
 let m=newGame(),c=clone(city);
 for(const x of Object.values(c.cities))if(['GA','SC'].includes(x.state_id))x.politics.independence_support=0;
 m=P.openPoliticalPhase(m,c,C).state;m.political_phase.german_auxiliaries.BRITISH=24;
 m.random={algorithm:'mulberry32',initial_seed:1,state:1,calls:0};
 const money=val(m,'BRITISH');const r=P.submitProposal(m,c,'BRITISH','BRI_GERMAN_AUXILIARIES',C);
 assert.equal(r.result.approved,true);assert.equal(r.result.foreign_effect.after_stage.id,'SECRET');
 assert.ok(r.result.war_finance_events?.some(e=>e.type==='STAGED_WAR_FINANCE_GRANT'&&e.amount===500));
 assert.equal(val(r.state,'BRITISH')-money,500);
});
test('Temporary assistance shows only a boolean, no amount',()=>{
 let m=open(newGame());const finance=require('../runtime/staged_war_finance_v1.js');
 assert.equal(finance.benefitActive(m,'PATRIOT'),false);
 m.political_phase.foreign_intervention.PATRIOT.FRANCE=50;nextQuarter(m);m=open(m);
 assert.equal(finance.benefitActive(m,'PATRIOT'),true);
 for(let i=0;i<9;i++){nextQuarter(m);m=open(m)};
 assert.equal(finance.benefitActive(m,'PATRIOT'),false);
});
test('finance=off bypasses new system',()=>{
 const old=process.env.BTS_FINANCE_MODE;process.env.BTS_FINANCE_MODE='off';
 try{let m=newGame();m.political_phase.foreign_intervention={PATRIOT:{FRANCE:75,SPAIN:50,NETHERLANDS:50}};const money=val(m,'PATRIOT');m=open(m);assert.equal(val(m,'PATRIOT'),money);assert.equal(m.political_phase.staged_war_finance_v1,undefined)}finally{if(old===undefined)delete process.env.BTS_FINANCE_MODE;else process.env.BTS_FINANCE_MODE=old;}
});

test('All four Patriot star thresholds are independent and nonrepeatable',()=>{
 let m=open(newGame()),c=clone(city);const cash=val(m,'PATRIOT');
 for(const x of Object.values(c.cities))x.politics.independence_support=100;
 for(const x of Object.values(m.garrisons)){x.faction='PATRIOT';x.manpower=300;}
 nextQuarter(m);let o=P.openPoliticalPhase(m,c,C);m=o.state;
 assert.equal(val(m,'PATRIOT')-cash,4700);assert.equal(o.events.filter(e=>e.type==='STAGED_WAR_FINANCE_GRANT'&&e.faction==='PATRIOT').length,4);
 m=P.openPoliticalPhase(m,c,C).state;assert.equal(val(m,'PATRIOT')-cash,4700);
 nextQuarter(m);m=P.openPoliticalPhase(m,c,C).state;assert.equal(val(m,'PATRIOT')-cash,4700);
});
test('Negative budget balance boundary uses boosted value for war-will shortage',()=>{
 let m=open(newGame()),c=clone(city);
 m.political_phase.foreign_intervention.PATRIOT.FRANCE=50;
 nextQuarter(m);m=P.openPoliticalPhase(m,c,C).state;
 // National budget shortage starts at level 4. Before recovery at 34, normal+4 remains level 4;
 // diplomatic+2 reaches 40 (depending current bands) and can affect the evaluation.
 const bands=C.national_budget.bands,threshold=bands.find(x=>x.level===4)?.max;
 assert.ok(Number.isFinite(threshold));
 m.political_phase.national_budget_value.PATRIOT=threshold-4;
 m.political_phase.evaluation_snapshot.PATRIOT={strategic_stars:0,state_votes:0};
 nextQuarter(m);m=P.openPoliticalPhase(m,c,C).state;
 assert.equal(m.political_phase.national_budget_value.PATRIOT,Math.min(100,threshold+2));
});
test('Full political ensureState round-trip preserves grant flags and boost',()=>{
 let m=open(newGame());m.political_phase.foreign_intervention.PATRIOT.FRANCE=50;nextQuarter(m);m=open(m);
 const cash=val(m,'PATRIOT'),flagsBefore=clone(flags(m,'PATRIOT'));
 const restored=P.ensureState(JSON.parse(JSON.stringify(m)),C);
 assert.deepEqual(flags(restored,'PATRIOT'),flagsBefore);
 assert.equal(restored.political_phase.staged_war_finance_v1.bonus.PATRIOT.remaining,8);
 const repeat=open(restored);assert.equal(val(repeat,'PATRIOT'),cash);
});
test('Brand-new opening can pay prequalified star milestones',()=>{
 let m=newGame(),c=clone(city);
 for(const x of Object.values(c.cities))x.politics.independence_support=100;
 for(const x of Object.values(m.garrisons)){x.faction='PATRIOT';x.manpower=300;}
 const start=val(m,'PATRIOT');m=P.openPoliticalPhase(m,c,C).state;
 assert.equal(val(m,'PATRIOT')-start,4700);
 assert.equal(m.political_phase.staged_war_finance_v1.history.filter(e=>e.key.startsWith('star:')).length,4);
});
test('British 72-month grant requires Parliamentary or German progress and never repeats',()=>{
 let m=open(newGame());m.calendar.turn_index=72;m.calendar.year=1781;m.calendar.month=6;
 m=open(m);let rec=m.political_phase.staged_war_finance_v1;
 assert.equal(rec.history.filter(e=>e.key==='war:72').length,0);
 m.political_phase.german_auxiliaries.BRITISH=50;nextQuarter(m);m=open(m);rec=m.political_phase.staged_war_finance_v1;
 assert.equal(rec.history.filter(e=>e.key==='war:72'&&e.amount===1200).length,1);
 nextQuarter(m);m=open(m);assert.equal(m.political_phase.staged_war_finance_v1.history.filter(e=>e.key==='war:72').length,1);
});
test('Browser query ?warfinance=off bypasses new cash events',()=>{
 const previous=globalThis.location;globalThis.location={search:'?warfinance=off'};
 try{let m=newGame();m.political_phase.foreign_intervention.PATRIOT.FRANCE=50;const cash=val(m,'PATRIOT');m=open(m);assert.equal(val(m,'PATRIOT'),cash);assert.equal(m.political_phase.staged_war_finance_v1,undefined);}
 finally{if(previous===undefined)delete globalThis.location;else globalThis.location=previous;}
});
test('Recovering treasury indicator respects national-budget cap',()=>{
 let m=open(newGame());m.political_phase.foreign_intervention.PATRIOT.FRANCE=50;nextQuarter(m);m=open(m);
 m.political_phase.national_budget_value.PATRIOT=99;nextQuarter(m);m=open(m);
 assert.equal(m.political_phase.national_budget_value.PATRIOT,100);
});
function votesCity(n){
 const c=clone(city),states=[...new Set(Object.values(c.cities).map(x=>x.state_id))].filter(x=>!['ME','MA'].includes(x));
 for(const x of Object.values(c.cities))x.politics.independence_support=states.slice(0,n).includes(x.state_id)?0:50;
 return c;
}
test('All vote milestones, 1/2/4, no direct cash',()=>{
 let m=open(newGame()),cash=val(m,'BRITISH');
 for(const n of [1,2,4,0,4]){const c=votesCity(n);assert.equal(P.voteTally(c,C).BRITISH,n);nextQuarter(m);const r=P.openPoliticalPhase(m,c,C);m=r.state;assert(!r.events.some(e=>e.key?.startsWith('vote:')));}
 assert.equal(val(m,'BRITISH'),cash);assert(!Object.keys(flags(m,'BRITISH')).some(k=>k.startsWith('vote:')));
});
test('British +2 recovery at two votes and SECRET, +4 at four votes and SUSTAINED',()=>{
 const finance=require('../runtime/staged_war_finance_v1.js');
 let m=open(newGame()),c=votesCity(2);assert.equal(P.voteTally(c,C).BRITISH,2);
 m.political_phase.german_auxiliaries.BRITISH=25;nextQuarter(m);m=P.openPoliticalPhase(m,c,C).state;
 assert.equal(m.political_phase.staged_war_finance_v1.bonus.BRITISH.stage,2);
 assert.equal(finance.benefitActive(m,'BRITISH',c,P,C),true);
 m.political_phase.national_budget_value.BRITISH=50;nextQuarter(m);m=P.openPoliticalPhase(m,c,C).state;assert.equal(m.political_phase.national_budget_value.BRITISH,56);
 c=votesCity(4);m.political_phase.german_auxiliaries.BRITISH=50;nextQuarter(m);m=P.openPoliticalPhase(m,c,C).state;
 assert.equal(m.political_phase.staged_war_finance_v1.bonus.BRITISH.stage,3);
 assert.equal(finance.benefitActive(m,'BRITISH',c,P,C),true);
 m.political_phase.national_budget_value.BRITISH=50;nextQuarter(m);m=P.openPoliticalPhase(m,c,C).state;assert.equal(m.political_phase.national_budget_value.BRITISH,58);
 c=votesCity(1);assert.equal(finance.benefitActive(m,'BRITISH',c,P,C),false);
 m.political_phase.national_budget_value.BRITISH=50;nextQuarter(m);m=P.openPoliticalPhase(m,c,C).state;assert.equal(m.political_phase.national_budget_value.BRITISH,54);
});
test('Jump to high recovery stage cannot renew lower stage after lapse',()=>{
 let m=open(newGame());m.political_phase.foreign_intervention.PATRIOT.FRANCE=75;nextQuarter(m);m=open(m);
 for(let i=0;i<8;i++){nextQuarter(m);m=open(m);}
 m.political_phase.foreign_intervention.PATRIOT.FRANCE=50;nextQuarter(m);m=open(m);
 assert.equal(m.political_phase.staged_war_finance_v1.bonus.PATRIOT.remaining,0);
});
test('Actual direct-grant totals exclude state cash and retain conditional support',()=>{
 let m=open(newGame()),c=clone(city);
 // Policy test at artificial 72-month snapshot: all milestones are attainable, but not all simultaneously in natural play.
 for(const x of Object.values(c.cities))x.politics.independence_support=100;
 for(const x of Object.values(m.garrisons)){x.faction='PATRIOT';x.manpower=300;}
 m.political_phase.foreign_intervention.PATRIOT={FRANCE:75,SPAIN:75,NETHERLANDS:75};
 m.calendar.turn_index=72;m.calendar.year=1781;m.calendar.month=6;
 m=P.openPoliticalPhase(m,c,C).state;
 let r=m.political_phase.staged_war_finance_v1.history;
 assert.equal(r.filter(x=>x.faction==='PATRIOT').reduce((a,x)=>a+x.amount,0),16000);
 // British all-star plus German diplomacy and long war (no Patriot grants for this second setup).
 m=open(newGame());c=clone(city);
 for(const x of Object.values(c.cities))x.politics.independence_support=0;
 for(const x of Object.values(m.garrisons)){x.faction='BRITISH';x.manpower=300;}
 m.political_phase.german_auxiliaries.BRITISH=75;
 m.calendar.turn_index=72;m.calendar.year=1781;m.calendar.month=6;
 m=P.openPoliticalPhase(m,c,C).state;r=m.political_phase.staged_war_finance_v1.history;
 assert.equal(r.filter(x=>x.faction==='BRITISH').reduce((a,x)=>a+x.amount,0),10300);
});
test('Existing mid-phase legacy save, newly won German stage still pays once',()=>{
 const c=votesCity(2);let m=P.openPoliticalPhase(newGame(),c,C).state;
 delete m.political_phase.staged_war_finance_v1;m.political_phase.german_auxiliaries.BRITISH=24;
 m.random={algorithm:'mulberry32',initial_seed:1,state:1,calls:0};
 const cash=val(m,'BRITISH'),r=P.submitProposal(m,c,'BRITISH','BRI_GERMAN_AUXILIARIES',C);
 assert.equal(r.result.approved,true);assert.equal(val(r.state,'BRITISH')-cash,500);
});
console.log('staged-finance-regression',count,'checks passed');
