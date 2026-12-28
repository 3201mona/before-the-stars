const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const {ctx}=require('./stage3-battle-scenario.cjs');
const key='AI_OFFICIAL_CURRENT/trust_strategy_v1.js';
for(const target of ['royalist','patriot','none']){
 const results={};
 for(const side of ['royalist','patriot']){
 const file=side==='royalist'?'royalist_ai_official_browser_v3.js':'patriot_ai_official_browser_v2.js';
 const src=fs.readFileSync(__dirname+'/../runtime/'+file,'utf8');
 const override=side===target?'const original=modules[probeKey];modules[probeKey]=function(r,m,e){original(r,m,e);m.exports.splitProbe=true;};':'';
 ctx.probeKey=key;
 vm.runInContext(src.replace('const api=load(',override+'window.testSplit={modules,cache,trust:load(probeKey)};const api=load('),ctx);
 results[side]=ctx.testSplit;
 assert.equal(!!ctx.testSplit.trust.splitProbe,side===target);
 }
 for(const k of ['modules','cache','trust'])assert.notEqual(results.royalist[k],results.patriot[k]);
 console.log('PASS',target);
}
