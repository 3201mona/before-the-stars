/* Copyright © 2026 さつまいモナ（satumaimona）. 利用条件: ../LICENSE.txt */
(function(){
'use strict';
const $=id=>document.getElementById(id), visible=e=>!!e?.getClientRects().length;
const key='before-the-stars/tutorial/strategy-r9'; let record=null, active=null, interrupted=null;
try{record=JSON.parse(localStorage.getItem(key)||'null');}catch{}
function save(){try{if(record)localStorage.setItem(key,JSON.stringify(record));else localStorage.removeItem(key);}catch{}}
function reset(){active?.close();interrupted=null;record=null;save();}
function enable(side){active?.close();interrupted=null;const s=window.__phase2UI.getState();record={side,seed:s.random.initial_seed,done:[]};save();}
const read=()=>window.__phase2UI.getState(), cities=()=>window.__cityCommandUI.getState();
const P=()=>window.PoliticalPhaseEngine, C=()=>window.POLITICAL_PHASE_CONFIG, E=()=>window.ArmyPhase2Engine, F=()=>window.PHASE2_CONFIG;
// The opponent UI deliberately keeps current_faction on the player during some
// actions. Check its actual execution flag, and give native windows priority.
const exclusiveWindows=['battle-modal','field-army-modal','field-army-formation','army-action-confirm','opening-modal','opening-confirm-screen','opening-sequence-screen','major-event-modal','naval-operation-modal','stockpile-aid-modal','civil-action-modal','city-navigation-modal','official-save-dialog','proposal-detail-modal','political-close-confirm-modal','abandonment-confirm-modal','patriot-turn','royalist-turn'];
const reportWindows=['event-notification-modal','adjutant-notice-modal','routine-order-confirm'];
function busy(kind,allowReports=false,allowOpinion=false){
 if(window.__opponentAiTurnUI?.isRunning?.()||exclusiveWindows.some(id=>visible($(id))))return true;
 if(!allowReports&&(window.__eventNotificationUI?.isOpen?.()||reportWindows.some(id=>visible($(id)))))return true;
 if(!allowOpinion&&visible($('opinion-command-modal')))return true;
 return kind!=='council'&&visible($('political-phase-modal'));
}
function matches(check,s,kind){
 return check&&check.kind===kind&&check.side===s.player_faction&&check.seed===s.random?.initial_seed&&check.month===s.calendar.month&&check.year===s.calendar.year&&check.baseline<=s.next_action_sequence;
}
function actionsSince(s,baseline,id,type){
 return s.action_log.filter(a=>a.sequence>=baseline&&a.faction===s.player_faction&&a.city_id===id&&a.month===s.calendar.month&&a.year===s.calendar.year&&a.type===type);
}
function stateGA(c){return P().stateSummaries(c,C()).find(x=>x.colony_id==='GA');}
function garrisonPlan(s,c,id){
 if(E().militaryStatus(s,id).control!==s.player_faction||Object.values(s.battles||{}).some(b=>b.city_id===id&&['active','awaiting_tactic','awaiting_continuation'].includes(b.status)))return 0;
 const copy=JSON.parse(JSON.stringify(s));copy.city_logistics[id].material_stock=c.cities[id].stockpile.MATERIALS;
 // Teach a 700-man order, keeping the existing total cap and half-stock safeguard.
 for(let n=Math.floor(Math.min(700,1000-s.garrisons[id].manpower,c.cities[id].stockpile.MATERIALS/2)/100)*100;n>=100;n-=100){try{E().formGarrison(copy,id,s.player_faction,n,F());return n;}catch{}}
 return 0;
}
function opinionPlan(s,c,id,max=2){let m=s,cs=c;for(let n=0;n<=max;n++){if(stateGA(cs).vote==='BRITISH')return n;if(n===max)break;try{const out=E().executeOpinionCampaign(m,cs,id,'LARGE',F(),null);m=out.state;cs=out.city_state;}catch{break;}}return -1;}
function start(kind,s,resume){
 const side=s.player_faction, seed=s.random?.initial_seed, year=s.calendar.year, month=s.calendar.month, c=cities(), preferred=side==='PATRIOT'?'VA_05':'VA_04', southern=Object.values(s.field_armies).find(a=>a.faction===side&&a.commander_id===(side==='PATRIOT'?'CMD_PAT_LEE':'CMD_BRI_DUNMORE')&&!a.battle_id&&a.manpower>0), candidate=kind==='garrison'?(garrisonPlan(s,c,preferred)?preferred:(southern&&garrisonPlan(s,c,southern.location_city_id)?southern.location_city_id:preferred)):Object.values(c.cities).find(x=>x.city_name==='サバンナ')?.city_id;
 // If an order already succeeded before interruption, never demand it again.
 const baseline=resume?.baseline??s.next_action_sequence;
 const formed=kind==='garrison'&&resume&&actionsSince(s,baseline,resume.id,'GARRISON_FORMED').length>0;
 const id=formed?resume.id:candidate;
 const carried=kind==='opinion'&&resume?actionsSince(s,baseline,id,'OPINION_CAMPAIGN_EXECUTED').length:0;
 const view=window.BTSTutorial.createView(), events=new AbortController(), opts={signal:events.signal};
 let phase=formed||carried?'result':'intro',page,closed=false,confirming=false,completed=carried,returnPage;
 const name=c.cities[id]?.city_name||'', amount=kind==='garrison'?garrisonPlan(s,c,id):0;
 const region=['ME','NH','MA','RI','CT'].includes(c.cities[id]?.state_id)?'北部': ['NY','NJ','PA','DE','MD'].includes(c.cities[id]?.state_id)?'中部':'南部';
 const min=C().city_star_qualification.minimum_effective_garrison;
 const garrisonPages=['intro','map','control','stationed','garrison-explain','work','result','support','review','recap','farewell'];
 const chapter=kind==='council'?'州票実習':'指令実習';
 function close(){if(closed)return;closed=true;events.abort();view.root.close();view.root.remove();if($('garrison-troops'))delete $('garrison-troops').dataset.btsSuggested;active=null;}
 // Store only a session-local checkpoint. Closing the dialog also aborts its
 // capture listeners, freeing the native modal immediately.
 function suspend(){
  if(closed)return;
  interrupted={kind,id,side,seed,year,month,baseline};
  close();
 }
 function pauseIfBusy(){
  if(closed)return true;
  const m=read();
  if(m.player_faction!==side||m.random?.initial_seed!==seed){interrupted=null;close();return true;}
  if(m.game_conclusion||m.calendar.month!==month||m.calendar.year!==year){finish();return true;}
  const ownFlow=!confirming&&['work','result'].includes(phase);
  if(m.current_faction!==side||busy(kind,ownFlow,ownFlow&&kind==='opinion')){suspend();return true;}
  return false;
 }
 active={close,suspend};
 function finish(){interrupted=null;if(record&&!record.done.includes(kind))record.done.push(kind);save();close();}
 function show(id,title,text,target,action=false,compact=false,cancel,alternate,end=false){const stage=garrisonPages.indexOf(phase);
 const numbered=kind==='garrison'&&stage>=0;
 const pageNo=stage===5?(id==='garrison-input'?7:id==='confirm'?8:6):stage>=6?stage+3:stage+1;
 const progress=numbered&&!['event-report','report'].includes(id)?pageNo+' / '+(garrisonPages.length+2):kind==='opinion'&&phase!=='end'?(phase==='intro'?'1 / 3':phase==='detail'||phase==='result'?'2 / 3':'3 / 3'):'';
 const back=!['event-report','report'].includes(id) && (numbered&&stage>0&&phase!=='result' || !end&&kind==='opinion'&&phase==='work');
 const next={id:'r9-'+id,title,text,target,action,compact,cancel,alternate,end,chapter,progress,back};
 if(id==='garrison')next.hint='「守備隊編成」ボタンを押してください。';
 if(id==='opinion')next.hint='「世論工作」を押してください。';
 if(kind==='garrison'&&['intro','map'].includes(id)&&c.cities[candidate]){
  next.mapCity='#unit-'+CSS.escape(candidate);next.starTarget='#phase2-strategic-stars';
 }
 if(page?.id===next.id&&page.target===target)return;page=next;view.paint(page,1,1,false);}
 const explain=(id,title,text,target,end=false)=>show(id,title,text,target,false,false,null,null,end);
 const act=(id,title,target,cancel,alternate)=>show(id,title,'',target,true,true,cancel,alternate);
 const unavailable=()=>{phase='end';explain('unavailable','実習はここまで','むむぅ……今は実習に適した状況ではございませんねぇ。無理に命令を出す必要はありませんよぉ。通常の指令に戻りましょう。',null,true);};
 function sync(){if(closed)return;const m=read(),cs=cities();if(m.player_faction!==side||m.random?.initial_seed!==seed){interrupted=null;return close();}if(m.game_conclusion||m.calendar.month!==month||m.calendar.year!==year)return finish();
 if(pauseIfBusy()||confirming)return;
 if(kind==='council'){if(!visible($('political-phase-modal')))return finish();return explain('council','州票と議会','ンふぅ……現在の州票は**'+P().voteTally(cs,C()).BRITISH+'票**ですねぇ。議案には必要な州票数があり、外国介入に関わる議案もございます。州票が増えれば、議会で打てる手も広がりますからねぇ。','#pv-votes',true);}
 const records=m.action_log.filter(a=>a.sequence>=baseline&&a.faction===side&&a.city_id===id&&a.month===month&&a.year===year);
 if(phase==='work'&&kind==='garrison'&&records.some(a=>a.type==='GARRISON_FORMED'))phase='result';
 if(phase==='work'&&kind==='opinion'){const n=records.filter(a=>a.type==='OPINION_CAMPAIGN_EXECUTED').length;if(n>completed){completed=n;phase='result';}}
 if(phase!=='end'&&visible($('event-notification-modal')))return act('event-report','通常の報告を確認してください','#event-notification-confirm');
 if(phase!=='end'&&visible($('adjutant-notice-modal')))return act('report','通常の報告を確認してください','#adjutant-notice-confirm');
 if(phase!=='end'&&visible($('routine-order-confirm')))return act('confirm','費用と内容を確認して実行、または取消', $('routine-order-execute').disabled?'#routine-order-cancel':'#routine-order-execute','#routine-order-cancel');
 if(phase==='end')return;
 if(phase==='intro')return explain('intro',kind==='garrison'?'戦略支配とは':'州票とは',kind==='garrison'?'ンふぅ……将軍、こちらが我らの**戦略支配の★**です。**★100**で勝利でしたねぇ。では、地図のこの都市を例に見てみましょう。':'ンふぅ……将軍、州票は軍事支配とは別に、州内の都市の支持率を人口で加重平均して決まります。王党派は州の独立支持率が**40%未満**になると1票を得られます。',kind==='garrison'?'#phase2-strategic-stars':null);
 if(kind==='garrison'&&phase==='map')return explain('map',name+'の位置','地図上のこちら、**'+region+'地域の'+name+'**です。ここで都市の支配について学びましょう。','#unit-'+id);
 if(kind==='garrison'&&phase==='control')return explain('control',name+'の軍事支配','都市情報の**軍事支配**をご覧ください。こちらが、現在この都市を軍事的に支配している陣営です。','label:has(> #city-control)');
 if(kind==='garrison'&&phase==='stationed'){
  const status=E().militaryStatus(m,id), faction=side==='PATRIOT'?'独立派':'王党派';
  const present=Object.values(m.field_armies).filter(a=>a.faction===side&&a.location_city_id===id&&a.manpower>0&&
   (!a.battle_id||!['active','awaiting_tactic','awaiting_continuation'].includes(m.battles?.[a.battle_id]?.status)));
  const army=present.find(a=>a.id===southern?.id)||present[0];
  if(status.control!==side||status.active_battle)return explain('stationed','現在の戦況','むむぅ……今は'+name+'を安定して軍事支配できる状況ではありませんねぇ。','label:has(> #city-control)');
  if(army){
   const commander=m.commanders[army.commander_id], summary=$('city-army-summary');
   const selector='.city-army-row[data-army-id="'+CSS.escape(army.id)+'"]';
   // Single commander: the summary itself opens their detail, so never click it.
   if(summary?.getAttribute?.('aria-expanded')==='false'&&document.querySelector(selector))summary.click();
   const target=summary?.getAttribute?.('aria-expanded')==='true'&&visible(document.querySelector(selector))?selector:'#city-army-summary';
   return explain('stationed','駐留中の将軍',name+'には、'+faction+'の**'+commander.name+'**が部隊を率いて駐留しています。だから、ここを**軍事支配**できているのです。',target);
  }
  if(status.effective_garrison)return explain('stationed','駐留中の守備隊','ここでは我らの**守備隊**が軍事支配を維持しています。','#city-garrison');
  return explain('stationed','出撃中の部隊','我らの部隊は出撃中です。今はまだ、出撃前の軍事支配が続いています。','label:has(> #city-control)');
 }
 if(kind==='garrison'&&phase==='support'){
 const star=P().strategicStars(cs,m,C()).cities.find(x=>x.city_id===id);
 const limit=side==='PATRIOT'?C().city_star_qualification.patriot_support_min+'％以上':C().city_star_qualification.british_support_max+'％以下';
 const value='**★'+star.stars+'**';
 const outcome=star.owner===side?'今は我らが'+value+'を確保していますねぇ。':
  (side==='PATRIOT'?'今は独立支持率が足りず、':'今は独立支持率が高すぎて、')+'まだ'+value+'を確保できていません。';
 return explain('support','独立支持率と戦略支配','部隊や守備隊がいれば軍事支配はできますが、勝利条件の「**戦略支配**」には、こちらの「**独立支持率**」も大事です。\n軍事支配した都市の独立支持率が**'+limit+'**であることが必要なのです。\n'+name+'を戦略支配したときの価値は'+value+'。'+outcome,'label:has(> #city-support)');}
 if(kind==='garrison'&&phase==='review')return explain('review','戦略支配をおさらい','難しいですねぇ。ですが、勝利のために大事なことなのです。\n「**戻る**」を押せば、もう一度確認できますよぉ。',null);
 if(kind==='garrison'&&phase==='recap')return explain('recap','戦略支配の条件','守備隊が**'+min+'名以上**残れば、野戦軍が離れても軍事支配を維持できます。\nただし**戦略支配★を獲得するには民衆の支持も必要**ですからねぇ。大事なことなのでもう一度言っておきますよぉ。お忘れなく。','#phase2-strategic-stars');
 if(kind==='garrison'&&phase==='farewell')return explain('farewell','将軍の未来に栄光を','これで私からのチュートリアルは一通り終わりました。\n今回学んだことが活かされ、将軍の未来に栄光のあらんことをお祈りしております。',null,true);
 if(kind==='garrison'&&phase==='garrison-explain')return explain('garrison-explain','守備隊の役割','都市に味方の野戦軍が駐留していなくても、**'+min+'名以上の守備隊**を置いておけば軍事支配を維持できますよぉ。','#city-garrison');
 if(phase==='detail')return explain('detail','ジョージア州の世論','現在の州世論と州票をご覧ください。人口の多い都市ほど、州全体の世論を大きく動かせますからねぇ。','#state-info');
 if(phase==='work'){
 if(kind==='garrison'){
 if(!amount||!garrisonPlan(m,cs,id))return unavailable();
 if(visible(document.querySelector('.garrison-command'))){if(!$('garrison-troops').dataset.btsSuggested){$('garrison-troops').dataset.btsSuggested='1';$('garrison-troops').value=String(amount);$('garrison-troops').dispatchEvent(new Event('input',{bubbles:true}));}return act('garrison-input','人数・費用・備蓄を確かめて「確認」を押してください。','#garrison-confirm','#garrison-close','#garrison-troops');}
 delete $('garrison-troops').dataset.btsSuggested;
 if(!visible($('garrison-command-global')))return act('military','軍事指令を開きましょう','[data-command-category="military"]');
 if($('garrison-command-global').disabled)return unavailable();
 return show('garrison','守備隊を編成','それでは今回は都市防衛のために守備隊を**'+amount+'名**編成してみましょう。\n編成時の費用や備蓄の確認も大事です。','#garrison-command-global',true);
 }
 if(stateGA(cs).vote==='BRITISH'){phase='end';page=null;document.querySelector('[data-info-tab="state"]').click();return explain('vote','州票獲得','おおっ！ ジョージア州は我らを支持していますよぉ。次の議会で州票を確認しましょう。','#state-vote',true);}
 if(completed>=2||opinionPlan(m,cs,id,2-completed)<0)return unavailable();
 if(visible($('opinion-command-modal'))){const large=document.querySelector('[data-opinion-tier="LARGE"]');const none=$('opinion-commander-list').lastElementChild;if(!none.classList.contains('active'))return act('none','指揮官なしを選びましょう','#opinion-commander-list button:last-child','#opinion-cancel');if(!large.classList.contains('active'))return act('large','大規模工作（軍資金700）を選びましょう','[data-opinion-tier="LARGE"]','#opinion-cancel');return act('opinion-confirm','支持率の変化を確認しましょう','#opinion-execute','#opinion-cancel');}
 if(!visible(document.querySelector('[data-command="OPINION"]')))return act('civil','民政指令を開きましょう','[data-command-category="civil"]');
 return show('opinion','サバンナで世論工作','軍事支配がなくても世論工作はできますよぉ。**大規模工作**を行ってみましょう。','[data-command="OPINION"]',true);
 }
 if(phase==='result'){
 if(kind==='garrison'){if(E().militaryStatus(m,id).control!==side||!m.garrisons[id].manpower)return unavailable();return explain('garrison-result','守備隊編成完了','これで'+name+'に守備隊が**'+m.garrisons[id].manpower.toLocaleString('ja-JP')+'名**配備されました。\n守備隊が**'+min+'名以上**いれば、野戦部隊が都市から移動しても、軍事支配は継続されます。','#city-garrison');}
 const ga=stateGA(cs);if(ga.vote==='BRITISH'){phase='end';page=null;document.querySelector('[data-info-tab="state"]').click();return explain('vote','州票獲得','おおっ！ ジョージア州が我らを支持しましたねぇ。州票を獲得しました。次の議会が楽しみですねぇ。','#state-vote',true);}
 return explain('opinion-result','工作の成果','サバンナの独立支持率は**'+cs.cities[id].politics.independence_support+'%**、州全体は**'+ga.opinion+'%**ですねぇ。まだ州票には届いていません。次の工作が可能か確認しましょう。','#city-support');
 }
 }
 function selectTarget(tab){window.__cityCommandUI.selectCity(id);document.querySelector('[data-info-tab="'+tab+'"]').click();}
 function next(){
 if(confirming||phase==='end'||phase==='farewell'||kind==='council')return finish();
 if(phase==='intro'){
 if(!id)return unavailable();
 if(kind==='garrison'){phase='map';selectTarget('city');}
 else{selectTarget('state');phase='detail';}
 }else if(kind==='garrison'&&garrisonPages.includes(phase)){
 const n=garrisonPages.indexOf(phase);if(n<garrisonPages.length-1)phase=garrisonPages[n+1];
 }else if(phase==='detail'||phase==='result'){document.querySelector('[data-info-tab="city"]').click();phase='work';}
 page=null;sync();}
 function back(){
 if(confirming){confirming=false;page=null;if(phase==='end'){page=returnPage;view.paint(page,1,1,false);}else sync();return;}
 if(!page?.back)return;
 const cancel=page.cancel&&document.querySelector(page.cancel);
 if(visible(cancel)){cancel.click();return;}
 if(kind==='garrison'){const n=garrisonPages.indexOf(phase);if(n>0)phase=garrisonPages[n-1];}
 else if(kind==='opinion'&&phase==='work'){phase=completed?'result':'detail';if(!completed){page=null;document.querySelector('[data-info-tab="state"]').click();}}
 page=null;sync();
 }
 function exit(){returnPage=page;confirming=true;view.paint({id:'exit',chapter,title:'案内を終了しますか？',text:'実行済みの命令はそのまま残ります。'},1,1,true);}
 view.root.addEventListener('click',e=>{if(e.detail>1||pauseIfBusy())return;if(e.target.id==='guide-next')next();else if(['guide-exit','guide-leave'].includes(e.target.id))exit();else if(['guide-back','guide-strip-back'].includes(e.target.id))back();},opts);
 view.root.addEventListener('cancel',e=>{e.preventDefault();if(!pauseIfBusy())exit();},opts);
 window.addEventListener('click',e=>{if(pauseIfBusy()||confirming||!page?.action||view.root.contains(e.target))return;if([page.target,page.cancel,page.alternate].some(q=>q&&document.querySelector(q)?.contains(e.target)))return;e.preventDefault();e.stopImmediatePropagation();}, {...opts,capture:true});
 window.addEventListener('pagehide',close,opts);
 let pendingLayout=0;
 const liveLayout=()=>!closed&&!confirming&&(page?.mapCity||page?.compact);
 function scheduleLayout(){
  if(!liveLayout()||pendingLayout)return;
  pendingLayout=requestAnimationFrame(()=>{pendingLayout=0;if(liveLayout())view.layout();});
 }
 // The typewriter grows the centered order card, moving even fixed-size buttons.
 // Measure again before paint, without re-entering the step or replaying its sweep.
 const sheetResize=new ResizeObserver(()=>{if(liveLayout()&&page.compact)view.layout();});
 for(const key of [...reportWindows,'opinion-command-modal']){
  const sheet=$(key)?.querySelector('section');
  if(sheet)sheetResize.observe(sheet);
 }
 const message=$('routine-order-message');
 if(message)sheetResize.observe(message);
 events.signal.addEventListener('abort',()=>sheetResize.disconnect());
 window.addEventListener('scroll',scheduleLayout,{...opts,capture:true,passive:true});
 events.signal.addEventListener('abort',()=>cancelAnimationFrame(pendingLayout));window.addEventListener('resize',()=>view.layout(),opts);window.addEventListener('keydown',e=>{if(pauseIfBusy())return;if(e.key==='Escape'&&!confirming){e.preventDefault();e.stopImmediatePropagation();exit();return;}if(page?.action&&['Enter',' '].includes(e.key)&&!view.root.contains(e.target)&&![page.target,page.cancel,page.alternate].some(q=>q&&document.querySelector(q)?.contains(e.target))){e.preventDefault();e.stopImmediatePropagation();}}, {...opts,capture:true});
 // hidden changes are observed before the next user event, including modal
 // battle openings whose first lesson waits for the speech animation.
 const watcher=new MutationObserver(()=>{if(!closed)pauseIfBusy();});
 for(const modalId of [...exclusiveWindows,...reportWindows,'political-phase-modal','opinion-command-modal']){
  const node=$(modalId);if(node)watcher.observe(node,{attributes:true,attributeFilter:['hidden','open','style','class']});
 }
 events.signal.addEventListener('abort',()=>watcher.disconnect());
 if(formed||carried)selectTarget('city');
 const timer=setInterval(()=>{try{sync();}catch(e){console.warn('Strategy tutorial closed',e);finish();}},180);events.signal.addEventListener('abort',()=>clearInterval(timer));sync();
}
function tick(){
 if(active||!record||!window.BTSTutorial||$('bts-guide')||!window.__phase2UI||!window.__cityCommandUI)return;
 const s=read();
 if(s.player_faction!==record.side||s.random?.initial_seed!==record.seed||s.calendar.year!==1775||s.game_conclusion)return;
 const month=s.calendar.month;let kind=null;
 if(s.runtime_flow_phase==='COMMAND'&&month===7)kind='garrison';
 if(s.runtime_flow_phase==='COMMAND'&&month===8&&record.side==='BRITISH')kind='opinion';
 if(s.runtime_flow_phase==='POLITICAL'&&month===9&&record.side==='BRITISH'&&visible($('political-phase-modal')))kind='council';
 if(interrupted&&!matches(interrupted,s,kind))interrupted=null;
 if(!kind||record.done.includes(kind)||s.current_faction!==record.side||busy(kind))return;
 const resume=interrupted;interrupted=null;start(kind,s,resume);
}
 setInterval(()=>{try{tick();}catch(e){console.warn('Strategy tutorial closed',e);if(active){active.close();const s=read();const k=s.calendar.month===7?'garrison':s.calendar.month===8?'opinion':'council';if(record&&!record.done.includes(k)){record.done.push(k);save();}}}},350);
 window.BTSStrategyLesson={enable,reset,garrisonPlan,opinionPlan,yieldForBattle:()=>active?.suspend()};
})();
