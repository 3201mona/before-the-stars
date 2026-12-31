/* Copyright © 2026 さつまいモナ（satumaimona）. 利用条件: ../LICENSE.txt */
(function () {
  'use strict';
  // This is a companion record, not part of the game save or battle rules.
  // Its campaign seed and faction prevent another campaign inheriting hints.
  const key='before-the-stars/tutorial/battle-r8', $=id=>document.getElementById(id);
  let record=null, active=null;
  try { record=JSON.parse(localStorage.getItem(key)||'null'); } catch {}
  function persist() { try { if(record)localStorage.setItem(key,JSON.stringify(record));else localStorage.removeItem(key); } catch {} }
  function reset() { active?.close(); record=null; persist(); window.BTSStrategyLesson?.reset(); }
  function enable(side) {
    const s=window.__phase2UI.getState();
    if(s.player_faction!==side||!Number.isInteger(s.random?.initial_seed)) return;
    record={side,seed:s.random?.initial_seed,seen:[]}; persist(); window.BTSStrategyLesson?.enable(side);
  }
  function eligible(faction) {
    if(!record||!Array.isArray(record.seen)||record.disabled) return false;
    const s=window.__phase2UI.getState();
    return record.side===faction&&s.player_faction===faction&&record.seed===s.random?.initial_seed&&!s.game_conclusion;
  }
  function lessonPages(kind,ctx) {
    const other=ctx.faction==='PATRIOT'?'王党派':'独立派';
    const page=(id,title,text,target)=>({id:'battle-guide-'+id,title,text,target,chapter:'会戦案内'});
    const result=[];
    const add=(id,title,text,target)=>{if(!record.seen.includes(id))result.push({key:id,page:page(id,title,text,target)});};
    const forces='#battle-forces', actions='.battle-actions';
    // Compare strength only once, but a first defense still has its own decision.
    if(kind==='defense'||kind==='tactics'||kind==='garrison'){
      const intro=ctx.role==='defender'?'むむぅ……敵が攻めて参りましたねぇ。':'ンふぅ……。'+other+'との戦いです、将軍。';
      add('forces','両軍の戦力',intro+'\n両軍の**兵力は合計**、**士気・練度・装備は平均**で示されます。指揮官の力量も見極めましょう。',forces);
    }
    if(kind==='defense'){
      add('defense',ctx.canWithdraw?'迎撃か撤退か':'退路なし・迎撃',ctx.canWithdraw
        ?(record.seen.includes('forces')?'むむぅ……敵が攻めて参りましたねぇ。\n':'')+'十分な戦力があれば迎え撃ちましょう。ですが、時にはあえて退くこともまた戦略です。\nさあ、**迎撃するか、戦わずに撤退するか**、ご決断を。'
        :'むむぅ……どうやら退路がありませんねぇ。こうなれば迎え撃つほかございません。\n将軍、我が軍の力を存分に発揮できる戦闘方針を選びましょう。',
        ctx.canWithdraw?actions:'#battle-primary');
    }
    if(kind==='tactics'){
      add('tactics','戦闘方針の選択','戦闘方針によって敵味方の損害も、戦況の振れ幅も変わります。\n**全面攻撃**は決着を狙い、**通常攻撃**は均衡を取る。**戦線維持**と**持久戦**は兵の温存を重視します。将軍、ご決断を。','.battle-tactics');
    }
    if(kind==='garrison'){
      add('garrison','都市守備戦','ンふぅ……今回は野戦軍ではなく守備隊でございます。\n守備隊は撤退せず、**守備戦**で都市を守りますよぉ。','#battle-stage');
    }
    if(kind==='result'&&!ctx.skipped){
      const opening=['major_victory','victory'].includes(ctx.band)?'お見事ですねぇ、将軍。':
        ['major_defeat','defeat'].includes(ctx.band)?'むむぅ……厳しい結果でございますねぇ。':'さて、戦果を見てみましょうか。';
      add('result','戦闘結果の見方',opening+'\n勝ち負けだけでなく、**どれだけの兵を失い、士気がどう変わったか**も重要です。','.battle-result-grid');
    }
    if((kind==='result'&&ctx.continuing&&!ctx.skipped)||kind==='continuation'){
      if(ctx.canWithdraw){
        add('continuation','戦闘の継続か撤収か','ンふぅ……まだ決着はつきませんでしたねぇ。\n**翌月も戦闘を継続**するなら、援軍を送れるか確かめましょう。**撤収には退路が必要**ですよぉ。',actions);
      }else{
        add('garrison-continuation','守備戦の継続','むむぅ……まだ決着はつきませんでしたねぇ。\n守備隊は現在の士気を引き継ぎ、**翌月も守備戦を継続**するのです。','#battle-primary');
      }
    }
    return result;
  }
  function offer(kind,ctx) {
    const modal=$('battle-modal'), card=modal?.querySelector('.battle-card');
    if(!card||modal.hidden) return;
    // Native battle has priority even if its tutorial has already been read.
    // Synchronous handoff is required before checking for an existing guide.
    window.BTSStrategyLesson?.yieldForBattle?.();
    if(active||$('bts-guide')||!eligible(ctx.faction)||!window.BTSTutorial?.createView) return;
    const pages=lessonPages(kind,ctx);
    if(!pages.length)return;
    const view=window.BTSTutorial.createView();
    const events=new AbortController(), opts={signal:events.signal};
    const initialScroll=card.scrollTop;
    let index=0,confirming=false,frame=0,done=false;
    function render(draw){
      if(done)return;
      try{draw();}catch(error){close();console.warn('Battle tutorial closed',error);}
    }
    const relayout=()=>{if(!frame&&!done)frame=requestAnimationFrame(()=>{frame=0;render(()=>view.layout());});};
    const resize=new ResizeObserver(relayout);
    // A report can cover the native control. Keep the same unread page until it closes.
    function sync(){
      if(modal.hidden)return close();
      if(window.__eventNotificationUI?.isOpen?.())view.root.close();
      else show();
    }
    const hidden=new MutationObserver(sync);
    function close(){
      if(done)return;
      done=true; events.abort(); resize.disconnect(); hidden.disconnect(); cancelAnimationFrame(frame);
      view.root.close();view.root.remove();
      modal.classList.remove('bts-battle-teaching');modal.style.removeProperty('--bts-guide-space');
      card.scrollTop=initialScroll;
      active=null;
      if(!modal.hidden)$('battle-primary')?.focus({preventScroll:true});
    }
    active={close};
    const show=()=>render(()=>{
      const entry=pages[index];
      view.paint(confirming?{id:'exit',chapter:'会戦案内',title:'案内を終了しますか？',text:'これからの戦闘案内を終了します。戦況や選択した内容はそのまま残ります。'}:entry.page,1,1,confirming);
      // No action is chosen by the guide. All available native decisions
      // remain available once the explanation is acknowledged.
      if(!confirming)$('guide-next').textContent='了解';
    });
    function confirmExit(){confirming=!confirming;show();}
    view.root.addEventListener('click',e=>{
      if(e.detail>1)return;
      if(e.target.id==='guide-exit'||e.target.id==='guide-back')return confirmExit();
      if(e.target.id!=='guide-next')return;
      if(confirming){record.disabled=true;persist();return close();}
      const id=pages[index].key;
      if(!record.seen.includes(id))record.seen.push(id);
      persist();
      if(++index<pages.length)show();else close();
    },opts);
    view.root.addEventListener('cancel',e=>{e.preventDefault();confirmExit();},opts);
    window.addEventListener('resize',relayout,opts);
    window.addEventListener('pagehide',close,opts);
    for(const el of [modal,$('event-notification-modal'),$('major-event-modal')]){
      if(el)hidden.observe(el,{attributeFilter:['hidden']});
    }
    resize.observe(view.panel);
    sync();
  }
  window.BTSBattleLesson={enable,reset,offer};
})();
