'use strict';
const {ctx}=require('./stage3-battle-scenario.cjs'),assert=require('node:assert/strict');
const ai=ctx.RoyalistAiTurn,c=ctx.CITY_COMMAND_DATA,m=structuredClone(ctx.PHASE2_STATE_SEED);
function check(){
 const a=ai.regionalFronts(m,c);
 assert(a.length<=3);
 for(const k of ['zone','units','ring']){
  const all=a.flatMap(x=>x[k]);assert.equal(all.length,new Set(all).size);
 }
 assert.equal(a[0].id,m.field_armies.ARM_BRI_GAGE.location_city_id);
 return a;
}
let counter=0;
function add(id,n=1200){
 const name='fixture'+(++counter);
 m.field_armies[name]={...m.field_armies.ARM_BRI_DUNMORE,id:name,location_city_id:id,manpower:n};
 return name;
}
assert.equal(check().length,1);
const other=add('VA_04',100);
assert.equal(check().length,1);
m.field_armies[other].manpower=1000;
assert.equal(check().length,2);
add('ME_02');add('ME_02');assert.equal(check().length,2);
add('NY_04');add('CT_01');
for(const [key,u] of Object.entries(m.field_armies))if(u.faction==='PATRIOT')delete m.field_armies[key];
assert.equal(check().length,3);
assert(check().find(x=>x.id==='NY_04').ring.includes('CT_01'));
const move=(ids,score,pivot)=>({score,action:{type:'MOVE',origin:'VA_04',target:'VA_03',ids,route:'MOVE'},departure:{origin_ratio:.6,target_ratio:.3,exchange:{months:5,canHold:1,pivot,forceShare:pivot?1:.36}},operational_readiness:{stage:'SUSTAINABLE'}});
const both=['ARM_BRI_DUNMORE',other];
let rows=[move(both,92,true),move([other],84,false)];
ai.regionalReview(m,c,rows);assert.equal(rows[0].regional_review.mode,'KEEP_SCREEN');
rows=[move(both,104,true),move([other],84,false)];
ai.regionalReview(m,c,rows);assert.equal(rows[0].score,104);
rows=[{score:130,action:{type:'MOVE',origin:'MA_03',ids:['ARM_BRI_GAGE']},departure:{exchange:{}}},...rows];
ai.regionalReview(m,c,rows);assert.equal(rows[0].score,130);
const ids=Object.keys(c.cities);
for(let i=0;i<125;i++){
 let j=0;
 for(const a of Object.values(m.field_armies))a.location_city_id=ids[(i*13+j++*17)%ids.length];
 check();
}
console.log('PASS: singletons, shared land edge, unique attribution, HQ priority, screen threshold, 125 layouts');
