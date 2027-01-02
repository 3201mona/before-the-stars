'use strict';
// Optional opening drill in the bounded campaign harness. Keep the official
// Patriots, battle decisions, costs, politics and month resolution intact.
const fs=require('node:fs');
const assert=require('node:assert/strict');

function create(scenario,file,engine){
 const {political:P,politicalConfig:PC}=engine;
 assert(['ai','rush','hold','follow','pass','evac','split','howe','clinton','burgoyne','clinton_auto','burgoyne_auto'].includes(scenario),'unknown drill');
 const choose=scenario==='ai'?null:strategy(scenario);
 fs.writeFileSync(file,'',{flag:'wx'});
 function record(m,c,stage,action,result){
  const forces=Object.values(m.field_armies).filter(a=>a.manpower>0).map(a=>[a.id,a.location_city_id,a.manpower,a.battle_id,a.morale]);
  const row={stage,mo:m.calendar.month,forces,action:action&&{type:action.type,city:action.city,origin:action.origin,target:action.target,ids:action.ids,
   army:action.army_id,why:action.strategic_reason||action.operational_reason,operation:action.operational_reason},result,garrison:m.garrisons.MA_02,stock:c.cities.MA_02.stockpile};
  if(stage==='end'){
   row.control=P.militaryControl(m,'MA_02',PC);
   row.boston=P.militaryControl(m,'MA_03',PC);
  }
  fs.appendFileSync(file,JSON.stringify(row)+'\n');
 }
 return {record,choose:choose&&((m,c,ai,log)=>choose(m,c,ai,engine,log))};
}
module.exports={create};


const strategy=sc=>(m,c,ai,engines,log)=>{
 if(!m.factions.BRITISH.commands_remaining)return null;
 const open=m.calendar.year===1775&&m.calendar.month===6;
 const armies=Object.values(m.field_armies).filter(a=>a.faction==='BRITISH'&&a.manpower>0&&!a.battle_id&&!a.acted_this_month);
 const at=id=>armies.filter(a=>a.location_city_id===id);
 const b=at('MA_03').map(a=>a.id),south=at('VA_04');
 if(open&&!log.length&&sc==='rush')return {type:'ATTACK',origin:'MA_03',target:'MA_02',ids:b,leader:'ARM_BRI_GAGE',route:'ATTACK',tactic:'normal_attack'};
 if(open&&!log.length&&['split','evac'].includes(sc))return {type:'MOVE',route:'SEA_MOVE',origin:'MA_03',target:'VA_04',ids:sc==='evac'?b:['ARM_BRI_CLINTON','ARM_BRI_BURGOYNE']};
 // Optional sensitivity runs fix just the June detachment, then both AIs resume.
 if(['clinton_auto','burgoyne_auto'].includes(sc)){
  if(!open)return ai.chooseAction(m,c);
  if(log.length||!b.length)return null;
  return {type:'MOVE',route:'SEA_MOVE',origin:'MA_03',target:'VA_04',ids:['ARM_BRI_'+sc.split('_')[0].toUpperCase()]};
 }
 if(['howe','clinton','burgoyne'].includes(sc)){
  if(open&&!log.length)return {type:'MOVE',route:'SEA_MOVE',origin:'MA_03',target:'VA_04',ids:['ARM_BRI_'+sc.toUpperCase()]};
  return null;
 }
 if(sc==='follow'){
  // Deliberate June pause. In July walk into the gap only if no defenders remain.
  if(m.calendar.year===1775&&m.calendar.month===7&&!log.length&&b.length&&
     !m.garrisons.MA_02.manpower&&!Object.values(m.field_armies).some(x=>x.location_city_id==='MA_02'&&x.manpower>0)){
   return {type:'MOVE',route:'MOVE',origin:'MA_03',target:'MA_02',ids:b};
  }
  return null;
 }
 if(sc==='pass')return null;
 const choices=[];
 if(sc==='hold'&&b.length&&m.garrisons.MA_03.manpower<600&&!log.some(x=>x.type==='GARRISON'))choices.push({type:'GARRISON',city:'MA_03',troops:200});
 const ordered=sc==='evac'||sc==='split'?[...south,...at('MA_03')]:[...at('MA_03'),...at('MA_02'),...south];
 for(let a of ordered)for(let kind of ['REGULAR_RECRUITMENT','TRAINING']){
  choices.push({type:kind==='TRAINING'?'TRAINING':'RECRUIT',army_id:a.id,city:a.location_city_id,kind});
 }
 for(const a of choices){
  try{const out=ai.executeNonBattle(structuredClone(m),structuredClone(c),a,engines);
   if(out.military.factions.BRITISH.commands_remaining<m.factions.BRITISH.commands_remaining)return a;
  }catch{/* A blocked recruitment or training action is skipped in the scripted plan. */}
 }
 return null
};
