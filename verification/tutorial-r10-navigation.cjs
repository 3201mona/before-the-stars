// Controller-level test: real game engines, simulated UI visibility/actions.
// Does not claim browser layout or native DOM event/animation verification.
'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const {ctx}=require('./stage3-battle-scenario.cjs');
const E=ctx.ArmyPhase2Engine,P=ctx.PoliticalPhaseEngine,F=ctx.PHASE2_CONFIG,C=ctx.POLITICAL_PHASE_CONFIG;
const clone=x=>JSON.parse(JSON.stringify(x)), read=f=>fs.readFileSync(__dirname+'/../runtime/'+f,'utf8');
function harness(side,month=6){
 let m=P.ensureState(clone(ctx.PHASE2_STATE_SEED),C),c=clone(ctx.CITY_COMMAND_DATA),selected='MA_02',page,root,painted=[],timers=[],observers=[],frames=[],storage=new Map(),nodes=new Map(),windowListeners={};
 m.player_faction=m.current_faction=side;m.calendar.month=month;m.runtime_flow_phase='COMMAND';m.factions[side].commands_remaining=3;
 function node(q){if(!nodes.has(q)){const n={q,hidden:false,disabled:false,dataset:{},listeners:{},style:{},getClientRects(){return this.hidden?[]:[{}]},querySelector(){return node(q+' section')},querySelectorAll(){return[]},contains(e){return e===this},setAttribute(){},removeAttribute(){},focus(){},scrollTo(){},addEventListener(k,fn){this.listeners[k]=fn},dispatchEvent(){},click(){this.onClick?.();this.listeners.click?.({target:this,detail:1});}};nodes.set(q,n)}return nodes.get(q)}
 const $=id=>id==='bts-guide'?root:node('#'+id);
 function hide(id,hidden=true){$(id).hidden=hidden}
 for(const id of ['army-action-confirm','opening-confirm-screen','opening-sequence-screen','stockpile-aid-modal','civil-action-modal','city-navigation-modal','official-save-dialog','abandonment-confirm-modal','patriot-turn','royalist-turn','field-army-modal','field-army-formation','routine-order-confirm','adjutant-notice-modal','event-notification-modal','battle-modal','opening-modal','major-event-modal','naval-operation-modal','opinion-command-modal','political-phase-modal','proposal-detail-modal','political-close-confirm-modal'])hide(id);
 node('.garrison-command').hidden=true;
 const resizeListeners=[];let layouts=0;
 function createView(){root={open:true,listeners:{},contains:()=>false,close(){},remove(){root=null},addEventListener(k,fn){this.listeners[k]=fn}};return {root,panel:node('panel'),paint(p){page=p;painted.push(p)},layout(){layouts++;env.probe?.(page);}};}
 const env={window:null,console,AbortController,CSS:{escape:x=>x},Event:class{},MouseEvent:class{},document:{getElementById:$,querySelector:node},sessionStorage:{getItem:()=>side,removeItem(){}},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},setInterval(fn){timers.push(fn);return timers.length},clearInterval(){},requestAnimationFrame(fn){frames.push(fn);return frames.length},cancelAnimationFrame(){},ResizeObserver:class{constructor(fn){this.cb=fn;this.targets=[];resizeListeners.push(this)}observe(x){this.targets.push(x)}disconnect(){this.targets=[]}},MutationObserver:class{constructor(fn){observers.push(fn)}observe(){}disconnect(){}},addEventListener(k,fn){windowListeners[k]=fn},__phase2UI:{getState:()=>m},__cityCommandUI:{getState:()=>c,getSelection:()=>({selectedId:selected}),selectCity:id=>{selected=id}},ArmyPhase2Engine:E,PoliticalPhaseEngine:P,PHASE2_CONFIG:F,POLITICAL_PHASE_CONFIG:C,CITY_COMMAND_DATA:c,BTSTutorial:{createView},__testView:createView};
 env.window=env;vm.createContext(env);
 function load(f,transform=s=>s){vm.runInContext(transform(read(f)),env,{filename:f});}
 function flush(){for(const f of observers)f();for(let i=0;frames.length&&i<10;i++){const list=frames.splice(0);for(const cb of list)cb();}for(const f of timers)f();}
 function click(id){assert(root,'guide missing');root.listeners.click({target:{id},detail:1});flush()}
 function step(id){assert.equal(page?.id,id)}
 function snapshot(){return JSON.stringify([m,c])}
 function regular(id,type){const city=c.cities[m.field_armies[id].location_city_id];m.city_logistics[city.city_id].material_stock=city.stockpile.MATERIALS;m=E.improveFieldArmy(m,id,type,F,city).state;}
 return {resizeListeners,get layouts(){return layouts},env,load,node,$,hide,flush,click,step,snapshot,regular,createView,get m(){return m},set m(v){m=v},get c(){return c},get selected(){return selected},get page(){return page},get root(){return root},timers,painted};
}
for(const side of ['PATRIOT','BRITISH']){
 const h=harness(side);
 h.load('tutorial_prologue_v1.js');
 const pages=h.env.BTSPrologue({side,votes:side==='PATRIOT'?4:0,stars:18,threshold:100,garrison:100,budget:C.proposals[side][0],politicalMonths:[3,6,9,12],eligible:side==='PATRIOT'});
 assert.equal(pages.length,12);assert.equal(pages[6].target,'#political-phase-title');assert.match(pages[9].text,/提出に必要な州票は\*\*1票/);assert.equal(pages[10].progress,'10 / 11');assert.match(pages[10].target,/proposal-chance/);
 // Actual council controller, using a simulated guide view. Native submission
 // is an actual engine operation; category/detail visibility is simulated.
 h.m.runtime_flow_phase='POLITICAL';h.hide('political-phase-modal',false);
 h.load('tutorial_v1.js',s=>s.slice(0,s.indexOf('  function createView()'))+'  function createView(){return window.__testView();}\n'+s.slice(s.indexOf('  function resume(autoStart)')));
 const budget=C.proposals[side][0].id;
 h.$('pv-proposals').querySelector=q=>h.node(q);h.$('political-phase-modal').querySelector=q=>h.node(q);
 h.env.BTSTutorial.resume(true);h.step('welcome');
 const before=h.snapshot();
 for(const id of ['purpose','chief','control','stars','recap','phases','agenda','votes','required','approval',side==='PATRIOT'?'select':'close']){h.click('guide-next');h.step(id);}
 h.click('guide-back');h.step('approval');h.click('guide-back');h.step('required');h.click('guide-next');h.step('approval');h.click('guide-next');assert.equal(h.snapshot(),before);
 if(side==='PATRIOT'){
   h.$('proposal-detail-cancel').onClick=()=>h.hide('proposal-detail-modal');
   function open(){h.hide('proposal-detail-modal',false);h.flush();h.step('submit');}
   function submit(id){h.m=P.submitProposal(h.m,h.c,side,id,C).state;h.hide('proposal-detail-modal');h.hide('adjutant-notice-modal',false);h.flush();h.step('report');h.hide('adjutant-notice-modal');h.flush();}
   function tab(category){h.$('pv-category-tabs').listeners.click({target:{dataset:{category}}});h.flush();}
   open();h.click('guide-strip-back');h.step('select');assert.equal(h.snapshot(),before);open();submit(budget);h.step('personnel');const first=h.snapshot();tab('PERSONNEL');h.step('dispatch');h.click('guide-back');h.step('personnel');tab('PERSONNEL');open();h.click('guide-strip-back');h.step('dispatch');assert.equal(h.snapshot(),first);
   open();submit('PAT_GENERAL_DISPATCH');h.step('choice');const second=h.snapshot();tab('FOREIGN');h.step('foreign');h.click('guide-back');h.step('choice');tab('SUPPLY');h.step('supply');open();h.click('guide-strip-back');h.step('supply');h.click('guide-back');h.step('choice');assert.equal(h.snapshot(),second);
   tab('FOREIGN');open();submit('PAT_DUTCH_TRADE');h.step('limit');assert.equal(h.m.political_phase.proposal_count[side],3);
 }
 const lesson=h.env.BTSCouncilLesson;
 assert.match(lesson.command.text,/\*\*指令フェーズ\*\*になりますからねぇ/);
 assert.match(h.painted.find(p=>p.id===(side==='PATRIOT'?'select':'close')).hint,side==='PATRIOT'?/軍事予算要求.*選択/:/本国議会を閉会/);
 for(const p of [...h.painted,lesson.close])if(p.action)assert(p.compact?p.title:p.hint,p.id);
 console.log('PASS council navigation',side);
 const k=harness(side);
 k.load('tutorial_command_v1.js');
 const initial=k.snapshot(),chief=Object.values(k.m.field_armies).find(a=>a.faction===side&&k.m.commanders[a.commander_id].role==='総司令官'),second=Object.values(k.m.field_armies).find(a=>a.commander_id===(side==='PATRIOT'?'CMD_PAT_WARD':'CMD_BRI_DUNMORE'));
 k.$('army-modal-close').onClick=()=>k.hide('field-army-modal');
 k.$('routine-order-cancel').onClick=()=>k.hide('routine-order-confirm');
 k.$('field-army-formation-close').onClick=()=>k.hide('field-army-formation');
 k.env.BTSCommandLesson.start(side,k.createView);
 const show=id=>{k.hide(id,false);k.flush()},hide=id=>{k.hide(id);k.flush()};
 const orders=side==='PATRIOT'?['recruit','train']:['train','recruit'];
 k.step('cmd-count');assert.match(k.page.text,/^それでは実際に/);
 k.click('guide-next');k.step('cmd-chief');k.click('guide-back');k.step('cmd-count');k.click('guide-next');
 for(const [i,army] of [chief,second].entries()){
  const marker=i?'cmd-second':'cmd-chief',key='cmd-'+orders[i],train=orders[i]==='train';
  const kind=train?'TRAINING':'REGULAR_RECRUITMENT',before=k.snapshot();
  k.step(marker);assert(k.page.title.includes(train?'訓練':'通常募兵'));
  show('field-army-modal');k.step(key);
  assert.equal(k.page.progress,i?'2 / 3':'3 / 4');assert(k.page.target.includes(kind));
  k.click('guide-strip-back');k.step(marker);show('field-army-modal');show('routine-order-confirm');
  k.step('cmd-order-confirm');assert.equal(k.page.progress,i?'3 / 3':'4 / 4');
  k.click('guide-strip-back');k.step(key);assert.equal(k.snapshot(),before);
  k.regular(army.id,kind);k.flush();k.step(key+'-result');
  const after=k.m.field_armies[army.id];
  if(train){
   assert(after.training>army.training&&after.morale>army.morale);
   assert(k.page.text.includes(army.training+' → '+after.training));
   assert.equal(k.page.target,'#army-training');
  }else{
   const inc=after.manpower-army.manpower;
   assert(inc>0&&k.page.text.includes(inc.toLocaleString('ja-JP')+'名増えました'));
   assert(!k.page.text.includes('→'));assert.match(k.page.text,/人望.*民衆協力度.*補給/);
   assert.equal(k.page.target,'#army-manpower');
  }
  assert.equal(k.m.factions[side].commands_remaining,2-i);
  assert(k.page.text.includes((2-i)+'コマンド'));assert(!k.page.back);
  if(i)assert(k.page.text.includes('**新しい軍を編成**'));
  k.click('guide-next');k.step(i?'cmd-city':key+'-close');hide('field-army-modal');
 }
 k.step('cmd-form-map');k.click('guide-next');k.step('cmd-form');const site=side==='PATRIOT'?'MA_02':'VA_04';assert.equal(k.selected,site);k.click('guide-back');k.step('cmd-form-map');k.click('guide-next');show('field-army-formation');k.step('cmd-reserve');k.click('guide-strip-back');k.step('cmd-form');show('field-army-formation');show('routine-order-confirm');k.step('cmd-order-confirm');k.click('guide-strip-back');k.step('cmd-reserve');
 const reserve=k.m.political_phase.commander_reserves[side][0];k.m=E.formFieldArmyFromReserve(k.m,site,reserve.id,F).state;k.hide('field-army-formation');k.flush();k.step('cmd-formed');assert.equal(k.page.target,'#city-army-summary');
 assert(k.page.text.includes(k.m.commanders[reserve.id].name));assert.match(k.page.text,/1,000名/);assert(!k.page.text.includes('0／3'));
 const postForm=k.snapshot();assert(!k.page.back);k.click('guide-next');k.step('cmd-zero');assert.match(k.page.text,/0／3/);assert.equal(k.page.target,'#phase2-current');
 k.click('guide-back');k.step('cmd-formed');k.click('guide-next');k.step('cmd-zero');assert.equal(k.m.factions[side].commands_remaining,0);assert.equal(k.m.field_armies['ARM_RES_'+reserve.id.replace(/^CMD_/,'')].location_city_id,site);assert(k.page.back);k.click('guide-next');k.step('cmd-end');
 k.click('guide-back');k.step('cmd-zero');k.click('guide-next');k.step('cmd-end');assert.equal(k.snapshot(),postForm);
 for(const p of k.painted)if(p.action)assert(p.compact?p.title:p.hint,p.id);
 console.log('PASS command navigation and actual three engine orders',side,site);
 const g=harness(side,7);g.load('tutorial_strategy_v1.js');g.$('garrison-close').onClick=()=>g.node('.garrison-command').hidden=true;g.$('routine-order-cancel').onClick=()=>g.hide('routine-order-confirm');
 g.env.BTSStrategyLesson.enable(side);g.flush();g.step('r9-intro');assert.equal(g.page.progress,'1 / 13');assert.equal(g.page.starTarget,'#phase2-strategic-stars');assert.equal(g.page.mapCity,side==='PATRIOT'?'#unit-VA_05':'#unit-VA_04');const gs=g.snapshot();
 for(const id of ['map','control','stationed','garrison-explain','garrison']){g.click('guide-next');g.step('r9-'+id);}
 for(const id of ['garrison-explain','stationed','control','map','intro']){g.click('guide-back');g.step('r9-'+id);}
 for(const id of ['map','control','stationed','garrison-explain','garrison']){g.click('guide-next');g.step('r9-'+id);}
 g.node('.garrison-command').hidden=false;g.flush();g.step('r9-garrison-input');g.click('guide-strip-back');g.step('r9-garrison');assert.equal(g.snapshot(),gs);g.node('.garrison-command').hidden=false;g.flush();g.step('r9-garrison-input');const amount=Number(g.$('garrison-troops').value),city=g.selected;g.m.city_logistics[city].material_stock=g.c.cities[city].stockpile.MATERIALS;
 // The same step stays open while the adjutant types and the centered sheet grows.
 g.hide('routine-order-confirm',false);g.flush();g.step('r9-confirm');assert.equal(g.page.target,'#routine-order-execute');
 const ro=g.resizeListeners.find(x=>x.targets.includes(g.$('routine-order-message')));
 assert(ro && ro.targets.includes(g.$('routine-order-confirm').querySelector('section')));
 // Drive production layout() and positionRing() with synthetic geometry changes.
 const source=read('tutorial_v1.js'),ring={style:{},classList:{toggle(){}}};
 const box={left:485,top:420,width:125,height:44,right:610,bottom:464};
 const target=g.$('routine-order-execute');target.getBoundingClientRect=()=>box;target.closest=()=>null;
 const context={root:{open:true,clientWidth:1366,clientHeight:768,classList:{remove(){},toggle(){}}},byId:g.$,document:g.env.document,step:g.page,
  visible:n=>n&&!n.hidden,panel:{style:{removeProperty(){}}},ring,missing:{},highlight(){}};
 vm.runInNewContext(source.slice(source.indexOf('function layout()'),source.indexOf('return {root, panel, paint, layout}')),context);
 g.env.probe=()=>context.layout();
 const old=g.layouts,painted=g.painted.length;
 for(const y of [420,437.625,455.25,420]){
  box.top=y;box.bottom=y+box.height;ro.cb();
  const css=ring.style;
  assert.equal(parseFloat(css.top)+parseFloat(css.height)/2,y+box.height/2);
  assert.equal(parseFloat(css.left)+parseFloat(css.width)/2,box.left+box.width/2);
 }
 delete g.env.probe;
 assert.equal(g.layouts,old+4);assert.equal(g.painted.length,painted);assert.equal(g.snapshot(),gs);
 console.log('PASS live confirmation ring: four simulated button positions, no repeated command',side);
 g.hide('routine-order-confirm');g.flush();g.step('r9-garrison-input');
 g.m=E.formGarrison(g.m,city,side,amount,F).state;g.node('.garrison-command').hidden=true;g.flush();g.step('r9-garrison-result');assert.match(g.page.text,/配備されました。\n守備隊が\*\*100名以上\*\*いれば、野戦部隊が都市から移動しても/);assert(!g.page.back);assert.equal(g.m.factions[side].commands_remaining,2);assert.equal(g.page.progress,'9 / 13');const paid=g.snapshot();
 g.click('guide-next');g.step('r9-support');assert.equal(g.page.target,'label:has(> #city-support)');assert.match(g.page.text,side==='PATRIOT'?/58％以上/:new RegExp(C.city_star_qualification.british_support_max+'％以下'));assert.equal(g.page.progress,'10 / 13');
 // A restored vote or changed support must not replay the unclaimed-star wording.
 const savedSupport=g.c.cities[city].politics.independence_support;
 for(const support of side==='PATRIOT'?[57,58]:[43,42]){
  g.click('guide-next');g.step('r9-review');g.c.cities[city].politics.independence_support=support;
  g.click('guide-back');g.step('r9-support');
  if([42,58].includes(support))assert.match(g.page.text,/確保しています/);
  else assert.match(g.page.text,side==='PATRIOT'?/足りず/:/高すぎて/);
 }
 g.c.cities[city].politics.independence_support=savedSupport;
 g.click('guide-next');g.step('r9-review');assert.equal(g.page.progress,'11 / 13');assert(g.page.back);assert.match(g.page.text,/戻る/);
 g.click('guide-back');g.step('r9-support');assert.equal(g.snapshot(),paid);g.click('guide-next');g.step('r9-review');
 g.click('guide-next');g.step('r9-recap');assert.match(g.page.text,/戦略支配★を獲得するには民衆の支持/);assert.equal(g.page.progress,'12 / 13');assert(g.page.back);
 g.click('guide-back');g.step('r9-review');g.click('guide-back');g.step('r9-support');g.click('guide-back');g.step('r9-garrison-result');assert(!g.page.back);g.click('guide-back');g.step('r9-garrison-result');
 g.click('guide-next');g.click('guide-next');g.click('guide-next');g.step('r9-recap');g.click('guide-next');g.step('r9-farewell');assert.equal(g.page.progress,'13 / 13');assert(g.page.end);assert.match(g.page.text,/将軍の未来に栄光/);
 g.click('guide-back');g.step('r9-recap');assert(!g.page.end);g.click('guide-next');g.step('r9-farewell');g.click('guide-next');assert(!g.root);assert.equal(ro.targets.length,0);assert.equal(g.snapshot(),paid);
 console.log('PASS garrison back/forward, cancel, and actual formation',side,city,amount);
}

// Fallback city: Lee has moved to Baltimore after loss of the Virginia site.
const b=harness('PATRIOT',7);
b.m.field_armies.ARM_PAT_LEE.location_city_id='MD_03';
for(const a of Object.values(b.m.field_armies))if(a.faction==='PATRIOT'&&a.location_city_id==='VA_05')a.location_city_id='MD_03';
b.m.garrisons.VA_05.manpower=0;b.m.garrisons.VA_05.faction=null;
b.load('tutorial_strategy_v1.js');b.env.BTSStrategyLesson.enable('PATRIOT');b.flush();
b.click('guide-next');b.step('r9-map');assert.equal(b.selected,'MD_03');assert.match(b.page.text,/中部地域のボルティモア/);assert.equal(b.page.mapCity,'#unit-MD_03');assert.equal(b.page.starTarget,'#phase2-strategic-stars');
b.click('guide-next');b.step('r9-control');assert.equal(b.page.target,'label:has(> #city-control)');
b.click('guide-next');b.step('r9-stationed');assert.equal(b.page.target,'#city-army-summary');assert.match(b.page.text,/チャールズ・リー/);
b.click('guide-next');b.step('r9-garrison-explain');assert.match(b.page.text,/100名以上/);
b.click('guide-next');b.step('r9-garrison');assert.match(b.page.text,/費用や備蓄/);assert.match(b.page.hint,/守備隊編成」ボタンを押してください/);
b.node('.garrison-command').hidden=false;b.flush();b.step('r9-garrison-input');
assert.equal(Number(b.$('garrison-troops').value),700);
b.m.city_logistics.MD_03.material_stock=b.c.cities.MD_03.stockpile.MATERIALS;
b.m=E.formGarrison(b.m,'MD_03','PATRIOT',700,F).state;
b.node('.garrison-command').hidden=true;b.flush();b.step('r9-garrison-result');
assert.match(b.page.text,/ボルティモアに守備隊が\*\*700名/);
b.click('guide-next');b.step('r9-support');assert.match(b.page.text,/58％以上/);
assert.match(b.page.text,/ボルティモア.*★4.*独立支持率が足りず.*★4/);
b.click('guide-next');b.step('r9-review');b.c.cities.MD_03.politics.independence_support=58;
b.click('guide-back');b.step('r9-support');assert.match(b.page.text,/★4.*確保しています/);assert.doesNotMatch(b.page.text,/足りず/);
assert.match(read('game_start_ui_v0_83_title_bgm.js'),/ラファイエット侯爵[\s\S]*進め方と勝利条件を、[\s\S]*私がご案内しましょうか？/);
console.log('PASS Baltimore fallback, map and exact field highlights, troop minimum');

for(const side of ['PATRIOT','BRITISH']){
 const g=harness(side,7),city=side==='PATRIOT'?'VA_05':'VA_04';
 const resident=side==='PATRIOT'?'ARM_PAT_LEE':'ARM_BRI_DUNMORE';
 const another=side==='PATRIOT'?'ARM_PAT_GREENE':'ARM_BRI_HOWE';
 g.m.field_armies[another].location_city_id=city;
 const summary=g.$('city-army-summary');let expanded=false;
 summary.getAttribute=attr=>attr==='aria-expanded'?String(expanded):null;
 summary.onClick=()=>{expanded=!expanded};
 g.load('tutorial_strategy_v1.js');g.env.BTSStrategyLesson.enable(side);g.flush();
 for(const id of ['map','control','stationed']){g.click('guide-next');g.step('r9-'+id);}
 assert(expanded);assert.equal(g.page.target,'.city-army-row[data-army-id="'+resident+'"]');
 assert.match(g.page.text,side==='PATRIOT'?/チャールズ・リー/:/ダンモア卿/);
 g.flush();assert(expanded);g.click('guide-back');g.step('r9-control');g.click('guide-next');g.step('r9-stationed');
 console.log('PASS named commander in multi-army city',side);
}
