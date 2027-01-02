'use strict';
// Test only. No changes to the browser, saved state or the order of future commands.
const copy=structuredClone;
function project(m,c,row,f,ai,engine){
 const out=ai.executeNonBattle(copy(m),copy(c),copy(row.action),engine);
 const next=out.state||out.military, board=out.cities||out.city_state||copy(c);
 if(next?.factions[f].commands_remaining!==m.factions[f].commands_remaining-1)
  throw Error('Expected one crisis command: '+row.operation);
 const troops=engine.army.logisticsTroopsByCity(next);
 const consumption=engine.army.logisticsConsumptionTroopsByCity(next,engine.phaseConfig).totals;
 for(const [k,city] of Object.entries(board.cities)){
  city.politics.military_control=engine.political.militaryControl(next,k,engine.politicalConfig);
  city.garrison={...city.garrison,troops:Number(next.garrisons?.[k]?.manpower)||0};
  city.stationed_field_army_troops=troops[k]||0;
  city.stationed_field_army_consumption_troops=consumption[k]||0;
 }
 return {next,board};
}
function install(ctx,Ai,engine,onBonus){
 const policy=ctx.CommanderSurvivalPolicy,base=policy.applyRows;
 const checked=new WeakSet();
 policy.applyRows=(m,c,f,rows,deps)=>{
  const out=base(m,c,f,rows,deps),chief=policy.chiefArmy(m,f);
  if(!chief)return out;
  let before;
  for(const row of out){
   if(checked.has(row)||row.commander_survival||!row.rescue_value?.safe||
      row.action?.strategic_reason!=='BREAKTHROUGH_CRISIS')continue;
   checked.add(row);
   const {next,board}=project(m,c,row,f,Ai[f],engine);
   const hq=policy.chiefArmy(next,f);
   if(!hq||deps.Crisis.buildSnapshot(next,board,f).crisisTriggered)continue;
   before??=policy.riskAt(m,c,f,chief,deps).score;
   const diff=before-policy.riskAt(next,board,f,hq,deps).score;
   const delta=Math.round(Math.min(34,Math.max(0,diff)*.55)*10)/10;
   if(delta){
    onBonus?.({year:m.calendar.year,mo:m.calendar.month,f,left:m.factions[f].commands_remaining,
     name:row.operation,city:row.action.city||row.action.target,score:row.score,delta});
    row.score+=delta;
   }
  }
  return out;
 };
}
module.exports={install};
