// Real battle engine + simulated battle UI DOM/timers. Verifies the native
// hook sequence and exact gameplay-state equivalence with/without the tutorial.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {mk,prepare,tune,plans,ctx:engine}=require('./stage3-battle-scenario.cjs');
const script=fs.readFileSync(path.join(__dirname,'../runtime/battle_ui_v0_1.js'),'utf8');
const clone=x=>JSON.parse(JSON.stringify(x));
function play(sc,mode,withGuide){
 const {m,c}=mk(sc,454);
 const enemy=sc.faction==='PATRIOT'?'BRITISH':'PATRIOT';
 const defending=mode!=='attack'&&mode!=='reinforced';
 m.player_faction=defending?enemy:sc.faction;
 m.field_armies[sc.attacker].manpower=tune(sc,1.02).manpower;
 if(mode==='garrison')delete m.field_armies[sc.defender];
 if(mode==='no-route'){
  c.topology.edges=c.topology.edges.filter(e=>(e.a===sc.origin&&e.b===sc.target)||(e.b===sc.origin&&e.a===sc.target));
  c.cities[sc.target].geography.is_port=false;
 }
 let state=m, timers=new Map(), id=0, offers=[], logs=[];
 const fields={};
 function el(name=''){
  const result={id:name,hidden:false,disabled:false,textContent:'',dataset:{},style:{},appendChild(){},classList:{toggle(){}},querySelectorAll(){return[];},addEventListener(){}};
  function html(s){result._html=s;if(name==='battle-stage'){if(s.includes('id="battle-typewriter"')) fields['battle-typewriter']=el('battle-typewriter');else delete fields['battle-typewriter'];}}
  Object.defineProperty(result,'innerHTML',{get:()=>result._html||'',set:html});
  result.insertAdjacentHTML=(where,s)=>html(result.innerHTML+s);
  return result;
 }
 for(const name of ['battle-forces','battle-title','battle-month','battle-stage','battle-primary','battle-secondary'])fields[name]=el(name);
 const document={createElement:()=>el(),head:el(),body:{appendChild(e){fields[e.id]=e;}},getElementById:k=>fields[k]||null};
 function timer(fn,interval){timers.set(++id,{fn,interval});return id;}
 const ctx={console,document,window:null, BattleEngine:engine.BattleEngine,ArmyPhase2Engine:engine.ArmyPhase2Engine,
  PHASE2_CONFIG:engine.PHASE2_CONFIG,CITY_COMMAND_DATA:c,
  __phase2UI:{getState:()=>clone(state),setState:s=>{state=clone(s);}},
  __cityCommandUI:{getState:()=>c,addLog:(...a)=>logs.push(a)},
  setTimeout:fn=>timer(fn,false),setInterval:fn=>timer(fn,true),clearTimeout:n=>timers.delete(n),clearInterval:n=>timers.delete(n)};
 if(withGuide)ctx.BTSBattleLesson={offer(kind,details){offers.push({kind,...details,speech:fields['battle-typewriter']?.textContent});}};
 ctx.window=ctx;vm.createContext(ctx);vm.runInContext(script,ctx);
 const primary=fields['battle-primary'],secondary=fields['battle-secondary'];
 function flush(){for(let i=0;timers.size&&i<2000;i++){let [key,t]=timers.entries().next().value;if(!t.interval)timers.delete(key);t.fn();}assert.equal(timers.size,0,'bounded typing');}
 if(mode==='reinforced'){
  const B=engine.BattleEngine,E=engine.ArmyPhase2Engine,G=engine.PHASE2_CONFIG,p=prepare(state,c,sc);
  const send=s=>B.reinforceBattle(s,p.battle.id,[sc.reinforcement],c,E);
  assert.throws(()=>send(p.state),/BATTLE_NOT_REINFORCEABLE/);
  const out=B.resolveBattle(p.state,p.battle.id,'normal_attack',c,G,E,'hold_line');
  assert(!out.resolution.decisive);
  const continued=B.continueBattle(out.state,p.battle.id,E).state;
  continued.calendar.month=7;state=send(continued).state;
  assert(state.battles[p.battle.id].attacker_army_ids.includes(sc.reinforcement));
  assert(ctx.__battleUI.resumePendingBattle());
  assert.equal(offers.filter(o=>o.kind==='defense').length,0);
 }else if(defending){
  const p=prepare(state,c,sc);state=p.state;
  ctx.__battleUI.beginDefense(p,null,{alertPlayed:true});
  assert.equal(offers.length,0,'no guide on top of unfinished native report');
  if(mode==='defense')primary.onclick();else flush(); // click-skip AND natural typing
  if(withGuide){assert.equal(offers[0].kind,mode==='garrison'?'garrison':'defense');assert(offers[0].speech.length>10);}
  if(mode==='no-route'){
   assert(secondary.hidden);assert.match(fields['battle-typewriter'].textContent,/退路がありません/);
   if(withGuide)assert.equal(offers[0].canWithdraw,false);
  }
  if(mode==='defense'&&!secondary.hidden)assert.match(fields['battle-typewriter'].textContent,/戦闘前に退きますか/);
  if(mode!=='garrison')primary.onclick();
 }else{
  ctx.__battleUI.beginAttack({origin_city_id:sc.origin,city_id:sc.target,attacker_army_ids:[sc.attacker],leader_army_id:sc.attacker,route_type:'LAND_ATTACK'});
 }
 if(mode!=='garrison'){
  if(withGuide)assert.equal(offers.at(-1).kind,'tactics');
  const old=offers.length;primary.onclick();flush();assert.equal(offers.length,old,'no extra guide in formation');
 }
 primary.onclick();flush();
 let steps=0;
 while(!fields['battle-stage'].innerHTML.includes('battle-result-grid')&&steps++<8){primary.onclick();flush();}
 assert(steps<8,'native battle reached result');
 if(withGuide){assert.equal(offers.at(-1).kind,'result');assert.equal(offers.at(-1).faction,m.player_faction);assert(!offers.at(-1).skipped);}
 const pending=state.pending_battle_result;assert(pending?.out?.resolution);
 return {state,logs,offers,band:pending.out.resolution.band,continuing:!pending.out.resolution.decisive};
}
for(const scenario of plans)for(const mode of ['attack','defense','no-route','garrison','reinforced']){
 const a=play(scenario,mode,true),b=play(scenario,mode,false);
 assert.deepEqual(a.state,b.state,'guide changed game state');assert.deepEqual(a.logs,b.logs);
 console.log('PASS',scenario.label,mode,a.band,'continuing='+a.continuing,a.offers.map(x=>x.kind).join('→'));
}
