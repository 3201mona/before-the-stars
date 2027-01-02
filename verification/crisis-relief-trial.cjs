'use strict';
// Experimental comparison only. The browser does not load this module.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const copy=x=>JSON.parse(JSON.stringify(x));
// Reconsider voluntary HQ evacuation only. Choose one executable order, never queue a turn.
function review({m,c,p,f,Crisis,Ai,engine,mode,log}){
 const a=p.lifecycle?.breakthrough_crisis,s=a?.snapshot,top=p.choice?.action;
 const ai=Ai[f],P=engine.political,PC=engine.politicalConfig,E=engine.army,FC=engine.phaseConfig;
 const ready=r=>r?.score>0&&r.operational_readiness?.admissible!==false;
 const brief=r=>[r.action.type,r.action.origin||r.action.city,r.action.target,r.action.troops,r.action.kind,r.score,r.rescue_value?.safe,r.operational_readiness?.stage,r.action.ids];
 const left=m.factions[f].commands_remaining;
 if(!top)return;
 if(top.strategic_reason==='PRESERVE_THREATENED_FIELD_FORCE'){
  const id=top.origin;
  log({event:'ordinary',id,now:Crisis.directThreat(m,c,f,id),later:Crisis.nextTurnThreat(m,c,f,id),options:p.candidates.filter(r=>[r.action.city,r.action.target,r.action.origin].includes(id)).slice(0,10).map(brief)});
 }
 if(!a?.active)return;
 const id=a.city,report={event:'crisis',id,now:a.ratio,options:p.candidates.slice(0,10).map(brief),tested:[]};
 const done=(reason,row)=>{log({...report,reason,pick:row?brief(row):null});return row};
 if(mode==='base'||top.type!=='MOVE'||!top.ids?.includes(a.chief?.id)||s.ongoingBattle||s.supplyMonths<3||s.safeRetreatRoutes<2||s.chiefMorale<50)return done('unchanged');
 function play(v,b,row){
  const x=copy(row.action),res=ai.executeNonBattle(copy(v),copy(b),x,engine);
  const t=res.military||res.state,u=res.cities||res.city_state||copy(b);
  if(!t||t.factions[f].commands_remaining!==v.factions[f].commands_remaining-1)throw Error('simulation failed '+x.type);
  if(x.strategic_reason==='BREAKTHROUGH_CRISIS')Crisis.noteChosenAction(t,f,x,u);
  else Crisis.noteNormalAction(t,f);
  const troops=E.logisticsTroopsByCity(t),cons=E.logisticsConsumptionTroopsByCity(t,FC).totals||{};
  for(const [k,city] of Object.entries(u.cities)){
   city.politics.military_control=P.militaryControl(t,k,PC);
   city.garrison={...city.garrison,troops:Number(t.garrisons?.[k]?.manpower)||0};
   city.stationed_field_army_troops=troops[k]||0;city.stationed_field_army_consumption_troops=cons[k]||0;
  }
  return [t,u];
 }
 const legal=r=>ready(r)&&r.rescue_value?.safe;
 const inbound=r=>legal(r)&&r.action.type==='MOVE'&&r.action.target===id&&r.action.route==='MOVE'&&r.rescue_value.departure?.safe&&r.rescue_value.departure.origin_ratio<1;
 const formation=r=>legal(r)&&r.action.type==='FORM'&&r.action.city===id;
 const canHold=(v,b,path)=>{
  const x=Crisis.buildSnapshot(v,b,f);
  const ok=!x.crisisTriggered&&x.hqCityId===id&&x.enemyToFriendlyPowerRatio<1.20&&x.nextTurnEnemyToFriendlyPowerRatio<1.30&&x.supplyMonths>=3&&x.safeRetreatRoutes>=2&&x.chiefMorale>=50&&!x.ongoingBattle;
  report.tested.push([path,x.enemyToFriendlyPowerRatio,x.nextTurnEnemyToFriendlyPowerRatio,x.currentThreat?.assaultRatio,ok]);return ok;
 };
 function sequence(v,b,row,prefix){
  const [t,u]=play(v,b,row),name=prefix+row.action.type;
  if(canHold(t,u,name))return {name,t,u};
  if(!inbound(row)||t.factions[f].commands_remaining<1)return;
  const form=ai.operationalCandidates(t,u).candidates.find(formation);
  if(!form)return;
  const [last,board]=play(t,u,form);
  if(canHold(last,board,name+'+FORM'))return {name:name+'+FORM',t:last,u:board};
 }
 for(const row of p.candidates){
  if(!inbound(row)&&!formation(row))continue;
  const move=inbound(row),origin=row.action.origin;
  const trial=sequence(m,c,row,'');
  if(!trial)continue;
  if(move&&P.militaryControl(trial.t,origin,PC)!==f){
   report.vacated=origin;
   const guard=p.candidates.find(r=>ready(r)&&r.action.type==='GARRISON'&&r.action.city===origin);
   if(guard)report.guard=brief(guard);
   if(mode==='screen'&&guard&&left>=2){
    const [v,b]=play(m,c,guard);
    const next=ai.operationalCandidates(v,b).candidates.find(r=>inbound(r)&&r.action.origin===origin&&r.action.ids.join()===row.action.ids.join());
    if(next){
     const safe=sequence(v,b,next,'GARRISON+');
     if(safe&&P.militaryControl(safe.t,origin,PC)===f)return done(safe.name,guard);
    }
   }
  }
  return done(trial.name,row);
 }
 return done('no-plan');
}

// Only the local test VM receives the hook. No script loaded by game.html is modified.
function install(ctx,dependencies){
 ctx.compareRelief=(m,c,p,f,Crisis)=>{
  const {Ai,engine,mode,record}=dependencies();
  const log=x=>record({f,year:m.calendar.year,month:m.calendar.month,left:m.factions[f].commands_remaining,...x});
  return review({m,c,p,f,Crisis,Ai,engine,mode,log});
 };
 for(const [name,side,args] of [['patriot_ai_official_browser_v2.js','PATRIOT','m,c,variant'],['royalist_ai_official_browser_v3.js','BRITISH','m,c']]){
  const code=fs.readFileSync(path.join(__dirname,'../runtime',name),'utf8');
  const call='const p=operationalCandidates('+args+')',source=call+',a=p.choice?.action||null;';
  assert.equal(code.split(source).length,2,'AI choice hook changed: '+name);
  const updated=call+';p.choice=window.compareRelief(m,c,p,"'+side+'",Crisis)||p.choice;const a=p.choice?.action||null;';
  vm.runInContext(code.replace(source,updated),ctx,{filename:name});
 }
}
function create(ctx,engine,opts,stem){
 const {army:E,political:P,phaseConfig:FC,politicalConfig:PC}=engine;
 const lesson=opts.lesson==='1',player='BRITISH';
 assert(['base','two','screen'].includes(opts.relief),'invalid --relief');
 assert(!lesson||(opts.player===player&&Number(opts.months)<=3&&!opts.drill&&!opts.resume),'lesson requires British opening, 1-3 months');
 if(opts.july)assert(Number(opts.months)===2&&['GAGE','HOWE','FLEET','DUNMORE'].includes(opts.july),'july requires two months and a known attacking group');
 const dest=stem+'_relief.jsonl';
 fs.writeFileSync(dest,'',{flag:'wx'});
 const record=x=>fs.appendFileSync(dest,JSON.stringify(x)+'\n');
 if(lesson){
  ctx.setInterval=()=>0;ctx.localStorage={getItem:()=>null};ctx.document={getElementById:()=>null};
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../runtime/tutorial_strategy_v1.js'),'utf8'),ctx);
 }
 function track(m,c,stage,a={}){
  const units=Object.fromEntries(Object.values(m.field_armies).filter(x=>x.manpower>0).map(x=>[x.id,[x.location_city_id,x.manpower,x.morale]]));
  const guards=Object.fromEntries(Object.entries(m.garrisons).filter(([,g])=>g.manpower>0).map(([k,g])=>[k,g.manpower]));
  const stars=P.strategicStars(c,m,PC);
  record({stage,year:m.calendar.year,month:m.calendar.month,type:a.type,origin:a.origin,target:a.target||a.city,ids:a.ids,troops:a.troops,reason:a.strategic_reason,units,guards,stars:[stars.PATRIOT,stars.BRITISH],trust:m.political_phase.trust_value,georgia:P.stateSummaries(c,PC).find(x=>x.colony_id==='GA').vote});
 }
 function step(m,c){
  const L=ctx.BTSStrategyLesson;
  m.current_faction=player;
  if(m.calendar.month===6){
   for(const [id,kind] of [['ARM_BRI_GAGE','TRAINING'],['ARM_BRI_DUNMORE','REGULAR_RECRUITMENT']]){
    const k=m.field_armies[id].location_city_id,city=c.cities[k];m.city_logistics[k].material_stock=city.stockpile.MATERIALS;
    m=E.improveFieldArmy(m,id,kind,FC,city).state;city.stockpile.MATERIALS=m.city_logistics[k].material_stock;
   }
   const cmd=m.political_phase.commander_reserves.BRITISH[Number(opts.reserve||0)];
   m=E.formFieldArmyFromReserve(m,'VA_04',cmd.id,FC).state;
  }else if(m.calendar.month===7){
   const id='VA_04',n=L.garrisonPlan(m,c,id);assert(n>0);
   m.city_logistics[id].material_stock=c.cities[id].stockpile.MATERIALS;
   m=E.formGarrison(m,id,player,n,FC).state;c.cities[id].stockpile.MATERIALS=m.city_logistics[id].material_stock;
  }else if(m.calendar.month===8){
   const n=L.opinionPlan(m,c,'GA_04');assert(n>=0);
   for(let i=0;i<n;i++){const o=E.executeOpinionCampaign(m,c,'GA_04','LARGE',FC,null);m=o.state;c=o.city_state;}
  }
  return {m,c};
 }
 // Deliberately leave the guided path in July to measure the cost of delaying Lee.
 function julyAttack(m,c){
  const target='VA_05',land=opts.july==='DUNMORE',origin=land?'VA_04':'MA_03';
  const ids=(opts.july==='FLEET'?['GAGE','HOWE','CLINTON','BURGOYNE']:[opts.july]).map(x=>'ARM_BRI_'+x);
  assert(P.militaryControl(m,target,PC)==='PATRIOT'&&m.field_armies.ARM_PAT_LEE?.location_city_id===target,'this probe requires Lee still in Alexandria');
  assert(ids.every(k=>m.field_armies[k]?.location_city_id===origin&&!m.field_armies[k].acted_this_month),'attacking troops unavailable');
  return {type:'ATTACK',ids,leader:ids[0],origin,target,route:land?'LAND_ATTACK':'LANDING_ATTACK',tactic:'normal_attack'};
 }
 return {lesson,step,track,record,julyAttack};
}
module.exports={install,create};
