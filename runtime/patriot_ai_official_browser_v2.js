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
function bestPoliticalCommander(m,id,f){return Object.values(m.field_armies||{}).filter(a=>a.faction===f&&a.location_city_id===id&&a.manpower>0&&!a.acted_this_month&&(!a.battle_id||!['active','awaiting_tactic','awaiting_continuation'].includes(m.battles?.[a.battle_id]?.status))).sort((a,b)=>(Number(m.commanders?.[b.commander_id]?.stats?.politics)||0)-(Number(m.commanders?.[a.commander_id]?.stats?.politics)||0))[0]||null;}
function politicalFocus(m,c,f){
 const enemy=enemyOf(f),summaries=P.stateSummaries(c,political),ownControlled=new Set(Object.values(c.cities||{}).filter(city=>P.militaryControl(m,city.city_id,political)===f).map(city=>city.city_id));
 const rows=[];
 for(const summary of summaries){
  if(summary.vote!=='NEUTRAL')continue;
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
function opinionCandidates(m,c,f){
 if(!candidateEnabled||currentMonthOpinionCount(m,f)>=1)return[];
 const cash=Number(m.factions?.[f]?.treasury)||0;if(cash<150)return[];
 const focus=politicalFocus(m,c,f),near=focus.filter(x=>x.ownFootprint>0||x.adjacentOwn>0),pool=(near.length?near:focus).slice(0,5),rows=[];
 for(const ctx of pool){
  const before=P.stateSummaries(c,political).find(x=>x.colony_id===ctx.colony);if(!before)continue;
  let best=null;
  for(const city of stateCities(c,ctx.colony))for(const tier of ['SMALL','MEDIUM','LARGE']){try{
   const input=copy(m);input.current_faction=f;const commander=P.militaryControl(m,city.city_id,political)===f?bestPoliticalCommander(m,city.city_id,f):null;
   const p=E.previewOpinionCampaign(input,c,city.city_id,tier,phase,commander?.commander_id||null),direction=f==='PATRIOT'?p.after-p.before:p.before-p.after;if(direction<=0||p.treasury_cost>cash)continue;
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
   const row={operation:'NEUTRAL_STATE_POLITICAL_EXPANSION',score,action:{type:'OPINION',city:city.city_id,tier,strategic_reason:`EXPAND_NEUTRAL_${ctx.colony}`,operational_reason:'NEARBY_NEUTRAL_STATE_EXPANSION'},politicalFocus:ctx,finishesVote:finishes,futureCommands};
   if(!best||row.score>best.score)best=row;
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
   if(summary?.vote===enemy)row.score-=22;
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
  const commander=selected?.commander_id||null;
  for(const commanderId of [null,...(selected?[commander]:[])]){
   const base={type:'SECURITY',city:id,commander_id:commanderId,strategic_reason:'CIVIL_CONSOLIDATION',operational_reason:'SECURE_LOCAL_SUPPORT'};
   try{const p=preview(m,c,f,base),gain=Math.abs(p.support_change);if(gain<=0)continue;let score=48+gain*share*8+(dist>0&&gain>=dist?star*12:dist>0?Math.max(0,9-dist)*1.4:-16)+voteProgress+focusBonus+(p.cooperation_change>=3&&city.politics.public_cooperation<70?3:0)-(commanderId?7:0)-(threatened&&own>1000?8:0);
    const stalled=dist>2&&repeatedSecurityWithoutProgress(m,id,f,support);if(stalled)score-=40;
    if(dist>12)score-=8;rows.push({operation:'CIVIL_CONSOLIDATION',score,action:base,politicalFocus:ctx||null,...(stalled?{civil_stagnation_penalty:40}:{})});}catch{}
  }
  const reserve=safeReserves(m,c,id),scorch=threatened&&remote&&own<=900&&reserve.food_net>=0&&reserve.materials_net>=0&&Number(city.stockpile.FOOD)+Number(city.stockpile.MATERIALS)>900;
  const normalFood=Math.max(0,Math.min(1200,city.stockpile.FOOD-reserve.food)),normalMaterials=Math.max(0,Math.min(700,city.stockpile.MATERIALS-reserve.materials));
  const plans=[{food:normalFood,materials:normalMaterials,scorch:false}];
  if(scorch)plans.push({food:city.stockpile.FOOD,materials:city.stockpile.MATERIALS,scorch:true});
  for(const plan of plans){if(plan.food+plan.materials<350)continue;
   for(const commanderId of [null,...(selected?[commander]:[])]){
    const a={type:'STOCKPILE_AID',city:id,food:Math.floor(plan.food),materials:Math.floor(plan.materials),commander_id:commanderId,strategic_reason:plan.scorch?'DENY_INVADER_SUPPLY':'CIVIL_CONSOLIDATION',operational_reason:plan.scorch?'SCORCHED_STOCKPILE_AID':'DISTRIBUTE_SURPLUS_STOCKPILE'};
    try{const p=preview(m,c,f,a),gain=Math.abs(p.support_change);if(gain<2&&!plan.scorch)continue;let score=42+gain*share*9+(dist>0&&gain>=dist?star*12:dist===0?-12:0)+voteProgress+focusBonus+(p.cooperation_change>=5&&city.politics.public_cooperation<70?5:0)-(plan.scorch?10:0)-(commanderId?6:0)-(plan.food+plan.materials)/550;
     if(dist>12)score-=8;rows.push({operation:plan.scorch?'SCORCHED_STOCKPILE_AID':'CIVIL_STOCKPILE_AID',score,action:a,politicalFocus:ctx||null});}catch{}
   }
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

module.exports={preview,execute,candidates,repairCandidates,executeRepair,safeReserves,politicalFocus,opinionCandidates,reweightPoliticalRows,applyStrategicBalance,currentMonthOpinionCount,setCandidateEnabled(value){candidateEnabled=Boolean(value);}};
};
modules['AI_OFFICIAL_CURRENT/patriot_strategic_ai_v8_official.js']=function(require,module,exports){
// Compatibility module: normal operations use the current board, without historical campaign ordering.
module.exports=require('./patriot_strategic_ai_v6_base.js');
};
modules['AI_OFFICIAL_CURRENT/patriot_base_campaign_v1.js']=function(require,module,exports){
'use strict';
// Strategic objective -> operational preparation -> EXISTING tactical safety checks.
// No additional battle action or commander-hunting shortcut is generated here.
const P=require('../runtime/political_phase_engine_v0_77_portraits.js');
const N=require('./naval_api_v1.js');
const political=require('../source_data/political_phase_config_v0_1.json');
const enemy='BRITISH',own='PATRIOT';
const control=(m,id)=>P.militaryControl(m,id,political);
const serial=m=>Number(m.calendar?.year||0)*12+Number(m.calendar?.month||0);
const period=m=>`${m.calendar.year}-${String(m.calendar.month).padStart(2,'0')}`;
const chief=(m,a)=>m.commanders?.[a.commander_id]?.role==='総司令官';
function graph(c){const g=new Map();for(const edge of c.topology?.edges||[]){
 if(String(edge.type||'').startsWith('water_')||edge.counts_as_land_adjacency===false)continue;
 for(const [a,b] of [[edge.a,edge.b],[edge.b,edge.a]]){if(!g.has(a))g.set(a,new Set());g.get(a).add(b);}
 }return g;}
function distances(m,c,g,target){const d=new Map([[target,0]]),q=[target];
 for(let i=0;i<q.length;i++){const at=q[i],steps=d.get(at);if(steps>=4)continue;
  for(const n of g.get(at)||[]){if(d.has(n)||!c.cities[n]||control(m,n)===enemy)continue;d.set(n,steps+1);q.push(n);}}
 return d;}
function candidates(m,c,g,previous){const armies=Object.values(m.field_armies||{}).filter(a=>a.faction===own&&a.manpower>=400&&!chief(m,a)&&!a.battle_id),out=[];
 for(const [id,city] of Object.entries(c.cities||{})){
  if(control(m,id)!==enemy)continue;
  const defenders=Object.values(m.field_armies||{}).filter(a=>a.faction===enemy&&a.location_city_id===id&&a.manpower>0);
  const guard=m.garrisons?.[id];const enemyTroops=defenders.reduce((n,a)=>n+a.manpower,0)+(guard?.faction===enemy?Number(guard.manpower)||0:0);
  // Targets must be an actual enemy military foothold, not a remote empty map tile.
  if(enemyTroops<100)continue;
  const dist=distances(m,c,g,id),near=armies.map(a=>({...a,d:dist.get(a.location_city_id)??99})).filter(a=>a.d<=3);
  if(!near.length)continue;
  const bestDist=Math.min(...near.map(a=>a.d));
  const field=near.reduce((n,a)=>n+a.manpower/(1+Math.max(0,a.d-1)*.75),0);
  const ratio=field/Math.max(100,enemyTroops);
  if(ratio<.68)continue; // A distant, vastly superior enemy concentration is not an attack plan.
  const importance=Number(city.politics?.political_importance)||1;
  const port=!!city.geography?.is_port;
  const enemyChief=defenders.some(a=>chief(m,a));
  if(enemyChief)continue; // Enemy commander's capture is never a campaign objective.
  const score=importance*7+(port?7:0)+Math.min(10,enemyTroops/450)+Math.min(15,ratio*9)-bestDist*6-
    (enemyChief?25:0)-(id===previous?.deferred_target&&serial(m)<(previous.deferred_until||0)?45:0);
  out.push({target:id,score:Number(score.toFixed(2)),distance:bestDist,field_estimate:Math.round(field),defenders:enemyTroops,local_ratio:Number(ratio.toFixed(2)),importance,port,enemy_chief:enemyChief});
 }
 return out.sort((a,b)=>b.score-a.score||a.target.localeCompare(b.target));}
function navalBridgehead(m,c,g,previous){
 const launchers=Object.values(m.field_armies||{}).filter(a=>a.faction===own&&a.manpower>=500&&!chief(m,a)&&!a.battle_id&&
  c.cities?.[a.location_city_id]?.geography?.is_port&&N.isPortOperational(c.cities[a.location_city_id]));
 if(!launchers.length)return null;
 const choices=[];
 for(const [id,city] of Object.entries(c.cities||{})){
  if(control(m,id)!==enemy)continue;
  const foes=Object.values(m.field_armies||{}).filter(a=>a.faction===enemy&&a.location_city_id===id&&a.manpower>0);
  const guarded=m.garrisons?.[id],foeTroops=foes.reduce((n,a)=>n+a.manpower,0)+(guarded?.faction===enemy?Number(guarded.manpower)||0:0);
  if(foeTroops<100||foes.some(a=>chief(m,a)))continue;
  const near=distances(m,c,g,id);
  const landPorts=[...near.entries()].filter(([port,steps])=>steps<=2&&c.cities[port]?.geography?.is_port&&N.isPortOperational(c.cities[port])&&(port===id||control(m,port)!==enemy));
  if(!landPorts.length)continue;
  for(const [port,steps] of landPorts)for(const launcher of launchers){
   const from=c.cities[launcher.location_city_id],to=c.cities[port];
   if(from.city_id===port||!from.geography?.sea_zone_id||!to.geography?.sea_zone_id)continue;
   const sea=N.seaRouteProfile(c,from.geography.sea_zone_id,to.geography.sea_zone_id,own,'LANDING',period(m));
   const rate=Number(sea.arrival_rate);if(!Number.isFinite(rate)||rate<=0)continue;
   const limiting=sea.profiles?.find(x=>x.zone_id===sea.worst_zone_id);
   const influence=Number(limiting?.calculation?.operation_influence)||0;
   const stalled=rate<.85&&influence>=15;
   const embarkable=launchers.filter(a=>a.location_city_id===from.city_id).reduce((n,a)=>n+a.manpower,0);
   // A neutral neighboring port is a better landing objective than a direct
   // beach assault against a much stronger British force.
   const directAssaultOvermatch=port===id&&foeTroops>embarkable*.85;
   const score=(Number(city.politics?.political_importance)||1)*6+(port===id?11:5)+Math.min(9,foeTroops/500)-steps*5+
    Math.min(9,launcher.manpower/600)+(id===previous?.target?12:0)-(from.geography.sea_zone_id===to.geography.sea_zone_id?0:3)-
    (directAssaultOvermatch?28:0);
   choices.push({target:id,staging_port:port,launch_port:from.city_id,launch_army:launcher.id,source_zone:from.geography.sea_zone_id,
    destination_zone:to.geography.sea_zone_id,worst_zone:sea.worst_zone_id,arrival_rate:rate,limiting_influence:influence,stalled,defenders:foeTroops,
    score:Number(score.toFixed(2)),distance_from_port:steps});
  }
 }
 return choices.sort((a,b)=>b.score-a.score||b.arrival_rate-a.arrival_rate)[0]||null;
}
function evaluate(m,c){const votes=Number(P.voteTally(c,political).PATRIOT)||0,previous=m.ai_strategy_state?.PATRIOT?.base_campaign||null;
 const base={active:false,phase:votes<5?'BUILD_FIVE_VOTES':'MAINTAIN_FIELD_FORCE',votes,as_of:period(m),target:null};
 if(votes<5)return base;
 const g=graph(c),ranked=candidates(m,c,g,previous);
 if(previous?.phase==='SECURE_CAPTURED_BASE'&&serial(m)-(previous.captured_at||0)<2&&control(m,previous.captured_city)===own){
  return {...base,active:true,phase:'SECURE_CAPTURED_BASE',target:previous.captured_city,captured_city:previous.captured_city,captured_at:previous.captured_at,ranked:ranked.slice(0,4)};
 }
 if(previous?.active&&previous.target&&previous.phase!=='SECURE_CAPTURED_BASE'&&control(m,previous.target)==='UNCONTROLLED'){
  const vacatedAt=Number(previous.vacated_at||serial(m));
  const distance=distances(m,c,g,previous.target),approaching=Object.values(m.field_armies||{}).some(a=>a.faction===own&&a.manpower>=400&&!chief(m,a)&&(distance.get(a.location_city_id)??99)<=2);
  if(approaching&&serial(m)-vacatedAt<=2)return {...base,active:true,phase:'OCCUPY_VACATED_BASE',target:previous.target,
   target_since:previous.target_since||serial(m),vacated_at:vacatedAt,ranked:ranked.slice(0,4)};
 }
 let goal=ranked.find(x=>x.target===previous?.target);
 const waited=serial(m)-Number(previous?.last_progress_at||previous?.target_since||serial(m));
 const expired=goal&&waited>=6&&goal.distance>=Number(previous?.best_distance??99);
 if(expired)goal=null;
 if(!goal)goal=ranked.find(x=>!expired||x.target!==previous?.target)||null;
 if(!goal){
  const coast=navalBridgehead(m,c,g,previous);
  if(coast)return {...base,active:true,phase:coast.stalled?'NAVAL_ACCESS_STALLED':coast.arrival_rate<.85?'NAVAL_ACCESS_PREPARATION':'SEA_BRIDGEHEAD_PREPARATION',
   target:coast.target,target_since:coast.target===previous?.target?previous.target_since||serial(m):serial(m),
   naval:coast,ranked:[],as_of:period(m)};
  return {...base,ranked:ranked.slice(0,4),phase:'NO_FEASIBLE_ENEMY_BASE'};
 }
 const continuing=goal.target===previous?.target;
 const advanced=continuing&&goal.distance<Number(previous?.best_distance??99);
 return {...base,active:true,phase:goal.distance===1?'ASSAULT_PREPARATION':'APPROACH_BASE',target:goal.target,
  target_since:continuing?Number(previous.target_since||serial(m)):serial(m),
  last_progress_at:advanced||!continuing?serial(m):Number(previous?.last_progress_at||serial(m)),
  best_distance:continuing?Math.min(Number(previous?.best_distance??99),goal.distance):goal.distance,
  deferred_target:expired?previous.target:previous?.deferred_target||null,
  deferred_until:expired?serial(m)+4:previous?.deferred_until||0,
  target_value:goal,ranked:ranked.slice(0,4)};
}
function apply(m,c,rows,goal){if(!goal?.active||!goal.target)return rows;
 const g=graph(c),dist=distances(m,c,g,goal.target);
 for(const row of rows){const a=row.action||{};if(row.patriot_base_campaign)continue;
  let bonus=0,role=null;
  if(goal.naval){const nav=goal.naval;
   if(a.type==='NAVAL'&&a.operation==='PATROL'&&a.zone===nav.worst_zone&&!nav.stalled&&nav.arrival_rate<.90){
    bonus=nav.arrival_rate<.65?76:nav.arrival_rate<.85?62:28;role='PREPARE_NAVAL_ACCESS';
   }else if(a.type==='MOVE'&&a.route==='SEA_MOVE'&&a.origin===nav.launch_port&&a.target===nav.staging_port&&
       nav.arrival_rate>=.85&&!(a.ids||[]).some(id=>chief(m,m.field_armies[id]))&&row.departure?.safe!==false&&
       Number(row.departure?.target_ratio||0)<.9&&Number(row.score)>20){bonus=55;role='ESTABLISH_SEA_BRIDGEHEAD';}
   else if(a.type==='ATTACK'&&a.route==='LANDING_ATTACK'&&a.target===goal.target&&nav.arrival_rate>=.85&&
       !(a.ids||[]).some(id=>chief(m,m.field_armies[id]))&&Number(row.score)>30){bonus=30;role='ASSAULT_COASTAL_BASE';}
  }else if(goal.phase==='SECURE_CAPTURED_BASE'){
   if(a.type==='GARRISON'&&a.city===goal.target){bonus=18;role='SECURE_CAPTURE';}
   else if(['SECURITY','STOCKPILE_AID'].includes(a.type)&&a.city===goal.target){bonus=6;role='STABILIZE_CAPTURE';}
  }else if(goal.phase==='OCCUPY_VACATED_BASE'){
   const moving=(a.ids||[]).map(id=>m.field_armies?.[id]).filter(Boolean);
   const movedIds=new Set(a.ids||[]),residual=Object.values(m.field_armies||{}).some(x=>x.faction===own&&x.location_city_id===a.origin&&x.manpower>0&&!movedIds.has(x.id));
   const guard=m.garrisons?.[a.origin],held=control(m,a.origin)===own;
   const vacatesOwn=held&&!residual&&!(guard?.faction===own&&Number(guard.manpower)>=100);
   const ratio=Number(row.departure?.target_ratio||0),manpower=moving.reduce((n,x)=>n+(Number(x.manpower)||0),0);
   const ownPoliticalSupport=Number(c.cities?.[a.origin]?.politics?.independence_support)||0;
   const forfeitsAlignedCity=vacatesOwn&&(ownPoliticalSupport>=50||Number(row.departure?.trust_policy?.loss||0)>0);
   // Normal front policy penalizes deep expansions even when the abandoned
   // enemy base is now empty. Overcome that soft penalty ONLY for a viable,
   // supplied group. Do not forfeit an aligned/star-bearing source city;
   // a politically hostile, temporary forward outpost can be exchanged.
   if(a.type==='MOVE'&&a.route==='MOVE'&&a.target===goal.target&&moving.length>=2&&
      !forfeitsAlignedCity&&!moving.some(x=>chief(m,x))&&manpower>=1200&&
      row.departure?.safe===true&&row.departure?.trust_policy?.allowed!==false&&
      ratio<.85&&Number(row.score)>-60){
    bonus=145;role='OCCUPY_ABANDONED_ENEMY_BASE';
   }
  }else if(a.type==='ATTACK'&&a.target===goal.target&&!(a.ids||[]).some(id=>chief(m,m.field_armies[id]))){bonus=18;role='STRATEGIC_BASE_ASSAULT';}
  else if(a.type==='MOVE'&&a.route==='MOVE'&&(a.ids||[]).length<=3&&(a.ids||[]).length>0&&!(a.ids||[]).some(id=>chief(m,m.field_armies[id]))){
   const before=dist.get(a.origin)??99,after=dist.get(a.target)??99;
   const grouped=a.ids.length>1,retainedValue=Number(row.score)||0;
   // Tactical viability, departure safety and supply screening were calculated
   // before this point; avoid elevating a small detachment with poor forecast.
   if(before<=3&&after<before&&after>=1&&retainedValue>(grouped?20:40)&&
      Number(row.departure?.target_ratio||0)<1.10){
    bonus=before===2&&after===1?(grouped?66:31):before===3?(grouped?42:22):15;
    role='ADVANCE_TO_ASSAULT_BASE';
   }
  }else if(['FORM','IMPROVE','RECRUIT','TRAINING'].includes(a.type)){
   const at=a.city||m.field_armies?.[a.army_id]?.location_city_id,d=dist.get(at)??99,cash=Number(m.factions?.PATRIOT?.treasury)||0;
   if(d<=2&&cash>=400){bonus=d===1?9:6;role='BUILD_ASSAULT_FORCE';}
  }else if(a.type==='TRANSPORT'&&(dist.get(a.target||a.destination)??99)<=2){bonus=7;role='SUPPLY_ASSAULT_FRONT';}
  else if(a.type==='GARRISON'&&(dist.get(a.city)??99)<=2){bonus=7;role='HOLD_ASSAULT_BASE';}
  if(bonus){row.score+=bonus;row.patriot_base_campaign={target:goal.target,phase:goal.phase,role,bonus};
   a.campaign_target=goal.target;a.campaign_operation=role;}
 }
 return rows;}
function record(m,c,goal,action){
 // Emergency crisis planning does not evaluate an ordinary campaign goal.
 // An undefined goal must never erase an ongoing multi-month objective.
 if(!goal)return;
 m.ai_strategy_state=m.ai_strategy_state||{};m.ai_strategy_state.PATRIOT=m.ai_strategy_state.PATRIOT||{};
 const previous=m.ai_strategy_state.PATRIOT.base_campaign||null;
 if(previous?.active&&previous.target&&goal?.votes>=5&&control(m,previous.target)===own&&previous.phase!=='SECURE_CAPTURED_BASE'){
  m.ai_strategy_state.PATRIOT.base_campaign={active:true,phase:'SECURE_CAPTURED_BASE',votes:goal.votes,target:previous.target,
   captured_city:previous.target,captured_at:serial(m),as_of:period(m),last_action:action?.type||null};return;
 }
 m.ai_strategy_state.PATRIOT.base_campaign={...(goal||{}),last_action:action?.type||null,
  last_campaign_operation:action?.campaign_operation||previous?.last_campaign_operation||null,
  last_campaign_order_month:action?.campaign_operation?period(m):previous?.last_campaign_order_month||null};
}
module.exports={evaluate,apply,record};
};
modules['AI_OFFICIAL_CURRENT/patriot_strategic_ai_v10_official.js']=function(require,module,exports){
const TrustPolicy=require('./trust_strategy_v1.js');
// BEFORE THE STARS — Patriot AI V10 OFFICIAL (2026-09-24)
// V8 normal three-layer planner + V1.28 BREAKTHROUGH_CRISIS lifecycle/effective-power guard.
const base=require('./patriot_strategic_ai_v8_official.js');
const Crisis=require('./breakthrough_crisis_v2.js');
const C=require('../runtime/city_command_engine_v0_18.js');
const E=require('../runtime/army_phase2_engine_v0_74_retreat.js');
const P=require('../runtime/political_phase_engine_v0_77_portraits.js');
const N=require('../runtime/canonical_naval_runtime_v0_67.js');
const phase=require('../source_data/phase2_config_v0_9_funds.json');
const cityConfig=require('../source_data/city_command_config_v0_17.json');
const political=require('../source_data/political_phase_config_v0_1.json');
const Logistics=require('./logistics_strategy_v1.js');
function crossSwapPenalty(m,row){return require('./movement_discipline_v1.js').crossSwapPenalty(m,'PATRIOT',row);}
function applyCrossSwapGuard(m,rows){for(const row of rows){const penalty=crossSwapPenalty(m,row);if(penalty){row.score-=penalty;row.cross_swap_penalty=penalty;}}return rows;}
const Civil=require('./civil_operations_v1.js');
const Garrison=require('./garrison_strategy_v1.js');
const ReserveFormation=require('./reserve_formation_strategy_v1.js');
const Operations=require('./operational_command_v1.js');
const BaseCampaign=require('./patriot_base_campaign_v1.js');
const period=m=>`${m.calendar.year}-${String(m.calendar.month).padStart(2,'0')}`;
function patriotEquipmentCandidates(m,c){return require('./normal_operations_v1.js').fieldCandidates(m,c,'PATRIOT').filter(row=>row.action.kind==='EQUIPMENT_PURCHASE');}
function navalPoliticalLeverage(board,zone,f){const direction=f==='PATRIOT'?1:-1;let score=0;for(const city of Object.values(board.cities||{})){if(city.geography?.sea_zone_id!==zone||city.geography?.naval_class==='INLAND')continue;const support=Number(city.politics?.independence_support)||50,importance=Number(city.politics?.political_importance)||1,next=support+direction;if(f==='PATRIOT'&&support>=52&&support<60)score+=importance*(next>=60?3:1);if(f==='BRITISH'&&support>=40&&support<=48)score+=importance*(next<40?3:1);}return Math.min(16,score);}
function patriotNavalCandidates(m,c){const rows=[],foreign=m.political_phase?.foreign_intervention?.PATRIOT||{},foreignMax=Math.max(0,...Object.values(foreign).map(Number)),britBudget=Number(m.political_phase?.national_budget_value?.BRITISH??50);for(const zone of Object.keys(N.ZONES)){const board=JSON.parse(JSON.stringify(c));for(const city of Object.values(board.cities))city.politics.military_control=P.militaryControl(m,city.city_id,political);const calc=N.zoneCalculation(board,zone,period(m)),stage=N.stageForFaction(calc.balance,'PATRIOT'),has=op=>N.operationAvailability(board,zone,'PATRIOT',op,period(m)),own=Object.values(board.cities).filter(x=>x.geography?.sea_zone_id===zone&&x.geography?.naval_class!=='INLAND'&&x.politics.military_control==='PATRIOT'),enemy=Object.values(board.cities).filter(x=>x.geography?.sea_zone_id===zone&&x.geography?.naval_class!=='INLAND'&&x.politics.military_control==='BRITISH'),leverage=navalPoliticalLeverage(board,zone,'PATRIOT');const patrol=has('PATROL');if(patrol.available&&stage.key!=='CONTROL'){rows.push({operation:'NAVAL_ACCESS_FOREIGN_SUPPORT',score:34+(stage.key==='NO_CONTROL'?14:stage.key==='DISADVANTAGE'?10:stage.key==='CONTESTED'?4:0)+(foreignMax>=25?8:0),action:{type:'NAVAL',operation:'PATROL',zone,strategic_reason:'NAVAL_ACCESS_AND_FOREIGN_SUPPORT'}});}const guard=has('COASTAL_GUARD');if(guard.available&&own.length){const vulnerable=own.filter(x=>Number(x.politics.public_cooperation)<70||Number(x.politics.independence_support)<62).length;rows.push({operation:'NAVAL_COASTAL_POLITICAL_SUPPORT',score:27+Math.min(10,vulnerable*2)+leverage*.6+(stage.key==='NO_CONTROL'?7:0),action:{type:'NAVAL',operation:'COASTAL_GUARD',zone,strategic_reason:'NAVAL_POLITICAL_SUPPORT'}});}const disrupt=has('SHIPPING_DISRUPTION');if(disrupt.available&&enemy.length){rows.push({operation:'NAVAL_SHIPPING_POLITICAL_PRESSURE',score:27+(stage.key==='NO_CONTROL'?14:stage.key==='DISADVANTAGE'?10:stage.key==='CONTESTED'?5:0)+leverage+Math.min(8,enemy.length*2)+(foreignMax>=50?5:0),action:{type:'NAVAL',operation:'SHIPPING_DISRUPTION',zone,strategic_reason:'NAVAL_POLITICAL_PRESSURE'}});}const priv=has('PRIVATEERING');if(priv.available){const budgetPressure=Math.max(0,50-britBudget)/2;rows.push({operation:'NAVAL_PRIVATEERING_STRATEGIC_PRESSURE',score:28+Math.min(16,budgetPressure)+Math.min(10,foreignMax/10),action:{type:'NAVAL',operation:'PRIVATEERING',zone,strategic_reason:'WEAKEN_BRITISH_BUDGET_AND_SUPPLY'}});}const blockade=has('BLOCKADE');if(blockade.available){const target=(blockade.targets||[]).map(id=>board.cities[id]).filter(Boolean).sort((a,b)=>(Number(b.politics?.political_importance)||1)-(Number(a.politics?.political_importance)||1))[0];if(target){const enemyTroops=Object.values(m.field_armies||{}).filter(a=>a.faction==='BRITISH'&&a.location_city_id===target.city_id).reduce((n,a)=>n+Number(a.manpower||0),0);rows.push({operation:'NAVAL_BLOCKADE_STRATEGIC_PORT',score:34+(Number(target.politics?.political_importance)||1)*4+Math.min(12,enemyTroops/500),action:{type:'NAVAL',operation:'BLOCKADE',zone,target_city_id:target.city_id,strategic_reason:'DENY_ENEMY_SEA_ROUTE'}});}}}return rows;}
// Keep the commander-in-chief supplied after the Boston campaign, as well as at Worcester.
// A transport is useful only if it can reach this month's threatened city from a friendly neighbor.
function chiefSupplyCandidate(m,c){return Logistics.chiefSupplyCandidate(m,c,'PATRIOT');}
function available(m,row){const a=row.action||{},ids=[...(a.ids||[]),a.army_id].filter(Boolean);if(a.type==='GARRISON'&&(m.action_log||[]).some(x=>x.type==='GARRISON_FORMED'&&x.faction==='PATRIOT'&&x.city_id===a.city&&Number(x.year)===Number(m.calendar.year)&&Number(x.month)===Number(m.calendar.month)))return false;if(a.type==='ATTACK'){
  // An army reinforcing another active battle can remain physically at its origin.
  // It cannot defend a second attack there; prepareBattle requires an unengaged defender.
  const defenders=Object.values(m.field_armies||{}).some(unit=>unit.location_city_id===a.target&&unit.faction==='BRITISH'&&unit.manpower>0&&!unit.battle_id);
  const garrison=m.garrisons?.[a.target],guard=garrison?.faction==='BRITISH'&&garrison.manpower>0;
  if(!defenders&&!guard&&P.militaryControl(m,a.target,political)!=='BRITISH')return false; // Deployment-controlled, empty British cities remain valid unopposed targets.
}
return ids.every(id=>{const army=m.field_armies?.[id],battle=army?.battle_id&&m.battles?.[army.battle_id];return !battle||!['awaiting_tactic','active','awaiting_continuation'].includes(battle.status);});}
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
function availablePlan(m,plan,c){Operations.applyRows(m,c,'PATRIOT',plan.candidates||[]);const evaluated=require('./operational_readiness_v1.js').applyRows(m,c,'PATRIOT',TrustPolicy.applyRows(m,c,'PATRIOT',plan.candidates||[]).filter(row=>row.score>0&&available(m,row)));ReserveFormation.preferEquivalentFlexibleFormation(m,c,'PATRIOT',evaluated,plan);const candidates=evaluated.filter(row=>row.score>0).sort((a,b)=>b.score-a.score);if(plan.patriot_base_campaign&&!plan.lifecycle?.breakthrough_crisis?.active)reliefReview(m,c,'PATRIOT',candidates,execute);return{...plan,readiness_rejections:evaluated.filter(r=>r.operational_readiness?.admissible===false),candidates,choice:candidates[0]||null,trust:TrustPolicy.forecast(m,c,'PATRIOT')};}
function operationalCandidates(m,c,variant='ADAPTIVE_PRESSURE'){
  const crisis=Crisis.crisisCandidates(m,c,'PATRIOT');
  const supply=chiefSupplyCandidate(m,c);
  if(crisis.assessment.active||crisis.operation_active){
    const profile=[{id:'BREAKTHROUGH_CRISIS',score:200,reason:'総司令官保存・戦線再構築を最優先。直接の危機行動が尽きたら他方面の有効な命令を使う'}];
    if(crisis.candidates.length){const candidates=[...crisis.candidates,...Logistics.transportCandidates(m,c,'PATRIOT'),...Logistics.disperseCandidates(m,c,'PATRIOT'),...Logistics.requisitionCandidates(m,c,'PATRIOT'),...(supply?[supply]:[])];Logistics.reweightRows(m,c,'PATRIOT',candidates);candidates.sort((a,b)=>b.score-a.score);return availablePlan(m,{profile,lifecycle:{breakthrough_crisis:crisis.assessment},candidates:Garrison.applyPolicy(m,c,'PATRIOT',candidates),choice:candidates[0],voteThreats:[]},c);}
    const normal=base.operationalCandidates(m,c,variant);
    const chiefId=Crisis.chiefArmy(m,'PATRIOT')?.id;
    const candidates=(normal.candidates||[]).filter(row=>row.action?.type!=='GARRISON'&&(!['ATTACK','MOVE'].includes(row.action?.type)||!(row.action?.ids||[]).includes(chiefId))).map(row=>({...row,action:{...row.action,crisis_secondary_original_reason:row.action?.strategic_reason||null,strategic_reason:'BREAKTHROUGH_CRISIS_SECONDARY'}}));
    candidates.push(...Civil.candidates(m,c,'PATRIOT'),...Logistics.transportCandidates(m,c,'PATRIOT'),...Logistics.disperseCandidates(m,c,'PATRIOT'),...Logistics.requisitionCandidates(m,c,'PATRIOT'));
    if(supply)candidates.push(supply);
    Operations.applyRows(m,c,'PATRIOT',candidates);
    Logistics.reweightRows(m,c,'PATRIOT',candidates);
    Civil.reweightPoliticalRows(m,c,'PATRIOT',candidates);
    Civil.applyStrategicBalance(m,c,'PATRIOT',candidates);
    const viable=candidates.filter(row=>row.score>0);
    viable.sort((a,b)=>b.score-a.score);
    return availablePlan(m,{profile,lifecycle:{breakthrough_crisis:crisis.assessment},candidates:Garrison.applyPolicy(m,c,'PATRIOT',viable),choice:viable[0]||null,voteThreats:normal.voteThreats||[],fallback_reason:'NO_DIRECT_CRISIS_ACTION'},c);
  }
  const normal=base.operationalCandidates(m,c,variant);
  let candidates=[...(normal.candidates||[]),...patriotNavalCandidates(m,c),...Civil.opinionCandidates(m,c,'PATRIOT'),...Civil.candidates(m,c,'PATRIOT'),...Civil.repairCandidates(m,c,'PATRIOT'),...Logistics.transportCandidates(m,c,'PATRIOT'),...Logistics.disperseCandidates(m,c,'PATRIOT'),...Logistics.requisitionCandidates(m,c,'PATRIOT'),...(supply?[supply]:[])];
  candidates.push(...ReserveFormation.candidates(m,c,'PATRIOT',candidates));
  Operations.applyRows(m,c,'PATRIOT',candidates);
  Logistics.reweightRows(m,c,'PATRIOT',candidates);
  Civil.reweightPoliticalRows(m,c,'PATRIOT',candidates);
  Civil.applyStrategicBalance(m,c,'PATRIOT',candidates);
  candidates=Garrison.applyPolicy(m,c,'PATRIOT',candidates);
  const baseCampaign=BaseCampaign.evaluate(m,c);
  BaseCampaign.apply(m,c,candidates,baseCampaign);
  const viable=applyCrossSwapGuard(m,candidates).filter(row=>row.score>0).sort((a,b)=>b.score-a.score);
  const profile=[{id:'PATRIOT_BASE_CAMPAIGN',score:baseCampaign.active?92:52,reason:baseCampaign.active?'継続中の王党派拠点攻略を前線準備と安全な攻撃に接続':'州票・兵力・補給の基盤を維持'},...(normal.profile||[])];
  return availablePlan(m,{...normal,profile,patriot_base_campaign:baseCampaign,candidates:viable,choice:viable[0]||null,lifecycle:{...(normal.lifecycle||{}),breakthrough_crisis:crisis.assessment}},c);
}
function action(m,c,variant='ADAPTIVE_PRESSURE'){
  if((m.factions?.PATRIOT?.commands_remaining||0)<1)return null;
  const continuation=require('./normal_operations_v1.js').continuation(m,'PATRIOT');
  if(continuation)return continuation;
  const p=operationalCandidates(m,c,variant),a=p.choice?.action||null;
  BaseCampaign.record(m,c,p.patriot_base_campaign,a);
  if(a&&p.choice?.operational_readiness){const v=p.choice.operational_readiness;a.readiness_decision={stage:v.stage,blockers:v.blockers||[],unknowns:v.unknowns||[],score_delta:v.score_delta||0};}
  Operations.noteMissions(m,c,'PATRIOT',[...(p.candidates||[]),...(p.readiness_rejections||[])],a);
 Operations.noteAction(m,'PATRIOT',a);
  if(a){if(a.strategic_reason==='BREAKTHROUGH_CRISIS')Crisis.noteChosenAction(m,'PATRIOT',a,c);else if(a.strategic_reason==='BREAKTHROUGH_CRISIS_SECONDARY')Crisis.noteSecondaryAction(m,'PATRIOT');else Crisis.noteNormalAction(m,'PATRIOT');}
  else if(p.lifecycle?.breakthrough_crisis?.active)Crisis.noteNoLegalCrisisAction(m,'PATRIOT');
  return a;
}
function strategicMode(m,c,variant='ADAPTIVE_PRESSURE'){const a=Crisis.assess(m,c,'PATRIOT');return a.active?'BREAKTHROUGH_CRISIS':base.strategicMode(m,c,variant);}
function defenseDecision(prepared,c){return Crisis.defenseDecision(prepared,'PATRIOT',c);}
function execute(m,c,a,engine){if(a?.type==='TRANSPORT')return Logistics.executeTransport(m,c,'PATRIOT',a);if(a?.type==='MOVE')return Logistics.executeMoveWithSupply(m,c,'PATRIOT',a,engine,(military,cities,action,eng)=>base.execute(military,cities,action,eng));if(['SECURITY','STOCKPILE_AID'].includes(a?.type)){const r=Civil.execute(m,c,'PATRIOT',a);return{military:r.m,cities:r.c};}if(a?.type==='DAMAGE_REPAIR'){const r=Civil.executeRepair(m,c,'PATRIOT',a);return{military:r.m,cities:r.c};}if(a?.type==='FORCED_REQUISITION_AI'){const r=Logistics.executeRequisition(m,c,'PATRIOT',a);return{military:r.military,cities:r.cities};}return base.execute(m,c,a,engine);}
function explainPlan(m,c,variant='ADAPTIVE_PRESSURE'){const p=operationalCandidates(m,c,variant);return{patriot_base_campaign:p.patriot_base_campaign||null,readiness_rejections:(p.readiness_rejections||[]).map(x=>({action:x.action,readiness:x.operational_readiness})),lifecycle:p.lifecycle,strategy:p.profile?.slice?.(0,10)||[],operations:(p.candidates||[]).slice(0,14).map(x=>({operation:x.operation,score:Math.round(x.score*10)/10,readiness:x.operational_readiness,commander_survival:x.commander_survival?.score_delta??null,action:x.action})),choice:p.choice?{operation:p.choice.operation,score:Math.round(p.choice.score*10)/10,commander_survival:p.choice.commander_survival||null,action:p.choice.action}:null};}
module.exports={...base,action,operationalCandidates,strategicMode,defenseDecision,execute,explainPlan,crossSwapPenalty,Crisis,TrustPolicy,patriotEquipmentCandidates,patriotNavalCandidates,OFFICIAL_AI_REVISION:'2026-10-23-PATRIOT-BASE-CAMPAIGN',OFFICIAL_AI_BASELINE:'2026-09-30-V10-LOGISTICS-CIVIL-NAVAL-EQUIPMENT-OFFICIAL'};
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
 let state=m;const results=[],steps=plan(state,c,faction);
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
  }catch(error){if(!['POLITICAL_PROPOSAL_LIMIT_REACHED','POLITICAL_PROPOSAL_ALREADY_USED','STATE_VOTES_INSUFFICIENT','NATIONAL_BUDGET_INSUFFICIENT','DISPATCH_CANDIDATE_EMPTY','PROPOSAL_TARGET_REQUIRED','THEATER_COMMANDER_LIMIT','COMMANDER_NOT_ELIGIBLE'].includes(error.message))throw error;}
  finally{globalThis.__pendingPoliticalProposalTarget=null;}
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

const api=load("AI_OFFICIAL_CURRENT/patriot_strategic_ai_v10_official.js");const politics=load('AI_OFFICIAL_CURRENT/political_strategy_official_v1.js');
// The staged assault planner must price both the attackers and their reserve.
api.frontDeparture=load('AI_OFFICIAL_CURRENT/normal_operations_v1.js').departure;
api.available=(state)=>state?.player_faction==='BRITISH'&&state?.current_faction==='BRITISH'&&Number(state?.factions?.PATRIOT?.commands_remaining)>0;
api.chooseAction=(m,c)=>api.action(m,c);
api.prepareAttack=function(m,c,a,eng){let next=window.ArmyPhase2Engine.spendCommand(m,'PATRIOT','AI_ATTACK',1);for(const id of a.ids||[])if(next.field_armies?.[id])next.field_armies[id].acted_this_month=true;if(a.route==='LANDING_ATTACK'&&window.NavalControlEngine){const from=c.cities?.[a.origin],to=c.cities?.[a.target],p=window.NavalControlEngine.seaRouteProfile(c,from.geography.sea_zone_id,to.geography.sea_zone_id,'PATRIOT','LANDING',`${next.calendar.year}-${String(next.calendar.month).padStart(2,'0')}`);for(const id of a.ids||[])if(next.field_armies?.[id]){const before=Number(next.field_armies[id].manpower||0);next.field_armies[id].manpower=before>0&&p.arrival_rate>0?Math.max(1,Math.floor(before*p.arrival_rate)):0;}}const battle=window.BattleEngine.prepareBattle(next,{origin_city_id:a.origin,city_id:a.target,attacker_army_ids:a.ids,leader_army_id:a.leader||a.ids?.[0],route_type:a.route==='LANDING_ATTACK'?'LANDING_ATTACK':'LAND_ATTACK'},c,window.PHASE2_CONFIG);return battle;};
api.executeNonBattle=function(m,c,a,eng){if(a.type==='TRANSPORT')return api.execute(m,c,a,eng);if(a.type==='OPINION'){const input=JSON.parse(JSON.stringify(m));input.current_faction='PATRIOT';const applied=window.ArmyPhase2Engine.executeOpinionCampaign(input,c,a.city,a.tier,window.PHASE2_CONFIG,null);applied.state.current_faction=m.current_faction;return{military:applied.state,cities:applied.city_state};}return api.execute(m,c,a,eng);};
api.politicalDecisions=function(m,c){return politics.execute(m,c,'PATRIOT');};
window.PatriotAiTurn=api;window.__PatriotAiTurnRuntimeInfo={default_latest:true,baseline:api.OFFICIAL_AI_BASELINE||'2026-09-24'};
})();
