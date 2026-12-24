'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..');
const manifestPath=path.join(__dirname,'public-baseline.json');
const baseline=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
const ignored=new Set(['.git','node_modules','validation','verification/results','.vscode','.idea','__pycache__']);
function digest(file){
 const hash=crypto.createHash('sha256'),buf=Buffer.allocUnsafe(256*1024),fd=fs.openSync(file,'r');let n,total=0;
 try{while((n=fs.readSync(fd,buf,0,buf.length,null))){hash.update(buf.subarray(0,n));total+=n;}}finally{fs.closeSync(fd);}
 return{sha256:hash.digest('hex'),bytes:total};
}
function scan(dir){
 const files={};
 function walk(rel){for(const e of fs.readdirSync(path.join(dir,rel),{withFileTypes:true})){
  const key=path.posix.join(rel,e.name);
  if(ignored.has(key)||ignored.has(e.name)||/\.(zip|log|cpuprofile)$/.test(e.name)||['.DS_Store','Thumbs.db'].includes(e.name))continue;
  if(e.isSymbolicLink())throw Error('symlink requires manual review: '+key);
  if(e.isDirectory())walk(key);else if(e.isFile())files[key]=digest(path.join(dir,key));
 }}
 walk('');return files;
}
function compare(a,b){
 const added=[],changed=[],deleted=[];let unchanged=0;
 for(const key of Object.keys(b).sort()){if(!a[key])added.push(key);else if(a[key].sha256!==b[key].sha256)changed.push(key);else unchanged++;}
 for(const key of Object.keys(a).sort())if(!b[key])deleted.push(key);
 return {added,changed,deleted,unchanged,changedAssetCount:[...added,...changed,...deleted].filter(x=>x.startsWith('runtime/assets/')).length};
}
function remoteCommit(){
 const r=cp.spawnSync('git',['ls-remote','--exit-code',baseline.repository,baseline.ref],{encoding:'utf8',timeout:10000,maxBuffer:128*1024,env:{...process.env,GIT_TERMINAL_PROMPT:'0'}});
 return r.status===0?r.stdout.trim().split(/\s+/)[0]:null;
}
function cleanCheckout(dir){
 dir=path.resolve(dir);
 const git=args=>cp.spawnSync('git',['-C',dir,...args],{encoding:'utf8',timeout:10000,maxBuffer:512*1024});
 const rev=git(['rev-parse','HEAD']),status=git(['status','--porcelain','--untracked-files=all']),tracked=git(['ls-files','-z']);
 if(rev.status!==0||status.status!==0||status.stdout.trim()||tracked.status!==0)throw Error('public-dir must be a clean Git checkout');
 const files={};for(const name of tracked.stdout.split('\0').filter(Boolean)){
  const file=path.join(dir,name);if(!fs.lstatSync(file).isFile())throw Error('non-regular tracked file requires review: '+name);
  files[name]=digest(file);
 }
 return{commit:rev.stdout.trim(),files,release:JSON.parse(fs.readFileSync(path.join(dir,'release.json'),'utf8')).public_version};
}
// A verified local HEAD can serve as the public snapshot even with local edits.
// Read Git objects, not worktree files, so unpublished changes are never taken as baseline.
function headCheckout(expected){
 const git=(args,maxBuffer=512*1024)=>cp.spawnSync('git',['-C',root,...args],{timeout:10000,maxBuffer});
 const rev=git(['rev-parse','HEAD']);
 if(rev.status!==0||rev.stdout.toString().trim()!==expected)return null;
 const tree=git(['ls-tree','-r','-z',expected]);
 if(tree.status!==0)throw Error('cannot read verified HEAD tree');
 const files={};
 for(const line of tree.stdout.toString().split('\0').filter(Boolean)){
  const m=line.match(/^(100644|100755) blob ([0-9a-f]+)\t([\s\S]+)$/);
  if(!m)throw Error('non-regular tracked object requires review');
  const [,mode,oid,name]=m,r=git(['cat-file','blob',oid],32*1024*1024);
  if(r.status!==0)throw Error('cannot hash local Git object: '+name);
  files[name]={sha256:crypto.createHash('sha256').update(r.stdout).digest('hex'),bytes:r.stdout.length};
 }
 return{commit:expected,files};
}
function pin(dir){
 const current=cleanCheckout(dir),remote=remoteCommit();
 if(!remote||remote!==current.commit)throw Error('refuse to pin: checkout must match verified current public HEAD');
 const next={repository:baseline.repository,ref:baseline.ref,...current};
 const tmp=manifestPath+'.tmp';fs.writeFileSync(tmp,JSON.stringify(next,null,1)+'\n');fs.renameSync(tmp,manifestPath);
 return{pinned:current.commit,release:current.release,files:Object.keys(current.files).length};
}
function run({offline=false,publicDir}={}){
 const remote=offline?null:remoteCommit();
 let base=baseline.files,commit=baseline.commit;
 if(publicDir){const checked=cleanCheckout(publicDir);commit=checked.commit;base=checked.files;}
 else if(remote&&remote!==commit){const checked=headCheckout(remote);if(checked){commit=checked.commit;base=checked.files;}}
 const current=scan(root),diff=compare(base,current);
 return {repository:baseline.repository,comparison_commit:commit,remote_commit:remote,remote_status:offline?'OFFLINE':!remote?'UNVERIFIED':remote===commit?'CURRENT':'STALE',...diff,
  note:'Changes and deletions are review items, not proof of merge safety. Do not publish while remote status is stale/unverified.'};
}
module.exports={run,compare,headCheckout};
if(require.main===module){
 const args=process.argv.slice(2),opts={offline:args.includes('--offline'),publicDir:args.find(a=>a.startsWith('--public-dir='))?.slice(13)};
 try{const pinDir=args.find(a=>a.startsWith('--pin-public-dir='))?.slice(17);if(pinDir){if(opts.offline||opts.publicDir)throw Error('pin is an independent online command');console.log(JSON.stringify(pin(pinDir)));return;}const result=run(opts);console.log(JSON.stringify(result,null,2));if(result.remote_status==='STALE'||result.deleted.length||(!opts.offline&&result.remote_status==='UNVERIFIED'))process.exitCode=2;}catch(e){console.error(e.message);process.exitCode=1;}
}
