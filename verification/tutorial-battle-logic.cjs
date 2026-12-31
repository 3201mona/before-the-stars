// Deterministic controller unit tests; the DOM and guide view are simulated.
// For real browser layout and native battle interactions see tutorial-battle-browser.cjs.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const script=fs.readFileSync(path.join(__dirname,'../runtime/tutorial_battle_v1.js'),'utf8');
function fixture(side='PATRIOT',seed=432,storage=new Map()){
  const state={player_faction:side,random:{initial_seed:seed},game_conclusion:null};
  let current=null, painted=[], closed=0, focus=0, layout=0, callback;
  const primary={focus:()=>focus++}, card={scrollTop:54}, modal={hidden:false,querySelector:()=>card,classList:{remove(){}},style:{removeProperty(){}}};
  const listeners={};
  const root={addEventListener:(k,cb)=>listeners[k]=cb,close(){},remove(){closed++;current=null;}};
  let failPaint=false,warnings=0;
  const ctx={console:{warn(msg,error){assert.equal(error.message,'test paint failure');warnings++;}},AbortController,document:{getElementById(id){
    return ({'battle-modal':modal,'battle-primary':primary,'bts-guide':current,'guide-next':{}})[id]||null;
  }},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
  ResizeObserver:class{observe(){} disconnect(){}},MutationObserver:class{constructor(cb){callback=cb;}observe(){}disconnect(){}},
  requestAnimationFrame:()=>1,cancelAnimationFrame(){},addEventListener(){},
  __phase2UI:{getState:()=>state},BTSTutorial:{createView(){
    current=root;
    return {root,panel:{},paint(page,_,__,confirming){if(failPaint){failPaint=false;throw Error('test paint failure');}painted.push({...page,confirming});},layout(){layout++;}};
  }}};
  ctx.window=ctx;vm.createContext(ctx);vm.runInContext(script,ctx);
  const lesson=ctx.BTSBattleLesson, snapshot=JSON.stringify(state);
  return {state,storage,lesson,modal,painted,offer(kind,o={}){lesson.offer(kind,{role:'attacker',faction:side,...o});},
    get current(){return current;},get last(){return painted.at(-1);}, get closed(){return closed;},get focus(){return focus;},
    reload:()=>fixture(side,seed,storage),breakNextPaint(){failPaint=true;},get warnings(){return warnings;},
    hide(){modal.hidden=true;callback?.();},
    click(id='guide-next'){listeners.click({detail:1,target:{id}});},
    next(id){assert.equal(this.last.id,'battle-guide-'+id);this.click();},
    noChange(){assert.equal(JSON.stringify(state),snapshot);}
  };
}
for(const side of ['PATRIOT','BRITISH']){
 let f=fixture(side);
 f.offer('tactics');assert(!f.current,'ordinary game must remain unaffected');
 f.lesson.enable(side);
 f.offer('tactics');assert.match(f.last.text,side==='PATRIOT'?/王党派/:/独立派/);
 f.next('forces');assert.equal(f.last.target,'.battle-tactics');
 assert.match(f.last.text,/全面攻撃.*通常攻撃.*戦線維持.*持久戦/);
 f.next('tactics');assert(!f.current);f.offer('tactics');assert(!f.current,'no duplicate tactic lesson');
 f.offer('defense',{role:'defender',canWithdraw:true});
 assert.match(f.last.text,/迎撃するか、戦わずに撤退/);
 assert.equal(f.last.target,'.battle-actions');f.next('defense');assert(!f.current);
 f.offer('result',{band:'even',continuing:true,canWithdraw:true});
 f.next('result');assert.match(f.last.text,/撤収には退路が必要/);f.next('continuation');assert(!f.current);
 f.offer('result',{band:'victory',continuing:false});assert(!f.current);
 f.noChange();assert(f.focus>=3);
 let reload=f.reload();reload.offer('tactics');assert(!reload.current);reload.offer('defense',{role:'defender',canWithdraw:false});assert(!reload.current);
 const different=fixture(side,999,f.storage);different.offer('tactics');assert(!different.current);
 f=fixture(side);f.lesson.enable(side);f.offer('defense',{role:'defender',canWithdraw:false});
 assert.match(f.last.text,/敵が攻めて参りました/);f.next('forces');
 assert.match(f.last.text,/退路がありません/);assert(!f.last.title.includes('撤退'));assert.equal(f.last.target,'#battle-primary');f.next('defense');
 f.offer('tactics',{role:'defender'});f.next('tactics');
 // A withdrawal before the first tactic leaves the latter lesson available.
 f=fixture(side);f.lesson.enable(side);f.offer('defense',{role:'defender',canWithdraw:true});f.next('forces');f.next('defense');
 f.offer('tactics');f.next('tactics');assert(!f.current);
 f=fixture(side);f.lesson.enable(side);f.offer('garrison',{role:'defender'});f.next('forces');f.next('garrison');
 f.offer('result',{role:'defender',band:'even',continuing:true,canWithdraw:false});f.next('result');f.next('garrison-continuation');
 f.offer('tactics');f.next('tactics');
 f.offer('continuation',{role:'attacker',canWithdraw:true});f.next('continuation');
 f=fixture(side);f.lesson.enable(side);f.offer('result',{skipped:true,continuing:false});assert(!f.current);
 f.offer('tactics');f.click('guide-exit');assert(f.last.confirming);f.click('guide-back');assert.equal(f.last.id,'battle-guide-forces');f.click('guide-exit');f.click();assert(!f.current);
 f.offer('defense',{role:'defender',canWithdraw:true});assert(!f.current);
 f.lesson.reset();f.lesson.enable(side);f.offer('tactics');assert(f.current);f.hide();assert(!f.current);
 f.modal.hidden=false;f.offer('tactics');f.next('forces');f.next('tactics');
 f.noChange();
 // A failed second page must leave the decision open and the unread page available.
 f=fixture(side);f.lesson.enable(side);f=f.reload();f.state.calendar={year:1778,month:10};
 const late=JSON.stringify(f.state);
 f.offer('tactics');f.breakNextPaint();f.next('forces');
 assert(!f.current);assert.equal(f.warnings,1);assert.equal(f.focus,1);
 f.offer('tactics');f.next('tactics');assert.equal(JSON.stringify(f.state),late);
 console.log('PASS',side,'attack, defense, no retreat, late attack, garrison, continuation, unopposed, exit/cancel, reset/reload, paint failure, no state changes');
}
