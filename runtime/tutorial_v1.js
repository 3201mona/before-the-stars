/* Copyright © 2026 さつまいモナ（satumaimona）. 利用条件: ../LICENSE.txt */
(function () {
  'use strict';
  const key = 'before-the-stars/tutorial/start-once';
  const byId = id => document.getElementById(id);
  const visible = node => !!node?.getClientRects().length;

  // The new-game flow reloads the page. Never add tutorial data to a campaign save.
  function prepare(side) {
    window.BTSBattleLesson?.reset();
    try {
      if (side) sessionStorage.setItem(key, side);
      else sessionStorage.removeItem(key);
    } catch { /* The game remains playable with session storage disabled. */ }
  }

  function readCouncil(side) {
    const military = window.__phase2UI.getState();
    if (military.player_faction !== side || military.current_faction !== side ||
        military.runtime_flow_phase !== 'POLITICAL' || military.game_conclusion ||
        military.calendar.year !== 1775 || military.calendar.month !== 6) return null;
    const cities = window.__cityCommandUI.getState();
    const rules = window.POLITICAL_PHASE_CONFIG, engine = window.PoliticalPhaseEngine;
    const budget = rules.proposals[side].find(item => item.id.endsWith('_BUDGET_SMALL'));
    if (!budget) return null;
    const button = byId('pv-proposals')?.querySelector('[data-proposal="' + budget.id + '"]');
    return {
      side, budget, politicalMonths:rules.political_months, eligible:!!button && !button.disabled,
      votes:engine.voteTally(cities, rules)[side], stars:engine.strategicStars(cities, military, rules)[side],
      threshold:rules.strategic_victory.required_stars,
      garrison:rules.city_star_qualification.minimum_effective_garrison
    };
  }

  function locationDock(sidebar,stars,width,height) {
    const left=Math.max(0,sidebar.left)+12, right=Math.min(width,sidebar.right)-12;
    const top=Math.ceil(stars.bottom)+23;
    return {left,top,width:Math.max(1,right-left),height:Math.max(1,height-top-12)};
  }

  function createView() {
    const root = document.createElement('dialog');
    root.id = 'bts-guide';
    root.setAttribute('aria-labelledby','guide-title');
    root.setAttribute('aria-describedby','guide-copy');
    root.innerHTML = `
      <svg class="guide-map-shade" aria-hidden="true"><path fill-rule="evenodd"/></svg>
      <div class="guide-ring" hidden aria-hidden="true">
        <svg class="guide-sweep" width="100%" height="100%">
          <rect width="100%" height="100%" rx="5" pathLength="1000"/>
        </svg>
      </div>
      <div class="guide-strip" hidden><button id="guide-leave">途中終了</button><span id="guide-instruction"></span><small id="guide-strip-progress"></small><button id="guide-strip-back" hidden>戻る</button></div>
      <section class="guide-panel">
        <div class="guide-face"><img src="assets/commander_portraits/lafayette.png" alt="ラファイエット侯爵"></div>
        <div class="guide-content">
          <header>
            <span class="guide-label">
              <svg viewBox="0 0 32 36" aria-hidden="true" fill="currentColor">
                <path d="M16 1C10 9 10 12 13 18L15 24H17L19 18C22 12 22 9 16 1ZM12 24C11 15 3 10 1 17Q0 22 6 24C3 18 10 18 10 24ZM20 24C21 15 29 10 31 17Q32 22 26 24C29 18 22 18 22 24ZM8 25H24V27H8ZM14 28H18L16 35ZM10 28H13Q11 33 6 31ZM22 28H19Q21 33 26 31Z"/>
              </svg>チュートリアル
            </span>
            <span class="guide-chapter">序章</span><h2 id="guide-title"></h2><small id="guide-progress"></small></header>
          <div class="guide-speaker">ラファイエット侯爵</div>
          <div id="guide-copy" aria-live="polite"></div>
          <div class="guide-examples" hidden><span>兵だけ　☆</span><span>支持だけ　☆</span><strong>支持 ＋ 兵　★</strong></div>
          <small class="guide-missing" hidden>対象を表示できません。説明だけで先へ進めます。</small>
        </div>
        <footer><button id="guide-exit">途中終了</button><small id="guide-action-hint" hidden></small><button id="guide-back">戻る</button><button id="guide-next" autofocus>次へ</button></footer>
      </section>`;
    document.body.append(root);
    const panel = root.querySelector('.guide-panel'), ring = root.querySelector('.guide-ring');
    const secondRing=document.createElement('div');
    secondRing.className='guide-ring guide-secondary';secondRing.hidden=true;
    secondRing.setAttribute('aria-hidden','true');
    const shade=root.querySelector('.guide-map-shade path');
    const missing = root.querySelector('.guide-missing');
    const beam = ring.querySelector('rect');
    let step, sweep, pendingSweep;
    // One lap for each newly presented passage. A relayout only resizes the same path.
    function highlight() {
      if (!pendingSweep) return;
      pendingSweep = false;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !beam.animate) return;
      sweep = beam.animate([
        {strokeDashoffset:'0', opacity:0},
        {strokeDashoffset:'-65', opacity:1, offset:0.065},
        {strokeDashoffset:'-900', opacity:1, offset:0.9},
        {strokeDashoffset:'-1000', opacity:0}
      ], {duration:1150, iterations:1, easing:'linear'});
    }
    function paint(page, index, total, confirming) {
      sweep?.cancel();
      pendingSweep = Boolean(page.target);
      step = page;
      root.classList.toggle('map-location',Boolean(page.mapCity));
      secondRing.remove();
      root.dataset.step = page.id;
      byId('guide-title').textContent = page.title;
      // Only paired emphasis markers are interpreted. All script content stays plain text.
      const parts = (page.text || '').split(/\*\*([^*]+)\*\*/g);
      byId('guide-copy').replaceChildren(...parts.map((text, i) => {
        if (i % 2 === 0) return text;
        const term = document.createElement('strong');
        term.textContent = text;
        return term;
      }));
      panel.classList.toggle('at-center', !page.target);
      const compact = Boolean(page.compact), action = Boolean(page.action);
      const end = page.end || ['unavailable'].includes(page.id);
      const exercise = index >= total;
      const strip = root.querySelector('.guide-strip');
      panel.hidden = compact;
      strip.hidden = !compact;
      byId('guide-instruction').textContent = compact ? page.title : '';
      root.setAttribute('aria-labelledby',compact ? 'guide-instruction' : 'guide-title');
      root.classList.toggle('interactive',action);
      root.classList.toggle('compact',compact);
      root.querySelector('.guide-chapter').textContent = page.chapter || (exercise ? '議会実習' : '序章');
      root.classList.toggle('command-lesson', page.chapter === '指令実習');
      root.classList.toggle('battle-lesson', page.chapter === '会戦案内');
      const progress = confirming ? '' : page.progress || (exercise ? '' : (index+1) + ' / ' + (total===12?11:total));
      byId('guide-progress').textContent = progress;
      byId('guide-strip-progress').textContent = progress;
      byId('guide-strip-back').hidden = !page.back || confirming;
      byId('guide-action-hint').textContent = page.hint || '';
      byId('guide-action-hint').hidden = !page.hint;
      root.querySelector('.guide-examples').hidden = !page.examples;
      byId('guide-exit').hidden = confirming || end;
      byId('guide-back').hidden = !confirming && !page.back && !page.reselect && (index === 0 || exercise);
      byId('guide-back').textContent = confirming ? '案内に戻る' : page.reselect ? '選び直す' : '戻る';
      byId('guide-next').hidden = action;
      byId('guide-next').textContent = confirming ? '終了する' : end ? '案内を終える' : '次へ';
      // Nonmodal only while the player uses the actual council controls.
      if (root.open && root.matches(':modal') === action) root.close();
      if (!root.open) {
        if (action) root.show();
        else root.showModal();
      }
      panel.scrollTop = 0;
      const focus = action ? document.querySelector(page.target) : byId(confirming ? 'guide-back' : 'guide-next');
      focus?.focus({preventScroll:true});
      layout();
    }
    // Only the two location pages temporarily dock the portrait in the HUD.
    // Never resize SVG regions, flags or click targets: pan the existing scroller.
    function locate(city,stars,w,h){
      const board=byId('strategy-map-scroll'),hud=stars.closest('aside.panel');
      if(!board||!hud||!visible(city)||!visible(stars))return false;
      hud.scrollTop=0;hud.scrollLeft=0;
      const viewport=board.getBoundingClientRect(), first=city.getBoundingClientRect();
      const middleX=viewport.left+board.clientWidth*.55, middleY=viewport.top+board.clientHeight*.54;
      const dx=(first.left+first.right)/2-middleX, dy=(first.top+first.bottom)/2-middleY;
      if(Math.abs(dx)>1)board.scrollLeft+=dx;
      if(Math.abs(dy)>1)board.scrollTop+=dy;
      const a=city.getBoundingClientRect(), b=stars.getBoundingClientRect();
      const dock=locationDock(hud.getBoundingClientRect(),b,w,h);
      Object.assign(panel.style,{left:dock.left+'px',top:dock.top+'px',width:dock.width+'px',maxHeight:dock.height+'px',transform:'none',bottom:'auto'});
      // Use the usual dialogue height and stay inside the free column below the star.
      const panelHeight=panel.getBoundingClientRect().height,free=dock.height-panelHeight;
      if(free>0)panel.style.top=(dock.top+Math.min(free/2,Math.max(0,(h-panelHeight)/2-dock.top)))+'px';
      const primary=step.target===step.mapCity?a:b,extra=primary===a?b:a;
      const padding=7;
      positionRing(primary,padding);
      Object.assign(secondRing.style,{left:extra.left-padding+'px',top:extra.top-padding+'px',width:extra.width+2*padding+'px',height:extra.height+2*padding+'px'});
      if(!secondRing.isConnected)root.insertBefore(secondRing,panel);
      secondRing.hidden=false;
      const hole=r=>'M'+(r.left-padding)+' '+(r.top-padding)+'h'+(r.width+2*padding)+'v'+(r.height+2*padding)+'h-'+(r.width+2*padding)+'Z';
      shade.setAttribute('d','M0 0H'+w+'V'+h+'H0Z'+hole(a)+hole(b));
      return true;
    }
    function layout() {
      if (!root.open) return;
      const phone = !!byId('mobile-dock')?.offsetHeight;
      root.classList.remove('strip-below');
      const stateRows = phone && step.target === '#state-info' && byId('state-vote')?.closest('label');
      const node = stateRows ? byId('state-support').closest('label') : step.target && document.querySelector(step.target);
      const target = step.closest ? node?.closest(step.closest) : node;
      root.classList.toggle('guide-rail',Boolean(target?.closest('aside.panel')));
      const h = root.clientHeight, w = root.clientWidth;
      panel.style.removeProperty('max-height');
      panel.style.removeProperty('bottom');
      panel.style.removeProperty('top');
      panel.style.removeProperty('left');
      panel.style.removeProperty('width');
      panel.style.removeProperty('transform');
      const unavailable = () => { ring.hidden = true; missing.hidden = false; };
      missing.hidden = true;
      if (step.chapter === '会戦案内') {
        const modal=byId('battle-modal'), card=modal?.querySelector('.battle-card');
        if (!card) return unavailable();
        // Reserve physical space for the portrait rather than obscuring the
        // original battle controls. Restore normal layout when the guide closes.
        modal.classList.add('bts-battle-teaching');
        modal.style.setProperty('--bts-guide-space',Math.ceil(panel.getBoundingClientRect().height+28)+'px');
        if (!step.target) { ring.hidden=true; return; }
        if (!visible(target)) return unavailable();
        const bounds=card.getBoundingClientRect();
        const top=bounds.top+9,bottom=bounds.bottom-9;
        let rect=target.getBoundingClientRect();
        if(rect.top<top||rect.bottom>bottom) {
          card.scrollTop+=rect.top-top-Math.max(0,(bottom-top-rect.height)/2);
          rect=target.getBoundingClientRect();
        }
        // On narrow displays highlight the visible part of a tall target.
        const clipped={left:Math.max(2,rect.left,bounds.left+5),right:Math.min(w-2,rect.right,bounds.right-5),
          top:Math.max(2,rect.top,top),bottom:Math.min(h-2,rect.bottom,bottom)};
        clipped.width=clipped.right-clipped.left;clipped.height=clipped.bottom-clipped.top;
        if(clipped.width<=0||clipped.height<=0)return unavailable();
        const pad=Math.max(0,Math.min(5,clipped.left-1,clipped.top-1,w-clipped.right-1,h-clipped.bottom-1));
        positionRing(clipped,pad);return;
      }
      if (!step.target) { ring.hidden = true; return; }
      if (!visible(target)) return unavailable();
      if (step.mapCity) {
        if(locate(document.querySelector(step.mapCity),document.querySelector(step.starTarget),w,h))return;
        root.classList.remove('map-location');secondRing.remove();
      }
      if (step.chapter === '指令実習') {
        // Command targets live in the map, sidebar and original game modals.
        // Keep the same ring, but use the viewport rather than the council card.
        const measure = () => {
          const rect = target.getBoundingClientRect();
          if (stateRows) rect.height = stateRows.getBoundingClientRect().bottom - rect.top;
          return rect;
        };
        let rect = measure();
        // A tablet's map and command panel scroll independently. A target
        // may be inside the window but clipped behind the other pane.
        const pane = byId('board-tools')?.offsetHeight && target.closest('#strategy-map-scroll,aside.panel');
        const box = pane && pane.getBoundingClientRect();
        const clipped = box && (rect.top < box.top || rect.bottom > box.bottom ||
          rect.left < box.left || rect.right > box.right);
        if (clipped || rect.top < 8 || rect.bottom > h-8 || rect.left < 8 || rect.right > w-8) {
          target.scrollIntoView({block:'center',inline:'center'});
          rect = measure();
        }
        if (phone && !step.compact) {
          // Keep the entire instruction and target in view when a sheet can scroll.
          const needed = Math.min(panel.offsetHeight + 21, h-rect.height-10);
          if (rect.top < needed && h-rect.bottom < needed) {
            for (let p=target.parentElement; p && p!==document.body; p=p.parentElement) {
              if (p.scrollHeight<=p.clientHeight || !/auto|scroll/.test(getComputedStyle(p).overflowY)) continue;
              const shift = needed - rect.top;
              if (p.scrollTop >= shift || h-rect.bottom < rect.top && p.scrollTop>0) p.scrollTop -= Math.ceil(shift);
              else p.scrollTop += Math.ceil(needed-(h-rect.bottom));
              rect = measure();
              break;
            }
          }
        }
        const pad = Math.max(0, Math.min(7,rect.left-1,rect.top-1,w-rect.right-1,h-rect.bottom-1));
        if (step.compact) {
          if (phone && rect.top-pad < root.querySelector('.guide-strip').offsetHeight+12) root.classList.add('strip-below');
          positionRing(rect,pad); return;
        }
        const gap=phone?6:16, edge=phone?6:12, height=panel.getBoundingClientRect().height;
        const above=rect.top-pad-gap-height, below=rect.bottom+pad+gap;
        if (below+height <= h-edge) panel.style.top=Math.max(edge, Math.min((h-height)/2, h-edge-height), below)+'px';
        else if (above >= edge) panel.style.top=Math.min((h-height)/2,above)+'px';
        else {
          const left=rect.left-pad-gap-edge, right=w-rect.right-pad-gap-edge;
          const room=Math.max(left,right);
          if (room >= 285) {
            panel.style.width=Math.min(640,room)+'px';
            panel.style.left=(left>=right?edge:rect.right+pad+gap)+'px';
            panel.style.transform='none';
            panel.style.top=Math.max(edge,(h-panel.getBoundingClientRect().height)/2)+'px';
          } else {
            const before=rect.top-pad-gap-edge, after=h-edge-below;
            if (phone && Math.max(before,after)>0) {
              panel.style.maxHeight=Math.floor(Math.max(before,after))+'px';
              panel.style.top=(before>=after?edge:below)+'px';
              positionRing(rect,pad);
              return;
            }
            // Small screens: a compact instructional strip retains the
            // actual control and avoids an overlapping portrait panel.
            panel.style.top=Math.max(edge,above)+'px';
          }
        }
        positionRing(rect,pad);
        return;
      }
      if (step.compact) {
        // Preserve the original speaker, text and cancellation controls.
        const sheet = target.closest('section');
        if (sheet) {
          const b = sheet.getBoundingClientRect(), r = target.getBoundingClientRect();
          if (r.bottom > b.bottom-6 || r.top < b.top) sheet.scrollTop += r.bottom-b.bottom+14;
        }
        positionRing(target.getBoundingClientRect(), 5);
        return;
      }
      // Scroll only the genuine council card. Re-read the rect after reflow.
      const card = target.closest('.political-phase-card');
      const bounds = card.getBoundingClientRect(), pad = 7;
      const height = panel.getBoundingClientRect().height;
      const edge = parseFloat(getComputedStyle(panel).bottom), gap = 16;
      const room = height + edge + gap;
      const top = Math.max(0, bounds.top) + 6, bottom = Math.min(h, bounds.bottom) - 6;
      const left = Math.max(0, bounds.left) + 6, right = Math.min(w, bounds.right) - 6;
      let rect = target.getBoundingClientRect();
      const fits = (a,b) => rect.top >= a+pad && rect.bottom <= b-pad;
      const above = !fits(top,h-room) && (fits(room,bottom) || rect.top + rect.height/2 > h/2);
      const low = above ? room : top, high = above ? bottom : h-room;
      if (!fits(low, high)) card.scrollTop += rect.top + (rect.height - high - low)/2;
      if (rect.left < left+pad || rect.right > right-pad) card.scrollLeft += rect.left + (rect.width - left - right)/2;
      rect = target.getBoundingClientRect();
      const canAbove = fits(room, bottom), canBelow = fits(top, h-room);
      if ((!canAbove && !canBelow) || rect.left < left || rect.right > right) return unavailable();

      // Closest legal position to mid-screen. Keep the vote explanation on
      // the lower side where possible and lift it only a little from the edge.
      const center = (h-height)/2;
      const below = rect.bottom + pad + gap, over = rect.top - pad - gap - height;
      const votes = step.id === 'votes';
      const lift = Math.min(60, h*0.055);
      const before = !canBelow || (canAbove && !votes && rect.top + rect.height/2 > h/2);
      const ideal = votes ? (before ? Math.min(center, edge+lift) : Math.max(center, h-edge-height-lift)) : center;
      panel.style.top = (before ? Math.min(ideal, over) : Math.max(ideal, below)) + 'px';
      positionRing(rect, pad);
    }
    function positionRing(rect, pad) {
      ring.classList.toggle('arrow-right', rect.left < 40);
      Object.assign(ring.style, {left:rect.left-pad+'px', top:rect.top-pad+'px',
        width:rect.width+pad*2+'px', height:rect.height+pad*2+'px'});
      ring.hidden = false;
      highlight();
    }
    return {root, panel, paint, layout};
  }

  function resume(autoStart) {
    let side;
    try { side = sessionStorage.getItem(key); sessionStorage.removeItem(key); } catch { return; }
    if (!autoStart || !['PATRIOT','BRITISH'].includes(side)) return;
    const council = byId('political-phase-modal'), report = byId('adjutant-notice-modal');
    const card = council.querySelector('.political-phase-card');
    const detail = byId('proposal-detail-modal'), confirm = byId('political-close-confirm-modal');
    const lesson = window.BTSCouncilLesson;
    const events = new AbortController(), options = {signal:events.signal};
    const capture = {...options,capture:true};
    let view, steps, snapshot, origin, page, frame = 0, index = 0, confirming = false;
    let historyStart, initialCount, closePage, choicePage, personnelPage, selection, destination;
    let submitted = 0;
    const resize = new ResizeObserver(queueLayout);
    const changes = new MutationObserver(() => guard(sync));
    const content = new MutationObserver(queueLayout);

    function close() {
      events.abort();
      changes.disconnect();
      content.disconnect();
      resize.disconnect();
      cancelAnimationFrame(frame);
      if (!view) return;
      view.root.close();
      view.root.remove();
      if (visible(council) && !visible(detail) && !visible(confirm)) {
        if (index < steps.length - 1) card.scrollTo(origin.x, origin.y);
        else document.querySelector(page.target || '#political-phase-continue')?.focus({preventScroll:true});
      }
    }
    function guard(job) {
      if (events.signal.aborted) return;
      try { job(); } catch (error) { close(); console.warn('Tutorial closed', error); }
    }
    function queueLayout() {
      if (frame || !view?.root.open) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        guard(() => {
          if (!confirming && page.action && !usable(page)) return enter(lesson.unavailable);
          view.layout();
        });
      });
    }
    function usable(step) {
      const control = document.querySelector(step.target);
      return visible(control) && !control.disabled &&
        (!step.alternate || visible(document.querySelector(step.alternate)));
    }
    function show() {
      const step = confirming ? {id:'exit', title:'案内を終了しますか？',
        text:'この戦役の案内を終了します。提出済みの議案や決定した内容はそのまま残ります。'} : page;
      guard(() => view.paint(step, index, steps.length, confirming));
    }
    function enter(next) {
      if (next.action && !usable(next)) next = lesson.unavailable;
      if (next.proposal) selection = next;
      page = next;
      confirming = false;
      if (page.id === 'close') closePage = page;
      if (page.id === 'choice') choicePage = page;
      if (page.id === 'personnel') personnelPage = page;
      if (index >= steps.length && page.action && !page.compact && !page.progress)
        page = {...page, progress:submitted === 3 ? '提出完了' : '第' + (submitted+1) + '案'};
      show();
    }
    function cancel() { confirming = !confirming; show(); }
    function navigate(event) {
      if (event.detail > 1) return;
      switch (event.target.id) {
        case 'guide-leave':
        case 'guide-exit': cancel(); break;
        case 'guide-strip-back':
        case 'guide-back':
          if (confirming) cancel();
          else if (page.id === 'submit') byId('proposal-detail-cancel').click();
          else if (page.id === 'dispatch') enter(personnelPage);
          else if (page.id === 'foreign' || page.id === 'supply' || page.reselect) enter(choicePage);
          else if (index > 0 && index < steps.length) enter(steps[--index]);
          break;
        case 'guide-next':
          if (confirming || page === lesson.unavailable) close();
          else if (page === lesson.command) {
            close();
            window.BTSCommandLesson?.start(side, createView);
          }
          else if (page.id === 'limit') enter(lesson.close);
          else if (index+1 < steps.length) enter(steps[++index]);
          break;
      }
    }
    // Let the game own submission, cancellation, confirmation and typewriter skips.
    // Internal dispatch from proposal-detail-submit reuses the original proposal button.
    function inputs(event) {
      if (!page.action || confirming || view.root.contains(event.target)) return;
      const target = document.querySelector(page.target);
      const cancelButton = page.cancel && document.querySelector(page.cancel);
      if (page.alternate && document.querySelector(page.alternate)?.contains(event.target)) return;
      if (target?.contains(event.target)) {
        if (page.id === 'submit' && selection.proposal === lesson.supply.proposal) {
          const cityId = byId('proposal-target-select').value;
          destination = window.__cityCommandUI.getState().cities[cityId]?.city_name || '指定都市';
        }
        return;
      }
      if (cancelButton?.contains(event.target)) return;
      if (page.id === 'submit' && !event.isTrusted && detail.hidden &&
          event.target.dataset?.proposal === selection.proposal) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      target?.focus({preventScroll:true});
    }
    function keys(event) {
      if (event.repeat && ['Enter',' ','Escape'].includes(event.key)) {
        event.preventDefault();
        return;
      }
      if (!page.action || confirming) return;
      if (event.key === 'Escape') {
        event.preventDefault(); event.stopImmediatePropagation(); cancel();
      } else if (event.key === 'Tab') {
        const controls = [document.querySelector(page.target),page.alternate && document.querySelector(page.alternate),page.cancel && document.querySelector(page.cancel),
          ...view.root.querySelectorAll('button')].filter(el=>visible(el) && !el.disabled);
        const current = controls.indexOf(document.activeElement);
        event.preventDefault();
        controls[(current+(event.shiftKey?-1:1)+controls.length)%controls.length]?.focus({preventScroll:true});
      }
    }
    function start() {
      snapshot = readCouncil(side);
      if (!snapshot) return close();
      const political = window.__phase2UI.getState().political_phase;
      historyStart = political.proposal_history.length;
      initialCount = political.proposal_count[side];
      steps = window.BTSPrologue(snapshot);
      origin = {x:card.scrollLeft, y:card.scrollTop};
      view = createView();
      view.root.addEventListener('cancel', event => { event.preventDefault(); cancel(); }, options);
      view.root.addEventListener('click', navigate, options);
      // The game rebuilds the tabs on each click. Read the original button
      // after the game's own handler has rendered the new proposal list.
      byId('pv-category-tabs').addEventListener('click', event => guard(() => {
        const category = event.target.dataset.category;
        if (page.id === 'personnel' && category === 'PERSONNEL') enter(lesson.dispatch);
        else if (page.id === 'choice' && category === 'FOREIGN') enter(lesson.foreign);
        else if (page.id === 'choice' && category === 'SUPPLY') enter(lesson.supply);
      }), options);
      window.addEventListener('click', inputs, capture);
      window.addEventListener('keydown', keys, capture);
      window.addEventListener('resize', queueLayout, options);
      window.addEventListener('scroll', queueLayout, capture);
      for (const el of [card,view.panel,detail,confirm,report,document.querySelector("#routine-order-confirm .routine-order-body"),...[detail,report,confirm].map(m=>m.querySelector('section'))]) {
        if (el) resize.observe(el);
      }
      content.observe(card,{subtree:true,childList:true,attributes:true,attributeFilter:['class','hidden','style']});
      enter(steps[0]);
    }
    function sync() {
      if (!view) {
        if (visible(council) && !visible(report)) start();
        return;
      }
      if (confirming) return;
      const state = window.__phase2UI.getState();
      if (state.game_conclusion || state.player_faction !== side || state.current_faction !== side ||
          state.calendar.year !== 1775 || state.calendar.month !== 6) return close();
      // The engine switches to COMMAND before the final two reports are dismissed.
      if (visible(report)) return enter(lesson.report);
      if (visible(confirm)) return enter(lesson.confirm);
      if (visible(detail)) return enter(lesson.submit(selection.proposal));
      if (state.runtime_flow_phase === 'COMMAND' && !visible(council)) {
        if (window.__eventNotificationUI?.isOpen?.() || window.__battleUI?.isOpen?.()) return close();
        index = steps.length;
        return enter(lesson.command);
      }
      if (!visible(council)) return close();
      if (page === lesson.confirm) return enter(closePage);
      if (page.id === 'submit' || page === lesson.report) {
        const politics = state.political_phase;
        const records = politics.proposal_history.slice(historyStart).filter(item=>
          item.faction===side && item.year===state.calendar.year && item.month===state.calendar.month);
        const count = politics.proposal_count[side] - initialCount;
        // Cancelling a detail view must never replay a previous bill's result.
        if (records.length === submitted && count === submitted) return enter(selection);
        const record = records[submitted];
        if (count !== submitted+1 || records.length !== count || record.proposal_id !== selection.proposal ||
            !politics.proposal_ids_used[side].includes(record.proposal_id)) return close();
        submitted = count;
        index = steps.length;
        if (submitted === 1) return enter(lesson.personnel(record));
        if (submitted === 2) return enter(lesson.choice(record, politics.commander_reserves[side].length));
        return enter(lesson.limit(record, destination));
      }
    }
    window.addEventListener('pagehide', close, options);
    for (const node of [council,report,detail,confirm]) changes.observe(node,{attributes:true,attributeFilter:['hidden']});
    guard(sync);
  }
  window.BTSTutorial = {prepare,resume,createView};
})();
