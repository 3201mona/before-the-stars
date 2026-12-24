'use strict';
// Execute the actual save serializer, checksum/parser and restore function in a
// minimal isolated UI adapter. This is not a DOM/localStorage browser test.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {ctx}=require('./stage3-battle-scenario.cjs');
const code=fs.readFileSync(path.join(__dirname,'../runtime/official_completion_v0_88_hq_collapse.js'),'utf8');
function section(start,end){const a=code.indexOf(start),b=code.indexOf(end,a+1);assert(a>=0&&b>a,'save contract changed; review adapter');return code.slice(a,b);}
const copy=x=>JSON.parse(JSON.stringify(x));
const source=section('  function hashText(','  function ensureSaveDialog(')+section('  function applySave(','  async function manualSave(');
let tests=0;
require('../runtime/staged_war_finance_v1.js').attach(ctx.PoliticalPhaseEngine,ctx.POLITICAL_PHASE_CONFIG);
for(const finance of [false,true])for(const f of ['PATRIOT','BRITISH'])for(const phase of ['POLITICAL','COMMAND','BATTLE']){
 let m=ctx.PoliticalPhaseEngine.ensureState(copy(ctx.PHASE2_STATE_SEED),ctx.POLITICAL_PHASE_CONFIG),c=copy(ctx.CITY_COMMAND_DATA);
 m.player_faction=m.current_faction=f;m.runtime_flow_phase=phase==='BATTLE'?'COMMAND':phase;
 if(finance){
  m.political_phase.foreign_intervention.PATRIOT.FRANCE=50;
  m=ctx.PoliticalPhaseEngine.openPoliticalPhase(m,c,ctx.POLITICAL_PHASE_CONFIG).state;
  assert(m.political_phase.staged_war_finance_v1.paid.PATRIOT['foreign:FRANCE:2']);
 }
 m.random.state=12345;m.random.calls=19;
 if(phase==='BATTLE'){
  const army=f==='PATRIOT'?'ARM_PAT_GREENE':'ARM_BRI_HOWE',origin=m.field_armies[army].location_city_id,target=f==='PATRIOT'?'MA_03':'MA_02';
  m=ctx.BattleEngine.prepareBattle(m,{origin_city_id:origin,city_id:target,attacker_army_ids:[army],leader_army_id:army,route_type:'LAND_ATTACK'},c,ctx.PHASE2_CONFIG).state;
  assert(Object.values(m.battles).some(b=>b.status==='awaiting_tactic'));
 }
 const originalM=copy(m),originalC=copy(c),store=new Map();
 const window={ArmyPhase2Engine:ctx.ArmyPhase2Engine,POLITICAL_PHASE_CONFIG:ctx.POLITICAL_PHASE_CONFIG};
 const env={window,VERSION:'1.28',SAVE_SCHEMA:'before-the-stars-save/1.0.0',clone:copy,ui:{getState:()=>copy(m)},cityUI:{getState:()=>c,setFaction(){},syncCalendar(){},refreshMilitaryStatus(){}},localStorage:{setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k)},rawCitySetState:v=>{c=v;},rawMilitarySetState:v=>{m=v;},$:()=>({hidden:false}),document:{documentElement:{classList:{remove(){}}},querySelectorAll:()=>[]},stopSlideshow(){},refreshContinueButton(){},conclusionVisible:false,applying:false,setTimeout(){},console};
 vm.createContext(env);vm.runInContext(source+'\nthis.api={buildSave,parseSave,storeSave,readSave,applySave,hashText,payloadForHash};',env);
 const api=env.api,save=api.storeSave('manual','MANUAL'),raw=store.get('manual');
 assert.equal(save.metadata.faction,f);assert.equal(save.metadata.flow_phase,phase==='BATTLE'?'COMMAND':phase);
 const parsed=api.readSave('manual');assert.deepEqual(copy(parsed.military),originalM);assert.deepEqual(copy(parsed.city),originalC);tests++;
 for(const [mutate,error] of [
  [s=>s.schema='bad','SAVE_SCHEMA_UNSUPPORTED'],
  [s=>s.military.random.state++,'SAVE_CHECKSUM_MISMATCH'],
  [s=>delete s.city.cities[Object.keys(s.city.cities)[0]],'SAVE_CHECKSUM_MISMATCH'],
  [s=>s.metadata.faction=f==='PATRIOT'?'BRITISH':'PATRIOT','SAVE_CHECKSUM_MISMATCH']
 ]){const broken=JSON.parse(raw);mutate(broken);assert.throws(()=>api.parseSave(JSON.stringify(broken)),new RegExp(error));tests++;}
 for(const [mutate,error] of [
  [s=>delete s.city.cities[Object.keys(s.city.cities)[0]],'SAVE_CITY_COUNT_INVALID'],
  [s=>s.city.topology.edges.pop(),'SAVE_TOPOLOGY_INVALID'],
  [s=>s.metadata.faction=f==='PATRIOT'?'BRITISH':'PATRIOT','SAVE_FACTION_CONFLICT'],
  [s=>s.military.factions[f].commands_remaining=-1,'SAVE_MILITARY_INVALID']
 ]){const invalid=JSON.parse(raw);mutate(invalid);invalid.checksum=api.hashText(api.payloadForHash(invalid));assert.throws(()=>api.parseSave(JSON.stringify(invalid)),new RegExp(error));tests++;}
 m.factions[f].treasury+=123;if(phase==='BATTLE')m.battles={};c.cities[Object.keys(c.cities)[0]].stockpile.FOOD+=17;
 api.applySave(parsed,false);assert.deepEqual(copy(m),originalM);assert.deepEqual(copy(c),originalC);tests++;
 if(finance){const r=ctx.PoliticalPhaseEngine.openPoliticalPhase(m,c,ctx.POLITICAL_PHASE_CONFIG);assert.equal(r.state.factions.PATRIOT.treasury,originalM.factions.PATRIOT.treasury);assert.deepEqual(copy(r.state.political_phase.staged_war_finance_v1),originalM.political_phase.staged_war_finance_v1);tests++;}
}
console.log('PASS save serializer/checksum/store/read/apply with isolated UI adapter:',tests,'checks; real browser separate');
