'use strict';
// New campaigns hydrate garrisons from city data. Verify both copies and
// both reserve choices in the British lesson without modifying the AI.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {ctx}=require('./stage3-battle-scenario.cjs');
const {ArmyPhase2Engine:E,PHASE2_CONFIG:FC,PoliticalPhaseEngine:P,POLITICAL_PHASE_CONFIG:PC,PatriotAiTurn:ai}=ctx;
const pat='PATRIOT',bri='BRITISH',wo='MA_02',bo='MA_03',va='VA_04';
const c=structuredClone(ctx.CITY_COMMAND_DATA),seed=ctx.PHASE2_STATE_SEED;
let m=P.ensureState(E.hydrateCanonicalExtensions(seed,c,FC),PC);
for(const [city,f,army,guard] of [
 [wo,pat,{PAT_WASHINGTON:5000,PAT_GREENE:2900,PAT_STARK:2200},0],
 [bo,bri,{BRI_GAGE:4250,BRI_HOWE:2450,BRI_CLINTON:2050,BRI_BURGOYNE:1850},2100]
]){
 const local=Object.values(m.field_armies).filter(a=>a.location_city_id===city);
 assert.equal(local.length,Object.keys(army).length);
 for(const a of local){
  assert.equal(a.faction,f);assert.equal(a.manpower,army[a.id.slice(4)]);
  assert.equal(m.commanders[a.commander_id].assigned_army_id,a.id);
 }
 assert.equal(seed.garrisons[city].manpower,guard);
 assert.equal(m.garrisons[city].manpower,guard);
 assert(guard<=m.garrisons[city].cap);
 if(guard)assert.equal(m.garrisons[city].faction,f);
 const pools=m.political_phase;
 const ids=[...Object.values(m.commanders).filter(v=>v.faction===f),...pools.commander_reserves[f],...pools.dispatch_candidates[f]].map(v=>v.id);
 assert.equal(ids.length,new Set(ids).size,'duplicate officer '+f);
 assert.equal(pools.commander_reserves[f].length,f===pat?3:2);
}
const root=path.resolve(__dirname,'../runtime');
assert(fs.existsSync(path.join(root,m.commanders.CMD_PAT_STARK.portrait)));
vm.runInContext(fs.readFileSync(path.join(root,'commander_encyclopedia_data_v0_82.js'),'utf8'),ctx);
const book=ctx.COMMANDER_ENCYCLOPEDIA_V0_82;
assert.equal(book.entries.length,book.entry_count);
for(const id of ['CMD_PAT_STARK','CMD_PAT_GREENE']){
 const rows=book.entries.filter(x=>x.id===id);
 assert.equal(rows.length,1);assert.equal(rows[0].availability,'初期登場');
}
m.player_faction=m.current_faction=bri;
for(const [id,action] of [['ARM_BRI_GAGE','TRAINING'],['ARM_BRI_DUNMORE','REGULAR_RECRUITMENT']]){
 const city=c.cities[m.field_armies[id].location_city_id];
 m=E.improveFieldArmy(m,id,action,FC,city).state;
 city.stockpile.MATERIALS=m.city_logistics[city.city_id].material_stock;
}
for(const cmd of m.political_phase.commander_reserves[bri]){
 const state=E.formFieldArmyFromReserve(m,va,cmd.id,FC).state;
 assert.equal(state.factions[bri].commands_remaining,0);
 state.current_faction=pat;
 const board=structuredClone(c);
 for(const city of Object.values(board.cities))city.politics.military_control=P.militaryControl(state,city.city_id,PC);
 const action=ai.chooseAction(state,board);
 assert.equal(action.type,'FORM');assert.equal(action.city,wo);
 const formed=E.formFieldArmyFromReserve(state,wo,action.commander_id,FC).state;
 assert.equal(Object.values(formed.field_armies).filter(x=>x.location_city_id===wo).reduce((sum,x)=>sum+x.manpower,0),11100);
 const danger=ai.Crisis.buildSnapshot(formed,board,pat);
 assert(!danger.immediateWinRisk);
 assert(E.validateState(formed,Object.keys(board.cities)).passed);
 console.log(cmd.id,action.commander_id,'Worcester',danger.currentThreat?.assaultRatio);
}
console.log('PASS opening placement, officer pools, garrison hydration, British lesson and first response');
