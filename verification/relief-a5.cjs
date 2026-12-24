'use strict';
const fs=require('node:fs'),path=require('node:path');
const setup=fs.readFileSync(path.join(__dirname,'front-plan-a2.cjs'),'utf8').split('const opts0=')[0];
const probe=`
const target='VA_04';
if(opts.case==='strong')m.field_armies.ARM_PAT_LEE.manpower=6200;
if(opts.case==='empty')m.political_phase.commander_reserves[bri]=[];
if(opts.case==='short')c.cities[target].stockpile.FOOD=0;
sync();
const before=JSON.stringify([m,c]),plan=ai.operationalCandidates(clone(m),clone(c));
const top=plan.candidates[0],t=ai.Crisis.directThreat(m,c,bri,target);
console.log(JSON.stringify({ratio:t.ratio,choice:top.action,relief:top.relief,options:plan.candidates.filter(r=>r.relief).map(r=>[r.action.type,r.relief])}));
assert.equal(JSON.stringify([m,c]),before);
if(!opts.case){assert.equal(top.action.type,'FORM');assert.equal(top.action.city,target);assert(top.relief.after<1&&top.relief.next<1.30);}
else if(opts.case==='empty')assert(!plan.candidates.some(r=>r.relief&&r.action.type==='FORM'));
else assert(!plan.candidates.some(r=>r.relief));
`;
new Function('require','__dirname',setup+probe)(require,__dirname);
