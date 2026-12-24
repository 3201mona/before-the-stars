'use strict';
const assert=require('node:assert/strict'),{ctx}=require('./stage3-battle-scenario.cjs');
const P=ctx.PoliticalPhaseEngine,N=ctx.NavalControlEngine,pc=ctx.POLITICAL_PHASE_CONFIG;
for(const side of ['BRITISH','PATRIOT']){
 const ai=side==='BRITISH'?ctx.RoyalistAiTurn:ctx.PatriotAiTurn,enemy=side==='BRITISH'?'PATRIOT':'BRITISH';
 const m=P.ensureState(structuredClone(ctx.PHASE2_STATE_SEED),pc),c=structuredClone(ctx.CITY_COMMAND_DATA);
 const target=side==='BRITISH'?'VA_04':'VA_05',origin='NY_04';
 for(const [id,u] of Object.entries(m.field_armies)){
  if(u.faction!==enemy)continue;
  if(!['ARM_PAT_WASHINGTON','ARM_PAT_GREENE','ARM_BRI_GAGE','ARM_BRI_HOWE'].includes(id)){delete m.field_armies[id];continue;}
  u.location_city_id=origin;
 }
 if(side==='BRITISH')m.field_armies.extra={...m.field_armies.ARM_BRI_DUNMORE,id:'extra',manpower:1000};
 const sync=()=>{for(const x of Object.values(c.cities))x.politics.military_control=P.militaryControl(m,x.city_id,pc);};
 sync();
 const troops=Object.values(m.field_armies).filter(x=>x.faction===enemy);
 const stages=new Set();
 for(let n=-28;n<=28;n++){
  let b=N.recalculateAll(structuredClone(c),'1775-06','fixture').state;
  for(const z of Object.values(b.naval_control.zones))z.factors[enemy].fleet+=n;
  b=N.recalculateAll(b,'1775-06','fixture').state;
  const rate=N.seaRouteProfile(b,'CENTRAL','CENTRAL',enemy,'LANDING','1775-06').arrival_rate;
  if(stages.has(rate))continue;
  stages.add(rate);
  const before=JSON.stringify(m),t=ai.Crisis.directThreat(m,b,side,target);
  assert.equal(t.route,'LANDING_ATTACK');assert.equal(t.manpower,troops.reduce((s,u)=>s+Math.floor(u.manpower*rate),0));
  const next=ai.Crisis.nextTurnThreat(m,b,side,target);
  assert(next.ratio>=t.ratio);assert.equal(JSON.stringify(m),before);
  console.log(side,rate,t.manpower,t.ratio,next.ratio);
 }
 assert.equal(stages.size,5);
 for(const u of troops)u.location_city_id='VA_03';
 sync();
 const land=ai.Crisis.directThreat(m,c,side,target);
 assert.equal(land.route,'LAND_ATTACK');assert.equal(land.manpower,troops.reduce((s,u)=>s+u.manpower,0));
}
