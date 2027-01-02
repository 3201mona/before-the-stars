'use strict';
// Both browser bundles use the same threat forecast and crisis lifecycle.
const assert=require('node:assert/strict');
const {ctx}=require('./stage3-battle-scenario.cjs');
const {PoliticalPhaseEngine:P,POLITICAL_PHASE_CONFIG:PC,PatriotAiTurn:pat,RoyalistAiTurn:roy,
 BattleEngine:B,PHASE2_CONFIG:FC}=ctx;
require('node:vm').runInContext(require('node:fs').readFileSync(require.resolve('../runtime/retreat_recovery_rule_v1.js'),'utf8'),ctx);
const clone=structuredClone,blue='PATRIOT',red='BRITISH';
function start(){
 const m=P.ensureState(clone(ctx.PHASE2_STATE_SEED),PC),c=clone(ctx.CITY_COMMAND_DATA);
 m.current_faction=blue;m.player_faction=red;
 return {m,c};
}
function sync(m,c){
 for(const [id,x] of Object.entries(c.cities))x.politics.military_control=P.militaryControl(m,id,PC);
}
const life=(m,f)=>JSON.stringify(m.ai_runtime?.crisis_lifecycle?.[f]??null);
function sig(a){return [a?.type,a?.origin,a?.target,a?.city,...(a?.ids||[])].join('/')}
for(const [f,ai] of [[blue,pat],[red,roy]]){
 const {m,c}=start();
 m.current_faction=f;m.player_faction=f===red?blue:red;
 // With the four British field armies in Boston, the opening assault is just above the victory threshold.
 sync(m,c);
 const reference=ai.chooseAction(clone(m),clone(c)),prior=life(m,f);
 for(let i=0;i<2;i++){
  ai.Crisis.assess(m,c,f);
  ai.strategicMode(m,c);
  ai.operationalCandidates(m,c);
  assert.equal(life(m,f),prior,'candidate evaluation changed crisis state');
 }
 const chosen=ai.chooseAction(m,c);
 assert.equal(sig(chosen),sig(reference),'order changed after repeated reads');
 assert.ok(m.ai_runtime.crisis_lifecycle[f]);
 if(f===blue){
  const before=life(m,f),a=ai.Crisis.assess(m,c,f);
  assert(a.ratio<1.20&&a.snapshot.immediateWinRisk&&a.active);
  assert.equal(life(m,f),before);
  // Actual relief must still allow a legitimate exit and a later re-entry.
  m.field_armies.ARM_BRI_BURGOYNE.location_city_id='VA_04';sync(m,c);
  const relieved=ai.Crisis.assess(m,c,f);
  assert(!relieved.active&&relieved.replanned);
  assert.equal(life(m,f),before);
  ai.Crisis.commitAssessment(m,f,relieved);
  assert.equal(m.ai_runtime.crisis_lifecycle[f].metrics.crisisExits,1);
  m.calendar.month++;m.field_armies.ARM_BRI_BURGOYNE.location_city_id='MA_03';sync(m,c);
  assert(ai.Crisis.assess(m,c,f).active);
 }
 console.log('PASS',f,'read, decision and lifecycle',sig(chosen));
}
{
 const {m,c}=start(),A=m.field_armies,from='MA_03',target='MA_02';
 A.ARM_BRI_GAGE.location_city_id='VA_05';sync(m,c);
 const direct=()=>pat.Crisis.directThreat(m,c,blue,target);
 const force=['ARM_BRI_HOWE','ARM_BRI_CLINTON','ARM_BRI_BURGOYNE'];
 function ratio(ids){
  const pre=B.prepareBattle(m,{origin_city_id:from,city_id:target,attacker_army_ids:ids,route_type:'LAND_ATTACK'},c,FC);
  return B.basePower(pre.attacker,FC.battle_engine,false)/B.basePower(pre.defender,FC.battle_engine,true);
 }
 assert.throws(()=>ratio(force),/BATTLE_JOINT_LEADER_REQUIRED/);
 const before=JSON.stringify(m),single=force.map(id=>ratio([id]));
 const projected=direct();
 assert.equal(projected.origin,from);assert.equal(projected.ratio,Math.max(...single));
 assert.equal(projected.manpower,A.ARM_BRI_HOWE.manpower);
 assert.equal(JSON.stringify(m),before);
 const officer=m.commanders[A.ARM_BRI_CLINTON.commander_id],role=officer.role;
 officer.role='方面軍司令官';
 assert.equal(direct().ratio,ratio(force),'senior in second position');
 officer.role=role;
 A.ARM_BRI_HOWE.retreat_recovery_no_attack_month=B.retreatRecoveryMonthKey(m);
 assert.equal(direct().ratio,single[1],'recovering strongest army must not hide the rest');
 m.calendar.month++;
 assert.equal(direct().ratio,single[0],'temporary lock must expire');
 A.ARM_BRI_HOWE.morale=9;
 assert.equal(direct().ratio,single[1]);
 A.ARM_BRI_CLINTON.manpower=99;
 assert.equal(direct().ratio,single[2]);
 A.ARM_BRI_BURGOYNE.battle_id='test';
 m.battles.test={status:'active',city_id:from};
 assert.equal(direct().ratio,0);
 console.log('PASS threat forecast',single);
}
{
 const {m,c}=start();
 // Reverse the roles. Two junior Patriot officers must still be visible.
 const a=m.field_armies;
 a.ARM_PAT_PUTNAM.location_city_id='MA_02';
 const direct=()=>roy.Crisis.directThreat(m,c,red,'MA_03');
 const legal=['ARM_PAT_GREENE','ARM_PAT_PUTNAM'];
 for(const unit of Object.values(a))if(unit.faction===blue&&!legal.includes(unit.id))delete a[unit.id];
 sync(m,c);
 const actual=direct();
 assert.equal(actual.origin,'MA_02');
 assert.equal(actual.manpower,Math.max(...legal.map(x=>a[x].manpower)));
 const old=B.prepareBattle;
 try{B.prepareBattle=()=>{throw Error('unexpected forecast error')};assert.throws(direct,/unexpected forecast error/)}
 finally{B.prepareBattle=old}
 console.log('PASS royal forecast and error visibility');
}
