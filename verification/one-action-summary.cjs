'use strict';
// Run on pairs of --risk=standard and --risk=equal campaign result directories.
// Positions refer to displayed field forces at end of orders (including support at battle).
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const region=id=>({ME:0,NH:0,MA:0,RI:0,CT:0,NY:1,NJ:1,PA:1,DE:1,MD:1,VA:2,NC:2,SC:2,GA:2})[id?.slice(0,2)];
const sides=['PATRIOT','BRITISH'],pair=['MA_02','MA_03'];
const build=['FORM','GARRISON','RECRUIT','TRAINING','IMPROVE'];
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const pct=x=>Math.round(1000*x)/10;
function longest(rows,predicate){
 let streak=0,peak=0;
 for(const row of rows){streak=predicate(row)?streak+1:0;peak=Math.max(peak,streak)}
 return peak;
}
const bySide=f=>Object.fromEntries(sides.map(key=>[key,f(key)]));
function load(dir,partial=false){
 const files=fs.readdirSync(dir),one=re=>files.find(x=>re.test(x));
 const read=x=>fs.readFileSync(path.join(dir,x),'utf8').trim();
 const jsonl=x=>read(x).split(/\r?\n/).filter(Boolean).map(JSON.parse);
 const meta=one(/_summary\.json$/),bonus=one(/_bonus\.jsonl$/);
 const traces=files.filter(x=>x.endsWith('.jsonl')&&!/_(bonus|front|relief)\.jsonl$/.test(x));
 assert.equal(traces.length,1,'Use a separate directory per run');
 const [log]=traces;
 const rows=jsonl(log),summary=meta&&JSON.parse(read(meta));
 if(!partial){
  assert(summary&&summary.failures.length===0&&summary.jointRankAttacks.length===0,dir);
  assert.equal(summary.completed_months,rows.length);
  assert.equal(rows.length,summary.requested_months);
 }
 for(const [i,r] of rows.entries()){
  assert.equal(r.month,i+1);assert(!r.failures_so_far);
  assert(r.fronts&&r.risk===rows[0].risk);
  if(i)assert.equal(rows[i-1].after.period,r.before.period);
 }
 return {dir,rows,summary,bonuses:bonus?jsonl(bonus):[]};
}
function monthly(r,last){
 const ops=r.actions.flatMap(x=>x.log.map(a=>({...a,f:x.f})));
 const attacks=ops.filter(x=>x.type==='ATTACK');
 const battles=ops.filter(x=>['ATTACK','CONTINUE'].includes(x.type));
 const {positions,control}=r.fronts;
 const forces=bySide(f=>{
  const own=positions.filter(a=>a[0]===f);
  const total=own.reduce((s,u)=>s+u[3],0);
  const byCity={},theater=[0,0,0];
  for(const [,,,n,id] of own){
   assert(region(id)!==undefined,id);byCity[id]=(byCity[id]||0)+n;
   theater[region(id)]+=n;
  }
  const [id,n]=Object.entries(byCity).sort((a,b)=>b[1]-a[1])[0]||[null,0];
  return {total,id,n,top:total?n/total:0,pair:pair.reduce((sum,k)=>sum+(byCity[k]||0),0)/(total||1),
   theater:theater.map(x=>x/(total||1)),star:r.after.star[f],trust:r.after.trust[f],votes:r.after.votes[f]};
 });
 const fronts=[0,1,2].map(z=>{
  const local=ops.filter(x=>region(x.target)===z),moves=local.filter(x=>x.type==='MOVE').length;
  const attack=local.filter(x=>x.type==='ATTACK').length;
  const change=last?Object.keys(control).filter(id=>region(id)===z&&control[id]!==last.fronts.control[id]).length:null;
  const active=r.fronts.battles.some(id=>region(id)===z)||last?.fronts.battles.some(id=>region(id)===z);
  return {commands:local.length,moves,attack,change,static:change===0&&!attack&&!active};
 });
 return {mo:r.before.period,ops,attacks,forces,fronts,control,
  quiet:!battles.length&&!r.fronts.battles.length&&!last?.fronts.battles.length};
}
function summarize(trial,n=trial.rows.length){
 const rows=trial.rows.slice(0,n).map((r,i)=>monthly(r,trial.rows[i-1]));
 const ops=rows.flatMap(r=>r.ops),attacks=rows.flatMap(r=>r.attacks);
 const sides=bySide(f=>{
  const forces=rows.map(r=>({...r.forces[f],mo:r.mo}));
  const peak=forces.reduce((x,y)=>x.top>=y.top?x:y);
  const end=forces.at(-1);
  return {meanTop:pct(mean(forces.map(x=>x.top))),high:forces.filter(x=>x.top>=.6).length,
   peak:[peak.id,peak.mo,pct(peak.top),peak.n,peak.total],avgPair:pct(mean(forces.map(x=>x.pair))),
   theaters:[0,1,2].map(z=>pct(mean(forces.map(x=>x.theater[z])))),
   attacks:attacks.filter(x=>x.f===f).length,star:end.star,trust:end.trust,votes:end.votes};
 });
 const sum=key=>[0,1,2].map(z=>rows.reduce((s,r)=>s+(r.fronts[z][key]||0),0));
 return {n,commands:ops.length,attacks:attacks.length,large:attacks.filter(x=>x.ids.length>=3).length,
  build:ops.filter(x=>build.includes(x.type)).length,newArmy:ops.filter(x=>x.type==='FORM').length,
  monthsQuiet:rows.filter(r=>r.quiet).length,longestQuiet:longest(rows,r=>r.quiet),
  longestNoAttack:longest(rows,r=>!r.attacks.length),
  regionalOrders:sum('commands'),regionalAttacks:sum('attack'),controlChanges:sum('change'),
  regionalStreak:[0,1,2].map(z=>longest(rows,r=>r.fronts[z].static)),
  sides,bonuses:trial.bonuses.filter(b=>(b.year-1775)*12+b.mo-5<=n).length};
}
function compare(a,b){
 assert.equal(a.rows[0].risk,'standard');assert(['equal','initial'].includes(b.rows[0].risk));
 if(a.summary&&b.summary)for(const k of ['seed','player','drill','requested_months','finance_mode','finance_profile'])
  assert.equal(a.summary[k],b.summary[k]);
 const n=Math.min(a.rows.length,b.rows.length);
 const signature=r=>JSON.stringify([r.actions.map(x=>[x.f,x.log]),r.fronts,r.after,r.politics,r.closed]);
 const diff=a.rows.slice(0,n).findIndex((r,i)=>signature(r)!==signature(b.rows[i]));
 return {variant:b.rows[0].risk,firstDifference:diff===-1?null:a.rows[diff].before.period,standard:summarize(a,n),equal:summarize(b,n)};
}
module.exports={load,summarize,compare,monthly};
if(require.main===module){
 const args=process.argv.slice(2);assert(args.length>0&&args.length%2===0);
 for(let i=0;i<args.length;i+=2)console.log(JSON.stringify({pair:args.slice(i,i+2),
   ...compare(load(args[i]),load(args[i+1]))},null,2));
}
