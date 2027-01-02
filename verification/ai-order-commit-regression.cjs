'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {mk,ctx,plans,tune}=require('./stage3-battle-scenario.cjs');
globalThis.PHASE2_CONFIG=ctx.PHASE2_CONFIG;
for(const file of ['retreat_recovery_rule_v1','retreat_recovery_ai_guard_v1','continuation_battle_ai_v1','operation_campaign_ai_v1'])
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../runtime',file+'.js'),'utf8'),ctx);
const Ai={PATRIOT:ctx.PatriotAiTurn,BRITISH:ctx.RoyalistAiTurn},eng={army:ctx.ArmyPhase2Engine,battle:ctx.BattleEngine,phaseConfig:ctx.PHASE2_CONFIG,political:ctx.PoliticalPhaseEngine,politicalConfig:ctx.POLITICAL_PHASE_CONFIG,naval:ctx.NavalControlEngine,cityConfig:ctx.CITY_COMMAND_CONFIG};
const {army:E,battle:B,phaseConfig:cfg}=eng;
const trial=require('./ai-layer-trial.cjs');
assert.equal(ctx.BTS_AI_LAYER_TRIAL,undefined);
for(const sc of plans){
 const f=sc.faction,api=Ai[f],ops=api.Operations,id=sc.origin,aid=sc.attacker;
 const {m,c}=mk(sc,37);
 m.factions[f].commands_remaining=3;
 m.city_logistics[id].material_stock=0;
 const city=c.cities[id],kind='REGULAR_RECRUITMENT';
 const improve=()=>E.improveFieldArmy(m,aid,kind,cfg,city);
 city.stockpile.MATERIALS=1698;
 const probe=improve(),cost=probe.result.materials_cost;
 assert(cost>0);
 assert.equal(probe.state.city_logistics[id].material_stock,1698-cost);
 assert.equal(city.stockpile.MATERIALS,1698);
 assert.equal(m.city_logistics[id].material_stock,0);
 const recruit={type:f==='PATRIOT'?'IMPROVE':'RECRUIT',kind,army_id:aid,city:id,operational_reason:kind};
 const activation=api.executeNonBattle(m,c,recruit,eng);
 assert.equal(activation.cities.cities[id].stockpile.MATERIALS,1698-cost);
 assert.equal(activation.military.city_logistics[id].material_stock,1698-cost);
 city.stockpile.MATERIALS=cost;
 assert.equal(improve().state.city_logistics[id].material_stock,0);
 m.city_logistics[id].material_stock=1500;
 city.stockpile.MATERIALS=0;
 assert.throws(improve,/MATERIALS_INSUFFICIENT/);
 let notes=0;
 const stage=()=>{ops.beginOrder(m);ops.stageOrder(m,c,f,{candidates:[{action:recruit,score:80}]},recruit,(view,a)=>{notes++;assert.equal(a.type,'ATTACK');});};
 stage();
 assert.throws(()=>api.executeNonBattle(m,c,recruit,eng),/MATERIALS_INSUFFICIENT/);
 assert.equal(notes,0);assert(!m.ai_runtime?.operations?.[f]);
 // A denied reinforcement may select an alternate normal action directly.
 city.stockpile.MATERIALS=1698;
 m.field_armies[aid].manpower=3000; // Ensure both fixtures qualify for a group mission (minimum 2500).
 ops.beginOrder(m);ops.stageOrder(m,c,f,{candidates:[{action:recruit,score:80}]},recruit);
 const replacement=api.executeNonBattle(m,c,recruit,eng).military;
 assert.equal(replacement.ai_runtime.operations[f].group_missions[id].last_action,recruit.type);
 assert.equal(replacement.ai_runtime.operations[f].last_order.type,recruit.type);
 city.stockpile.MATERIALS=1698;
 m.field_armies[aid].manpower=tune(sc,1.02).manpower;
 const attack={type:'ATTACK',origin:id,target:sc.target,ids:[aid],leader:aid,route:'ATTACK',tactic:'normal_attack',operational_reason:'DELIBERATE_ENGAGEMENT',planned_reinforcement_id:sc.reinforcement};
 stage();
 assert(!m.ai_runtime?.operational_campaign?.[f]?.plans?.length);
 const result=api.prepareAttack(m,c,attack,eng),post=result.state,bid=result.battle.id;
 assert.equal(notes,1);assert(!m.ai_runtime?.operations?.[f]);
 assert.equal(post.ai_runtime.operations[f].group_missions[id].last_action,'ATTACK');
 assert.equal(post.ai_runtime.operations[f].assignments[aid].objective,sc.target);
 assert.equal(post.ai_runtime.operational_campaign[f].plans.length,1);
 const first=B.resolveBattle(post,bid,'normal_attack',c,cfg,E,'hold_line');
 assert(!first.resolution.decisive);
 const battle=B.continueBattle(first.state,bid,E).state;battle.calendar.month=7;
 battle.factions[f].commands_remaining=3;
 const order={type:'BATTLE_REINFORCEMENT',ids:[sc.reinforcement],origin:sc.reinfOrigin,city:sc.target,target:sc.target,battle_id:bid,operational_reason:'PLANNED_DECISIVE_REINFORCEMENT'};
 const send=api.executeNonBattle(battle,c,order,eng).military;
 assert.equal(send.ai_runtime.operations[f].group_missions[sc.reinfOrigin].last_action,order.type);
 assert.equal(send.ai_runtime.operational_campaign[f].plans[0].reinforcements_sent,1);
 const leave=api.executeNonBattle(battle,c,{type:'BATTLE_WITHDRAW',battle_id:bid,city:sc.target},eng);
 assert.equal(leave.withdrawn,true);
 assert.equal(leave.military.ai_runtime.operations[f].last_order.type,'BATTLE_WITHDRAW');
 assert.equal(leave.military.ai_runtime.operations[f].last_order.battle_id,bid);
 assert.equal(send.ai_runtime.operations[f].last_order.type,'BATTLE_REINFORCEMENT');
 assert.equal(post.ai_runtime.operations[f].last_order.type,'ATTACK');
 assert.equal(leave.military.ai_runtime.operations[f].group_missions[id].last_action,'ATTACK');
 // Check shared comparison on mirrored support changes, and refusal paths.
 const top={score:80,action:recruit,field_value:{mission:{before_threat:.8,after_threat:.75}},formation_mission:{city:id},operational_readiness:{stage:'SUSTAINABLE'}};
 const aidRow={score:74,action:{type:'SECURITY',city:id},formation_mission:{city:id,supply_months:4},politicalFocus:{ownFootprint:1,vote:'NEUTRAL'},political_expansion_role:'CONSOLIDATE_CONTROLLED_NEUTRAL',supportAfter:city.politics.independence_support+(f==='PATRIOT'?1:-1)};
 const plan={profile:[{id:'POLITICAL_POWER_CONVERSION',score:88}],lifecycle:{breakthrough_crisis:{snapshot:{enemyToFriendlyPowerRatio:.8,nextTurnEnemyToFriendlyPowerRatio:.9}}},choice:top,candidates:[top,aidRow]};
 const check=()=>trial.connect(m,c,f,plan);
 assert.equal(check().choice.layer_link.effect,'LOCAL_SUPPORT');
 assert.equal(trial.contribution(c,f,'CURRENT_FRONT_OPERATIONS',{...top,formation_mission:{objective:sc.target},field_value:{mission:{unlocked_attacks:[{target:sc.target}]}}}),'READY_OBJECTIVE');
 assert.equal(trial.contribution(c,f,'SUSTAIN_FIELD_FORCE',{action:{type:'TRANSPORT'},operational_readiness:{improves_supply:true}}),'SUPPLY_RECOVERY');
 assert.equal(trial.contribution(c,f,'POLITICAL_POWER_CONVERSION',{...aidRow,action:{type:'OPINION'},finishesVote:true}),'VOTE_GAIN');
 assert(trial.limitRepeat(activation.military,f,id,.8,.9,top.field_value.mission));
 assert(!trial.limitRepeat(activation.military,f,id,.8,1,top.field_value.mission));
 assert.equal(trial.connect(m,c,f,check()).choice.action.type,'SECURITY');
 for(const [obj,key,value] of [[plan.lifecycle.breakthrough_crisis,'active',true],[top.field_value.mission,'defense_secured',true],[top.field_value.mission,'unlocked_attacks',[sc.target]],[aidRow,'score',72],[aidRow,'supportAfter',city.politics.independence_support],[aidRow,'trust_policy',{allowed:false}],[aidRow,'operational_readiness',{admissible:false}],[aidRow.politicalFocus,'sink',true],[plan.lifecycle.breakthrough_crisis.snapshot,'nextTurnEnemyToFriendlyPowerRatio',1]]){
  const prior=obj[key];obj[key]=value;assert.equal(check(),plan,key);obj[key]=prior;
 }
 console.log('PASS',f,'stock, rejected command, substituted attack, reinforcement, withdrawal and guarded comparison');
}
