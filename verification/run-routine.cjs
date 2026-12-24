'use strict';
// Node 18+; sequential bounded checks; no runtime dependencies for default mode.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict');
const {run:diff}=require('./public-diff.cjs');
const root=path.resolve(__dirname,'..'),args=process.argv.slice(2);
const val=k=>args.find(a=>a.startsWith('--'+k+'='))?.split('=').slice(1).join('=');
const profile=val('profile')||'quick',allowed=['quick','deep','static'];
if(args.includes('--help')){console.log('node verification/run-routine.cjs [--profile=quick|deep|static] [--months=1..60] [--seeds=11,29] [--browser] [--details] [--offline] [--public-dir=/clean/checkout]');process.exit(0);}
assert(allowed.includes(profile),'unknown profile');
for(const a of args)assert(/^--(profile|months|seeds|public-dir)=.+$|^--(browser|details|offline)$/.test(a),'unknown option: '+a);
const months=Number(val('months')||(profile==='deep'?6:1));
assert(Number.isInteger(months)&&months>=1&&months<=60,'months must be 1..60');
const seeds=val('seeds')?val('seeds').split(',').map(Number):profile==='deep'?[11,29]:null;
assert(!seeds||(seeds.length<=4&&seeds.every(s=>Number.isSafeInteger(s)&&s>=1&&s<=4294967295)&&new Set(seeds).size===seeds.length),'1..4 distinct positive uint32 seeds');
const out=path.join(root,'validation','routine','latest');
fs.mkdirSync(out,{recursive:true});
for(const f of fs.readdirSync(out))if(/^(beta10_campaign_.*\.(jsonl|json)|report\.json|council-(PATRIOT|BRITISH)\.png|restore-(PATRIOT|BRITISH)\.png)$/.test(f))fs.unlinkSync(path.join(out,f));
const report={profile,started:new Date().toISOString(),status:'RUNNING',tests:[],limitations:['Engine campaigns are AI-vs-AI approximations (not UI playthroughs).','Support mean is an unweighted mean of 50 city values, not national weighted support.','Actual browser save/restore is separate from serializer/adapter tests.']};
const save=()=>{const tmp=path.join(out,'report.json.tmp');fs.writeFileSync(tmp,JSON.stringify(report,null,2)+'\n');fs.renameSync(tmp,path.join(out,'report.json'));};
save();
function test(name,file,params=[],timeout=45000){
 const start=Date.now();const r=cp.spawnSync(process.execPath,[file,...params],{cwd:root,encoding:'utf8',timeout,maxBuffer:256*1024,killSignal:'SIGKILL',env:{...process.env,BTS_TEST_OUTPUT:out}});
 const output=(r.stdout||'')+'\n'+(r.stderr||'');
 const record={name,status:r.status===0&&!r.error?'PASS':'FAIL',duration_ms:Date.now()-start,exit_code:r.status,signal:r.signal||null,error:r.error?.message||null,output_tail:output.trim().slice(-1800)};
 report.tests.push(record);save();console.log(record.status,name,record.duration_ms+'ms');return record;
}
try{
 const start=Date.now();
 report.diff=diff({offline:args.includes('--offline'),publicDir:val('public-dir')});
 const status=report.diff.remote_status;
 report.tests.push({name:'public-diff',status:report.diff.deleted.length||status==='STALE'?'FAIL':status==='UNVERIFIED'?'INCOMPLETE':status==='OFFLINE'?'OFFLINE':'PASS',duration_ms:Date.now()-start});
 save();console.log(status,'public baseline; changed',report.diff.changed.length,'added',report.diff.added.length,'deleted',report.diff.deleted.length);
 // Syntax only for game JS; check every actual runtime entry without loading UI.
 for(const file of fs.readdirSync(path.join(root,'runtime')).filter(f=>f.endsWith('.js')).sort()){
  const r=cp.spawnSync(process.execPath,['--check',path.join('runtime',file)],{cwd:root,encoding:'utf8',timeout:10000,maxBuffer:64*1024});
  if(r.status!==0)report.tests.push({name:'syntax:'+file,status:'FAIL',output_tail:(r.stderr||'').slice(-1800),error:r.error?.message||null});
 }
 report.tests.push({name:'runtime-js-syntax',status:report.tests.some(x=>x.name.startsWith('syntax:'))?'FAIL':'PASS'});save();
 let suites=fs.readdirSync(__dirname).filter(x=>x.endsWith('regression.cjs')&&!['save-browser-regression.cjs'].includes(x)).sort();
 if(profile==='static')suites=suites.filter(x=>['approved_flag_interaction_regression.cjs','beta14-mobilization-masking-regression.cjs','save-contract-regression.cjs','staged-finance-regression.cjs'].includes(x));
 else suites.push('joint-attack-rank-diagnostic.cjs','beta9-combined-battle-state-audit.cjs');
 for(const file of suites)test(file,path.join('verification',file),[],75000);
 if(profile!=='static'){
  test('blockade-ui-resume-regression.cjs','blockade-ui-resume-regression.cjs');
  for(const player of ['PATRIOT','BRITISH'])for(const seed of seeds||[player==='PATRIOT'?11:29]){
   const rec=test('campaign:'+player+':'+seed,'verification/beta10_bounded_ai_campaign.cjs',['--player='+player,'--seed='+seed,'--months='+months,'--out='+out,'--base='+report.diff.comparison_commit,'--details='+(args.includes('--details')?'1':'0')],Math.min(900000,Math.max(90000,months*45000)));
   const summaryPath=path.join(out,'beta10_campaign_'+player.toLowerCase()+'_seed'+seed+'_summary.json');
   if(fs.existsSync(summaryPath)){const s=JSON.parse(fs.readFileSync(summaryPath,'utf8'));rec.campaign={completed:s.completed_months,requested:s.requested_months,counts:s.counts,battleStats:s.battleStats,invariantChecks:s.invariantChecks,failures:s.failures,last:s.last};
    if(s.completed_months<months||s.failures.length||s.jointRankAttacks.length)rec.status='FAIL';
   }else rec.status='FAIL';
   save();
  }
 }else report.tests.push({name:'campaigns',status:'SKIPPED',reason:'static profile'});
 if(args.includes('--browser'))test('real-browser-save-and-start','verification/save-browser-regression.cjs',[],150000);
 else report.tests.push({name:'real-browser-save-and-start',status:'SKIPPED',reason:'optional --browser; requires Playwright and working Chromium'});
}catch(e){report.tests.push({name:'runner',status:'FAIL',error:e.message});}
report.finished=new Date().toISOString();report.duration_ms=Date.parse(report.finished)-Date.parse(report.started);
report.status=report.tests.some(t=>t.status==='FAIL')?'FAIL':report.tests.some(t=>t.status==='INCOMPLETE'||t.status==='OFFLINE')?'INCOMPLETE':'PASS';
report.counts=report.tests.reduce((a,t)=>(a[t.status]=(a[t.status]||0)+1,a),{});
save();console.log('SUMMARY',report.status,JSON.stringify(report.counts),report.duration_ms+'ms',path.relative(root,path.join(out,'report.json')));
process.exitCode=report.status==='PASS'?0:report.status==='INCOMPLETE'?2:1;
