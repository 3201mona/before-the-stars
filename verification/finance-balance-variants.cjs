'use strict';
// Development-only experiments. The production runtime is never modified.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const profiles={current:{scale:1,delay:0,warShift:0},reduced:{scale:.75,delay:0,warShift:0},increased:{scale:1.25,delay:0,warShift:0},early:{scale:1,delay:0,warShift:-12},delayed:{scale:1,delay:3,warShift:0}};
function load(name){
 const p=profiles[name];assert(p,'unknown finance profile: '+name);
 const filename=path.resolve(__dirname,'../runtime/staged_war_finance_v1.js');
 if(name==='current')return require(filename);
 let source=fs.readFileSync(filename,'utf8');
 const replace=(from,to)=>{assert.equal(source.split(from).length,2,'expected unique transformation '+from);source=source.replace(from,to)};
 // Reduce/increase direct cash (not parliamentary budget boosts or other game costs).
 replace('rec.paid[f][key]=true;\n    m.factions[f].treasury=', 'rec.paid[f][key]=true;\n    amount=Math.round(amount*'+p.scale+'/25)*25;\n    m.factions[f].treasury=');
 // Advance long-war dates only; the original eligibility condition and key stay unchanged.
 if(p.warShift)replace('if(months>=n&&allows[n])','if(months>=n'+p.warShift+'&&allows[n])');
 if(p.delay){
  // One quarter deferment once entitlement is earned. It remains vested.
  replace('if(rec.paid[f][key])return;','if(rec.paid[f][key])return;\n    rec.pending=rec.pending||[];\n    if(rec.pending.some(x=>x.f===f&&x.key===key))return;\n    rec.pending.push({f,key,amount,reason,due:elapsed(m)+'+p.delay+'});\n    return;');
  replace('const ev=[];\n    const stars=', 'const ev=[];\n    const pending=rec.pending||[];rec.pending=pending.filter(x=>x.due>elapsed(m));\n    for(const x of pending.filter(x=>x.due<=elapsed(m))){\n      if(rec.paid[x.f][x.key])continue;rec.paid[x.f][x.key]=true; m.factions[x.f].treasury+=x.amount;\n      const e={type:"STAGED_WAR_FINANCE_GRANT",faction:x.f,key:x.key,amount:x.amount,reason:x.reason,period:period(m)};rec.history.push(e);ev.push(e);\n    }\n    const stars=');
 }
 const module={exports:{}};vm.runInNewContext(source,{module,process,console},{filename});return module.exports;
}
module.exports={profiles,load};
