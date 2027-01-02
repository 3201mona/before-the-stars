(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const FACTION_LABEL={PATRIOT:'アメリカ独立派',BRITISH:'イギリス王党派'};
  const CHIEF_ID={PATRIOT:'CMD_PAT_WASHINGTON',BRITISH:'CMD_BRI_GAGE'};
  const OPENING={
  "PATRIOT": [
    {
      "date": "1620年",
      "title": "始まりの岸辺",
      "image": "assets/opening/01_pilgrim_arrival.png",
      "speaker": "CHIEF",
      "lines": [
        "諸君、あの船が見えるか。",
        "百五十年ほど前、|厳冬のニューイングランドに|降り立った人々は、|遠い本国を|当てにすることもできなかった。",
        "*自ら土地を拓き、|自らを治め、|信仰と共に生き抜く。*",
        "我らが父祖たる彼らの気風は、|今も我々に受け継がれている。"
      ]
    },
    {
      "date": "1763年以後",
      "title": "帝国と植民地",
      "image": "assets/opening/02_imperial_taxation.png",
      "speaker": "CHIEF",
      "lines": [
        "父祖の時代から時は流れ、|七年戦争を終えた英国は、|その膨大な戦費を賄うため|我々にも負担を求めてきた。",
        "本国議会に|我々の代表は一人もいない。",
        "すべては旧大陸の都合に|すぎないにもかかわらず、|我々に税を課すというのだ。",
        "ならば答えは一つだ。",
        "*「代表なくして課税なし！」*"
      ]
    },
    {
      "date": "1770年3月",
      "title": "ボストンの流血",
      "image": "assets/opening/03_boston_massacre.png",
      "speaker": "CHIEF",
      "lines": [
        "ボストンのあの夜を、|諸君も覚えているだろう。",
        "英軍兵士が|群衆に向けて発砲し、|五人の市民が命を落とした。",
        "この知らせが各地に伝わるにつれ、|英国への不信は|怒りへと変わっていった。"
      ]
    },
    {
      "date": "1773年12月",
      "title": "海へ投じられた茶",
      "image": "assets/opening/04_boston_tea_party.png",
      "speaker": "CHIEF",
      "lines": [
        "ボストンの人々は、|茶法に抗議し、|積み荷の茶をことごとく|港に投げ捨てた。",
        "そもそも、茶にいくらの税が|かかるかという話ではない。",
        "誰がその税を決めるのか。|これこそが重要なのだ。",
        "*我々自身の意志こそが|重要なのだ。*"
      ]
    },
    {
      "date": "1774年",
      "title": "閉ざされた港",
      "image": "assets/opening/05_boston_port_closed.png",
      "speaker": "CHIEF",
      "lines": [
        "英国はついに|ボストン港を閉鎖した。",
        "マサチューセッツを|孤立させれば、|反抗の火は消える|――本国議会は|そう考えたようだ。",
        "だが、結果はどうだったか。",
        "各地の代表者たちは集い、|マサチューセッツを|支えることを決断、|ここにおいて|大陸会議が開かれたのだ。",
        "*我々は共に助け合い、|英国と向き合う道を選んだのだ！*"
      ]
    },
    {
      "date": "1775年6月",
      "title": "戦争の始まり",
      "image": "assets/opening/06_june_1775_standoff.png",
      "speaker": "CHIEF",
      "lines": [
        "この四月、|レキシントンとコンコードで、|ついに銃火が交わされた。",
        "ゲージ将軍率いる英軍は|ボストンに集結している。|我が軍もウスターを中心に|戦列を整えつつある。",
        "十三植民地を結び、|自由を勝ち取る。",
        "*諸君、ここからが我々の戦いだ！*"
      ]
    }
  ],
  "BRITISH": [
    {
      "date": "1620年",
      "title": "帝国の新しい岸辺",
      "image": "assets/opening/01_pilgrim_arrival.png",
      "lines": [
        "将軍、あの船をご覧ください。",
        "百五十年ほど前、|国王の臣民たちは|大西洋を渡り、|北米の厳しい土地に|新たな共同体を築きました。",
        "*本国の商船が物資を運び、|海軍が航路を守る。*",
        "そうして植民地は、|帝国の重要な一部へと|成長してきたのです。"
      ]
    },
    {
      "date": "1763年以後",
      "title": "帝国を守る代償",
      "image": "assets/opening/02_imperial_taxation.png",
      "lines": [
        "七年戦争で、|本国はフランスを退け、|北米植民地を守りました。",
        "そのために費やした戦費は|莫大なものです。",
        "*植民地にその一部の負担を|求めたい、*",
        "この議会の要求は|もっともなものと存じます。",
        "ところが、これが思いのほか|大きな反発を招きました。"
      ]
    },
    {
      "date": "1770年3月",
      "title": "ボストンの衝突",
      "image": "assets/opening/03_boston_massacre.png",
      "lines": [
        "ボストンでは、かねてより|群衆と守備兵の衝突が|絶えませんでした。",
        "そしてあの夜、|混乱の中で発砲が起こり、|五人の市民が命を落としました。",
        "まことに不幸な事件です。",
        "ですが、急進派はこれを見逃さず、|大いに利用しました。",
        "*事件は各地に伝えられ、|軍への不信が一気に広まったのです。*"
      ]
    },
    {
      "date": "1773年12月",
      "title": "踏みにじられた法",
      "image": "assets/opening/04_boston_tea_party.png",
      "lines": [
        "覆面の一団が商船へ押し入り、|東インド会社の茶を|海へ投げ捨てました。",
        "これが合法な抗議で|ありましょうか？",
        "*私有財産と議会の権威が|公然と否定されたのです。*",
        "本国が秩序回復に動くのは|当然のことでしょう。"
      ]
    },
    {
      "date": "1774年",
      "title": "ボストン港の封鎖",
      "image": "assets/opening/05_boston_port_closed.png",
      "lines": [
        "議会は強圧諸法を定め、|損害が償われるまで|ボストン港を|閉鎖することとしました。",
        "ところが、植民地の各委員会は|かえって連携を強め、|大陸会議を開き、",
        "各地で民兵の組織を|進めだしたのです。",
        "*将軍、もはやボストンだけの|騒ぎではありません。*"
      ]
    },
    {
      "date": "1775年6月",
      "title": "反乱を鎮めよ",
      "image": "assets/opening/06_june_1775_standoff.png",
      "speaker": "CHIEF",
      "lines": [
        "*そうだ、もはや一都市だけの|問題ではない。*",
        "レキシントンとコンコードでは、|武装民兵が国王軍へと|銃を向けた。",
        "いま我が軍は|ボストンを確保している。|反乱軍はウスター方面に|集結しつつある。",
        "すぐさま街道と港を押さえよ。",
        "*植民地に国王陛下の|秩序を取り戻すのだ！*"
      ]
    }
  ]
};
  for(const scenes of Object.values(OPENING))for(const scene of scenes)scene.text=scene.lines.join('').replace(/[*|]/g,'');

  let pendingFaction=null,sceneIndex=0,front=0,transitioning=false;
  const style=document.createElement('style');style.textContent=`
    #opening-sequence-screen{position:fixed;inset:0;z-index:760;box-sizing:border-box;display:grid;place-items:center;overflow:auto;padding:12px;color:#f6edd8;background:radial-gradient(ellipse at 50% 33%,#1f343b,#070d11 84%);--side:#88bdf3}
    #opening-sequence-screen.opening-british{--side:#efa097}
    #opening-sequence-screen[hidden],#opening-sequence-screen [hidden]{display:none!important}
    #opening-sequence-screen:focus{outline:none}
    .opening-card{box-sizing:border-box;width:min(1040px,100%);height:min(880px,calc(100dvh - 24px));min-width:0;min-height:440px;display:grid;grid-template-rows:auto minmax(0,1fr) auto;border:6px double #c9a03b;background:#0b1114;box-shadow:0 22px 90px #000;--speech:213px;--words:18px;--profile:104px}
    .opening-header{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:12px;min-height:64px;padding:6px 20px;background:linear-gradient(180deg,#26373c,#111a1e);border-bottom:1px solid #8f793f}
    .opening-faction{font-size:15px;color:var(--side);font-weight:600}
    .opening-title{text-align:center;font-family:'Yu Mincho','Hiragino Mincho ProN',serif;font-size:clamp(25px,3.3vw,36px);font-weight:900;letter-spacing:.085em;color:#ffe69a;text-shadow:0 2px 8px #000;line-height:1.28}
    .opening-progress{text-align:right;font:16px Consolas,monospace;letter-spacing:1px;color:#d9dcd9}
    .opening-stage{position:relative;isolation:isolate;background:#152328;overflow:hidden}
    .opening-scene{position:absolute;inset:0 0 var(--speech);overflow:hidden;transition:bottom .4s ease-out}
    .opening-scene::after{content:'';position:absolute;inset:0;z-index:2;background:linear-gradient(transparent 70%,#05090bca);pointer-events:none}
    .opening-scene-image{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 50%;opacity:0;transform:scale(1.025);transition:opacity .76s ease,transform 7s ease}
    .opening-scene-image.active{opacity:1;transform:scale(1);z-index:1}
    .opening-scene-image.arrival{object-position:39% 49%}
    .opening-scene-label{position:absolute;bottom:12px;left:0;right:0;z-index:3;display:flex;align-items:center;justify-content:center;gap:13px;color:#fff2c6;font:bold 20px "Yu Mincho","Hiragino Mincho ProN",serif;letter-spacing:.09em;text-shadow:0 2px 4px #000}
    .opening-scene-label::before,.opening-scene-label::after{content:"";width:55px;height:1px;background:#e2c47b;box-shadow:0 1px 3px #000}
    .opening-dialogue{position:absolute;inset:auto 0 0;height:var(--speech);border-top:1px solid #b69c5e;display:grid;grid-template-columns:var(--profile) minmax(0,1fr);gap:20px;align-items:center;padding:10px 22px;overflow:auto;background:linear-gradient(120deg,#26383f,#112128 65%,#101a21);transition:opacity .32s ease}
    .opening-speaker-portrait{align-self:center;width:100%;aspect-ratio:49/60;object-fit:cover;image-rendering:pixelated;border:3px double #c9a03b;background:#142127}
    .opening-speech{min-width:0}
    .opening-speaker-name{color:var(--side);font-size:16px;font-weight:700;line-height:1.3;letter-spacing:.045em}
    .opening-speaker-text{margin-top:5px;font-size:var(--words);line-height:1.48;line-break:strict;overflow-wrap:break-word;color:#fcf4df}
    .opening-speaker-text .verse{display:flow-root;text-wrap:balance}
    .opening-speaker-text .clause{display:inline-block;max-width:100%}
    .opening-speaker-text strong{font-weight:700;color:#ffdc82}
    .opening-actions{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:9px 16px;background:#0b1114}
    .opening-actions button{box-sizing:border-box;cursor:pointer;min-height:42px;margin:0;padding:8px 17px;font-size:16px;border:1px solid #ad9656;background:#203443;color:#fff8e9}
    .opening-actions button:not(#opening-return-title){min-width:178px;border-color:var(--side);font-weight:700}
    .opening-actions button:is(:hover,:focus-visible){color:#ffe795;border-color:#ffdc81;background:#30465a}
    .opening-actions button:disabled{cursor:wait;opacity:.6}
    #opening-sequence-screen.establish .opening-scene{bottom:0;transition:none}
    #opening-sequence-screen .opening-scene-label,#opening-sequence-screen .opening-title{transition:opacity .34s ease}
    #opening-sequence-screen.no-caption .opening-scene-label,#opening-sequence-screen.no-caption .opening-title,
    #opening-sequence-screen.awaiting .opening-dialogue{opacity:0;pointer-events:none;transition:none}
    #opening-sequence-screen.instant :is(.opening-dialogue,.opening-scene,.opening-title,.opening-scene-label,.opening-scene-image){transition:none}
    @media(max-width:975px){
      .opening-card{--words:17px;--profile:94px;--speech:224px}
      .opening-dialogue{gap:16px;padding:10px 15px}
    }
    @media(max-width:830px){
      .opening-card{--words:16px;--profile:85px;--speech:226px}
      .opening-dialogue{gap:13px;padding:9px 14px}
      .opening-header{min-height:55px;padding:6px 12px}
      .opening-faction,.opening-progress{font-size:13px}
    }
    @media(max-height:665px) and (min-width:651px){
      #opening-sequence-screen{padding:5px 10px}
      .opening-card{height:calc(100dvh - 10px);--words:16px;--speech:192px;--profile:87px}
      .opening-header{min-height:42px;padding-block:4px}
      .opening-title{font-size:25px}
      .opening-actions{padding:5px 12px}.opening-actions button{min-height:37px;padding-block:5px}
      .opening-dialogue{padding:6px 12px;gap:14px}
      .opening-speaker-text{line-height:1.4}
      .opening-scene-label{bottom:6px;font-size:17px}
    }
    @media(max-height:665px) and (min-width:651px) and (max-width:840px){
      .opening-card{--speech:207px}
    }
    @media(max-width:650px){
      #opening-sequence-screen{padding:5px}
      .opening-card{height:min(870px,calc(100dvh - 10px));--words:16px;--profile:76px;--speech:296px}
      .opening-header{grid-template-columns:1fr auto;gap:2px;padding:6px 10px}
      .opening-title{grid-column:1/-1;grid-row:1;font-size:23px}
      .opening-faction,.opening-progress{grid-row:2;font-size:12px}
      .opening-dialogue{display:block;padding:12px}
      .opening-speaker-portrait{width:var(--profile);float:left;margin:0 12px 4px 0}
      .opening-scene-image.arrival{object-position:24% 49%}
      .opening-speaker-name{font-size:15px}
      .opening-actions{padding:7px;gap:6px}
      .opening-actions button,.opening-actions button:not(#opening-return-title){min-width:0;padding:6px 9px;font-size:14px}
      .opening-actions button:not(#opening-return-title){min-width:32%}
      .opening-scene-label{bottom:6px;font-size:17px}
    }
    @media(max-width:450px){
      .opening-card{--speech:311px;--words:clamp(14px,3.9vw,15.5px);--profile:clamp(58px,15vw,70px)}
      .opening-dialogue{padding:10px}
      .opening-speaker-text{line-height:1.40}
    }
    @media(max-width:360px){
      .opening-card{--speech:320px;--words:14px;--profile:58px}
      .opening-actions button{font-size:13px;padding-inline:6px}
    }
    @media(max-width:959px) and (max-height:519px) and (max-aspect-ratio:4/3){
      .opening-card{min-height:0;--speech:min(60dvh,255px);--profile:58px;--words:14px}
      .opening-dialogue{padding:5px 9px}
      .opening-speaker-text{line-height:1.32}
      .opening-header{min-height:33px}
      .opening-title{font-size:18px}
      .opening-actions{padding:3px 8px}
    }
    /* Short landscape screens need both the illustration and the whole speech. */
    @media(max-height:519px) and (min-aspect-ratio:4/3){
      #opening-sequence-screen{padding:5px}
      #opening-sequence-screen .opening-card{height:calc(100dvh - 10px);min-height:0;--art:38%;--profile:clamp(48px,8vw,74px);--words:clamp(13px,min(2.16vw,4.1dvh),16px)}
      #opening-sequence-screen .opening-header{grid-template-columns:1fr auto 1fr;min-height:34px;padding:3px 9px;gap:4px}
      #opening-sequence-screen .opening-header>*{grid-row:1;grid-column:auto}
      #opening-sequence-screen .opening-title{font-size:clamp(17px,2.9vw,23px)}
      #opening-sequence-screen .opening-faction,#opening-sequence-screen .opening-progress{font-size:12px}
      .opening-scene{inset:0 calc(100% - var(--art)) 0 0;transition:right .4s ease-out}
      #opening-sequence-screen.establish .opening-scene{right:0}
      .opening-scene-label{gap:6px;font-size:16px;bottom:5px}
      .opening-scene-label::before,.opening-scene-label::after{width:12%}
      #opening-sequence-screen .opening-dialogue{display:block;inset:0 0 0 var(--art);height:auto;border-left:1px solid #b69c5e;border-top:0;padding:6px 8px}
      .opening-speaker-portrait{width:var(--profile);float:left;margin:0 9px 3px 0}
      .opening-speaker-name{font-size:var(--words)}
      #opening-sequence-screen .opening-speaker-text{margin-top:3px;line-height:1.35}
      #opening-sequence-screen .opening-actions{padding:3px 8px}
    }
    @media(prefers-reduced-motion:reduce){
      #opening-sequence-screen *{transition:none!important;transform:none!important}
    }

  `;document.head.appendChild(style);

  const confirm=$('opening-confirm-screen');
  let guide=false;
  const screen=document.createElement('div');screen.id='opening-sequence-screen';screen.hidden=true;screen.innerHTML='<section class="opening-card" role="dialog" aria-modal="true" aria-label="オープニング"><div class="opening-header"><div id="opening-faction" class="opening-faction"></div><div id="opening-title" class="opening-title"></div><div id="opening-progress" class="opening-progress"></div></div><div class="opening-stage"><div class="opening-scene"><img id="opening-scene-a" class="opening-scene-image" alt=""><img id="opening-scene-b" class="opening-scene-image" alt=""><div id="opening-scene-label" class="opening-scene-label"></div></div><div class="opening-dialogue"><img id="opening-speaker-portrait" class="opening-speaker-portrait" alt=""><div class="opening-speech"><div id="opening-speaker-name" class="opening-speaker-name"></div><div id="opening-speaker-text" class="opening-speaker-text" aria-live="polite"></div></div></div></div><div class="opening-actions"><button id="opening-return-title">スタート画面へ戻る</button><button id="opening-reveal" type="button" hidden>台詞を表示</button><button id="opening-next">次へ</button></div></section>';document.body.appendChild(screen);

  function commander(faction){const state=window.__phase2UI?.getState?.();return state?.commanders?.[CHIEF_ID[faction]]||window.COMMANDER_ENCYCLOPEDIA_V0_82?.entries?.find(entry=>entry.id===CHIEF_ID[faction])||null;}
  function speakerFor(scene,faction){if(scene.speaker==='CHIEF'){const chief=commander(faction);return{name:chief?.name||'総司令官',portrait:chief?.portrait||''};}const adjutant=window.POLITICAL_PHASE_CONFIG?.adjutants?.[faction]||{};return{name:adjutant.name||`${FACTION_LABEL[faction]}副官`,portrait:adjutant.portrait||''};}
  const dialogue=screen.querySelector('.opening-dialogue'),card=screen.querySelector('.opening-card');
  const art=[ $('opening-scene-a'),$('opening-scene-b') ];
  const nextButton=$('opening-next'),revealButton=$('opening-reveal');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let epoch=0,captionTimer,speechTimer,preload;
  function clearCue(){
    clearTimeout(captionTimer);
    clearTimeout(speechTimer);
  }
  function reveal(immediate=false){
    if(screen.hidden||transitioning||!screen.classList.contains('awaiting'))return;
    clearCue();
    if(immediate)screen.classList.add('instant');
    screen.classList.remove('establish','no-caption','awaiting');
    dialogue.removeAttribute('aria-hidden');
    nextButton.hidden=false;
    if(revealButton===document.activeElement)nextButton.focus({preventScroll:true});
    revealButton.hidden=true;
  }
  function writeSpeech(scene,speaker){
    $('opening-speaker-name').textContent=speaker.name;
    const face=$('opening-speaker-portrait');
    face.alt=speaker.name;
    if(face.getAttribute('src')!==speaker.portrait)face.src=speaker.portrait;
    const text=$('opening-speaker-text');
    text.replaceChildren();
    for(const line of scene.lines){
      const row=document.createElement('span');
      row.className='verse';
      line.split('*').forEach((s,i)=>{
        if(!s)return;
        const target=i%2?document.createElement('strong'):row;
        if(target!==row)row.append(target);
        if(s.includes('|')){
          // A bar marks a preferred wrap between clauses on narrower screens.
          for(const clause of s.split('|')){
            const phrase=document.createElement('span');
            phrase.className='clause';
            phrase.textContent=clause;
            target.append(phrase);
          }
        }else target.append(document.createTextNode(s));
      });
      text.append(row);
    }
    dialogue.scrollTop=0;
  }
  function showScene(index){
    const token=++epoch,scenes=OPENING[pendingFaction],scene=scenes[index],first=index===0;
    const next=art[front],previous=art[1-front],speaker=speakerFor(scene,pendingFaction);
    clearCue();
    sceneIndex=index;
    transitioning=true;
    screen.classList.toggle('establish',first);
    screen.classList.add('awaiting','no-caption');
    screen.classList.remove('instant');
    dialogue.setAttribute('aria-hidden','true');
    $('opening-faction').textContent=FACTION_LABEL[pendingFaction];
    $('opening-progress').textContent=(index+1)+' / '+scenes.length;
    $('opening-title').textContent=scene.title;
    $('opening-scene-label').textContent=scene.date;
    writeSpeech(scene,speaker);
    nextButton.textContent=index===scenes.length-1?'ゲーム開始':'次へ';
    if(nextButton===document.activeElement)screen.focus({preventScroll:true});
    nextButton.hidden=true;
    revealButton.hidden=false;
    revealButton.disabled=true;
    card.scrollTop=0;
    next.classList.remove('active');
    next.classList.toggle('arrival',first);
    next.alt=scene.date+'　'+scene.title;
    next.style.transition='none';
    next.style.opacity='0';
    const ready=()=>{
      if(token!==epoch||screen.hidden)return;
      next.onload=next.onerror=null;
      const ok=!!next.naturalWidth;
      if(!ok)next.alt='背景を読み込めませんでした';
      requestAnimationFrame(()=>{
        if(token!==epoch||screen.hidden)return;
        next.getBoundingClientRect();
        next.style.transition='';
        next.style.opacity='';
        next.classList.add('active');
        previous.classList.remove('active');
        front=1-front;
        transitioning=false;
        revealButton.disabled=false;
        if((motion.matches&&!first)||!ok){reveal(true);return;}
        const delay=first?2000:pendingFaction==='BRITISH'&&index===5?650:420;
        if(first)captionTimer=setTimeout(()=>screen.classList.remove('no-caption'),960);
        else screen.classList.remove('no-caption');
        speechTimer=setTimeout(()=>reveal(),delay);
      });
    };
    next.onload=ready;next.onerror=ready;
    next.src=scene.image;
    if(next.complete)ready();
    preload=null;
    if(scenes[index+1]){preload=new Image();preload.src=scenes[index+1].image;}
  }
  function beginOpening(){
    if(!pendingFaction||!screen.hidden)return;
    $('game-start-screen').inert=true;
    confirm.hidden=true;
    screen.className='opening-'+pendingFaction.toLowerCase();
    screen.hidden=false;
    document.documentElement.classList.add('opening-active');
    front=0;
    showScene(0);
    screen.tabIndex=-1;
    screen.focus({preventScroll:true});
    window.__openingBGM?.play?.(false);
  }
  function releaseOpeningImages(){
    ++epoch;clearCue();preload=null;
    for(const img of [...art,$('opening-speaker-portrait')]){
      img.onload=img.onerror=null;
      img.removeAttribute('src');
      img.classList.remove('active');
    }
  }
  function closeOpening(){
    confirm.hidden=true;screen.hidden=true;releaseOpeningImages();
    document.documentElement.classList.remove('opening-active');
    pendingFaction=null;sceneIndex=0;transitioning=false;
    window.__gameStartUI?.showStart?.();
  }
  function requestStart(faction){
    if(!OPENING[faction]||!window.__gameStartUI.selectSide(faction))return;
    pendingFaction=faction;guide=false;
  }
  function nextScene(){
    if(transitioning||!pendingFaction||screen.hidden)return;
    if(screen.classList.contains('awaiting')){reveal(true);return;}
    const scenes=OPENING[pendingFaction];
    if(sceneIndex>=scenes.length-1){window.__gameStartUI.startNew(pendingFaction,guide);return;}
    showScene(sceneIndex+1);
  }
  revealButton.addEventListener('click',()=>reveal(true));
  screen.querySelector('.opening-scene').addEventListener('click',()=>reveal(true));
  motion.addEventListener?.('change',()=>{if(motion.matches)reveal(true);});


  $('opening-confirm-cancel').addEventListener('click',()=>{pendingFaction=null;guide=false;window.__gameStartUI.resetTitle(true);});
  for(const id of ['opening-confirm-execute','tutorial-opt-in'])$(id).addEventListener('click',event=>{if(!pendingFaction||!window.__gameStartUI.titleReady(event))return;guide=id==='tutorial-opt-in';beginOpening();});
  $('opening-return-title').addEventListener('click',closeOpening);
  $('opening-next').addEventListener('click',nextScene);
  screen.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.repeat&&event.target===screen){event.preventDefault();nextScene();}});
  window.BeforeTheStarsOpening={version:'0.89-C3',requestStart,beginOpening,closeOpening,scenes:OPENING,isActive:()=>!screen.hidden};
})();
