// The phone controls follow the same breakpoint as phone_layout.css.
(function(){
  'use strict';
  const get=id=>document.getElementById(id);
  const app=document.querySelector('.app'), rail=app.querySelector('aside.panel');
  const tools=get('board-tools'), board=get('strategy-map-scroll');
  const clock=document.createElement('button');
  clock.type='button';
  clock.title='総司令官の位置へ';
  clock.id='mobile-date';
  tools.insertBefore(clock,tools.lastElementChild);
  const dock=document.createElement('nav');
  dock.id='mobile-dock';dock.setAttribute('aria-label','戦略地図と指令');
  dock.innerHTML='<button type="button" aria-expanded="false"><b></b><span>情報・指令</span></button><button type="button"></button>';
  app.appendChild(dock);
  const [info,next]=dock.children;
  const name=info.querySelector('b'),caption=info.querySelector('span');
  const small=matchMedia('(max-width:599px), (max-width:959px) and (max-height:519px)');
  const political=()=>document.body.classList.contains('route-lens-political');
  function label(el,value){if(el.textContent!==value)el.textContent=value}
  function sync(){
    const open=app.classList.contains('mobile-info'), ref=political();
    label(name,open?'戦略地図へ':get('city-title').textContent);
    label(caption,open?'閉じる':ref?'都市・州・制海権':'情報・指令');
    label(next,ref?'議会へ戻る':'今月の行動終了');
    const btn=get(ref?'route-lens-return-political':'next-month');
    next.disabled=!btn||btn.disabled;
    label(clock,(get('phase2-calendar')?.textContent||'')+'　'+(ref?'政治':('残 '+(get('phase2-current')?.querySelector('strong')?.textContent||''))));
  }
  function panel(open){
    app.classList.toggle('mobile-info',open);
    info.setAttribute('aria-expanded',String(open));
    if(open){
      tools.querySelector('[aria-expanded="true"]')?.click();
      rail.scrollTop=0;
    }
    sync();
  }
  info.addEventListener('click',()=>panel(!app.classList.contains('mobile-info')));
  // Fit the commander in the initial viewport. Once the player starts panning,
  // keep R2's normal rotation behaviour and let the date button recenter.
  let moved=false;
  // Reveal the real board only after the engine accepts a destination order.
  rail.addEventListener('click',event=>{
    if(!small.matches)return;
    const button=event.target.closest('[data-command]');
    if(!button)return;
    const selection=window.__cityCommandUI.getSelection();
    if(selection.activeCommand===button.dataset.command&&selection.candidates.length)panel(false);
  });
  window.addEventListener('bts:enemy-march-start',()=>{
    if(!small.matches)return;
    moved=true;
    panel(false);
    tools.querySelector('[aria-expanded="true"]')?.click();
  });
  function center(){
    if(!small.matches||document.querySelector('#bts-guide[open]'))return;
    const state=window.__phase2UI?.getState();
    const army=state&&Object.values(state.field_armies||{}).find(a=>a.faction===state.current_faction&&state.commanders[a.commander_id]?.role==='総司令官');
    const marker=army&&document.querySelector('.field-army-marker[data-army-id="'+army.id+'"]');
    if(!marker)return;
    const at=marker.getBoundingClientRect(), box=board.getBoundingClientRect();
    board.scrollLeft+=at.x+at.width/2-box.x-box.width/2;
    board.scrollTop+=at.y+at.height/2-box.y-box.height/2;
  }
  function onResize(){if(!moved)requestAnimationFrame(()=>{if(!moved)center()});}
  new ResizeObserver(onResize).observe(board);
  new MutationObserver(onResize).observe(get('political-phase-modal'),{attributes:true,attributeFilter:['hidden']});
  for(const evt of ['pointerdown','wheel','keydown'])board.addEventListener(evt,()=>{moved=true},{passive:true});
  clock.addEventListener('click',()=>{moved=false;center()});
  get('route-lens-open-command').addEventListener('click',()=>{if(small.matches)panel(false)});
  next.addEventListener('click',()=>{
    const back=political();
    const button=get(back?'route-lens-return-political':'next-month');
    if(!button||button.disabled)return;
    if(back)panel(false);
    button.click();
  });
  // Only display labels from the engine. All original actions and confirmations stay in place.
  const watch=new MutationObserver(sync);
  watch.observe(rail,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['disabled']});
  watch.observe(document.body,{attributes:true,attributeFilter:['class']});
  function reset(){
    if(!small.matches)panel(false);
    sync();
  }
  small.addEventListener('change',reset);
  // The map cannot pan behind an open sheet. Keep its live SVG in place.
  board.addEventListener('focus',()=>{if(small.matches&&app.classList.contains('mobile-info'))panel(false)});
  reset();
})();
