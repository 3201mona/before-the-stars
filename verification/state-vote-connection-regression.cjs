'use strict';
// Exercise the browser factories and the political engine on the same board.
const {ctx}=require('./stage3-battle-scenario.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {ArmyPhase2Engine:E,PHASE2_CONFIG:phase,PoliticalPhaseEngine:P,POLITICAL_PHASE_CONFIG:pc}=ctx;
const fresh=()=>P.ensureState(structuredClone(ctx.PHASE2_STATE_SEED),pc);
const board=()=>structuredClone(ctx.CITY_COMMAND_DATA);
const state=(c,id)=>P.stateSummaries(c,pc).find(x=>x.colony_id===id);
const paid=(city,score=74,tier='MEDIUM')=>({score,action:{type:'OPINION',city,tier}});
const b='BRITISH',p='PATRIOT';
for(const f of [b,p]){
 const ops=(f===b?ctx.RoyalistAiTurn:ctx.PatriotAiTurn).Operations;
 const m=fresh(),c=board();
 m.current_faction=f;m.factions[f].treasury=4000;m.factions[f].commands_remaining=3;
 // Compare simulated and executed moves in every colony including the Maine district.
 let tested=0;
 for(const city of Object.values(c.cities)){
  const id=city.parent_colony_id||city.state_id;
  if(state(c,id).vote===f)continue;
  for(const tier of ['SMALL','MEDIUM','LARGE']){
   const row=paid(city.city_id,74,tier);
   const effect=ops.voteImpact(m,c,f,row);
   const out=E.executeOpinionCampaign(m,c,row.action.city,tier,phase,null);
   const after=state(out.city_state,id);
   if(!effect){assert.equal(out.result.support_change,0);continue;}
   assert.equal(effect.colony,id);
   assert.equal(effect.before,state(c,id).opinion);
   assert.equal(effect.after,after.opinion);
   assert.equal(effect.won,after.vote===f);
   assert.equal(effect.neutralized,state(c,id).vote!=='NEUTRAL'&&after.vote==='NEUTRAL');
   assert.equal(effect.cost,out.result.treasury_cost);tested++;
  }
 }
 assert(tested>=60);
 const lead={score:80,action:{type:f===b?'RECRUIT':'IMPROVE',kind:'REGULAR_RECRUITMENT',city:'VA_04'},field_value:{mission:{before_threat:.8,after_threat:.7}},formation_mission:{city:'VA_04'},operational_readiness:{stage:'SUSTAINABLE'}};
 const aid={score:79,action:{type:'STOCKPILE_AID',city:'VA_04'},supportAfter:f===b?36:42};
 const ny=paid('NY_04'),strategy={id:'POLITICAL_POWER_CONVERSION',score:88};
 const plan={choice:lead,candidates:[lead,aid,ny],profile:[{id:'CURRENT_FRONT_OPERATIONS',score:85},strategy],votePortfolio:{active:true,target:'NY'},lifecycle:{breakthrough_crisis:{snapshot:{enemyToFriendlyPowerRatio:.8,nextTurnEnemyToFriendlyPowerRatio:.9}}}};
 const check=()=>ops.connectVoteGoal(m,c,f,plan);
 if(f===p)for(const x of Object.values(c.cities))if(x.parent_colony_id==='NY')x.politics.independence_support=54;
 const result=check();assert.equal(result.choice.action.city,'NY_04');assert.equal(result.choice.action.layer_link.effect,'STATE_PROGRESS');
 assert.equal(ops.connectVoteGoal(m,c,f,result),result);
 assert.equal(lead.score,80);assert.equal(ny.score,74);assert.equal(ny.action.layer_link,undefined);
 for(const [x,key,value] of [[plan.lifecycle.breakthrough_crisis,'active',true],[plan.lifecycle.breakthrough_crisis.snapshot,'nextTurnEnemyToFriendlyPowerRatio',1],[strategy,'score',66],[lead.field_value.mission,'defense_secured',true],[lead.field_value.mission,'unlocked_attacks',['MD_01']],[ny,'score',72],[ny,'politicalFocus',{sink:true}],[ny,'trust_policy',{loss:1}],[ny,'operational_readiness',{admissible:false}],[ny,'strategic_balance_cap',74],[ny,'political_sequence','FREE_CONSOLIDATION_FIRST'],[plan.votePortfolio,'target','NC'],[m.factions[f],'treasury',1049]]){
  const old=x[key];x[key]=value;assert.equal(check(),plan,key);x[key]=old;
 }
 for(const x of Object.values(c.cities))if(x.parent_colony_id==='NY')x.politics.independence_support=f===b?40:59;
 assert.equal(check().choice.action.layer_link.effect,'VOTE_GAIN');
 for(const x of Object.values(c.cities))if(x.parent_colony_id==='NY')x.politics.independence_support=f===b?60:39;
 assert.equal(check().choice.action.layer_link.effect,'VOTE_NEUTRALIZED');
 console.log('PASS',f,tested,'campaign forecasts, shared rank, safety gates, rounding and vote transitions');
}
// Regression: a high-politics commander must not turn an unassigned campaign
// into a falsely predicted deciding vote. Verify both staff use and payment.
const scope={...ctx};scope.window=scope;
const script=fs.readFileSync(path.join(__dirname,'../runtime/patriot_ai_official_browser_v2.js'),'utf8');
vm.runInNewContext(script.replace('const api=load(',"window.civil=load('AI_OFFICIAL_CURRENT/civil_operations_v1.js');const api=load("),scope);
const m=fresh(),c=board();
m.current_faction=p;m.field_armies.ARM_PAT_WASHINGTON.location_city_id='MD_01';
for(const x of Object.values(c.cities))x.politics.independence_support=x.parent_colony_id==='MD'?55:65;
const row=scope.civil.opinionCandidates(m,c,p)[0],a=row.action;
const out=scope.PatriotAiTurn.executeNonBattle(m,c,a,{army:E,phaseConfig:phase});
assert.equal(row.finishesVote,state(out.cities,'MD').vote===p);
assert.equal(row.finishesVote,false);
assert.equal(out.military.field_armies.ARM_PAT_WASHINGTON.acted_this_month,m.field_armies.ARM_PAT_WASHINGTON.acted_this_month);
assert.equal(m.factions[p].treasury-out.military.factions[p].treasury,phase.opinion_campaign.tiers[a.tier].treasury_cost);
console.log('PASS no assumed commander',a.tier,state(out.cities,'MD').opinion);
