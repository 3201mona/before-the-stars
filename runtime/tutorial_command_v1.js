/* Copyright © 2026 さつまいモナ（satumaimona）. 利用条件: ../LICENSE.txt */
(function () {
  'use strict';
  const $=id=>document.getElementById(id);
  const visible=el=>!!el?.getClientRects().length;
  const node=selector=>selector&&document.querySelector(selector);
  const marker=id=>'.field-army-marker[data-army-id="'+CSS.escape(id)+'"]';
  const fmt=n=>Number(n).toLocaleString('ja-JP');
  const count= (s,side)=>s.factions[side].commands_remaining;
  const valid=(s,side)=>s.player_faction===side&&s.current_faction===side&&
    s.calendar.year===1775&&s.calendar.month===6&&s.runtime_flow_phase==='COMMAND'&&!s.game_conclusion;

  function start(side,createView) {
    const read=()=>window.__phase2UI.getState();
    const initial=read();
    if (!valid(initial,side)) return;
    const own=Object.values(initial.field_armies).filter(a=>a.faction===side&&!a.acted_this_month&&!a.battle_id);
    const chief=own.find(a=>initial.commanders[a.commander_id].role==='総司令官');
    // The second lesson deliberately uses a different general and city,
    // avoiding the crowded Boston flags and the already-acted chief.
    const preferred=side==='PATRIOT'?'CMD_PAT_WARD':'CMD_BRI_DUNMORE';
    const second=own.find(a=>a!==chief&&a.commander_id===preferred) ||
      own.find(a=>a!==chief&&a.location_city_id!==chief?.location_city_id) ||
      own.find(a=>a!==chief);
    const formationSite=side==='PATRIOT'?chief:second;
    const name=a=>initial.commanders[a.commander_id].name;
    const city=a=>window.CITY_COMMAND_DATA.cities[a.location_city_id].city_name;
    const armyModal=$('field-army-modal'), formation=$('field-army-formation');
    const routine=$('routine-order-confirm'), report=$('adjutant-notice-modal');
    const view=createView(), events=new AbortController(), opts={signal:events.signal};
    const capture={...opts,capture:true};
    let phase='intro', page, confirming=false, frame=0, finished=false;
    let recruitment, training, formed, selectedMarker=null;
    const beginning=initial.next_action_sequence;
    const resize=new ResizeObserver(schedule);
    const changes=new MutationObserver(schedule);
    const history=s=>s.action_log.filter(a=>a.sequence>=beginning&&a.year===1775&&a.month===6&&a.faction===side);
    const detail=(id,title,text,target,progress)=>({id,title,text,target,progress});
    const action=(id,title,text,target,progress,extra={})=>({...detail(id,title,text,target,progress),action:true,...extra});
    const compact=(id,title,target,cancel,alternate)=>action(id,title,'',target,'',{compact:true,cancel,alternate});
    function close() {
      if (finished) return;
      finished=true;
      events.abort(); changes.disconnect(); resize.disconnect(); cancelAnimationFrame(frame);
      clearMarker();
      view.root.close(); view.root.remove();
    }
    function clearMarker() {
      if (!selectedMarker) return;
      selectedMarker.removeAttribute('data-bts-tutorial-target');
      selectedMarker.removeAttribute('tabindex');
      selectedMarker=null;
    }
    function show(next,force=false) {
      if (finished) return;
      if (!force && page?.id===next.id && page?.target===next.target &&
          (!page.target?.startsWith('.field-army-marker') || selectedMarker===node(page.target))) {
        view.layout(); return;
      }
      clearMarker();
      const nav={
        'cmd-count':['1 / 4',false],'cmd-chief':['2 / 4',true],'cmd-recruit':['3 / 4',true],
        'cmd-second':['1 / 3',false],'cmd-train':['2 / 3',true],
        'cmd-form-map':['1 / 4',false],'cmd-form':['2 / 4',true],'cmd-reserve':['3 / 4',true],
        'cmd-form-blocked':['3 / 4',true],'cmd-order-confirm':[phase==='recruit'?'4 / 4':phase==='train'?'3 / 3':'4 / 4',true],
        'cmd-formed':['1 / 4',false],'cmd-zero':['2 / 4',true],
        'cmd-end':['3 / 4',true],'cmd-end-confirm':['4 / 4',true]
      }[next.id];
      page={...next,chapter:'指令実習',...(nav?{progress:nav[0],back:nav[1]}:{})};
      if (page.action&&page.target?.startsWith('.field-army-marker')) {
        selectedMarker=node(page.target);
        if(selectedMarker) {
          selectedMarker.setAttribute('data-bts-tutorial-target','');
          selectedMarker.setAttribute('tabindex','0');
        }
      }
      view.paint(page,1,1,false);
    }
    function unavailable(text) {
      phase='unavailable';
      show({id:'cmd-unavailable',title:'ここで案内を終了します',end:true,
        text:(text||'今はご案内した操作ができません。')+' 現在の戦況はそのまま残ります。'});
    }
    function schedule() {
      if (finished||frame) return;
      frame=requestAnimationFrame(()=>{
        frame=0;
        if (finished||confirming) return;
        try { sync(); }
        catch(error) { console.warn('Tutorial closed',error); close(); }
      });
    }
    // Observe completion from authoritative action records and command budget,
    // not button presses. Native confirmations, costs and random rolls remain untouched.
    function sync() {
      const s=read();
      if (!valid(s,side)) return close();
      if (phase==='unavailable') return view.layout();
      const records=history(s), remaining=count(s,side);
      if (phase==='recruit') {
        const result=records.find(a=>a.type==='ARMY_IMPROVED'&&a.improvement==='REGULAR_RECRUITMENT'&&a.army_id===chief.id);
        if (result&&remaining===2&&!visible(routine)) { recruitment=result; phase='recruit-result'; }
        else if (remaining!==3) return unavailable();
      }
      if (phase==='train') {
        const result=records.find(a=>a.type==='ARMY_IMPROVED'&&a.improvement==='TRAINING'&&a.army_id===second.id);
        if (result&&remaining===1&&!visible(routine)) { training=result; phase='train-result'; }
        else if (remaining!==2) return unavailable();
      }
      if (phase==='form') {
        const result=records.find(a=>a.type==='FIELD_ARMY_FORMED'&&a.city_id===formationSite.location_city_id);
        if (result&&remaining===0&&!visible(routine)) { formed=result; phase='formed'; }
        else if (remaining!==1) return unavailable();
      }
      // Preserve the original adjutant/commander portrait, forecast and
      // confirmation controls. Only the small R6-style guide strip is present.
      if (visible(report)) return show(compact('cmd-report','報告を読み「確認」を押してください','#adjutant-notice-confirm'));
      if (visible(routine)) {
        const execute=$('routine-order-execute');
        if (execute.disabled||!visible(execute))
          return show(compact('cmd-blocked','実行できません。内容を確認して「取消」してください','#routine-order-cancel'));
        return show(compact(phase==='end'?'cmd-end-confirm':'cmd-order-confirm',
          phase==='end'?'今月の行動を終了するには「実行」':'内容を確認して「実行」を押してください',
          '#routine-order-execute','#routine-order-cancel'));
      }
      switch (phase) {
        case 'intro':
          return show(detail('cmd-count','毎月のコマンド',
            'それでは実際に都市や部隊に命令を出していきますよぉ、将軍。\n毎月使えるコマンドは**3回**。命令を実行すると1回分を消費します。まずは部隊を強くしてみましょう。',
            '#phase2-current','6月'));
        case 'recruit':
          if (visible(armyModal)) return show(compact('cmd-recruit','部隊コマンドの「通常募兵」を押してください',
            '[data-army-action="REGULAR_RECRUITMENT"]','#army-modal-close'));
          return show(action('cmd-chief','第1命令：通常募兵',
            '**'+city(chief)+'**に駐屯している**'+name(chief)+'**が総司令官、あなたですねぇ。\nまずは'+(side==='PATRIOT'?'ワシントン':'ゲージ')+'の部隊の兵を増やしてみましょう。地図上の部隊の旗を押してみましょう。',marker(chief.id),'2 / 4',{hint:'地図上の部隊の旗をタップ／クリック'}));
        case 'recruit-result': {
          const p=recruitment.preview;
          return show(detail('cmd-recruit-result','募兵が完了しました',
            (side==='PATRIOT'?'さすがは人望のお厚い将軍、お見事です。':'お見事です、将軍。')+'兵数が**'+fmt(p.after.manpower-p.before.manpower)+'名増えました**。\n募兵数は将軍の**人望**と都市の**民衆協力度**次第。**補給**に長ければ軍資金も物資も節約できます。新兵が加わると練度も変わりますよぉ。残り**2コマンド**です。',
            visible(armyModal)?'#army-manpower':'#phase2-current','1 / 3'));
        }
        case 'recruit-close':
          if (visible(armyModal)) return show(compact('cmd-recruit-close','部隊詳細を「閉じる」で戻りましょう','#army-modal-close'));
          phase='train'; return sync();
        case 'train':
          if (visible(armyModal)) return show(compact('cmd-train','部隊コマンドの「訓練」を押してください',
            '[data-army-action="TRAINING"]','#army-modal-close'));
          return show(action('cmd-second','第2命令：訓練',
            '行動済みの部隊には今月もう命令できません。次は別の部隊です。\n**'+city(second)+'**の**'+name(second)+'**の旗を押し、訓練で練度と士気を高めましょう。',marker(second.id),'1 / 3',{hint:'地図上の部隊の旗をタップ／クリック'}));
        case 'train-result': {
          const p=training.preview;
          return show(detail('cmd-train-result','訓練が完了しました',
            '練度が**'+p.before.training+' → '+p.after.training+'**、士気が**'+p.before.morale+' → '+p.after.morale+'**になりました。\n残りは**1コマンド**。最後に**新しい軍を編成**いたしましょう。',
            visible(armyModal)?'#army-training':'#phase2-current','2 / 3'));
        }
        case 'city':
          if (visible(armyModal)) return show(compact('cmd-city','部隊詳細を閉じて地図に戻りましょう','#army-modal-close'));
          phase='form-map'; return sync();
        case 'form-map':
          return show(detail('cmd-form-map','第3命令：部隊新規編成',
            '**'+city(formationSite)+'**に**新しい軍を編成**しましょう。'+(side==='PATRIOT'?'ウスターの守りを強くしておきたいですねぇ。':'ノーフォークの守りを強くしておきたいですねぇ。')+'\n地図上のこちらの都市です。',
            '#unit-'+formationSite.location_city_id,'1 / 4'));
        case 'form':
          if (visible(formation)) {
            const confirm=$('field-army-formation-confirm');
            if (confirm.disabled) return show(compact('cmd-form-blocked','編成できません。予備役を選び直すか取消してください',
              '#field-army-formation-commander','#field-army-formation-close'));
            return show(compact('cmd-reserve','予備役指揮官を選び、必要軍資金と新設兵力を確認して「編成」',
              '#field-army-formation-confirm','#field-army-formation-close','#field-army-formation-commander'));
          }
          if (window.__cityCommandUI.getSelection().selectedId!==formationSite.location_city_id) window.__cityCommandUI.selectCity(formationSite.location_city_id);
          if ($('field-army-formation-global').disabled) return unavailable();
          return show(action('cmd-form','第3命令：部隊新規編成',
            '**'+city(formationSite)+'**は味方の軍事支配都市です。予備役の指揮官を迎えて新軍を作れます。\n都市の軍事指令から「**部隊新規編成**」を押しましょう。',
            '#field-army-formation-global','2 / 4',{hint:'「部隊新規編成」を押してください。'}));
        case 'formed': {
          const commander=s.commanders[formed.commander_id];
          return show(detail('cmd-formed','新軍編成完了',
            '**'+commander.name+'**の新軍、**'+fmt(formed.manpower)+'名**が誕生しました。\n**駐留中の将軍**たちはこちらから確認できます。',
            '#city-army-summary','1 / 4'));
        }
        case 'zero':
          return show(detail('cmd-zero','今月の3コマンド全て実行済',
            'これで**コマンド残 0／3**。今月はもう新たな命令を出せませんよ。',
            '#phase2-current','2 / 4'));
        case 'end':
          return show(action('cmd-end','今月の行動を終了する',
            'ンふぅ、これで6月の実習はおしまいです。\n「**今月の行動終了**」を押しましょう。相手陣営が行動し、次の月へ進みますよ。',
            '#next-month','3 / 4',{hint:'「今月の行動終了」を押してください。'}));
      }
    }
    function showExit() {
      confirming=true;
      view.paint({id:'exit',chapter:'指令実習',title:'案内を終了しますか？',
        text:'ここで案内を終了します。実行済みの命令や編成した部隊はそのまま残ります。'},1,1,true);
    }
    function navigate(event) {
      if(event.detail>1)return;
      const id=event.target.id;
      if (id==='guide-leave'||id==='guide-exit') return showExit();
      if (id==='guide-back'||id==='guide-strip-back') {
        if(confirming){confirming=false;page=null;sync();return;}
        if(!page?.back)return;
        if(page.cancel && visible(node(page.cancel))) {node(page.cancel).click();return;}
        if(page.id==='cmd-chief')phase='intro';
        else if(page.id==='cmd-form')phase='form-map';
        else if(page.id==='cmd-zero')phase='formed';
        else if(page.id==='cmd-end')phase='zero';
        page=null;sync();return;
      }
      if(id!=='guide-next')return;
      if(confirming||phase==='unavailable')return close();
      if(phase==='intro')phase='recruit';
      else if(phase==='recruit-result')phase='recruit-close';
      else if(phase==='train-result')phase='city';
      else if(phase==='form-map'){
        window.__cityCommandUI.selectCity(formationSite.location_city_id);
        document.querySelector('[data-info-tab="city"]')?.click();
        document.querySelector('[data-command-category="military"]')?.click();
        phase='form';
      }
      else if(phase==='formed')phase='zero';
      else if(phase==='zero')phase='end';
      sync();
    }
    function inputs(event) {
      if(finished||confirming||!page?.action||view.root.contains(event.target))return;
      const target=node(page.target);
      if(target?.contains(event.target)) {
        if(page.id==='cmd-end-confirm') {
          // The ordinary game owns the opponent turn and month advancement.
          // Release our capture listener before its async internal redispatch.
          window.BTSBattleLesson?.enable(side);
          queueMicrotask(close);
        }
        return;
      }
      if(node(page.cancel)?.contains(event.target)||node(page.alternate)?.contains(event.target))return;
      event.preventDefault(); event.stopImmediatePropagation();
      target?.focus({preventScroll:true});
    }
    function keys(event) {
      if(event.repeat&&['Enter',' ','Escape'].includes(event.key)){event.preventDefault();return;}
      if(confirming||!page?.action)return;
      if(event.key==='Escape'&&document.activeElement?.tagName!=='SELECT'){
        event.preventDefault();event.stopImmediatePropagation();showExit();return;
      }
      if(['Enter',' '].includes(event.key)&&document.activeElement===selectedMarker&&selectedMarker){
        event.preventDefault();selectedMarker.dispatchEvent(new MouseEvent('click',{bubbles:true}));return;
      }
      if(event.key==='Tab'){
        const controls=[node(page.target),node(page.alternate),node(page.cancel),...view.root.querySelectorAll('button')]
          .filter(el=>visible(el)&&!el.disabled);
        if(!controls.length)return;
        const i=controls.indexOf(document.activeElement);
        event.preventDefault();controls[(i+(event.shiftKey?-1:1)+controls.length)%controls.length]?.focus({preventScroll:true});
      }
    }
    view.root.addEventListener('click',navigate,opts);
    view.root.addEventListener('cancel',e=>{e.preventDefault();if(confirming){confirming=false;page=null;sync();}else showExit();},opts);
    window.addEventListener('click',inputs,capture);
    window.addEventListener('keydown',keys,capture);
    window.addEventListener('resize',schedule,opts);
    window.addEventListener('scroll',schedule,capture);
    window.addEventListener('pagehide',close,opts);
    for(const el of [armyModal,formation,routine,report]) {
      changes.observe(el,{attributes:true,attributeFilter:['hidden']}); resize.observe(el);
      const sheet=el.querySelector('section');
      if(sheet) {
        resize.observe(sheet);
        changes.observe(sheet,{childList:true,subtree:true,characterData:true});
      }
    }
    for(const id of ['phase2-current','field-army-markers','field-army-formation-summary']) {
      const el=$(id); if(el)changes.observe(el,{childList:true,subtree:true});
    }
    resize.observe(view.panel);
    if(!chief||!second||count(initial,side)!==3)return unavailable();
    sync();
  }
  window.BTSCommandLesson={start};
})();
