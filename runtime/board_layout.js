(function(){
  'use strict';
  const byId=id=>document.getElementById(id);
  const wrap=byId('map-wrap'), scroller=byId('strategy-map-scroll'), map=byId('game-map');
  const nation=byId('political-situation-window'), records=byId('game-log');
  if(!wrap||!scroller||!map||!nation||!records)return;
  const tools=document.createElement('div');
  tools.id='board-tools';
  tools.innerHTML='<button type="button" aria-controls="political-situation-window" aria-expanded="false">国家情勢</button>'+
    '<span class="board-brief">信任<b></b></span><span class="board-brief">戦争意志<b></b></span>'+
    '<button type="button" aria-controls="game-log" aria-expanded="false">戦況記録</button>';
  wrap.insertBefore(tools,scroller);
  const [country,historyButton]=tools.querySelectorAll('button');
  const brief=tools.querySelectorAll('b');
  const fields=[byId('political-trust'),byId('political-war-will')];
  const update=()=>fields.forEach((field,i)=>{
    if(field && brief[i].textContent!==field.textContent)brief[i].textContent=field.textContent;
  });
  const watcher=new MutationObserver(update);
  function show(button){
    wrap.classList.toggle('show-nation',button===country);
    wrap.classList.toggle('show-records',button===historyButton);
    for(const b of [country,historyButton])b.setAttribute('aria-expanded',String(b===button));
    if(button===country)window.__strategyMapZoom.pinPoliticalPanel();
    if(button===historyButton){
      const log=byId('game-log-scroll');
      log.scrollTop=log.scrollHeight;
    }
  }
  for(const b of [country,historyButton])b.addEventListener('click',()=>{
    show(b.getAttribute('aria-expanded')==='true'?null:b);
  });
  function dismiss(e){
    if(!wrap.matches('.show-records,.show-nation'))return;
    if(!tools.contains(e.target)&&!records.contains(e.target)&&!nation.contains(e.target))show(null);
  }
  function escape(e){if(e.key==='Escape')show(null);}
  // Track the center in SVG proportions, independent of the page's scroll offset.
  let active=false, lastWidth=0, lastHeight=0, point=null;
  function remember(){
    if(scroller.clientWidth!==lastWidth || scroller.clientHeight!==lastHeight)return;
    const r=map.getBoundingClientRect();
    if(r.width && r.height)point=[(scroller.scrollLeft+lastWidth/2)/r.width,(scroller.scrollTop+lastHeight/2)/r.height];
  }
  function layout(){
    const compact=tools.offsetHeight>0;
    if(!compact&&!active)return;
    if(active!==compact){
      active=compact;
      if(active){
        fields.forEach(f=>{if(f)watcher.observe(f,{childList:true,subtree:true,characterData:true});});
        update();
        document.addEventListener('pointerdown',dismiss,true);
        document.addEventListener('keydown',escape);
        scroller.addEventListener('scroll',remember,{passive:true});
      } else {
        watcher.disconnect();
        document.removeEventListener('pointerdown',dismiss,true);
        document.removeEventListener('keydown',escape);
        scroller.removeEventListener('scroll',remember);
        show(null);
        byId('game-log-scroll').scrollTop=byId('game-log-scroll').scrollHeight;
      }
    }
    const w=scroller.clientWidth,h=scroller.clientHeight;
    if(w===lastWidth && h===lastHeight)return;
    lastWidth=w;lastHeight=h;
    window.__strategyMapZoom.syncMapSize();
    if(!document.querySelector('#bts-guide[open]')){
      const rect=map.getBoundingClientRect();
      const [x,y]=point||[.64,.32];
      scroller.scrollLeft=x*rect.width-w/2;
      scroller.scrollTop=y*rect.height-h/2;
      window.__strategyMapZoom.pinPoliticalPanel();
    }
    remember();
  }
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    layout();
    new ResizeObserver(layout).observe(scroller);
  }));
})();
