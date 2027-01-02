'use strict';
// Isolated trial. Not loaded by game.html. No new orders, no persistent flags,
// no change to tactical eligibility or the existing campaign comparison.
function limitRepeat(m,f,id,now,next,mission){
 return Math.max(now,next)<1&&!mission?.defense_secured&&!mission?.unlocked_attacks?.length
  &&m.action_log?.some(e=>e.turn_index===m.calendar.turn_index&&e.faction===f
   &&e.type==='ARMY_IMPROVED'&&e.preview?.city_id===id&&['REGULAR_RECRUITMENT','TRAINING'].includes(e.improvement));
}
function contribution(c,f,goal,row){
 const a=row.action,r=row.operational_readiness,unit=row.formation_mission;
 if(!a||row.trust_policy?.allowed===false||row.trust_policy?.loss>0||r?.admissible===false||r?.unknowns?.length)return;
 if(goal==='SUSTAIN_FIELD_FORCE'&&r?.improves_supply&&['TRANSPORT','DAMAGE_REPAIR'].includes(a.type))return 'SUPPLY_RECOVERY';
 if(r?.blockers?.length||r?.stage==='STABILIZE')return;
 if(goal==='POLITICAL_POWER_CONVERSION'){
  const focus=row.politicalFocus;
  if(!focus||focus.sink||focus.vote===f)return;
  if(row.finishesVote===true&&a.type==='OPINION')return 'VOTE_GAIN';
  // Only consolidate a held foothold where the predicted change is beneficial.
  const city=c.cities[a.city],before=city?.politics?.independence_support;
  if(!['SECURITY','STOCKPILE_AID'].includes(a.type)||!Number.isFinite(before)||!Number.isFinite(row.supportAfter)
    ||unit?.city!==a.city||unit.supply_months<2||!(focus.ownFootprint>0)||focus.vote!=='NEUTRAL'
    ||row.political_expansion_role!=='CONSOLIDATE_CONTROLLED_NEUTRAL')return;
  if((row.supportAfter-before)*(f==='PATRIOT'?1:-1)>0)return 'LOCAL_SUPPORT';
 }
 if(goal==='CURRENT_FRONT_OPERATIONS'&&unit){
  const gain=row.field_value?.mission;
  if(gain?.defense_secured)return 'SECURE_DEFENSE';
  if(unit.objective&&gain?.unlocked_attacks?.some(x=>(x.target||x)===unit.objective))return 'READY_OBJECTIVE';
 }
 if(goal==='PATRIOT_BASE_CAMPAIGN'&&a.campaign_operation&&a.type==='NAVAL')return 'CAMPAIGN_ACCESS';
}
function connect(m,c,f,plan){
 const rows=plan.candidates,top=plan.choice,gain=top?.field_value?.mission;
 if(!gain||!rows?.length||rows[0]!==top||!['TRAINING','REGULAR_RECRUITMENT'].includes(top.action.kind||top.action.operational_reason)
   ||top.layer_link||!top.formation_mission||gain.defense_secured||gain.unlocked_attacks?.length
   ||!(gain.before_threat<1)||!(gain.after_threat<1)||top.operational_readiness?.stage!=='SUSTAINABLE'
   ||top.action.campaign_operation||top.trust_policy?.critical||top.trust_policy?.before?.critical)return plan;
 const crisis=plan.lifecycle?.breakthrough_crisis,s=crisis?.snapshot;
 if(crisis?.active||s?.crisisTriggered||!s||!(Math.max(s.enemyToFriendlyPowerRatio,s.nextTurnEnemyToFriendlyPowerRatio)<1))return plan;
 const priority=[...(plan.profile||[])].sort((x,y)=>y.score-x.score)[0];
 if(!priority||priority.score<80||contribution(c,f,priority.id,top))return plan;
 // Only break a close comparison. Preserve both original scores for the
 // subsequent deliberate-operation check. Do not boost unrelated candidates.
 const margin=Math.min(7,top.score*.10);
 for(const row of rows.slice(1)){
  const gap=top.score-row.score;
  if(!(gap>=0&&gap<=margin&&row.score>0))continue;
  const effect=contribution(c,f,priority.id,row);
  if(!effect)continue;
  const link={goal:priority.id,effect,prior:top.action.type,city:top.action.city,prior_score:top.score,score:row.score,gap};
  const choice={...row,layer_link:link,action:{...row.action,layer_link:link}};
  return {...plan,candidates:[choice,...rows.filter(x=>x!==row)],choice};
 }
 return plan;
}
function install(ctx,mode){
 if(!['fixed','hold','link','both'].includes(mode))throw Error('invalid --layers');
 ctx.BTS_AI_LAYER_TRIAL={limitRepeat:['hold','both'].includes(mode)?limitRepeat:null,connect:['link','both'].includes(mode)?connect:null};
}
module.exports={install,connect,limitRepeat,contribution};
