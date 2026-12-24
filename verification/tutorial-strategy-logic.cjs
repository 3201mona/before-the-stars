'use strict';
const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const {ctx}=require('./stage3-battle-scenario.cjs');
const E=ctx.ArmyPhase2Engine,P=ctx.PoliticalPhaseEngine,F=ctx.PHASE2_CONFIG,C=ctx.POLITICAL_PHASE_CONFIG;
const clone=x=>JSON.parse(JSON.stringify(x));
const env={window:null,document:{getElementById:()=>null},localStorage:{getItem:()=>null},setInterval:()=>0,console,ArmyPhase2Engine:E,PoliticalPhaseEngine:P,PHASE2_CONFIG:F,POLITICAL_PHASE_CONFIG:C};env.window=env;
vm.runInNewContext(fs.readFileSync(__dirname+'/../runtime/tutorial_strategy_v1.js','utf8'),env);
const L=env.BTSStrategyLesson;
for(const side of ['PATRIOT','BRITISH']){
 const m=clone(ctx.PHASE2_STATE_SEED),c=clone(ctx.CITY_COMMAND_DATA),id=side==='PATRIOT'?'VA_05':'VA_04';m.current_faction=m.player_faction=side;m.calendar.month=7;m.factions[side].commands_remaining=3;
 const before=JSON.stringify([m,c]),n=L.garrisonPlan(m,c,id);assert(n>=100);assert.equal(JSON.stringify([m,c]),before);m.city_logistics[id].material_stock=c.cities[id].stockpile.MATERIALS;
 const out=E.formGarrison(m,id,side,n,F);assert.equal(out.state.factions[side].commands_remaining,2);assert.deepEqual(out.state.field_armies,m.field_armies);assert.equal(out.resulting_manpower,m.garrisons[id].manpower+n);assert.equal(L.garrisonPlan(out.state,c,id),0);
 console.log('PASS garrison',side,n,'stock',c.cities[id].stockpile.MATERIALS,'cost',out.treasury_cost);
 m.factions[side].commands_remaining=0;assert.equal(L.garrisonPlan(m,c,id),0);
}
let m=clone(ctx.PHASE2_STATE_SEED),c=clone(ctx.CITY_COMMAND_DATA);m.current_faction=m.player_faction='BRITISH';m.calendar.month=8;m.factions.BRITISH.commands_remaining=3;m.factions.BRITISH.treasury=2000;
const before=JSON.stringify([m,c]);assert.equal(L.opinionPlan(m,c,'GA_04'),2);assert.equal(JSON.stringify([m,c]),before);
for(let i=0;i<2;i++){const out=E.executeOpinionCampaign(m,c,'GA_04','LARGE',F,null);m=out.state;c=out.city_state;}
assert.equal(P.stateSummaries(c,C).find(x=>x.colony_id==='GA').vote,'BRITISH');assert.equal(m.factions.BRITISH.treasury,600);assert.equal(L.opinionPlan(m,c,'GA_04'),0);console.log('PASS two normal campaigns, vote, cost, already acquired');
c=clone(ctx.CITY_COMMAND_DATA);assert.equal(L.opinionPlan(m,c,'GA_04'),-1);console.log('PASS insufficient funds');
