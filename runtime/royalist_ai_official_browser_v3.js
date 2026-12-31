(function(){'use strict';
const process={env:{}};
const modules=Object.create(null),cache=Object.create(null);
window.BTSInstallAIShared(modules,process);
modules['AI_OFFICIAL_CURRENT/civil_operations_v1.js']=function(require,module,exports){
'use strict';
// AI-side use of V1.28 civilian commands plus political-expansion coordination.
// Paid opinion campaigns should normally expand into nearby neutral states; repeated
// counter-campaign sinks are handed back to the military layer when practical.
const E=require('../runtime/army_phase2_engine_v0_74_retreat.js');
const C=require('../runtime/city_command_engine_v0_18.js');
const P=require('../runtime/political_phase_engine_v0_77_portraits.js');
const phase=require('../source_data/phase2_config_v0_9_funds.json');
const cityConfig=require('../source_data/city_command_config_v0_17.json');
const political=require('../source_data/political_phase_config_v0_1.json');
const clamp=(x,lo=0,hi=100)=>Math.max(lo,Math.min(hi,x));
const copy=x=>JSON.parse(JSON.stringify(x));
const enemyOf=f=>f==='PATRIOT'?'BRITISH':'PATRIOT';
let candidateEnabled=true;
function neighbors(c,id){return (c.topology?.edges||[]).filter(e=>!String(e.type).startsWith('water_')&&e.counts_as_land_adjacency!==false&&(e.a===id||e.b===id)).map(e=>e.a===id?e.b:e.a);}
function stateIdForCity(city){const id=city?.parent_colony_id;return id==='ME'?'MA':id;}
function stateCities(c,colony){return Object.values(c.cities||{}).filter(city=>stateIdForCity(city)===colony);}
function troopsAt(m,id,f){return Object.values(m.field_armies||{}).filter(a=>a.faction===f&&a.location_city_id===id&&a.manpower>0).reduce((n,a)=>n+a.manpower,0)+(m.garrisons?.[id]?.faction===f?m.garrisons[id].manpower:0);}
function monthIndex(year,month){return Number(year)*12+Number(month);}
function historyMonthIndex(entry){const parts=String(entry?.month||'').split('-').map(Number);return parts.length>=2&&Number.isFinite(parts[0])&&Number.isFinite(parts[1])?monthIndex(parts[0],parts[1]):-999999;}
function currentMonthOpinionCount(m,f){const key=`${m.calendar.year}-${m.calendar.month}`;return(m.opinion_campaign_history||[]).filter(x=>x.faction===f&&x.month===key).length;}
function recentOpinionCounts(m,colony,months=6){const now=monthIndex(m.calendar.year,m.calendar.month),counts={PATRIOT:0,BRITISH:0};for(const x of m.opinion_campaign_history||[]){const city=String(x.city_id||''),entryColony=city.startsWith('ME_')?'MA':city.slice(0,2);if(entryColony!==colony)continue;const age=now-historyMonthIndex(x);if(age<0||age>=months)continue;if(x.faction in counts)counts[x.faction]++;}return counts;}
function politicalFocus(m,c,f,enemyTarget=null){
 const enemy=enemyOf(f),summaries=P.stateSummaries(c,political),ownControlled=new Set(Object.values(c.cities||{}).filter(city=>P.militaryControl(m,city.city_id,political)===f).map(city=>city.city_id));
 const rows=[];
 for(const summary of summaries){
  if(summary.vote!=='NEUTRAL'&&!(f==='BRITISH'&&summary.vote==='PATRIOT'&&summary.colony_id===enemyTarget))continue;
  const cities=stateCities(c,summary.colony_id);if(!cities.length)continue;
  const ownFootprint=cities.filter(city=>ownControlled.has(city.city_id)).length;
  const adjacentOwn=new Set();for(const city of cities)for(const id of neighbors(c,city.city_id))if(ownControlled.has(id))adjacentOwn.add(id);
  const enemyFootprint=cities.filter(city=>P.militaryControl(m,city.city_id,political)===enemy).length;
  const counts=recentOpinionCounts(m,summary.colony_id,6),sink=counts[f]>=2&&counts[enemy]>=2;
  const opinion=Number(summary.opinion),gap=f==='PATRIOT'?Math.max(0,60-opinion):Math.max(0,opinion-39.9);
  const proximity=ownFootprint*18+Math.min(24,adjacentOwn.size*8)+Math.max(0,8-enemyFootprint*2);
  const score=proximity+Math.max(0,18-gap*1.1)+(ownFootprint?12:0)-(sink?18:0);
  rows.push({colony:summary.colony_id,opinion,vote:summary.vote,gap,ownFootprint,adjacentOwn:adjacentOwn.size,enemyFootprint,recentOwn:counts[f],recentEnemy:counts[enemy],sink,score});
 }
 rows.sort((a,b)=>b.score-a.score||a.gap-b.gap||b.ownFootprint-a.ownFootprint);return rows;
}
function opinionCandidates(m,c,f,enemyTarget=null){
 if(!candidateEnabled||currentMonthOpinionCount(m,f)>=1)return[];
 const cash=Number(m.factions?.[f]?.treasury)||0;if(cash<150)return[];
 const options=politicalFocus(m,c,f,enemyTarget),focus=options.filter(x=>x.vote==='NEUTRAL');
 const near=focus.filter(x=>x.ownFootprint>0||x.adjacentOwn>0),pool=(near.length?near:focus).slice(0,5),rows=[];
 // Keep every existing neutral slot. Only the current military objective may be hostile.
 const hostile=options.find(x=>x.vote==='PATRIOT'&&x.colony===enemyTarget);
 if(hostile)pool.push(hostile);
 const campaign=f==='BRITISH'&&m.ai_strategy_state?.BRITISH?.first_vote_campaign;
 const goal=campaign?.active&&focus.find(x=>x.colony===campaign.target_colony);
 if(goal&&!pool.includes(goal))pool.push(goal);
 for(const ctx of pool){
  const before=P.stateSummaries(c,political).find(x=>x.colony_id===ctx.colony);if(!before)continue;
  let best=null;
  for(const city of stateCities(c,ctx.colony))for(const tier of ['SMALL','MEDIUM','LARGE']){try{
   // The turn executor pays for the campaign without assigning an army commander.
   const input=copy(m);input.current_faction=f;
   const p=E.previewOpinionCampaign(input,c,city.city_id,tier,phase,null),direction=f==='PATRIOT'?p.after-p.before:p.before-p.after;if(direction<=0||p.treasury_cost>cash)continue;
   const board=copy(c);board.cities[city.city_id].politics.independence_support=p.after;const after=P.stateSummaries(board,political).find(x=>x.colony_id===ctx.colony);if(!after)continue;
   const delta=f==='PATRIOT'?Number(after.opinion)-Number(before.opinion):Number(before.opinion)-Number(after.opinion),finishes=after.vote===f;
   const reserve=Math.min(600,Math.max(200,Math.round(cash*.18)));if(cash-p.treasury_cost<reserve&&!finishes)continue;
   const futureCommands=finishes?0:Math.ceil(Math.max(0,ctx.gap-delta)/Math.max(.25,delta));
   let score=68+Math.min(32,ctx.score*.52)+Math.min(30,delta*6)+(finishes?40:0)+(P.militaryControl(m,city.city_id,political)===f?6:0)-p.treasury_cost/18-Math.min(30,futureCommands*5);
   // A campaign costs one full command regardless of tier. Repeating SMALL when MEDIUM can materially shorten the job is command-inefficient.
   if(tier==='SMALL'&&!finishes&&futureCommands>=1)score-=14;
   if(tier==='MEDIUM'&&!finishes)score+=8;
   if(tier==='LARGE'&&!finishes&&cash<2200)score-=8;
   // Once troops hold a foothold, prefer free security / stockpile distribution before paying for more propaganda unless this action finishes the vote.
   if(ctx.ownFootprint>0&&!finishes)score-=12;
   // If the state is adjacent but has no footprint yet, military entry is usually more valuable than paying repeatedly from outside.
   if(ctx.ownFootprint===0&&ctx.adjacentOwn>0&&!finishes)score-=10;
   if(ctx.sink)score-=finishes?10:52;
   if(ctx===goal&&!finishes&&!ctx.sink){
    const plan=campaign.metrics, steps=plan?.estimatedCampaigns;
    const untilCouncil=3-Number(m.calendar.month)%3;
    if(steps===2&&delta+plan.bestCampaignDelta>=ctx.gap&&cash>=p.treasury_cost+plan.bestCampaignCost+reserve)
     score+=untilCouncil>=steps?42:22;
   }
   const row={operation:'NEUTRAL_STATE_POLITICAL_EXPANSION',score,action:{type:'OPINION',city:city.city_id,tier,strategic_reason:`EXPAND_NEUTRAL_${ctx.colony}`,operational_reason:'NEARBY_NEUTRAL_STATE_EXPANSION'},politicalFocus:ctx,finishesVote:finishes,futureCommands};
   if(ctx===hostile){
    row.action.strategic_reason=`CONTEST_VOTE_${ctx.colony}`;
    row.action.operational_reason='CONTEST_PATRIOT_STATE';
    row.operation='CONTEST_PATRIOT_STATE';
    row.neutralizes=after.vote==='NEUTRAL';
   }
   if(!best||(row.neutralizes!==best.neutralizes?row.neutralizes:row.score>best.score))best=row;
  }catch{}}
  if(best)rows.push(best);
 }
 return rows.sort((a,b)=>b.score-a.score).slice(0,6);
}
function reweightPoliticalRows(m,c,f,rows){
 const enemy=enemyOf(f),focus=politicalFocus(m,c,f),map=Object.fromEntries(focus.map(x=>[x.colony,x])),top=new Set(focus.slice(0,2).map(x=>x.colony)),paidUsed=currentMonthOpinionCount(m,f)>=1,summaries=P.stateSummaries(c,political),summaryMap=Object.fromEntries(summaries.map(x=>[x.colony_id,x]));
 for(const row of rows){const a=row.action||{},city=c.cities?.[a.city||a.target],colony=stateIdForCity(city),ctx=map[colony],summary=summaryMap[colony];
  if(a.type==='OPINION'){
   if(paidUsed)row.score-=90;
   if(summary?.vote==='NEUTRAL'&&top.has(colony))row.score+=10;
   if(summary?.vote===enemy){row.enemyVotePenalty=22;row.score-=row.enemyVotePenalty;}
   if(String(a.strategic_reason||'').includes('DENY_'))row.score-=16;
   if(ctx?.sink&&!row.finishesVote)row.score-=42;
   if(summary?.vote==='NEUTRAL'&&ctx?.ownFootprint>0&&!row.finishesVote)row.score-=8;
   if(summary?.vote==='NEUTRAL'&&ctx?.ownFootprint===0&&ctx?.adjacentOwn>0&&!row.finishesVote)row.score-=8;
  }
  if(['SECURITY','STOCKPILE_AID'].includes(a.type)&&summary?.vote==='NEUTRAL'&&ctx?.ownFootprint>0&&(top.has(colony)||ctx.adjacentOwn>0)){row.score+=18;row.political_expansion_role='CONSOLIDATE_CONTROLLED_NEUTRAL';}
  if(['ATTACK','MOVE'].includes(a.type)&&summary?.vote==='NEUTRAL'&&ctx&&(top.has(colony)||ctx.adjacentOwn>0||ctx.ownFootprint>0)&&a.target){row.score+=ctx?.ownFootprint?5:12;row.political_expansion_role='ESTABLISH_MILITARY_FOOTPRINT';}
  if(['ATTACK','MOVE'].includes(a.type)&&ctx?.sink&&a.target){row.score+=a.type==='ATTACK'?24:14;row.political_sink_switch='MILITARY_CONTROL';}
 }
 // Within a nearby neutral state, prefer a coherent sequence: establish military control, then use free security/stockpile work, and pay for opinion only when it is clearly the better shortcut or finishes the vote.
 for(const ctx of focus){
  const summary=summaryMap[ctx.colony];if(summary?.vote!=='NEUTRAL')continue;
  const local=rows.filter(row=>{const a=row.action||{},city=c.cities?.[a.city||a.target];return stateIdForCity(city)===ctx.colony;});
  const paid=local.filter(row=>row.action?.type==='OPINION'&&!row.finishesVote);if(!paid.length)continue;
  const free=local.filter(row=>['SECURITY','STOCKPILE_AID'].includes(row.action?.type)&&row.political_expansion_role==='CONSOLIDATE_CONTROLLED_NEUTRAL').sort((a,b)=>b.score-a.score)[0];
  const entry=local.filter(row=>['ATTACK','MOVE'].includes(row.action?.type)&&row.political_expansion_role==='ESTABLISH_MILITARY_FOOTPRINT').sort((a,b)=>b.score-a.score)[0];
  if(ctx.ownFootprint>0&&free&&free.score>=45){for(const row of paid){const cap=free.score-8;if(row.score>cap){row.political_sequence_original_score=row.score;row.score=cap;row.political_sequence='FREE_CONSOLIDATION_FIRST';}}}
  else if(ctx.ownFootprint===0&&ctx.adjacentOwn>0&&entry&&entry.score>=65){for(const row of paid){const cap=entry.score-6;if(row.score>cap){row.political_sequence_original_score=row.score;row.score=cap;row.political_sequence='MILITARY_FOOTPRINT_FIRST';}}}
 }
 return rows;
}
function isPoliticalExpansionRow(row){const a=row.action||{},reason=String(a.strategic_reason||''),op=String(row.operation||'');return a.type==='OPINION'||['SECURITY','STOCKPILE_AID'].includes(a.type)||reason.includes('EXPAND_NEUTRAL_')||reason.includes('CIVIL_CONSOLIDATION')||op==='NEUTRAL_STATE_POLITICAL_EXPANSION';}
function isOperationalMilitaryRow(row){const a=row.action||{},reason=String(a.strategic_reason||'');if(isPoliticalExpansionRow(row))return false;if(['ATTACK','RECRUIT','IMPROVE','TRAINING','EQUIPMENT','FORM','GARRISON','TRANSPORT','SEA_TRANSPORT','FORCED_REQUISITION_AI'].includes(a.type))return true;if(a.type==='MOVE'&&!reason.includes('VOTE')&&!reason.includes('EXPAND_NEUTRAL'))return true;return false;}
function applyStrategicBalance(m,c,f,rows){
 const military=rows.filter(isOperationalMilitaryRow).sort((a,b)=>b.score-a.score),best=military[0];if(!best)return rows;
 const bestAttack=military.filter(x=>x.action?.type==='ATTACK').sort((a,b)=>b.score-a.score)[0];
 let gap=0;if(best.score>=115)gap=18;else if(best.score>=95)gap=11;else if(best.score>=80)gap=5;
 for(const row of rows){if(!isPoliticalExpansionRow(row))continue;let cap=Infinity;if(gap)cap=Math.min(cap,best.score-gap);if(bestAttack?.score>=90&&row.action?.type==='OPINION')cap=Math.min(cap,bestAttack.score-15);if(Number.isFinite(cap)&&row.score>cap){row.strategic_balance_original_score=row.score;row.score=cap;row.strategic_balance_cap=cap;}}
 return rows;
}
function preview(m,c,f,a){
 const city=c.cities?.[a.city];if(!city||P.militaryControl(m,a.city,political)!==f)throw new Error('CIVIL_CITY_NOT_CONTROLLED');
 if((m.factions?.[f]?.commands_remaining||0)<1)throw new Error('COMMANDS_EXHAUSTED');
 const army=a.commander_id?Object.values(m.field_armies||{}).find(x=>x.commander_id===a.commander_id&&x.faction===f&&x.location_city_id===a.city&&x.manpower>0&&!x.acted_this_month):null;
 if(a.commander_id&&!army)throw new Error('COMMANDER_NOT_AVAILABLE');
 const commander=army&&m.commanders[a.commander_id],sign=f==='PATRIOT'?1:-1;
 let cooperation=0,magnitude=0,food=0,materials=0;
 if(a.type==='SECURITY'){
  const score=commander?Math.round(commander.stats.charisma*.60+commander.stats.politics*.40):0;
  cooperation=commander?(score>=85?7:score>=65?6:score>=45?5:4):3;
  magnitude=commander?(score>=65?3:2):1;
 }else if(a.type==='STOCKPILE_AID'){
  food=Math.floor(Number(a.food)||0);materials=Math.floor(Number(a.materials)||0);
  if(food<0||materials<0||food+materials<=0||food>city.stockpile.FOOD||materials>city.stockpile.MATERIALS)throw new Error('STOCKPILE_AID_AMOUNT_INVALID');
  const score=commander?commander.stats.logistics*.7+commander.stats.charisma*.3:0,mult=commander?(.75+score/150):.75;
  cooperation=clamp(Math.round((food+materials)/250*mult),1,10);
  magnitude=clamp(Math.round(cooperation*.45),1,5);
 }else throw new Error('CIVIL_ACTION_INVALID');
 const before=city.politics.independence_support,after=clamp(before+sign*magnitude),beforeCoop=city.politics.public_cooperation,afterCoop=clamp(beforeCoop+cooperation);
 return{city:a.city,type:a.type,faction:f,commander_id:commander?.id||null,army_id:army?.id||null,food,materials,before,after,before_cooperation:beforeCoop,after_cooperation:afterCoop,support_change:after-before,cooperation_change:afterCoop-beforeCoop,command_cost:1};
}
function execute(m,c,f,a){const effect=preview(m,c,f,a),state=copy(m),cities=copy(c),city=cities.cities[a.city];
 city.stockpile.FOOD-=effect.food;city.stockpile.MATERIALS-=effect.materials;city.politics.independence_support=effect.after;city.politics.public_cooperation=effect.after_cooperation;
 if(effect.army_id)state.field_armies[effect.army_id].acted_this_month=true;
 state.factions[f].commands_remaining--;
 E.appendAction(state,{type:a.type==='SECURITY'?'CIVIL_SECURITY_EXECUTED':'STOCKPILE_AID_EXECUTED',faction:f,city_id:a.city,food:effect.food,materials:effect.materials,support_change:effect.support_change,support_before:effect.before,support_after:effect.after,cooperation_change:effect.cooperation_change});
 return{m:state,c:cities,effect};
}
function recent(m,id,f){return(m.action_log||[]).some(x=>x.year===m.calendar.year&&x.month===m.calendar.month&&x.faction===f&&x.city_id===id&&['CIVIL_SECURITY_EXECUTED','STOCKPILE_AID_EXECUTED'].includes(x.type));}
function repeatedSecurityWithoutProgress(m,id,f,currentSupport){
 const now=monthIndex(m.calendar.year,m.calendar.month);
 const prior=(m.action_log||[]).filter(x=>x.type==='CIVIL_SECURITY_EXECUTED'&&x.city_id===id&&x.faction===f&&Number.isFinite(Number(x.support_before))&&now-monthIndex(x.year,x.month)>0&&now-monthIndex(x.year,x.month)<=5).slice(-2);
 return prior.length===2&&prior.every(x=>Number(x.support_before)===currentSupport&&Number(x.support_after)!==Number(x.support_before));
}
function safeReserves(m,c,id){const city=c.cities[id],troops=E.logisticsConsumptionTroopsByCity(m,phase).totals[id]||0,cloneCity={...city,stationed_field_army_consumption_troops:troops};const food=C.monthlyBalance(cloneCity,'FOOD',cityConfig),materials=C.monthlyBalance(cloneCity,'MATERIALS',cityConfig);
 return{food:Math.ceil(Math.max(200,-food.net*6+200)),materials:Math.ceil(Math.max(150,-materials.net*6+150)),food_net:food.net,materials_net:materials.net};}
function voteAfter(colony,id,after){
 const cities=colony.map(x=>x.city_id===id?{...x,politics:{...x.politics,independence_support:after}}:x);
 return P.stateVote(P.stateOpinion(cities),political);
}
function civicDiscounts(m,city,colony,opinion,reserve,localRows){
 const id=city.city_id,support=city.politics.independence_support,coop=city.politics.public_cooperation;
 const now=monthIndex(m.calendar.year,m.calendar.month);
 const repeated=(m.action_log||[]).some(x=>{
  if(x.faction!=='BRITISH'||x.city_id!==id||!['CIVIL_SECURITY_EXECUTED','STOCKPILE_AID_EXECUTED'].includes(x.type))return false;
  const age=now-monthIndex(x.year,x.month);return age>0&&age<=2;
 });
 const vote=P.stateVote(opinion,political);
 for(const row of localRows){
  const a=row.action;
  if(a.strategic_reason==='DENY_INVADER_SUPPLY')continue;
  let penalty=repeated?4:0;
  if(a.type==='STOCKPILE_AID'){
   if(support<=10&&coop>=85)penalty+=4;
   // Reduce the discount when supplies would otherwise overflow next month.
   const overflow=(a.food>0&&city.stockpile.FOOD+reserve.food_net>city.capacity?.FOOD)||
    (a.materials>0&&city.stockpile.MATERIALS+reserve.materials_net>city.capacity?.MATERIALS);
   if(overflow)penalty=Math.floor(penalty/2);
  }
  if(penalty&&voteAfter(colony,id,row.supportAfter)===vote)row.civicDiscount=penalty;
 }
}
function candidates(m,c,f){
 if(!candidateEnabled)return[];
 const rows=[],chief=Object.values(m.field_armies||{}).find(a=>a.faction===f&&m.commanders?.[a.commander_id]?.role==='総司令官'&&a.manpower>0),allCities=Object.values(c.cities||{}),focus=politicalFocus(m,c,f),focusMap=Object.fromEntries(focus.map(x=>[x.colony,x])),topFocus=new Set(focus.slice(0,2).map(x=>x.colony));
 // A small coastal garrison can deny supplies to a real, legal enemy landing route.
 const landingTargets=new Set(),enemy=enemyOf(f);
 for(const origin of new Set(Object.values(m.field_armies||{}).filter(a=>a.faction===enemy&&a.manpower>=1000&&c.cities[a.location_city_id]?.geography?.is_port).map(a=>a.location_city_id))){
  try{for(const id of C.getCommandCandidates(c,{command_type:'LANDING_ATTACK',origin_city_id:origin,faction:enemy}))landingTargets.add(id);}catch{}
 }
 for(const city of allCities){const id=city.city_id;if(P.militaryControl(m,id,political)!==f||recent(m,id,f))continue;
  const support=Number(city.politics.independence_support);
  if(support===(f==='PATRIOT'?100:0))continue;
  const selected=Object.values(m.field_armies||{}).filter(a=>a.faction===f&&a.location_city_id===id&&a.manpower>0&&!a.acted_this_month&&m.commanders?.[a.commander_id]?.role!=='総司令官'&&(!a.battle_id||!['active','awaiting_tactic','awaiting_continuation'].includes(m.battles?.[a.battle_id]?.status))).sort((a,b)=>(m.commanders?.[b.commander_id]?.stats?.charisma||0)-(m.commanders?.[a.commander_id]?.stats?.charisma||0))[0];
  const star=city.politics.political_importance,goal=f==='PATRIOT'?58:42,dist=f==='PATRIOT'?Math.max(0,goal-support):Math.max(0,support-goal),colony=allCities.filter(x=>stateIdForCity(x)===stateIdForCity(city)),pop=colony.reduce((n,x)=>n+Number(x.bases.population||0),0),share=pop?city.bases.population/pop:0;
  const colonyOpinion=pop?Math.round(colony.reduce((n,x)=>n+Number(x.bases.population||0)*Number(x.politics.independence_support||0),0)/pop):50;
  const voteMargin=f==='PATRIOT'?60-colonyOpinion:colonyOpinion-39;
  const voteProgress=voteMargin>0&&voteMargin<=12&&((m.political_phase?.commander_reserves?.[f]?.length||0)<2)?8:0;
  const colonyId=stateIdForCity(city),ctx=focusMap[colonyId],focusBonus=topFocus.has(colonyId)?18:ctx?.sink?12:0;
  const enemyAdj=neighbors(c,id).reduce((n,x)=>n+troopsAt(m,x,enemy),0),own=troopsAt(m,id,f),threatened=enemyAdj>=Math.max(1000,own*1.2)||landingTargets.has(id),remote=chief?.location_city_id!==id;
  const commander=selected?.commander_id||null,firstLocal=rows.length;
  for(const commanderId of [null,...(selected?[commander]:[])]){
   const base={type:'SECURITY',city:id,commander_id:commanderId,strategic_reason:'CIVIL_CONSOLIDATION',operational_reason:'SECURE_LOCAL_SUPPORT'};
   try{const p=preview(m,c,f,base),gain=Math.abs(p.support_change);if(gain<=0)continue;let score=48+gain*share*8+(dist>0&&gain>=dist?star*12:dist>0?Math.max(0,9-dist)*1.4:-16)+voteProgress+focusBonus+(p.cooperation_change>=3&&city.politics.public_cooperation<70?3:0)-(commanderId?7:0)-(threatened&&own>1000?8:0);
    const stalled=dist>2&&repeatedSecurityWithoutProgress(m,id,f,support);if(stalled)score-=40;
    if(dist>12)score-=8;rows.push({operation:'CIVIL_CONSOLIDATION',score,action:base,supportAfter:p.after,politicalFocus:ctx||null,...(stalled?{civil_stagnation_penalty:40}:{})});}catch{}
  }
  const reserve=safeReserves(m,c,id),scorch=threatened&&remote&&own<=900&&reserve.food_net>=0&&reserve.materials_net>=0&&Number(city.stockpile.FOOD)+Number(city.stockpile.MATERIALS)>900;
  const normalFood=Math.max(0,Math.min(1200,city.stockpile.FOOD-reserve.food)),normalMaterials=Math.max(0,Math.min(700,city.stockpile.MATERIALS-reserve.materials));
  const plans=[{food:normalFood,materials:normalMaterials,scorch:false}];
  if(scorch)plans.push({food:city.stockpile.FOOD,materials:city.stockpile.MATERIALS,scorch:true});
  for(const plan of plans){if(plan.food+plan.materials<350)continue;
   for(const commanderId of [null,...(selected?[commander]:[])]){
    const a={type:'STOCKPILE_AID',city:id,food:Math.floor(plan.food),materials:Math.floor(plan.materials),commander_id:commanderId,strategic_reason:plan.scorch?'DENY_INVADER_SUPPLY':'CIVIL_CONSOLIDATION',operational_reason:plan.scorch?'SCORCHED_STOCKPILE_AID':'DISTRIBUTE_SURPLUS_STOCKPILE'};
    try{const p=preview(m,c,f,a),gain=Math.abs(p.support_change);if(gain<2&&!plan.scorch)continue;let score=42+gain*share*9+(dist>0&&gain>=dist?star*12:dist===0?-12:0)+voteProgress+focusBonus+(p.cooperation_change>=5&&city.politics.public_cooperation<70?5:0)-(plan.scorch?10:0)-(commanderId?6:0)-(plan.food+plan.materials)/550;
     if(dist>12)score-=8;rows.push({operation:plan.scorch?'SCORCHED_STOCKPILE_AID':'CIVIL_STOCKPILE_AID',score,action:a,supportAfter:p.after,politicalFocus:ctx||null});}catch{}
   }
  }
  if(f==='BRITISH'&&dist===0&&city.politics.public_cooperation>=80&&enemyAdj<Math.max(1000,own*1.2)){
   civicDiscounts(m,city,colony,colonyOpinion,reserve,rows.slice(firstLocal));
  }
 }
 return rows.sort((a,b)=>b.score-a.score).slice(0,24);
}

function unresolvedBattleAt(m,id){return Object.values(m.battles||{}).some(b=>b.city_id===id&&['active','awaiting_tactic','awaiting_continuation'].includes(b.status));}
function repairSupplyMonths(m,c,id){const city=c.cities?.[id];if(!city)return 0;const troops=E.logisticsConsumptionTroopsByCity(m,phase).totals?.[id]||0,local={...city,stationed_field_army_consumption_troops:troops},food=C.monthlyBalance(local,'FOOD',cityConfig),materials=C.monthlyBalance(local,'MATERIALS',cityConfig),months=(stock,net)=>net>=0?99:Number(stock||0)/Math.max(1,-net);return Math.min(months(city.stockpile?.FOOD,food.net),months(city.stockpile?.MATERIALS,materials.net));}
function urgentSupplyElsewhere(m,c,f,excludeId){for(const city of Object.values(c.cities||{})){const id=city.city_id;if(id===excludeId||P.militaryControl(m,id,political)!==f)continue;const troops=troopsAt(m,id,f);if(troops<1000)continue;if(repairSupplyMonths(m,c,id)<.75)return true;}return false;}
function repairCandidates(m,c,f){
 if(!candidateEnabled||(m.factions?.[f]?.commands_remaining||0)<1)return[];
 const enemy=enemyOf(f),rows=[];
 for(const city of Object.values(c.cities||{})){
  const id=city.city_id,severity=Number(city.condition?.damage_severity)||0;if(severity<=0||P.militaryControl(m,id,political)!==f||unresolvedBattleAt(m,id))continue;
  const armies=Object.values(m.field_armies||{}).filter(a=>a.faction===f&&a.location_city_id===id&&a.manpower>0&&!a.acted_this_month&&!a.battle_id).sort((a,b)=>{const ca=m.commanders?.[a.commander_id],cb=m.commanders?.[b.commander_id],sa=(Number(ca?.stats?.logistics)||0)*.6+(Number(ca?.stats?.politics)||0)*.4,sb=(Number(cb?.stats?.logistics)||0)*.6+(Number(cb?.stats?.politics)||0)*.4;return sb-sa;});
  if(!armies.length)continue;
  const own=troopsAt(m,id,f),enemyAdj=neighbors(c,id).reduce((n,x)=>n+troopsAt(m,x,enemy),0),importance=Number(city.politics?.political_importance)||1,supplyMonths=repairSupplyMonths(m,c,id),portDown=Boolean(city.geography?.is_port)&&!C.isPortOperational(city),portRestored=portDown&&severity===3&&!city.naval?.blockaded_by,battleScar=Boolean(city.condition?.last_battle_period||city.condition?.last_battle_damage_period||(m.action_log||[]).some(x=>x.type==='BATTLE_CITY_DAMAGE'&&x.city_id===id)),baseWorth=importance*10+(city.geography?.is_port?12:0)+Math.min(22,own/180)+(Number(city.monthly_local_surplus?.FOOD)||0)*.15+(Number(city.monthly_local_surplus?.MATERIALS)||0)*.2;
  // Repair is deliberately non-crisis work. Do not spend a scarce command while another important force is already starving.
  if(urgentSupplyElsewhere(m,c,f,id))continue;
  // A battered city is worth repairing only if it is becoming a real operating base, or if one step restores a disabled port/retreat route.
  const operatingBase=battleScar&&own>=1500&&(importance>=3||baseWorth>=55),stalledPort=portRestored&&own>=700&&enemyAdj<=Math.max(2200,own*1.15);
  if(!operatingBase&&!stalledPort)continue;
  if(supplyMonths<1.25&&!stalledPort)continue;
  if(enemyAdj>Math.max(3500,own*1.35)&&!stalledPort)continue;
  const army=armies[0],commander=m.commanders?.[army.commander_id];if(!commander)continue;
  const effective=Math.round((Number(commander.stats?.logistics)||0)*.60+(Number(commander.stats?.politics)||0)*.40);
  try{
   const p=C.previewDamageRepair(c,id,f,effective,`${m.calendar.year}-${String(m.calendar.month).padStart(2,'0')}`,cityConfig);
   if(Number(m.factions?.[f]?.treasury||0)<p.treasury_cost||Number(city.stockpile?.MATERIALS||0)<p.materials_cost)continue;
   const reserveAfter=Number(m.factions?.[f]?.treasury||0)-p.treasury_cost;if(reserveAfter<250&&!portRestored)continue;
   let score=38+baseWorth*.45+severity*5+Math.min(18,p.cooperation_change*1.2+Math.abs(p.support_change)*1.4)+(supplyMonths>=3?12:supplyMonths>=2?6:0)-(enemyAdj>own?12:0)-p.treasury_cost/35-p.materials_cost/120;
   if(portRestored)score+=38;
   if(own>=3000)score+=10;
   rows.push({operation:portRestored?'RESTORE_PORT_RETREAT_ROUTE':'POST_BATTLE_BASE_REPAIR',score,action:{type:'DAMAGE_REPAIR',city:id,army_id:army.id,commander_id:commander.id,strategic_reason:portRestored?'RESTORE_PORT_RETREAT_ROUTE':'RESTORE_OPERATIONAL_BASE',operational_reason:'POST_BATTLE_RECOVERY'},repair_preview:p,supply_months:Math.round(supplyMonths*10)/10,own_force:own,enemy_adjacent:enemyAdj});
  }catch{}
 }
 return rows.filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,6);
}
function executeRepair(m,c,f,a){
 const army=m.field_armies?.[a.army_id],commander=army&&m.commanders?.[army.commander_id];if(!army||army.faction!==f||army.location_city_id!==a.city||army.acted_this_month)throw new Error('REPAIR_COMMANDER_NOT_AVAILABLE');
 if(unresolvedBattleAt(m,a.city))throw new Error('REPAIR_DURING_BATTLE_FORBIDDEN');
 const effective=Math.round((Number(commander?.stats?.logistics)||0)*.60+(Number(commander?.stats?.politics)||0)*.40),periodKey=`${m.calendar.year}-${String(m.calendar.month).padStart(2,'0')}`,out=C.executeDamageRepair(c,a.city,f,effective,periodKey,cityConfig,{military_state:m,army_id:army.id,commander_id:commander?.id||null});
 return{m:out.military_state,c:out.state,effect:out.result,events:out.events};
}

module.exports={preview,execute,candidates,repairCandidates,executeRepair,safeReserves,politicalFocus,opinionCandidates,reweightPoliticalRows,applyStrategicBalance,currentMonthOpinionCount,voteAfter,setCandidateEnabled(value){candidateEnabled=Boolean(value);}};
};
modules['AI_OFFICIAL_CURRENT/royalist_strategy_ai_v7_official.js']=function(require,module,exports){
// Compatibility module: no fixed north/south deployment or vote milestone movement.
module.exports=require('./royalist_strategy_ai_v6_base.js');
};
modules['AI_OFFICIAL_CURRENT/royalist_vote_portfolio_v1.js']=function(require,module,exports){
'use strict';
// Beta 8 experiment: concurrent strategic objectives, translated into executable
// land detachment, civic work and paid campaigns. Never overrides crisis command.
const E=require('../runtime/army_phase2_engine_v0_74_retreat.js');
const C=require('../runtime/city_command_engine_v0_18.js');
const P=require('../runtime/political_phase_engine_v0_77_portraits.js');
const Civil=require('./civil_operations_v1.js');
const Crisis=require('./breakthrough_crisis_v2.js');
const Logistics=require('./logistics_strategy_v1.js');
const F=require('../source_data/phase2_config_v0_9_funds.json');
const PC=require('../source_data/political_phase_config_v0_1.json');
const copy=x=>JSON.parse(JSON.stringify(x));
const now=m=>m.calendar.year*12+m.calendar.month;
const month=m=>`${m.calendar.year}-${String(m.calendar.month).padStart(2,'0')}`;
const control=(m,id)=>P.militaryControl(m,id,PC);
const land=(c,id)=>(c.topology?.edges||[]).filter(e=>!String(e.type||'').startsWith('water_')&&e.counts_as_land_adjacency!==false&&(e.a===id||e.b===id)).map(e=>e.a===id?e.b:e.a);
const troops=(m,id,f)=>Object.values(m.field_armies||{}).filter(a=>a.faction===f&&a.location_city_id===id&&a.manpower>0).reduce((n,a)=>n+a.manpower,0)+(m.garrisons?.[id]?.faction===f?Number(m.garrisons[id].manpower)||0:0);
const ownArmy=m=>Object.values(m.field_armies||{}).filter(a=>a.faction==='BRITISH'&&a.manpower>0&&!a.battle_id);
const candidatesAt=(m,c,id)=>({own:troops(m,id,'BRITISH'),enemy:troops(m,id,'PATRIOT'),adjEnemy:land(c,id).reduce((n,x)=>n+troops(m,x,'PATRIOT'),0)});
const politicsCount=m=>(m.action_log||[]).filter(x=>x.faction==='BRITISH'&&x.year===m.calendar.year&&x.month===m.calendar.month&&['OPINION_CAMPAIGN_EXECUTED','CIVIL_SECURITY_EXECUTED','STOCKPILE_AID_EXECUTED'].includes(x.type)).length;
const isOpenFront=m=>now(m)<1775*12+9; // No political expedition during the opening Worcester--Boston contest.
function statePlan(m,c){
 const votes=P.voteTally(c,PC).BRITISH;
 m.ai_strategy_state=m.ai_strategy_state||{};
 const holder=m.ai_strategy_state.BRITISH=m.ai_strategy_state.BRITISH||{};
 const prior=holder.vote_portfolio;
 if(votes>=2){holder.vote_portfolio={active:false,completed_at:month(m),votes,goals:['PRESERVE_FRONT','SUSTAIN_FIELD_FORCE']};return holder.vote_portfolio;}
 const cities=Object.values(c.cities||{}),summary=P.stateSummaries(c,PC),ranked=[];
 for(const s of summary){
  if(s.vote==='BRITISH')continue;
  const rows=cities.filter(city=>(city.parent_colony_id==='ME'?'MA':city.parent_colony_id)===s.colony_id);
  if(!rows.length)continue;
  const ownCities=rows.filter(city=>control(m,city.city_id)==='BRITISH'),enemyCities=rows.filter(city=>control(m,city.city_id)==='PATRIOT');
  const gap=Math.max(0,Number(s.opinion)-39.9);
  const pop=rows.reduce((n,city)=>n+Number(city.bases?.population||0),0)||1;
  const best=rows.map(city=>({id:city.city_id,share:Number(city.bases?.population||0)/pop,own:control(m,city.city_id)==='BRITISH',risk:candidatesAt(m,c,city.city_id)})).sort((a,b)=>(Number(b.own)-Number(a.own))*3+(b.share-a.share)*3-(b.risk.adjEnemy-a.risk.adjEnemy)/2000)[0];
  if(!best)continue;
  const region=['NC','SC','GA','VA'].includes(s.colony_id)?1:0;
  const inRegion=ownCities.length>0||rows.some(city=>land(c,city.city_id).some(id=>control(m,id)==='BRITISH'));
  if(!inRegion&&gap>19)continue; // No speculative, costly cross-continent politics.
  const continuity=prior?.target===s.colony_id?21:0;
  const score=115-gap*4+Math.min(3,ownCities.length)*10-enemyCities.length*7+region*8+(inRegion?13:0)+continuity-(best.risk.adjEnemy>3600?20:0);
  ranked.push({state:s.colony_id,score,gap,opinion:Number(s.opinion),footprint:ownCities.length,enemyFootprint:enemyCities.length,city:best.id,share:best.share,region,inRegion});
 }
 ranked.sort((a,b)=>b.score-a.score||a.gap-b.gap);
 let selected=ranked[0],held=ranked.find(x=>x.state===prior?.target);
 if(held&&selected&&selected.state!==held.state&&selected.score-held.score<18)selected=held;
 // Strategy is a concurrent portfolio. The same southern base is allowed to
 // serve both base-building and political access, but each order is scored once.
 holder.vote_portfolio={active:Boolean(selected),votes,target:selected?.state||null,selected:selected||null,
   goals:['PRESERVE_COMMANDER_IN_CHIEF','SUSTAIN_ACTIVE_FRONT','SOUTHERN_OPERATING_BASE','TWO_STATE_VOTES'],
   target_since:selected?.state===prior?.target?prior.target_since:month(m),assessed_at:month(m),
   retargets:(Number(prior?.retargets)||0)+(prior?.target&&selected?.state!==prior.target?1:0),
   postponed:isOpenFront(m)?'OPENING_FRONT':null};
 return holder.vote_portfolio;
}
function path(m,c,start,end){
 if(start===end)return [start];
 const queue=[[start]],seen=new Set([start]);
 while(queue.length){const route=queue.shift();if(route.length>4)continue;
  for(const id of land(c,route.at(-1))){if(seen.has(id)||control(m,id)==='PATRIOT'||control(m,id)==='CONFLICT'||troops(m,id,'PATRIOT')>0)continue;
   seen.add(id);const candidate=[...route,id];if(id===end)return candidate;queue.push(candidate);}
 }
 return null;
}
function missionRows(m,c,plan){
 if(!plan?.active||isOpenFront(m)||politicsCount(m)>=2)return [];
 const data=plan.selected;if(!data||data.score<10)return[];
 const available=Number(m.factions?.BRITISH?.commands_remaining)||0;if(!available)return[];
 const treasury=Number(m.factions?.BRITISH?.treasury)||0;
 const cities=Object.values(c.cities||{}).filter(x=>(x.parent_colony_id==='ME'?'MA':x.parent_colony_id)===data.state);
 const target=([data.city,...cities.map(x=>x.city_id)].filter((id,i,arr)=>arr.indexOf(id)===i)).sort((a,b)=>Number(control(m,b)==='BRITISH')-Number(control(m,a)==='BRITISH'))[0];
 if(!target)return[];
 const crisisRisk=candidatesAt(m,c,target),mission=[];
 const inState=ownArmy(m).filter(a=>cities.some(city=>city.city_id===a.location_city_id));
 // Free SECURITY is materially useful only if it changes weighted state opinion.
 for(const army of inState){
  if(army.acted_this_month||m.commanders?.[army.commander_id]?.role==='総司令官'||control(m,army.location_city_id)!=='BRITISH')continue;
  const city=c.cities[army.location_city_id];
  if(Number(city?.politics?.independence_support)<=5)continue;
  const r=candidatesAt(m,c,city.city_id);if(r.adjEnemy>Math.max(3000,r.own*1.25))continue;
  const a={type:'SECURITY',city:city.city_id,commander_id:army.commander_id,strategic_reason:'SECOND_VOTE_CIVIC_MISSION',operational_reason:'DETACHED_FORCE_SECURITY'};
  try{const p=Civil.preview(m,c,'BRITISH',a),share=Number(city.bases?.population||0)/Math.max(1,cities.reduce((n,x)=>n+Number(x.bases?.population||0),0));
   mission.push({operation:'PARALLEL_VOTE_SECURITY',score:77+Math.min(23,share*44)+Math.min(12,Math.max(0,8-data.gap)*2),action:a,expected_opinion_delta:(p.before-p.after)*share});
  }catch{}
 }
 // Paid opinion is complementary: uncommitted staff conduct propaganda while
 // the detached commander can still perform local security in the same month.
 if(Civil.currentMonthOpinionCount(m,'BRITISH')===0&&treasury>=1200){
  const reserve=Math.max(700,Math.min(1500,treasury*.18));const boardCash={...m,current_faction:'BRITISH'};
  let best=null;
  for(const city of cities)for(const tier of ['SMALL','MEDIUM','LARGE'])try{
   const p=E.previewOpinionCampaign(boardCash,c,city.city_id,tier,F,null);if(p.before<=p.after||treasury-p.treasury_cost<reserve)continue;
   const hypothetical={...c,cities:{...c.cities,[city.city_id]:{...city,politics:{...city.politics,independence_support:p.after}}}};
   const after=P.stateSummaries(hypothetical,PC).find(x=>x.colony_id===data.state),effect=Math.max(0,data.opinion-Number(after?.opinion||data.opinion));
   if(effect<.7)continue;
   const finishes=after?.vote==='BRITISH',postGap=Math.max(0,Number(after?.opinion||100)-39.9),secured=control(m,city.city_id)==='BRITISH';
   // A tier is valuable when it saves several military command turns;
   // expensive tier spam with a tiny remaining gap is discouraged.
   const score=65+effect*7.2+(finishes?36:0)+Math.min(9,Math.max(0,6-postGap)*1.5)+(secured?7:0)-p.treasury_cost/33;
   if(!best||score>best.score)best={operation:'PARALLEL_VOTE_OPINION',score,action:{type:'OPINION',city:city.city_id,tier,commander_id:null,strategic_reason:'SECOND_VOTE_PAID_MISSION',operational_reason:'COMBINED_CIVIC_PAID_CAMPAIGN'},expected_opinion_delta:effect,paid_treasury_cost:p.treasury_cost};
  }catch{}
  if(best)mission.push(best);
 }
 // A reserve commander is a strategic asset. Form only at a defendable staging
 // city with a legal, short, no-combat land route to the chosen state.
 const detached=ownArmy(m).find(a=>a.commander_id==='CMD_BRI_PERCY');
 const alreadyWorking=inState.some(a=>a.commander_id==='CMD_BRI_PERCY');
 if(detached&&!alreadyWorking&&!detached.acted_this_month){
  const routes=cities.map(city=>path(m,c,detached.location_city_id,city.city_id)).filter(Boolean).sort((a,b)=>a.length-b.length);
  const route=routes[0];if(route?.length>1){const next=route[1],safety=candidatesAt(m,c,next),source=candidatesAt(m,c,detached.location_city_id);
   if(safety.adjEnemy<=Math.max(750,detached.manpower*1.15)&&safety.enemy===0&&(source.own-detached.manpower>=350||control(m,detached.location_city_id)!=='BRITISH'||m.garrisons?.[detached.location_city_id]?.faction==='BRITISH')){
    try{if(C.getCommandCandidates(c,{command_type:'MOVE',origin_city_id:detached.location_city_id,faction:'BRITISH'}).includes(next))mission.push({operation:'PARALLEL_VOTE_DETACHMENT_MOVE',score:96-route.length*1.5,action:{type:'MOVE',ids:[detached.id],origin:detached.location_city_id,target:next,route:'MOVE',strategic_reason:'SECOND_VOTE_DETACHMENT',operational_reason:'SAFE_POLITICAL_DETACHMENT_ADVANCE'},route_length:route.length});}catch{}
   }
  }
 }
 if(!detached&&!inState.length&&(m.political_phase?.commander_reserves?.BRITISH||[]).some(x=>x.id==='CMD_BRI_PERCY')&&treasury>=1450&&available>=2){
  const sites=Object.keys(c.cities||{}).filter(id=>control(m,id)==='BRITISH').map(id=>({id,routes:cities.map(city=>path(m,c,id,city.city_id)).filter(Boolean).sort((a,b)=>a.length-b.length)})).filter(x=>x.routes[0]?.length<=3).sort((a,b)=>a.routes[0].length-b.routes[0].length);
  for(const site of sites){const risk=candidatesAt(m,c,site.id),balance=Logistics.balanceFor(m,c,site.id,1000);if(risk.adjEnemy>Math.max(2200,risk.own*1.15)||!balance||balance.months<3)continue;
   try{E.previewFieldArmyFormation({...m,current_faction:'BRITISH'},site.id,'CMD_BRI_PERCY',F);mission.push({operation:'PARALLEL_VOTE_RESERVE_FORM',score:86-Math.max(0,site.routes[0].length-1)*4,action:{type:'FORM',city:site.id,commander_id:'CMD_BRI_PERCY',strategic_reason:'SECOND_VOTE_DETACHMENT',operational_reason:'CREATE_SAFE_POLITICAL_DETACHMENT'},route_length:site.routes[0].length});break;}catch{}
  }
 }
 return mission;
}
function mixRows(m,c,rows){
 const plan=statePlan(m,c);if(!plan.active||isOpenFront(m))return plan;
 const objective=plan.target;
 for(const row of rows){const a=row.action||{},city=c.cities[a.city||a.target];
  if(!city||city.parent_colony_id!==objective)continue;
  if(!['ATTACK','MOVE','GARRISON','SECURITY','STOCKPILE_AID','OPINION'].includes(a.type))continue;
  // A southward political move must not evacuate the last troops from a
  // friendly, politically aligned staging town.  The June 1776 NC_02 test
  // branch lost 3 trust when two armies left Halifax without a garrison.
  // Emergency/crisis moves use a separate evaluation path, unchanged.
  if(a.type==='MOVE'&&a.origin&&control(m,a.origin)==='BRITISH'){
   const source=c.cities[a.origin],outgoing=new Set(a.ids||[]),stationed=ownArmy(m).filter(x=>x.location_city_id===a.origin),
    leaving=stationed.length>0&&stationed.every(x=>outgoing.has(x.id)),
    guard=m.garrisons?.[a.origin]?.faction==='BRITISH'&&Number(m.garrisons[a.origin].manpower)>=100;
   if(leaving&&!guard&&Number(source?.politics?.independence_support)<=49){
    row.score=Math.min(row.score,25);
    row.strategy_portfolio={vote_goal:objective,safety:'REJECT_UNGUARDED_FRIENDLY_CITY_EVACUATION',source:a.origin};
    continue;
   }
  }
  // One order can fulfill several strategic goals, but it receives a single
  // capped shared-benefit credit, never a full bonus per overlapping goal.
  const voteValue=['SECURITY','OPINION'].includes(a.type)?9:5;
  const baseValue=plan.selected?.region&&['MOVE','ATTACK','GARRISON'].includes(a.type)?8:2;
  const shared=Math.min(14,Math.max(voteValue,baseValue)+Math.min(voteValue,baseValue)*.25);
  row.score+=shared;row.strategy_portfolio={vote_goal:objective,southern_base:plan.selected?.region?objective:null,shared_bonus:shared};
 }
 return plan;
}
function addCandidates(m,c,rows){
 const plan=statePlan(m,c),added=missionRows(m,c,plan),available=Number(m.factions?.BRITISH?.commands_remaining)||0;
 const military=rows.filter(row=>['ATTACK','MOVE','RECRUIT','IMPROVE','TRAINING','TRANSPORT'].includes(row.action?.type)&&!String(row.action?.strategic_reason||'').includes('VOTE')).sort((a,b)=>b.score-a.score)[0];
 for(const row of added){
  if(available===1&&military?.score>=68)continue;
  if(military?.score>=125)row.score=Math.min(row.score,military.score-24);
  else if(military?.score>=100)row.score=Math.min(row.score,military.score-9);
  row.strategy_portfolio={vote_goal:plan.target,southern_base:plan.selected?.region?plan.target:null,mission:true};
  if(row.score>0)rows.push(row);
 }
 return plan;
}
module.exports={statePlan,missionRows,mixRows,addCandidates};
};
modules['AI_OFFICIAL_CURRENT/royalist_late_vote_strategy_v1.js']=function(require,module,exports){
'use strict';
// After the two-vote foothold, build a sustainable 3 -> 4 -> 5 vote path.
// This is a command-ranking policy, not a shortcut to enemy HQ elimination.
// Existing crisis, supply, garrison, and operational-readiness vetoes still apply.
const P=require('../runtime/political_phase_engine_v0_77_portraits.js');
const PC=require('../source_data/political_phase_config_v0_1.json');
const Civil=require('./civil_operations_v1.js');
const period=m=>`${m.calendar.year}-${String(m.calendar.month).padStart(2,'0')}`;
const colony=id=>id==='ME'?'MA':id;
const controlled=(m,id)=>P.militaryControl(m,id,PC);
function troops(m,id,f){return Object.values(m.field_armies||{}).filter(a=>a.faction===f&&a.location_city_id===id&&a.manpower>0).reduce((n,a)=>n+Number(a.manpower||0),0)+(m.garrisons?.[id]?.faction===f?Number(m.garrisons[id].manpower||0):0);}
function neighbors(c,id){return(c.topology?.edges||[]).filter(e=>!String(e.type||'').startsWith('water_')&&e.counts_as_land_adjacency!==false&&(e.a===id||e.b===id)).map(e=>e.a===id?e.b:e.a);}
function assess(m,c){
 const votes=P.voteTally(c,PC).BRITISH;
 m.ai_strategy_state=m.ai_strategy_state||{};
 const holder=m.ai_strategy_state.BRITISH=m.ai_strategy_state.BRITISH||{};
 const prior=holder.late_vote_strategy||null;
 if(votes<2){holder.late_vote_strategy={active:false,votes,stage:'FIRST_TWO_VOTES',target:null,assessed_at:period(m)};return holder.late_vote_strategy;}
 if(votes>=5){holder.late_vote_strategy={active:false,votes,goal_votes:5,stage:'FIVE_VOTES_SECURED',target:null,assessed_at:period(m),goals:['DEFEND_VOTES','MAINTAIN_OPERATING_FRONT','SUSTAIN_SUPPLY','USE_POLITICAL_ACCESS']};return holder.late_vote_strategy;}
 const all=Object.values(c.cities||{}),focus=Civil.politicalFocus(m,c,'BRITISH'),focusBy=Object.fromEntries(focus.map(x=>[x.colony,x])),ranked=[];
 const treasury=Number(m.factions?.BRITISH?.treasury)||0;
 for(const summary of P.stateSummaries(c,PC)){
  if(summary.vote==='BRITISH')continue;
  const cities=all.filter(x=>colony(x.parent_colony_id)===summary.colony_id),ctx=focusBy[summary.colony_id];
  if(!cities.length)continue;
  const own=cities.filter(x=>controlled(m,x.city_id)==='BRITISH'),enemy=cities.filter(x=>controlled(m,x.city_id)==='PATRIOT');
  const adjacent=new Set();for(const city of cities)for(const id of neighbors(c,city.city_id))if(controlled(m,id)==='BRITISH')adjacent.add(id);
  const gap=Math.max(0,Number(summary.opinion)-39.9);
  // Do not spend a long campaign on an inaccessible, firmly hostile state.
  if(!own.length&&!adjacent.size)continue;
  if(gap>24&&own.length<2)continue;
  if(gap>31)continue;
  const ownForce=cities.reduce((n,x)=>n+troops(m,x.city_id,'BRITISH'),0),enemyForce=cities.reduce((n,x)=>n+troops(m,x.city_id,'PATRIOT'),0);
  const contested=enemyForce>Math.max(1800,ownForce*1.4);
  const valuable=cities.reduce((n,x)=>n+(Number(x.bases?.population)||0),0);
  const sink=Boolean(ctx?.sink),fundingStress=treasury<500;
  let score=100-gap*2.3+Math.min(3,own.length)*10+Math.min(3,adjacent.size)*6-enemy.length*3+(valuable>=4000?4:0)-(sink?24:0)-(contested?13:0)-(fundingStress&&gap>8?9:0);
  // A persistent objective survives small fluctuations; an untenable target does not.
  if(prior?.target===summary.colony_id)score+=18;
  if(summary.vote==='PATRIOT')score-=28;
  ranked.push({state:summary.colony_id,score:Math.round(score*10)/10,gap:Math.round(gap*10)/10,opinion:Number(summary.opinion),own_cities:own.length,enemy_cities:enemy.length,adjacent:adjacent.size,own_force:ownForce,enemy_force:enemyForce,contested,sink});
 }
 ranked.sort((a,b)=>b.score-a.score||a.gap-b.gap);
 const selected=ranked.find(x=>x.score>=15)||null;
 const stage=!selected?'MAINTAIN_FRONT':selected.own_cities===0?'ESTABLISH_FOOTPRINT':selected.gap<=7?'CONVERT_VOTE':'CONSOLIDATE_SUPPORT';
 const changed=Boolean(prior?.target&&prior.target!==selected?.state);
 holder.late_vote_strategy={active:Boolean(selected),votes,goal_votes:votes<4?4:5,ultimate_goal_votes:5,stage,target:selected?.state||null,selected,
  target_since:prior?.target&&prior.target===selected?.state?prior.target_since:period(m),retargets:(Number(prior?.retargets)||0)+(changed?1:0),assessed_at:period(m),
  goals:['PROTECT_COMMANDER_IN_CHIEF','PRESERVE_FIELD_FORCE','KEEP_SUPPLY_AND_FRONT','HOLD_WON_VOTES','SECURE_NEUTRAL_FOOTPRINT','INCREASE_STATE_VOTES_TO_FIVE']};
 return holder.late_vote_strategy;
}
function unsafeEvacuation(m,c,row){
 const a=row.action||{};if(a.type!=='MOVE'||!a.origin||controlled(m,a.origin)!=='BRITISH')return false;
 const source=c.cities?.[a.origin],outgoing=new Set(a.ids||[]),armies=Object.values(m.field_armies||{}).filter(x=>x.faction==='BRITISH'&&x.location_city_id===a.origin&&x.manpower>0);
 if(!armies.length||!armies.every(x=>outgoing.has(x.id)))return false;
 const guard=m.garrisons?.[a.origin];return Number(source?.politics?.independence_support)<=49&&!(guard?.faction==='BRITISH'&&Number(guard.manpower)>=100);
}
function safeVoteFootprintMove(m,c,row,plan){
 const a=row.action||{};
 if(plan.stage!=='ESTABLISH_FOOTPRINT'||plan.selected?.gap>18||a.type!=='MOVE'||a.route!=='MOVE'||!a.origin||!a.target)return false;
 if(controlled(m,a.target)!=='UNCONTROLLED'||troops(m,a.target,'PATRIOT')>0)return false;
 if(!neighbors(c,a.origin).includes(a.target))return false;
 const moving=(a.ids||[]).map(id=>m.field_armies?.[id]).filter(Boolean);
 if(moving.length!==1||moving[0].faction!=='BRITISH'||m.commanders?.[moving[0].commander_id]?.role==='総司令官')return false;
 const outgoing=new Set(a.ids||[]),remaining=Object.values(m.field_armies||{}).filter(x=>x.faction==='BRITISH'&&x.location_city_id===a.origin&&!outgoing.has(x.id)&&x.manpower>0).reduce((n,x)=>n+Number(x.manpower||0),0);
 const guard=m.garrisons?.[a.origin];if(remaining<700&&!(guard?.faction==='BRITISH'&&Number(guard.manpower)>=200))return false;
 const enemyRisk=neighbors(c,a.target).reduce((n,id)=>n+troops(m,id,'PATRIOT'),0);
 if(enemyRisk>Math.max(750,Number(moving[0].manpower||0)*.8))return false;
 // A political foothold is useful only when the detached unit can live there.
 try{const balance=require('./logistics_strategy_v1.js').balanceFor(m,c,a.target,Number(moving[0].manpower)||0);if(!balance||Number(balance.months)<2)return false;}catch{return false;}
 return true;
}
function mixRows(m,c,rows,plan=assess(m,c)){
 if(!plan.active)return plan;
 const target=plan.target,stage=plan.stage,treasury=Number(m.factions?.BRITISH?.treasury)||0;
 const bestMilitary=Math.max(0,...rows.filter(x=>['ATTACK','MOVE','RECRUIT','TRAINING','IMPROVE','TRANSPORT','FORCED_REQUISITION_AI'].includes(x.action?.type)).map(x=>x.score||0));
 for(const row of rows){const a=row.action||{},city=c.cities?.[a.city||a.target];if(!city||colony(city.parent_colony_id)!==target)continue;
  if(!['ATTACK','MOVE','GARRISON','SECURITY','STOCKPILE_AID','OPINION','DAMAGE_REPAIR'].includes(a.type))continue;
  if(unsafeEvacuation(m,c,row)){row.score=Math.min(row.score,25);row.late_vote_policy={target,safety:'UNGUARDED_ALIGNED_CITY'};continue;}
  let bonus=0;
  if(a.type==='SECURITY'||a.type==='STOCKPILE_AID')bonus=stage==='CONSOLIDATE_SUPPORT'?19:stage==='CONVERT_VOTE'?15:7;
  else if(a.type==='OPINION')bonus=treasury<700?0:stage==='CONVERT_VOTE'?22:stage==='CONSOLIDATE_SUPPORT'?11:4;
  else if(a.type==='GARRISON')bonus=plan.selected.contested?13:9;
  else if(a.type==='ATTACK')bonus=stage==='ESTABLISH_FOOTPRINT'?14:plan.selected.contested?10:5;
  else if(a.type==='MOVE')bonus=stage==='ESTABLISH_FOOTPRINT'?15:plan.selected.contested?6:9;
  else if(a.type==='DAMAGE_REPAIR')bonus=7;
  if(plan.selected.sink&&a.type==='OPINION')bonus=0;
  // A military emergency or excellent supply operation must not be displaced
  // by an expensive, strategically interesting but non-urgent campaign.
  if(bestMilitary>=115&&['OPINION','SECURITY','STOCKPILE_AID'].includes(a.type))bonus=Math.min(bonus,6);
  const safeAdvance=safeVoteFootprintMove(m,c,row,plan);
  // One genuinely safe political foothold can outrank another routine recruit;
  // competing emergency/offensive candidates are still free to win above 96.
  if(safeAdvance&&bestMilitary<115)bonus=Math.max(bonus,Math.min(64,Math.max(20,96-row.score)));
  if(bonus){row.score+=bonus;row.late_vote_policy={target,stage,goal_votes:plan.goal_votes,bonus,safe_foothold_advance:safeAdvance};}
 }
 return plan;
}
function addCandidate(m,c,rows,plan){
 if(!plan.active||!['CONSOLIDATE_SUPPORT','CONVERT_VOTE'].includes(plan.stage))return;
 if((m.factions?.BRITISH?.commands_remaining||0)<1)return;
 const cities=Object.values(c.cities||{}).filter(x=>colony(x.parent_colony_id)===plan.target&&controlled(m,x.city_id)==='BRITISH'&&Number(x.politics?.independence_support)>3);
 if(!cities.length)return;
 const existing=rows.some(x=>['SECURITY','STOCKPILE_AID'].includes(x.action?.type)&&colony(c.cities?.[x.action.city]?.parent_colony_id)===plan.target);
 if(existing)return;
 const monthLog=(m.action_log||[]).filter(x=>x.faction==='BRITISH'&&x.year===m.calendar.year&&x.month===m.calendar.month);
 const pop=cities.reduce((n,x)=>n+Number(x.bases?.population||0),0)||1;
 for(const city of cities.sort((a,b)=>Number(b.bases?.population||0)-Number(a.bases?.population||0))){
  if(monthLog.some(x=>x.city_id===city.city_id&&['CIVIL_SECURITY_EXECUTED','STOCKPILE_AID_EXECUTED'].includes(x.type)))continue;
  const risk=neighbors(c,city.city_id).reduce((n,id)=>n+troops(m,id,'PATRIOT'),0);
  if(risk>Math.max(2800,troops(m,city.city_id,'BRITISH')*1.35))continue;
  const a={type:'SECURITY',city:city.city_id,commander_id:null,strategic_reason:'LATE_VOTE_CIVIC_CONSOLIDATION',operational_reason:'SAFE_FREE_POLITICAL_WORK'};
  try{const preview=Civil.preview(m,c,'BRITISH',a);if(preview.support_change>=0)continue;
   const score=63+Math.min(15,Number(city.bases?.population||0)/pop*18)+(plan.stage==='CONVERT_VOTE'?10:7);
   rows.push({operation:'LATE_VOTE_SECURITY',score,action:a,late_vote_policy:{target:plan.target,stage:plan.stage,goal_votes:plan.goal_votes,generated:true}});return;
  }catch{}
 }
}
// Apply small tie-breaks after the free-work preference and readiness checks.
// An existing military priority must not lose to the new intermediate objective.
function prioritize(m,c,rows,plan){
 let best=null;
 for(const row of rows){
  if(row.civicDiscount)row.score-=row.civicDiscount;
  if(!best||row.score>best.score)best=row;
 }
 if(!best||!plan.active||P.stateVote(plan.selected.opinion,PC)!=='PATRIOT')return;
 if(best.score>=115||['GARRISON','ATTACK','TRANSPORT','FORCED_REQUISITION_AI'].includes(best.action.type))return;
 const cities=Object.values(c.cities).filter(x=>colony(x.parent_colony_id)===plan.target);
 for(const row of rows){
  const a=row.action;
  if(!cities.some(x=>x.city_id===a.city))continue;
  let bonus=0;
  if(a.type==='OPINION'&&row.neutralizes)bonus=row.enemyVotePenalty||0;
  if(a.type==='SECURITY'||a.type==='STOCKPILE_AID'){
   const after=row.supportAfter??Civil.preview(m,c,'BRITISH',a).after;
   if(Civil.voteAfter(cities,a.city,after)==='NEUTRAL')bonus=18;
  }
  if(bonus){row.neutralizationBonus=bonus;row.score+=bonus;}
 }
}
module.exports={assess,mixRows,addCandidate,prioritize};
};
modules['AI_OFFICIAL_CURRENT/royalist_strategy_ai_v9_official.js']=function(require,module,exports){
const TrustPolicy=require('./trust_strategy_v1.js');
// BEFORE THE STARS — Royalist AI V9 OFFICIAL, command-value revision (2026-09-27).
const base=require('./royalist_strategy_ai_v7_official.js');
const Crisis=require('./breakthrough_crisis_v2.js');
const E=require('../runtime/army_phase2_engine_v0_74_retreat.js');
const C=require('../runtime/city_command_engine_v0_18.js');
const P=require('../runtime/political_phase_engine_v0_77_portraits.js');
const N=require('../runtime/canonical_naval_runtime_v0_67.js');
const phase=require('../source_data/phase2_config_v0_9_funds.json');
const political=require('../source_data/political_phase_config_v0_1.json');
const cityConfig=require('../source_data/city_command_config_v0_17.json');
const Logistics=require('./logistics_strategy_v1.js');
const Civil=require('./civil_operations_v1.js');
const Garrison=require('./garrison_strategy_v1.js');
const ReserveFormation=require('./reserve_formation_strategy_v1.js');
const VotePortfolio=require('./royalist_vote_portfolio_v1.js');
const LateVote=require('./royalist_late_vote_strategy_v1.js');
const Operations=require('./operational_command_v1.js');
const copy=x=>JSON.parse(JSON.stringify(x));
const period=m=>m.calendar.year+'-'+String(m.calendar.month).padStart(2,'0');
const cash=m=>Number(m.factions?.BRITISH?.treasury)||0;
function crossSwapPenalty(m,row){return require('./movement_discipline_v1.js').crossSwapPenalty(m,'BRITISH',row);}
function committed(m,a){const b=a?.battle_id&&m.battles?.[a.battle_id];return !!b&&['awaiting_tactic','active','awaiting_continuation'].includes(b.status);}
function available(m,row){const a=row.action||{};if(a.type==='GARRISON'&&(m.action_log||[]).some(x=>x.type==='GARRISON_FORMED'&&x.faction==='BRITISH'&&x.city_id===a.city&&Number(x.year)===Number(m.calendar.year)&&Number(x.month)===Number(m.calendar.month)))return false;return [...(a.ids||[]),a.army_id].filter(Boolean).every(id=>!committed(m,m.field_armies?.[id]));}
function currentControl(m,id){return P.militaryControl(m,id,political);}
function controlledCities(m,c,colony){return Object.values(c.cities).filter(city=>city.parent_colony_id===colony&&currentControl(m,city.city_id)==='BRITISH');}
function voteAccessNeed(m,c){const votes=P.voteTally(c,political).BRITISH,reserve=m.political_phase?.commander_reserves?.BRITISH||[];
  return votes<2&&reserve.length===0?1:votes<2&&cash(m)>2200?0.35:0.12;
}
function firstVoteFundingScore(m,votes){
 if(votes!==0)return 0;
 const grant=P.proposalById('BRITISH','BRI_BUDGET_SMALL',political);
 if(!grant||!P.proposalAffordability(m,'BRITISH',grant,political).affordable)return 0;
 const trust=P.indicatorSummary(m,'BRITISH',political).trust_level;
 const expected=grant.military_funds_grant*P.approvalChance(grant,trust,political)/100;
 const next=political.political_months.map(month=>(month-m.calendar.month+12)%12||12).sort((a,b)=>a-b)[0];
 return Math.min(18,expected/18*(next<=2?1:0.7));
}
function reachableVoteCandidates(m,c){
  const need=voteAccessNeed(m,c),votes=P.voteTally(c,political).BRITISH;
  if(votes>=2)return [];
  const result=[],summaries=P.stateSummaries(c,political);
  for(const summary of summaries){
    if(summary.vote==='BRITISH')continue;
    const cities=controlledCities(m,c,summary.colony_id);
    if(!cities.length)continue;
    for(const city of cities){
      for(const tier of ['SMALL','MEDIUM','LARGE']){
        try{
          let state=copy(m),board=copy(c),total=0,first=null,steps=0,converted=false;
          state.current_faction='BRITISH';
          for(;steps<4;steps++){
            if((state.factions.BRITISH.commands_remaining||0)<1){
              state.calendar.month++;
              if(state.calendar.month>12){state.calendar.month=1;state.calendar.year++;}
              state.factions.BRITISH.commands_remaining=3;
              for(const army of Object.values(state.field_armies||{}))army.acted_this_month=false;
            }
            const p=E.previewOpinionCampaign(state,board,city.city_id,tier,phase,null);
            if(p.after>=p.before)break;
            if(steps===0)first=p;
            total+=p.treasury_cost;
            const executed=E.executeOpinionCampaign(state,board,city.city_id,tier,phase,null);
            state=executed.state;board=executed.city_state;
            if(P.stateSummaries(board,political).find(s=>s.colony_id===summary.colony_id)?.vote==='BRITISH'){converted=true;steps++;break;}
          }
          if(!converted||!first||total+Math.min(600,Math.max(100,cash(m)*.20))>cash(m))continue;
          const score=45+need*48+Math.max(0,4-steps)*7-total/120+firstVoteFundingScore(m,votes);
          result.push({operation:'AFFORDABLE_VOTE_ACCESS',score,action:{type:'OPINION',city:city.city_id,tier,strategic_reason:'VOTE_FOR_FUTURE_REINFORCEMENT'}});
        }catch{}
      }
    }
  }
  return result.sort((a,b)=>b.score-a.score).slice(0,6);
}
function firstVoteStateCities(c,colony){return Object.values(c.cities||{}).filter(city=>city.parent_colony_id===colony);}
function firstVoteTroops(m,c,colony,faction){return firstVoteStateCities(c,colony).reduce((sum,city)=>sum+Object.values(m.field_armies||{}).filter(a=>a.faction===faction&&a.location_city_id===city.city_id&&a.manpower>0).reduce((n,a)=>n+Number(a.manpower||0),0)+(m.garrisons?.[city.city_id]?.faction===faction?Number(m.garrisons[city.city_id].manpower||0):0),0);}
function firstVotePreview(m,c,colony){
 const summary=P.stateSummaries(c,political).find(x=>x.colony_id===colony);if(!summary||summary.vote==='BRITISH')return null;
 const cities=firstVoteStateCities(c,colony),cashNow=cash(m);let bestDelta=0,bestCost=Infinity,oneCommandFinish=false,bestCity=null,bestTier=null;
 for(const city of cities)for(const tier of ['SMALL','MEDIUM','LARGE'])try{
  const input=copy(m);input.current_faction='BRITISH';const p=E.previewOpinionCampaign(input,c,city.city_id,tier,phase,null);if(!p||p.after>=p.before||p.treasury_cost>cashNow)continue;
  const board=copy(c);board.cities[city.city_id].politics.independence_support=p.after;const after=P.stateSummaries(board,political).find(x=>x.colony_id===colony);if(!after)continue;
  const delta=Number(summary.opinion)-Number(after.opinion),finish=after.vote==='BRITISH';
  if(finish)oneCommandFinish=true;
  if(delta>bestDelta||(delta===bestDelta&&p.treasury_cost<bestCost)){bestDelta=delta;bestCost=p.treasury_cost;bestCity=city.city_id;bestTier=tier;}
 }catch{}
 const gap=Math.max(0,Number(summary.opinion)-39.9),estimatedCampaigns=bestDelta>0?Math.ceil(gap/bestDelta):99;
 return{summary,gap,bestDelta,bestCost:Number.isFinite(bestCost)?bestCost:9999,estimatedCampaigns,oneCommandFinish,bestCity,bestTier};
}
function firstVoteCampaignMetrics(m,c,colony){
 const civil=(Civil.politicalFocus(m,c,'BRITISH')||[]).find(x=>x.colony===colony),preview=firstVotePreview(m,c,colony);if(!preview)return null;
 const cities=firstVoteStateCities(c,colony),ownFootprint=cities.filter(city=>currentControl(m,city.city_id)==='BRITISH').length,enemyFootprint=cities.filter(city=>currentControl(m,city.city_id)==='PATRIOT').length;
 const ownTroops=firstVoteTroops(m,c,colony,'BRITISH'),enemyTroops=firstVoteTroops(m,c,colony,'PATRIOT'),recentOwn=Number(civil?.recentOwn)||0,recentEnemy=Number(civil?.recentEnemy)||0,sink=Boolean(civil?.sink);
 let score=96-preview.gap*4-preview.estimatedCampaigns*5-preview.bestCost/180+ownFootprint*9-enemyFootprint*2+Math.min(16,ownTroops/700)-Math.min(18,enemyTroops/900);
 if(preview.oneCommandFinish)score+=52;
 if(ownFootprint>0)score+=12;
 if(recentOwn>0)score+=Math.min(8,recentOwn*2);
 if(recentEnemy>0)score-=Math.min(18,recentEnemy*4);
 if(sink)score-=22;
 const invalid=(sink&&recentEnemy>=3&&ownFootprint===0)||(enemyTroops>Math.max(5000,ownTroops*2.4)&&ownFootprint<=1&&!preview.oneCommandFinish)||(preview.gap>18&&ownFootprint===0&&ownTroops<500);
 return{colony,score:Math.round(score*10)/10,invalid,opinion:Number(preview.summary.opinion),gap:Math.round(preview.gap*10)/10,estimatedCampaigns:preview.estimatedCampaigns,bestCampaignDelta:preview.bestDelta,bestCampaignCost:preview.bestCost,oneCommandFinish:preview.oneCommandFinish,bestCity:preview.bestCity,bestTier:preview.bestTier,ownFootprint,enemyFootprint,ownTroops,enemyTroops,recentOwn,recentEnemy,sink};
}
function ensureFirstVoteCampaign(m,c){
 const votes=P.voteTally(c,political).BRITISH;m.ai_strategy_state=m.ai_strategy_state||{};m.ai_strategy_state.BRITISH=m.ai_strategy_state.BRITISH||{};const holder=m.ai_strategy_state.BRITISH;
 if(votes>0){if(holder.first_vote_campaign?.active)holder.first_vote_campaign={...holder.first_vote_campaign,active:false,completed_at:period(m),result:'FIRST_VOTE_SECURED'};return null;}
 const metrics=P.stateSummaries(c,political).map(row=>firstVoteCampaignMetrics(m,c,row.colony_id)).filter(row=>row&&!row.invalid).sort((a,b)=>b.score-a.score||a.gap-b.gap),best=metrics[0];if(!best)return null;
 const prior=holder.first_vote_campaign||null,current=prior?.target_colony?metrics.find(x=>x.colony===prior.target_colony):null;
 let chosen=current&&!current.invalid?current:best,reason=!prior?'INITIAL_SELECTION':current?.invalid?'CURRENT_TARGET_INVALID':'HOLD_TARGET';
 if(current&&!current.invalid&&best.colony!==current.colony&&best.score>=current.score+18){chosen=best;reason='ALTERNATIVE_DECISIVELY_BETTER';}
 if(!current){chosen=best;reason=prior?'TARGET_UNAVAILABLE':'INITIAL_SELECTION';}
 const switched=Boolean(prior?.target_colony&&prior.target_colony!==chosen.colony),started=switched||!prior?.started_at?period(m):prior.started_at;
 holder.first_vote_campaign={active:true,target_colony:chosen.colony,started_at:started,last_evaluated:period(m),switches:Number(prior?.switches||0)+(switched?1:0),selection_reason:reason,metrics:chosen};
 return holder.first_vote_campaign;
}
function actionCampaignColony(c,a){const id=a?.target||a?.city||a?.origin;return id&&c.cities?.[id]?.parent_colony_id||null;}
function applyFirstVoteCampaignWeights(m,c,rows,campaign=ensureFirstVoteCampaign(m,c)){
 if(!campaign)return null;const target=campaign.target_colony,metrics=campaign.metrics||firstVoteCampaignMetrics(m,c,target);if(!metrics)return campaign;
 for(const row of rows){const a=row.action||{},colony=actionCampaignColony(c,a);if(colony!==target)continue;let bonus=0;
  if(a.type==='OPINION'){
    bonus=metrics.oneCommandFinish?64:0;
    // Retain part of a funded two-step plan suppressed by the raw military cap.
    if(!bonus&&metrics.estimatedCampaigns===2&&row.futureCommands===1&&row.strategic_balance_original_score>row.score)
     bonus=Math.min(10,row.strategic_balance_original_score-row.score);
  }
  else if(a.type==='SECURITY'||a.type==='STOCKPILE_AID')bonus=metrics.gap<=5?32:20;
  else if(a.type==='ATTACK')bonus=metrics.gap<=7?28:20;
  else if(a.type==='MOVE')bonus=metrics.ownFootprint===0?24:14;
  else if(a.type==='GARRISON')bonus=metrics.ownFootprint>0?16:8;
  else if(a.type==='DAMAGE_REPAIR')bonus=metrics.gap<=6?12:6;
  else if(a.type==='TRAINING'||a.type==='RECRUIT')bonus=metrics.enemyTroops>metrics.ownTroops?10:5;
  if(bonus){row.score+=bonus;row.first_vote_campaign={target_colony:target,bonus,metrics};a.first_vote_campaign_target=target;}
 }
 return campaign;
}

function navalPoliticalLeverage(board,zone,f){const direction=f==='PATRIOT'?1:-1;let score=0;for(const city of Object.values(board.cities||{})){if(city.geography?.sea_zone_id!==zone||city.geography?.naval_class==='INLAND')continue;const support=Number(city.politics?.independence_support)||50,importance=Number(city.politics?.political_importance)||1,next=support+direction;if(f==='BRITISH'&&support>=40&&support<=48)score+=importance*(next<40?3:1);if(f==='PATRIOT'&&support>=52&&support<60)score+=importance*(next>=60?3:1);}return Math.min(16,score);}
function navalCandidates(m,c){
 const result=[],foreign=m.political_phase?.foreign_intervention?.PATRIOT||{};
 const ranked=Object.entries(foreign).sort((a,b)=>Number(b[1])-Number(a[1]));
 for(const zone of Object.keys(N.ZONES)){
  const board=copy(c);for(const city of Object.values(board.cities))city.politics.military_control=currentControl(m,city.city_id);
  const calc=N.zoneCalculation(board,zone,period(m)),stage=N.stageForFaction(calc.balance,'BRITISH'),has=(op)=>N.operationAvailability(board,zone,'BRITISH',op,period(m));
  const ownCoast=Object.values(board.cities).filter(x=>x.geography?.sea_zone_id===zone&&x.geography?.naval_class!=='INLAND'&&x.politics.military_control==='BRITISH');
  const enemyCoast=Object.values(board.cities).filter(x=>x.geography?.sea_zone_id===zone&&x.geography?.naval_class!=='INLAND'&&x.politics.military_control==='PATRIOT');
  const leverage=navalPoliticalLeverage(board,zone,'BRITISH'),foreignProgress=Number(ranked[0]?.[1])||0;
  const privateering=has('PRIVATEERING');if(foreignProgress>0&&privateering.available)result.push({operation:'NAVAL_FOREIGN_INTERDICTION',score:38+Math.min(30,foreignProgress*.35)+(foreignProgress>=25?8:0),action:{type:'NAVAL',operation:'PRIVATEERING',zone,foreign_target:ranked[0][0],strategic_reason:'FOREIGN_INTERVENTION_CONTAINMENT'}});
  const coastGuard=has('COASTAL_GUARD');if(ownCoast.length&&coastGuard.available){const vulnerable=ownCoast.filter(x=>Number(x.politics.public_cooperation)<70||Number(x.politics.independence_support)>=38).length;result.push({operation:'NAVAL_COASTAL_POLITICAL_SUPPORT',score:30+Math.min(10,vulnerable*2)+leverage*.5+(stage.key==='NO_CONTROL'?8:stage.key==='DISADVANTAGE'?5:0),action:{type:'NAVAL',operation:'COASTAL_GUARD',zone,strategic_reason:'NAVAL_POLITICAL_SUPPORT'}});}
  const disrupt=has('SHIPPING_DISRUPTION');if(enemyCoast.length&&disrupt.available){const controlNeed=stage.key==='NO_CONTROL'?14:stage.key==='DISADVANTAGE'?10:stage.key==='CONTESTED'?5:0;result.push({operation:'NAVAL_SHIPPING_POLITICAL_PRESSURE',score:28+controlNeed+leverage+Math.min(8,enemyCoast.length*2),action:{type:'NAVAL',operation:'SHIPPING_DISRUPTION',zone,strategic_reason:'NAVAL_POLITICAL_PRESSURE'}});}
  const patrol=has('PATROL');if(N.seaActionProfile(board,zone,'BRITISH','SEA_TRANSPORT',period(m)).arrival_rate<.95&&patrol.available)result.push({operation:'NAVAL_ACCESS_RECOVERY',score:43+(stage.key==='NO_CONTROL'?10:stage.key==='DISADVANTAGE'?6:0),action:{type:'NAVAL',operation:'PATROL',zone,strategic_reason:'RESTORE_NAVAL_ACCESS'}});
  const blockade=has('BLOCKADE');if(blockade.available){const target=(blockade.targets||[]).map(id=>board.cities[id]).filter(Boolean).sort((a,b)=>(Number(b.politics?.political_importance)||1)-(Number(a.politics?.political_importance)||1))[0];if(target){const enemyTroops=Object.values(m.field_armies||{}).filter(a=>a.faction==='PATRIOT'&&a.location_city_id===target.city_id).reduce((n,a)=>n+Number(a.manpower||0),0);result.push({operation:'NAVAL_BLOCKADE_STRATEGIC_PORT',score:34+(Number(target.politics?.political_importance)||1)*4+Math.min(12,enemyTroops/500),action:{type:'NAVAL',operation:'BLOCKADE',zone,target_city_id:target.city_id,strategic_reason:'DENY_ENEMY_SEA_ROUTE'}});}}
 }
 return result;
}
// A2: bounded one-month follow-up. Value mobile options, not another charge for lost stars.
// A3: mutually exclusive catchments, recalculated on demand, not persistent commands.
// A5: compare the leading ordinary retreat with legal, one-command relief.
function reliefReview(m,c,f,rows,run){
 const move=rows[0]?.action;
 if(move?.type!=='MOVE'||move.strategic_reason!=='PRESERVE_THREATENED_FIELD_FORCE')return;
 const id=move.origin,city=c.cities[id];
 if(!city||P.militaryControl(m,id,political)!==f)return;
 const now=Crisis.directThreat(m,c,f,id).ratio;
 if(now<1.30||!Number.isFinite(now))return;
 const local=a=>a.type!=='MOVE'&&a.city===id;
 const help=(a,r)=>a.type==='MOVE'&&a.target===id&&a.origin!==id&&
  a.strategic_reason!=='PRESERVE_THREATENED_FIELD_FORCE'&&r.departure?.safe&&!r.departure.exchange?.pivot&&
  r.departure.origin_ratio<1&&!(a.ids||[]).includes(Crisis.chiefArmy(m,f)?.id);
 const opts=['FORM','RECRUIT','GARRISON','MOVE'].flatMap(t=>rows.filter(r=>r.score>0&&r.operational_readiness?.admissible!==false&&r.action.type===t&&(local(r.action)||help(r.action,r))).slice(0,2));
 const engine={army:E,naval:N,political:P,phaseConfig:phase,politicalConfig:political,cityConfig,battle:require('../runtime/battle_engine_v0_74_retreat.js')};
 const stars=Number(city.politics.political_importance)||0;
 const stake=stars*(P.supportFaction(city.politics.independence_support,political)===f?4:2)+(city.geography.is_port?6:0);
 const clone=x=>JSON.parse(JSON.stringify(x));
 for(const r of opts){
  let result;
  try{result=run(clone(m),clone(c),clone(r.action),engine);}catch{continue;}
  const v=result.military||result.state,b=result.cities||c;
  if(!v||v.factions[f].commands_remaining!==m.factions[f].commands_remaining-1)continue;
  const months=Logistics.balanceFor(v,b,id)?.months;
  if(!(months>=2))continue;
  const direct=Crisis.directThreat(v,b,f,id),future=Crisis.nextTurnThreat(v,b,f,id);
  if(!direct.origin||direct.ratio>=1||future.ratio>=1.30)continue;
  if(r.action.type==='MOVE'&&Crisis.nextTurnThreat(v,b,f,r.action.origin).ratio>=1.30)continue;
  const margin=Math.min(1,(1-direct.ratio)/.20,(1.30-future.ratio)/.30);
  const credit=stake*margin;
  r.relief={now,after:direct.ratio,next:future.ratio,months,credit,original:r.score};
  r.score+=credit;
 }
 rows.sort((a,b)=>b.score-a.score);
}
function regionalFronts(m,c){
 const zone=id=>({ME:1,NH:1,MA:1,RI:1,CT:1,NY:2,NJ:2,PA:2,DE:2,MD:2,VA:3,NC:3,SC:3,GA:3})[c.cities[id]?.state_id];
 const loc=new Map();
 for(const u of Object.values(m.field_armies)){
  if(u.faction!=='BRITISH'||!(u.manpower>0)||u.battle_id||!zone(u.location_city_id))continue;
  const id=u.location_city_id;if(!loc.has(id))loc.set(id,[]);
  loc.get(id).push(u);
 }
 const main=Crisis.chiefArmy(m,'BRITISH')?.location_city_id;
 if(!zone(main))return [];
 const used=new Set(),covered=new Set(),fronts=[];
 function reserve(id){
  const ring=[id,...Crisis.landNeighbors(c,id)].filter(x=>!covered.has(x));
  const units=ring.flatMap(x=>loc.get(x)||[]);
  if(id!==main&&(units.length<2||units.reduce((s,u)=>s+u.manpower,0)<2000))return;
  fronts.push({id,zone:zone(id),ring,units:units.map(u=>u.id)});
  used.add(zone(id));for(const x of ring)covered.add(x);
 }
 reserve(main);
 const ranked=[];
 for(const [id,group] of loc){
  const city=c.cities[id],stars=+city.politics.political_importance;
  if(used.has(zone(id))||covered.has(id)||stars<3||P.militaryControl(m,id,political)!=='BRITISH')continue;
  const own=P.supportFaction(city.politics.independence_support,political)==='BRITISH';
  if(!own&&!city.geography.is_port)continue;
  ranked.push({id,value:stars*4+(own?10:0)+(city.geography.is_port?5:0)+Math.min(8,group.reduce((s,u)=>s+u.manpower,0)/500)});
 }
 ranked.sort((a,b)=>b.value-a.value||a.id.localeCompare(b.id));
 for(const x of ranked)if(!used.has(zone(x.id))&&!covered.has(x.id))reserve(x.id);
 return fronts;
}
// A secondary plan may only refine a move already chosen by A2.
// Do not create actions, compete with HQ, or promote an inadmissible row.
function regionalReview(m,c,rows){
 const top=rows[0],a=top?.action;
 if(a?.type!=='MOVE'||!top.departure?.exchange||!a.ids?.length)return;
 const fronts=regionalFronts(m,c),front=fronts.slice(1).find(x=>x.id===a.origin);
 if(!front||fronts[0].ring.includes(a.target)&&a.strategic_reason!=='PRESERVE_THREATENED_FIELD_FORCE')return;
 const ex=top.departure.exchange, danger=Crisis.directThreat(m,c,'BRITISH',a.origin).ratio;
 const local=rows.filter(r=>r.action.origin===a.origin&&r.action.type==='MOVE'&&r.departure?.exchange&&r.operational_readiness?.admissible!==false);
 let pick,mode;
 if(danger>=1.30&&ex.canHold<.2&&ex.forceShare<.99){
  // One evacuation order instead of two: same or safer destination, sustainable logistics.
  const safe=local.filter(r=>r.departure.exchange.forceShare>=.999&&a.ids.every(x=>r.action.ids.includes(x))&&
    r.operational_readiness?.stage==='SUSTAINABLE'&&r.departure.target_ratio<=Math.min(1,top.departure.target_ratio+.02)&&
    (r.action.target===a.target||front.ring.includes(r.action.target)&&r.action.route==='MOVE'));
  const hqUrgent=fronts[0].ring.includes(a.target)&&Crisis.directThreat(m,c,'BRITISH',a.target).ratio>=1;
  const grade=r=>r.score+(r.action.route==='MOVE'&&front.ring.includes(r.action.target)&&!hqUrgent?18:0);
  pick=safe.filter(r=>!hqUrgent||r.action.target===a.target).sort((x,y)=>grade(y)-grade(x))[0];
  if(!pick||grade(pick)+Math.min(36,20*danger)<top.score)return;
  mode='EVACUATE_TOGETHER';
 }else if(ex.canHold>.65&&ex.pivot&&ex.months>=2){
  // With a defensible base, prefer a smaller move serving the same objective.
  pick=local.find(r=>r.action.target===a.target&&r.score>=top.score-12&&!r.departure.exchange.pivot&&r.departure.origin_ratio<1&&r.departure.target_ratio<1&&r.operational_readiness?.stage==='SUSTAINABLE');
  if(!pick)return;
  mode='KEEP_SCREEN';
 }else return;
 pick.regional_review={mode,center:front.id,previous:pick.score};
 pick.score=top.score+.01;
 rows.splice(rows.indexOf(pick),1);rows.unshift(pick);
}

function compareFrontPlans(m,c,rows){
 const snap=Crisis.buildSnapshot(m,c,'BRITISH'),id=snap.hqCityId;
 if(!id||snap.crisisTriggered)return;
 const group=Object.values(m.field_armies).filter(x=>x.faction==='BRITISH'&&x.location_city_id===id&&x.manpower>0&&!x.battle_id);
 const senior=u=>['総司令官','方面軍司令官'].includes(m.commanders[u.commander_id]?.role);
 if(group.length<2||!group.some(senior))return;
 const mass=group.reduce((s,x)=>s+x.manpower,0), clamp=x=>Math.max(0,Math.min(1,x));
 const next=snap.nextTurnEnemyToFriendlyPowerRatio, now=snap.enemyToFriendlyPowerRatio;
 const supply=Logistics.balanceFor(m,c,id)?.months??0;
 const history=m.ai_strategy_state.BRITISH, last=history.frontForecast;
 const month=m.calendar.year*12+m.calendar.month;
 // Compare observed pressure trend with feasible recruitment, not the number of legal attack targets.
 const prior=last?.id===id&&last.month===month?last.prior:last?.id===id&&last.month===month-1?last.pressure:null;
 const pressure=now*mass;
 history.frontForecast={id,month,pressure,prior};
 const growth=prior?Math.max(-.08,Math.min(.15,(pressure-prior)/mass)):0;
 const gain=Math.max(0,...rows.filter(r=>r.action.city===id&&r.action.type==='RECRUIT').map(r=>Math.max(0,(r.field_value?.mission?.before_threat||0)-(r.field_value?.mission?.after_threat||0))));
 const projection=Math.max(now,next+growth-gain);
 const weight=clamp((1.10-projection)/.13)*clamp((supply-1)/1.5)*clamp((now-.34)/.30);
 if(!weight)return;
 for(const row of rows){
  const a=row.action,ex=row.combat_value?.departure?.exchange||row.departure?.exchange;
  let delta=0;
  if(a.origin===id&&ex&&!ex.relief&&['ATTACK','MOVE'].includes(a.type)){
   const left=group.filter(u=>!(a.ids||[]).includes(u.id));
   const commandLoss=left.length<2||!left.some(senior);
   const targetChief=Object.values(m.field_armies).some(u=>u.faction==='PATRIOT'&&u.location_city_id===a.target&&m.commanders[u.commander_id]?.role==='総司令官');
   const option=commandLoss?Math.min(18,6*(group.length-1)):0;
   const followup=ex.local?0:Math.min(12,4+8*ex.forceShare);
   delta=-weight*(option+followup)*(targetChief?.12:ex.local?.45:1);
  }else if(a.city===id&&row.field_value&&['TRAINING','RECRUIT'].includes(a.type)){
   const mission=row.field_value.mission;
   const improvement=Math.max(0,(mission?.before_threat||0)-(mission?.after_threat||0));
   delta=weight*(Math.min(10,improvement*550)+(senior(m.field_armies[a.army_id])?4:0)+2);
  }
  if(delta){row.score+=delta;row.front_plan={projection,growth,gain,weight,delta};}
 }
}
function valuePlan(m,c,normal,allowRepair=true){
 const goalPlan=ensureFirstVoteCampaign(m,c),lateVote=LateVote.assess(m,c);
 const votes=P.voteTally(c,political).BRITISH;
 let rows=(normal.candidates||[]).filter(row=>row.action?.type!=='OPINION').map(row=>({...row,action:{...row.action}}));
 rows.push(...reachableVoteCandidates(m,c),...Civil.opinionCandidates(m,c,'BRITISH',lateVote.target),...navalCandidates(m,c),...Civil.candidates(m,c,'BRITISH'),...(allowRepair?Civil.repairCandidates(m,c,'BRITISH'):[]),...Logistics.transportCandidates(m,c,'BRITISH'),...Logistics.disperseCandidates(m,c,'BRITISH'),...Logistics.requisitionCandidates(m,c,'BRITISH'),...[Logistics.chiefSupplyCandidate(m,c,'BRITISH')].filter(Boolean));
 rows.push(...ReserveFormation.candidates(m,c,'BRITISH',rows));
 Operations.applyRows(m,c,'BRITISH',rows);
 Logistics.reweightRows(m,c,'BRITISH',rows);
 Civil.reweightPoliticalRows(m,c,'BRITISH',rows);
 Civil.applyStrategicBalance(m,c,'BRITISH',rows);
 rows=Garrison.applyPolicy(m,c,'BRITISH',rows);
 const firstVoteCampaign=applyFirstVoteCampaignWeights(m,c,rows,goalPlan);
 if(allowRepair)compareFrontPlans(m,c,rows);
 const votePortfolio=VotePortfolio.mixRows(m,c,rows);
 VotePortfolio.addCandidates(m,c,rows);
 LateVote.mixRows(m,c,rows,lateVote);
 LateVote.addCandidate(m,c,rows,lateVote);
 for(const row of rows){const penalty=crossSwapPenalty(m,row);if(penalty){row.score-=penalty;row.cross_swap_penalty=penalty;}}
 const dedup=new Map();
 for(const row of TrustPolicy.applyRows(m,c,'BRITISH',rows).filter(row=>row.score>0&&available(m,row))){
  const a=row.action,key=[a.type,a.city,a.army_id,a.origin,a.target,a.operation,a.zone,a.tier,a.kind,a.route,a.troops,a.food,a.materials,(a.ids||[]).join(',')].join('|');
  if(!dedup.has(key)||dedup.get(key).score<row.score)dedup.set(key,row);
 }
 const evaluated=require('./operational_readiness_v1.js').applyRows(m,c,'BRITISH',[...dedup.values()]);ReserveFormation.preferEquivalentFlexibleFormation(m,c,'BRITISH',evaluated);
 if(allowRepair)LateVote.prioritize(m,c,evaluated.filter(row=>row.score>0),lateVote);
 const candidates=evaluated.filter(row=>row.score>0).sort((a,b)=>b.score-a.score);
 if(allowRepair){reliefReview(m,c,'BRITISH',candidates,executeNonBattle);regionalReview(m,c,candidates);}
 return {...normal,readiness_rejections:evaluated.filter(r=>r.operational_readiness?.admissible===false),candidates,choice:candidates[0]||null,firstVoteCampaign,votePortfolio,lateVote};
}
function operationalCandidates(m,c){
 const crisis=Crisis.crisisCandidates(m,c,'BRITISH');
 if(crisis.assessment.active||crisis.operation_active){
  const profile=[{id:'BREAKTHROUGH_CRISIS',score:200,reason:'総司令官保存と戦線再構築'}];
  const crisisRows=[...crisis.candidates,...Logistics.transportCandidates(m,c,'BRITISH'),...Logistics.disperseCandidates(m,c,'BRITISH'),...Logistics.requisitionCandidates(m,c,'BRITISH'),...[Logistics.chiefSupplyCandidate(m,c,'BRITISH')].filter(Boolean)];
  Operations.applyRows(m,c,'BRITISH',crisisRows);
  Logistics.reweightRows(m,c,'BRITISH',crisisRows);
  const viable=require('./operational_readiness_v1.js').applyRows(m,c,'BRITISH',TrustPolicy.applyRows(m,c,'BRITISH',Garrison.applyPolicy(m,c,'BRITISH',crisisRows)).filter(row=>row.score>0&&available(m,row))).filter(row=>row.score>0).sort((a,b)=>b.score-a.score);
  if(viable.length)return {profile,lifecycle:{breakthrough_crisis:crisis.assessment},candidates:viable,choice:viable[0],voteTargets:[]};
  const normal=valuePlan(m,c,base.operationalCandidates(m,c),false);
  const chiefId=Crisis.chiefArmy(m,'BRITISH')?.id;
  const secondary=normal.candidates.filter(row=>row.action?.type!=='GARRISON'&&(!['ATTACK','MOVE'].includes(row.action?.type)||!(row.action.ids||[]).includes(chiefId))).map(row=>({...row,action:{...row.action,strategic_reason:'BREAKTHROUGH_CRISIS_SECONDARY'}}));
  return {...normal,profile,lifecycle:{breakthrough_crisis:crisis.assessment},candidates:secondary,choice:secondary[0]||null};
 }
 const normal=valuePlan(m,c,base.operationalCandidates(m,c));
 return {...normal,lifecycle:{...(normal.lifecycle||{}),breakthrough_crisis:crisis.assessment,first_vote_campaign:normal.firstVoteCampaign||null,vote_portfolio:normal.votePortfolio||null,late_vote_strategy:normal.lateVote||null}};
}
function chooseAction(m,c){
 if((m.factions?.BRITISH?.commands_remaining||0)<1)return null;
 const continuation=require('./normal_operations_v1.js').continuation(m,'BRITISH');
 if(continuation)return continuation;
 const p=operationalCandidates(m,c),a=p.choice?.action||null;
 if(a&&p.choice?.operational_readiness){const v=p.choice.operational_readiness;a.readiness_decision={stage:v.stage,blockers:v.blockers||[],unknowns:v.unknowns||[],score_delta:v.score_delta||0};}
 Operations.noteMissions(m,c,'BRITISH',[...(p.candidates||[]),...(p.readiness_rejections||[])],a);
 Operations.noteAction(m,'BRITISH',a);
 if(a){if(a.strategic_reason==='BREAKTHROUGH_CRISIS')Crisis.noteChosenAction(m,'BRITISH',a,c);else if(a.strategic_reason==='BREAKTHROUGH_CRISIS_SECONDARY')Crisis.noteSecondaryAction(m,'BRITISH');else Crisis.noteNormalAction(m,'BRITISH');}
 else if(p.lifecycle?.breakthrough_crisis?.active)Crisis.noteNoLegalCrisisAction(m,'BRITISH');
 return a;
}
function strategicMode(m,c){const a=Crisis.assess(m,c,'BRITISH');return a.active?'BREAKTHROUGH_CRISIS':base.strategicMode(m,c);}
function defenseDecision(prepared,c){return Crisis.defenseDecision(prepared,'BRITISH',c);}
function explainPlan(m,c){const p=operationalCandidates(m,c);return{readiness_rejections:(p.readiness_rejections||[]).map(x=>({action:x.action,readiness:x.operational_readiness})),lifecycle:p.lifecycle,firstVoteCampaign:p.firstVoteCampaign||p.lifecycle?.first_vote_campaign||null,lateVote:p.lateVote||null,strategy:p.profile?.slice?.(0,10)||[],operations:p.candidates.slice(0,14).map(x=>({operation:x.operation,score:Math.round(x.score*10)/10,firstVoteCampaign:x.first_vote_campaign||null,lateVote:x.late_vote_policy||null,readiness:x.operational_readiness,commander_survival:x.commander_survival?.score_delta??null,action:x.action})),choice:p.choice?{operation:p.choice.operation,score:Math.round(p.choice.score*10)/10,firstVoteCampaign:p.choice.first_vote_campaign||null,lateVote:p.choice.late_vote_policy||null,commander_survival:p.choice.commander_survival||null,action:p.choice.action}:null};}
function executeNonBattle(m,c,a,engines){
 if(a?.type==='MOVE')return Logistics.executeMoveWithSupply(m,c,'BRITISH',a,engines,(military,cities,action,engine)=>base.executeNonBattle(military,cities,action,engine));
 if(a?.type==='TRANSPORT')return Logistics.executeTransport(m,c,'BRITISH',a);
 if(['SECURITY','STOCKPILE_AID'].includes(a?.type)){const r=Civil.execute(m,c,'BRITISH',a);return{military:r.m,cities:r.c};}
 if(a?.type==='DAMAGE_REPAIR'){const r=Civil.executeRepair(m,c,'BRITISH',a);return{military:r.m,cities:r.c,kind:'DAMAGE_REPAIR',city_id:a.city};}
 if(a?.type==='FORCED_REQUISITION_AI'){const r=Logistics.executeRequisition(m,c,'BRITISH',a);return{military:r.military,cities:r.cities,kind:'FORCED_REQUISITION',city_id:a.city};}
 if(['RECRUIT','TRAINING'].includes(a?.type)&&a.kind){const out=engines.army.improveFieldArmy(m,a.army_id,a.kind,engines.phaseConfig,c.cities[a.city]),cities=copy(c),city=cities.cities[a.city];city.stockpile.MATERIALS-=out.result.materials_cost;city.politics.independence_support=Math.max(0,Math.min(100,city.politics.independence_support+(out.result.support_change||0)));city.politics.public_cooperation=Math.max(0,Math.min(100,city.politics.public_cooperation+(out.result.cooperation_change||0)));return{military:out.state,cities,kind:a.type,city_id:a.city};}
 return base.executeNonBattle(m,c,a,engines);
}
module.exports={...base,regionalFronts,regionalReview,chooseAction,operationalCandidates,strategicMode,defenseDecision,explainPlan,executeNonBattle,crossSwapPenalty,Crisis,TrustPolicy,navalCandidates,ensureFirstVoteCampaign,firstVoteCampaignMetrics,applyFirstVoteCampaignWeights,OFFICIAL_AI_REVISION:'2026-10-23-POST2-VOTE-LADDER',OFFICIAL_AI_BASELINE:'2026-09-30-V9-LOGISTICS-CIVIL-NAVAL-FIRST-VOTE-OFFICIAL'};
};
modules['AI_OFFICIAL_CURRENT/political_strategy_official_v1.js']=function(require,module,exports){
// Political strategy shared by the official AI development baseline.
// Goal: convert state votes into military/strategic freedom without wasting finite national budget or manpower proposals.
const P=require('../runtime/political_phase_engine_v0_77_portraits.js');
const config=require('../source_data/political_phase_config_v0_1.json');
const Trust=require('./trust_strategy_v1.js');
const PATRIOT='PATRIOT',BRITISH='BRITISH';
function proposalHistory(m,f,id){return(m.political_phase?.proposal_history||[]).filter(x=>x.faction===f&&x.proposal_id===id);}
function approvedEver(m,f,id){return proposalHistory(m,f,id).some(x=>x.approved);}
function nationalBudget(m,f){return Number(m.political_phase?.national_budget_value?.[f])||0;}
function treasury(m,f){return Number(m.factions?.[f]?.treasury)||0;}
function mobilizable(m,f){return Number(m.factions?.[f]?.mobilizable_manpower)||0;}
function warWill(m,f){return Number(m.political_phase?.war_will_value?.[f])||0;}
function manpowerUrgency(m,f){const n=mobilizable(m,f);if(n<2500)return 4;if(n<5000)return 3;if(n<7500)return 2;if(n<10000)return 1;return 0;}
function budgetProposal(m,f,votes){
 const prefix=f==='PATRIOT'?'PAT':'BRI';
 return ['LARGE','STANDARD','SMALL'].map(size=>P.proposalById(f,`${prefix}_BUDGET_${size}`,config)).find(proposal=>proposal&&votes>=proposal.required_votes&&P.proposalAffordability(m,f,proposal,config).affordable)?.id||null;
}
function budgetPriority(m,f){const cash=treasury(m,f);return cash<500?106:cash<1000?94:cash<1800?68:cash<2500?30:8;}
function mobilisationPriority(m,f){const base=[0,34,66,91,108][manpowerUrgency(m,f)],will=warWill(m,f),penalty=will<=20?45:will<=30?28:will<=40?16:will<=55?8:0;return Math.max(0,base-penalty);}
function theaterAppointmentCandidate(m,cityState,f){
 const commanders=Object.values(m.commanders||{}).filter(x=>x.faction===f),existing=commanders.filter(x=>x.role==='方面軍司令官').length;
 if(existing>=3)return null;
 const armies=Object.values(m.field_armies||{}).filter(a=>a.faction===f&&Number(a.manpower||0)>0),byId=Object.fromEntries(armies.map(a=>[a.id,a]));
 const cities=cityState?.cities||{},edges=cityState?.topology?.edges||[];
 const neighbors=id=>edges.filter(e=>!String(e.type||'').startsWith('water_')&&e.counts_as_land_adjacency!==false&&(e.a===id||e.b===id)).map(e=>e.a===id?e.b:e.a);
 const enemyAdjacent=id=>neighbors(id).some(n=>P.militaryControl(m,n,config)===(f==='PATRIOT'?'BRITISH':'PATRIOT'));
 const frontlineCities=new Set(armies.filter(a=>enemyAdjacent(a.location_city_id)).map(a=>a.location_city_id));
 let best=null;
 for(const c of commanders){
  if(c.role!=='通常指揮官')continue;
  const army=byId[c.assigned_army_id];
  if(!army||Number(army.manpower||0)<700)continue;
  const coLocated=armies.filter(a=>a.id!==army.id&&a.location_city_id===army.location_city_id&&Number(a.manpower||0)>=300).length;
  const stats=c.stats||{},quality=(Number(stats.leadership||0)*.35+Number(stats.tactics||0)*.35+Number(stats.logistics||0)*.2+Number(stats.charisma||0)*.1);
  const atFront=enemyAdjacent(army.location_city_id);
  const operationalNeed=(coLocated?34:0)+(atFront?14:0)+(frontlineCities.size>=2?10:0)+(Number(army.manpower||0)>=1800?8:0);
  if(operationalNeed<20&&quality<82)continue;
  const score=46+quality*.32+operationalNeed+(existing===0?7:0);
  const row={commander_id:c.id,score,quality,operational_need:operationalNeed,co_located_armies:coLocated,frontline_city_count:frontlineCities.size};
  if(!best||row.score>best.score)best=row;
 }
 return best;
}

function add(rows,id,score,target=null){if(!id||rows.some(x=>x.id===id))return;rows.push(target?{id,score,target}:{id,score});}
// Test the actual change, even when it stays in the same aid tier.
function diplomacyChange(m,f,proposal){
 if(proposal?.effect_type!=='DIPLOMACY')return null;
 const current=Number(m.political_phase?.foreign_intervention?.PATRIOT?.[proposal.country])||0;
 const after=Math.max(0,Math.min(100,current+(f==='PATRIOT'?1:-1)*Number(proposal.amount||0)));
 return {current,after};
}
function finalize(rows,m,c,f){
 const urgency=Trust.forecast(m,c,f),used=new Set(m.political_phase?.proposal_ids_used?.[f]||[]);
 const ranked=rows.filter(r=>!used.has(r.id)).map(r=>{
  const proposal=P.proposalById(f,r.id,config);let gain=0;
  const change=diplomacyChange(m,f,proposal);
  if(change){
   const {current,after}=change;
   if(current===after)return null;
   if(P.foreignAidStage(current,config).id!==P.foreignAidStage(after,config).id)gain=Number(config.diplomatic_stage_trust_change)||1;
  }else if(proposal?.effect_type==='GERMAN_AUXILIARY_DIPLOMACY'){
   const current=Number(m.political_phase?.german_auxiliaries?.BRITISH)||0;
   if(P.germanAuxiliaryStage(current,config).id!==P.germanAuxiliaryStage(Math.min(100,current+Number(proposal.amount||0)),config).id)gain=Number(config.diplomatic_stage_trust_change)||1;
  }
  const chance=proposal?P.approvalChance(proposal,P.indicatorSummary(m,f,config).trust_level,config)/100:0;
  return {...r,score:r.score+gain*urgency.weight*chance};
 });
 return ranked.filter(Boolean).sort((a,b)=>b.score-a.score).slice(0,3).map(({id,target})=>target?{id,target}:{id});
}
function domesticSupportTarget(m,c,faction){
 const chief=Object.values(m.commanders||{}).find(x=>x.faction===faction&&x.role==='総司令官');
 const chiefCity=m.field_armies?.[chief?.assigned_army_id]?.location_city_id;
 const owned=Object.values(c.cities||{}).filter(city=>P.militaryControl(m,city.city_id,config)===faction);
 // The headquarters may have moved or abandoned Worcester. Never propose support
 // for a city that the receiving faction no longer controls.
 owned.sort((a,b)=>(Number(b.city_id===chiefCity)-Number(a.city_id===chiefCity))||
  Number(b.politics?.political_importance||0)-Number(a.politics?.political_importance||0)||
  Number(a.stockpile?.FOOD||0)-Number(b.stockpile?.FOOD||0)||a.city_id.localeCompare(b.city_id));
 return owned[0]?.city_id||null;
}

function supplyProposal(m,c,f,votes,target){
 const prefix=f==='PATRIOT'?'PAT':'BRI',stock=target&&c.cities?.[target];
 const remaining=stock?Math.max(0,Number(stock.capacity?.FOOD||0)-Number(stock.stockpile?.FOOD||0)):0;
 const remainingMaterials=stock?Math.max(0,Number(stock.capacity?.MATERIALS||0)-Number(stock.stockpile?.MATERIALS||0)):0;
 // Do not purchase the largest shipment into an almost full warehouse.
 const demand=f==='PATRIOT'?Math.max(remaining/2800,remainingMaterials/1800):Math.max(0.25,Math.min(1.3,(3000-(Number(m.political_phase?.pending_overseas_supply?.BRITISH?.FOOD)||0))/3000));
 const sizes=(demand>=0.85?['LARGE','STANDARD','SMALL']:demand>=0.30?['STANDARD','SMALL']:['SMALL']);
 for(const size of sizes){const id=`${prefix}_ADDITIONAL_MILITARY_SUPPORT_${size}`,p=P.proposalById(f,id,config);
  if(p&&votes>=p.required_votes&&P.proposalAffordability(m,f,p,config).affordable)return p.id;}
 return null;
}

function patriotPlan(m,c){
 const votes=P.voteTally(c,config).PATRIOT,reserves=m.political_phase?.commander_reserves?.PATRIOT?.length||0,candidates=m.political_phase?.dispatch_candidates?.PATRIOT?.length||0,rows=[];
 const budget=budgetProposal(m,PATRIOT,votes);if(budget)add(rows,budget,budgetPriority(m,PATRIOT));
 if(votes>=2&&candidates&&reserves<=1)add(rows,'PAT_GENERAL_DISPATCH',reserves===0?115:100);
 const supportTarget=domesticSupportTarget(m,c,PATRIOT);
 {const support=supplyProposal(m,c,PATRIOT,votes,supportTarget);if(support&&supportTarget)add(rows,support,56,supportTarget);}
 if(votes>=3&&manpowerUrgency(m,PATRIOT)>0)add(rows,'PAT_MOBILIZATION',mobilisationPriority(m,PATRIOT));
 if(votes>=3)add(rows,'PAT_DUTCH_TRADE',48);
 const theater=theaterAppointmentCandidate(m,c,PATRIOT);if(votes>=4&&theater)add(rows,'PAT_THEATER_APPOINTMENT',Math.min(104,theater.score),theater.commander_id);
 const manpowerReady=approvedEver(m,PATRIOT,'PAT_MOBILIZATION')||mobilizable(m,PATRIOT)>=10000;
 if(votes>=4&&(manpowerReady||Trust.forecast(m,c,PATRIOT).critical))add(rows,'PAT_SPANISH_AID',61);
 if(votes>=5&&(manpowerReady||Trust.forecast(m,c,PATRIOT).critical))add(rows,'PAT_FRENCH_SUPPORT',72);
 return finalize(rows,m,c,PATRIOT);
}
function britishPlan(m,c){
 const votes=P.voteTally(c,config).BRITISH,reserves=m.political_phase?.commander_reserves?.BRITISH?.length||0,candidates=m.political_phase?.dispatch_candidates?.BRITISH?.length||0,rows=[];
 const budget=budgetProposal(m,BRITISH,votes);if(budget)add(rows,budget,budgetPriority(m,BRITISH));
 if(votes>=2&&candidates&&reserves<=1)add(rows,'BRI_GENERAL_DISPATCH',reserves===0?115:100);
 {const support=supplyProposal(m,c,BRITISH,votes,null);if(support)add(rows,support,55);}
 if(votes>=4){
  const expedition=P.expeditionPreview(m,c,config);
  if(!expedition.error)add(rows,'BRI_EXPEDITION',70+30*expedition.arrival_rate);
 }
 if(votes>=3&&manpowerUrgency(m,BRITISH)>0)add(rows,'BRI_MOBILIZATION',mobilisationPriority(m,BRITISH));
 if(votes>=3)add(rows,'BRI_DUTCH_TRADE',48);
 const theater=theaterAppointmentCandidate(m,c,BRITISH);if(votes>=2&&theater)add(rows,'BRI_THEATER_APPOINTMENT',Math.min(104,theater.score),theater.commander_id);
 const german=Number(m.political_phase?.german_auxiliaries?.BRITISH)||0;if(votes>=1&&german<75)add(rows,'BRI_GERMAN_AUXILIARIES',68);
 if(votes>=4)add(rows,'BRI_SPANISH_AID',57);
 if(votes>=5)add(rows,'BRI_FRENCH_SUPPORT',70);
 return finalize(rows,m,c,BRITISH);
}
function plan(m,c,faction){return faction===PATRIOT?patriotPlan(m,c):britishPlan(m,c);}
function execute(m,c,faction){
 let state=m;const results=[];
 const initialCash=Number(state.factions?.[faction]?.treasury)||0;
 const steps=plan(state,c,faction);
 const recoverableErrors=['POLITICAL_PROPOSAL_LIMIT_REACHED','POLITICAL_PROPOSAL_ALREADY_USED','STATE_VOTES_INSUFFICIENT','NATIONAL_BUDGET_INSUFFICIENT','DISPATCH_CANDIDATE_EMPTY','PROPOSAL_TARGET_REQUIRED','THEATER_COMMANDER_LIMIT','COMMANDER_NOT_ELIGIBLE'];
 for(let step of steps){
  try{
   // A preceding dispatch may have capped intervention since planning.
   const change=diplomacyChange(state,faction,P.proposalById(faction,step.id,config));
   if(change&&change.current===change.after){
    step=plan(state,c,faction).find(next=>!steps.some(planned=>planned.id===next.id));
    if(!step)continue;
   }
   if(step.target)globalThis.__pendingPoliticalProposalTarget=step.target;
   const out=P.submitProposal(state,c,faction,step.id,config);
   state=out.state;results.push(out.result);
  }catch(error){if(!recoverableErrors.includes(error.message))throw error;}
  finally{globalThis.__pendingPoliticalProposalTarget=null;}
 }
 // Council emergency budget fallback: use only a genuinely vacant third slot;
 // never discard a commander, diplomatic, or military-aid motion to fund it.
 if(faction==='BRITISH'&&initialCash<500&&results.some(r=>r.proposal_id?.includes('_BUDGET_')&&!r.approved)&&!results.some(r=>r.proposal_id?.includes('_BUDGET_')&&r.approved)){
  const count=Number(state.political_phase?.proposal_count?.[faction])||0;
  const limit=Number(config.proposal_limit_per_political_phase)||3;
  if(count<limit){
   const votes=P.voteTally(c,config)[faction];
   const used=state.political_phase?.proposal_ids_used?.[faction]||[];
   for(const id of ['BRI_BUDGET_STANDARD','BRI_BUDGET_SMALL']){
    const proposal=P.proposalById(faction,id,config);
    if(!proposal||used.includes(id)||votes<proposal.required_votes||!P.proposalAffordability(state,faction,proposal,config).affordable)continue;
    try{
     const out=P.submitProposal(state,c,faction,id,config);
     state=out.state;results.push(out.result);
    }catch(error){if(!recoverableErrors.includes(error.message))throw error;}
    finally{globalThis.__pendingPoliticalProposalTarget=null;}
    break;
   }
  }
 }
 return{state,results};
}
module.exports={plan,execute,approvedEver,budgetProposal,manpowerUrgency,theaterAppointmentCandidate,domesticSupportTarget,OFFICIAL_POLITICAL_AI_BASELINE:'2026-09-29-THEATER-APPOINTMENT-REVISION'};
};
const aliases=Object.create(null);
aliases["runtime/canonical_naval_runtime_v0_67.js"]=()=>(window.NavalControlEngine);
aliases["runtime/army_phase2_engine_v0_74_retreat.js"]=()=>(window.ArmyPhase2Engine);
aliases["runtime/battle_engine_v0_74_retreat.js"]=()=>(window.BattleEngine);
aliases["runtime/city_command_engine_v0_18.js"]=()=>(window.CityCommandEngine);
aliases["runtime/political_phase_engine_v0_77_portraits.js"]=()=>(window.PoliticalPhaseEngine);
aliases["runtime/patriot_sparring_ai_v1_15.js"]=()=>(window.PatriotSparringAI);
aliases["runtime/royalist_ai_turn_v1_15.js"]=()=>(window.RoyalistAiTurnLegacy||window.RoyalistAiTurn);
aliases["source_data/phase2_config_v0_9_funds.json"]=()=>(window.PHASE2_CONFIG);
aliases["source_data/political_phase_config_v0_1.json"]=()=>(window.POLITICAL_PHASE_CONFIG);
aliases["source_data/city_command_config_v0_17.json"]=()=>(window.CITY_COMMAND_CONFIG);
aliases["AI_OFFICIAL_CURRENT/naval_api_v1.js"]=()=>(window.NavalControlEngine);

function resolve(parent,req){if(!req.startsWith('.'))return req;const parts=(parent.split('/').slice(0,-1).join('/')+'/'+req).split('/'),out=[];for(const p of parts){if(!p||p==='.')continue;if(p==='..')out.pop();else out.push(p);}let id=out.join('/');if(!/\.[a-z0-9]+$/i.test(id))id+='.js';return id;}
function load(id,parent){id=parent?resolve(parent,id):id;if(aliases[id])return aliases[id]();if(cache[id])return cache[id].exports;if(!modules[id])throw new Error('AI bundle module missing: '+id+' from '+(parent||''));const module={exports:{}};cache[id]=module;modules[id]((req)=>load(req,id),module,module.exports);return module.exports;}

const api=load("AI_OFFICIAL_CURRENT/royalist_strategy_ai_v9_official.js");const politics=load('AI_OFFICIAL_CURRENT/political_strategy_official_v1.js');
// The staged assault planner must price both the attackers and their reserve.
api.frontDeparture=load('AI_OFFICIAL_CURRENT/normal_operations_v1.js').departure;
api.available=(state)=>state?.player_faction==='PATRIOT'&&state?.current_faction==='PATRIOT'&&Number(state?.factions?.BRITISH?.commands_remaining)>0;
api.politicalDecisions=function(m,c){return politics.execute(m,c,'BRITISH');};
window.RoyalistAiTurn=api;window.__RoyalistAiTurnRuntimeInfo={default_latest:true,baseline:api.OFFICIAL_AI_BASELINE||'2026-09-24'};
})();
