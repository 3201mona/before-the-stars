/* Copyright © 2026 さつまいモナ（satumaimona）. 利用条件: ../LICENSE.txt */

(function(){
  'use strict';
  const SAVE_KEY=window.__phase2UI?.saveKey||'american-revolution-slg/army-phase2/v0.36-political-ui-unified-candidate',CITY_SAVE_KEY=window.__cityCommandUI?.saveKey||'american-revolution-slg/city-command/v0.37-political-layout-candidate',STARTED_KEY='american-revolution-slg/v0.29/game-started',AUTO_START_KEY='american-revolution-slg/v0.29/auto-start-once',PENDING_KEY='american-revolution-slg/v0.29/pending-faction',PENDING_RANDOM_SEED_KEY='american-revolution-slg/v0.53/pending-random-seed',$=id=>document.getElementById(id);
  const storage=window.localStorage;
  const style=document.createElement('style');style.textContent=`
#game-start-screen{display:grid;position:fixed;inset:0;z-index:400;place-items:safe center;background:#060e1b;overflow:auto;padding:8px;box-sizing:border-box;color:#fff2cb;font-family:Meiryo,"Yu Gothic",sans-serif;font-weight:bold;line-height:1.5}
#game-start-screen[hidden],#game-start-screen [hidden]{display:none!important}
#game-start-screen .game-start-card{position:relative;background:#0c1a32;width:min(820px,100%);min-width:0;min-height:694px;isolation:isolate;text-align:center;--ground:#0c1a32;--trim:#b68c50;--gold:#f6cf7c;--soft:#c1cbdc;--ink:#fff2cb}
#game-start-screen :is(button,a){cursor:pointer;touch-action:manipulation}
#game-start-screen :is(button,a):focus-visible{outline:2px solid #ffe092;outline-offset:4px}
#game-start-screen button{display:inline-flex;align-items:center;justify-content:center;font:inherit;color:inherit;min-width:0;width:auto;padding:0;margin:0;letter-spacing:normal;line-height:1.5;border:0;box-shadow:none;border-radius:0;background:none;transition:none;transform:none}
#game-start-screen :is(p,h1,h2,h3){margin:0;padding:0;background:none;border:none;width:auto;line-height:1.5}
#game-start-screen .game-start-card *{box-sizing:border-box}
#game-start-screen .game-start-card:before{content:"";position:absolute;inset:5px;border:2px solid var(--trim);z-index:-1}
#game-start-screen .game-start-card .corner{position:absolute;width:26px;height:26px;background:var(--ground);clip-path:polygon(0 0,100% 0,100% 27%,65% 27%,65% 65%,27% 65%,27% 100%,0 100%);background-color:var(--trim);z-index:-1}
#game-start-screen .game-start-card .corner:after{content:"";position:absolute;inset:0;background:var(--ground);clip-path:polygon(0 0,100% 0,100% 19%,58% 19%,58% 58%,19% 58%,19% 100%,0 100%)}
#game-start-screen .game-start-card .corner:nth-child(1){left:0;top:0}#game-start-screen .game-start-card .corner:nth-child(2){right:0;top:0;transform:rotate(90deg)}#game-start-screen .game-start-card .corner:nth-child(3){right:0;bottom:0;transform:rotate(180deg)}#game-start-screen .game-start-card .corner:nth-child(4){left:0;bottom:0;transform:rotate(270deg)}

#game-start-screen .game-start-card .edge{position:absolute;top:18px;height:40px;display:flex;align-items:center;color:var(--soft);font:bold 17px Consolas,monospace}
#game-start-screen .game-start-card .version{left:36px;letter-spacing:.5px}
#game-start-screen .game-start-card #bgm-toggle-title{right:24px;top:18px!important;height:40px!important;min-width:110px!important;border:none!important;background:none!important;font:bold 17px Consolas,monospace!important;color:var(--soft)!important}
#game-start-screen .game-start-card #bgm-toggle-title:before{content:"♫";margin-right:9px}
#game-start-screen .game-start-card #bgm-toggle-title:hover{color:var(--gold)!important}
#game-start-screen .game-start-card .brand{display:flex;flex-direction:column;align-items:center;padding-top:39px;pointer-events:none}
#game-start-screen .game-start-card .pixel{display:flex;flex-direction:column;align-items:center;gap:23px}
#game-start-screen .game-start-card .pixel h1{display:flex;flex-direction:column;align-items:center;gap:6px}
#game-start-screen .game-start-card .pixel svg{display:block;max-width:80vw;width:auto;height:auto;background:transparent}
#game-start-screen .game-start-card .pixel>svg{width:402px}#game-start-screen .game-start-card .pixel h1 svg{width:540px}#game-start-screen .game-start-card .pixel h1 svg+svg{width:488px}
#game-start-screen .game-start-card .brand h2{color:var(--gold);font-size:20px;letter-spacing:.3em;padding-left:.3em;display:flex;align-items:center;gap:18px;line-height:1.5;margin-top:3px;text-shadow:2px 2px #020617}
#game-start-screen .game-start-card .brand h2:before,#game-start-screen .game-start-card .brand h2:after{content:"";width:78px;height:2px;background:var(--trim)}
#game-start-screen .game-start-card .subtitle{font-size:24px;letter-spacing:.19em;padding-left:.19em;margin-top:4px;text-shadow:2px 2px #020617}
#game-start-screen .game-start-card .bts-actions{width:84%;margin:13px auto 0;min-height:281px;display:grid;align-items:center}
#game-start-screen .game-start-card #title-menu,#game-start-screen .game-start-card #opening-confirm-screen,#game-start-screen .game-start-card #title-records{display:flex;flex-direction:column;justify-content:center;align-items:center;width:100%;gap:13px}
#game-start-screen .game-start-card #title-menu{gap:15px}
#game-start-screen .game-start-card #title-prompt{font-size:19px;letter-spacing:.07em;color:var(--soft)}
#game-start-screen .game-start-card .resume-row{display:flex;justify-content:center;gap:10px;width:100%}
#game-start-screen .game-start-card .resume-row:has(#game-continue-button[hidden]):has(#title-other[hidden]){display:none}
#game-start-screen .game-start-card #game-continue-button,#game-start-screen .game-start-card #title-other,#game-start-screen .game-start-card #title-record-list button{color:var(--gold);height:50px;background:#1c2836;border:2px solid #87754e;font-size:19px;flex:1}
#game-start-screen .game-start-card #title-other{flex:0 0 138px;font-size:16px;color:var(--soft);border-color:#52647b;background:none}
#game-start-screen .game-start-card :is(#game-continue-button,#title-other,#title-record-list button):hover{border-color:var(--gold)}
#game-start-screen .game-start-card .flex{display:flex;gap:24px;width:100%;justify-content:center}
#game-start-screen .game-start-card .blue{--face:#183d74;--edge:#7db6f3;--low:#102852;--lite:#d9eaff}
#game-start-screen .game-start-card .red{--face:#772b37;--edge:#ee9792;--low:#531b2a;--lite:#ffe0d6}
#game-start-screen .game-start-card button.btn{display:flex;position:relative;align-items:center;justify-content:center;flex:1;min-width:0;border:3px solid var(--edge);box-shadow:0 5px 0 #050e1d,inset 0 -5px var(--low);background:var(--face);color:#fff8e9;text-shadow:2px 2px var(--low);letter-spacing:.035em}
#game-start-screen .game-start-card button.btn:active{transform:translateY(2px)}
#game-start-screen .game-start-card button.btn:hover,#game-start-screen .game-start-card button.btn:focus-visible{border-color:#ffe485}
#game-start-screen .game-start-card .btn:before{content:"";position:absolute;left:15px;width:12px;height:20px;clip-path:polygon(0 0,33% 0,33% 16%,66% 16%,66% 32%,100% 32%,100% 68%,66% 68%,66% 84%,33% 84%,33% 100%,0 100%);background:#ffdd71;visibility:hidden}
#game-start-screen .game-start-card .btn:hover:before,#game-start-screen .game-start-card .btn:focus-visible:before{visibility:visible}
#game-start-screen .game-start-card button.side{font-size:26px;height:104px;flex-direction:column;gap:7px}
#game-start-screen .game-start-card .side small{font-size:15px;color:var(--lite);letter-spacing:0;font-weight:500}
#game-start-screen .game-start-card #title-aux{display:flex;justify-content:center;align-items:center;gap:10px;font-size:17px;color:var(--ink);margin-top:8px}
#game-start-screen .game-start-card #title-menu:has(#game-continue-button[hidden]) #title-aux{margin-top:17px}
#game-start-screen .game-start-card #title-aux button,#game-start-screen .game-start-card #title-aux a,#game-start-screen .game-start-card button.title-back{font-size:inherit;text-decoration:none;color:inherit;padding:7px 16px}
#game-start-screen .game-start-card #title-aux span{height:16px;width:2px;background:var(--trim)}
#game-start-screen .game-start-card #title-aux button:hover,#game-start-screen .game-start-card a:hover,#game-start-screen .game-start-card button.title-back:hover{color:#ffda79;text-decoration:underline}
#game-start-screen .game-start-card footer{display:block;font-size:13px;color:#a3b2c7;font-weight:400;letter-spacing:.02em;margin:4px auto 0;padding:0 14px 19px}
#game-start-screen .game-start-card footer a{color:inherit;text-decoration:none}
#game-start-screen .game-start-card #title-records-heading{font-size:23px;color:var(--edge,var(--gold));display:flex;align-items:center;gap:18px;outline:none}
#game-start-screen .game-start-card #title-save-note{font-size:15px;color:#ffd399;line-height:1.4}
#game-start-screen .game-start-card #tutorial-opt-in{background:#1c2e46;box-shadow:0 5px #050e1d,inset 0 -5px #142035;border-color:#c9a36c;color:#ffe2a3;text-shadow:2px 2px #0e1b2c}
#game-start-screen .game-start-card #tutorial-opt-in:hover,#game-start-screen .game-start-card #tutorial-opt-in:focus-visible{border-color:#ffe485}
#game-start-screen .game-start-card button.title-back{color:var(--soft);font-size:16px;margin-top:2px}
#game-start-screen .game-start-card #title-record-list{display:grid;gap:10px;width:100%}
#game-start-screen .game-start-card #title-record-list button{width:100%;font-size:18px}
#game-start-screen .game-start-card #title-records{gap:15px}
@media(max-height:705px) and (min-width:651px){
#game-start-screen .game-start-card{min-height:0!important}
#game-start-screen .game-start-card .brand{padding-top:19px}#game-start-screen .game-start-card .pixel{gap:10px}#game-start-screen .game-start-card .pixel h1{gap:3px}#game-start-screen .game-start-card .pixel h1 svg{height:clamp(35px,7vh,56px)}#game-start-screen .game-start-card .pixel h1 svg+svg{height:clamp(51px,11vh,90px)}
#game-start-screen .game-start-card .bts-actions{min-height:263px;margin-top:4px}#game-start-screen .game-start-card .subtitle{font-size:21px}#game-start-screen .game-start-card #title-menu{gap:9px}#game-start-screen .game-start-card button.side{height:86px}
}
@media(max-width:700px){
#game-start-screen .game-start-card{min-height:0!important;padding-bottom:4px}#game-start-screen .game-start-card .version{left:22px;font-size:14px}
#game-start-screen .game-start-card #bgm-toggle-title{right:10px;font-size:14px!important}#game-start-screen .game-start-card .brand{padding-top:64px}
#game-start-screen .game-start-card .pixel{gap:12px}#game-start-screen .game-start-card .pixel h1{gap:4px}#game-start-screen .game-start-card .pixel svg{max-width:76vw}#game-start-screen .game-start-card .pixel h1 svg+svg{max-width:66vw}
#game-start-screen .game-start-card .brand h2{font-size:15px;gap:9px}#game-start-screen .game-start-card .brand h2:before,#game-start-screen .game-start-card .brand h2:after{width:34px}#game-start-screen .game-start-card .subtitle{font-size:19px}
#game-start-screen .game-start-card .bts-actions{width:87%;min-height:322px;margin-top:10px}
#game-start-screen .game-start-card .flex{gap:10px}#game-start-screen .game-start-card button.side{font-size:clamp(15px,3.8vw,21px);height:80px}#game-start-screen .game-start-card .side small{font-size:12px}#game-start-screen .game-start-card .btn:before{display:none}
#game-start-screen .game-start-card #game-continue-button,#game-start-screen .game-start-card #title-record-list button{font-size:15px}#game-start-screen .game-start-card #title-other{flex-basis:88px;font-size:13px}
#game-start-screen .game-start-card #title-prompt,#game-start-screen .game-start-card #title-aux{font-size:16px}#game-start-screen .game-start-card #title-menu{gap:10px}
#game-start-screen .game-start-card footer{font-size:12px}#game-start-screen .game-start-card footer a{display:block;margin-top:4px}
}
@media(max-width:540px){
#game-start-screen .game-start-card .flex{flex-direction:column;gap:12px}#game-start-screen .game-start-card button.btn{flex:none;width:100%}#game-start-screen .game-start-card button.side{font-size:20px;height:70px;gap:1px}
#game-start-screen .game-start-card #game-continue-button{font-size:14px}#game-start-screen .game-start-card #title-other{flex-basis:74px}#game-start-screen .game-start-card .resume-row{gap:5px}
}
@media(prefers-reduced-motion:no-preference){
#game-start-screen .game-start-card .btn.picked{animation:bts-edge .15s steps(3) both}
#game-start-screen .game-start-card .arrive{animation:bts-arrive .17s steps(5) both}
}


#game-start-screen .game-start-card .pixel svg{overflow:visible}
#game-start-screen .game-start-card .bts-starlight{transform-box:fill-box;transform-origin:center}
#game-start-screen .game-start-card #opening-confirm-screen{gap:7px}
#game-start-screen .game-start-card .marquis{width:100%;display:grid;grid-template-columns:auto minmax(0,1fr);gap:12px 18px;padding:13px 16px 18px;align-items:center;text-align:left;border:2px solid #72d6c8;outline:1px solid #051f26;outline-offset:1px;background:linear-gradient(112deg,#123b44,#0d252f 52%,#0c202b);box-shadow:0 0 12px #48dac41a,inset 0 0 0 4px #081b22,inset 0 0 0 5px #376067;line-height:1.5}
#game-start-screen .game-start-card .marquis img{display:block;width:92px;height:112px;object-fit:cover;object-position:center top;image-rendering:pixelated;border:1px solid #74c3bb;padding:2px;background:#0c171a}
#game-start-screen .game-start-card #opening-confirm-message{display:flex;align-items:baseline;outline:none;flex-wrap:wrap;justify-content:space-between;gap:4px 8px;font-size:18px;letter-spacing:0;line-height:1.4;padding-bottom:7px;border-bottom:1px solid #416369}
#game-start-screen .game-start-card #opening-confirm-message strong{color:#ffdb8b;font-size:19px;letter-spacing:.03em}
#game-start-screen .game-start-card #opening-confirm-message b{font-size:16px;color:var(--edge)}
#game-start-screen .game-start-card #opening-confirm-message .campaign span{color:#c0d0cf;font-size:15px;font-weight:500;margin-left:12px}
#game-start-screen .game-start-card .marquis p{font-size:20px;color:#fff6e3;font-weight:500;line-height:1.6;margin-top:11px}
#game-start-screen .game-start-card .marquis p span{display:inline-block;max-width:100%}
#game-start-screen .game-start-card .marquis .flex{grid-column:1/-1;gap:14px}
#game-start-screen .game-start-card #opening-confirm-screen .btn{height:54px;font-size:20px;letter-spacing:0}
#game-start-screen .game-start-card #opening-confirm-screen .btn:before{left:10px}
#game-start-screen .game-start-card #opening-confirm-screen .btn:focus-visible{outline-offset:2px}
#game-start-screen .game-start-card #opening-confirm-screen .title-back{padding:3px 16px}
@media(max-width:790px){
#game-start-screen .game-start-card #opening-confirm-screen .btn{font-size:17px}
#game-start-screen .game-start-card .marquis{gap:10px 14px;padding:12px 14px 17px}
#game-start-screen .game-start-card .marquis p{font-size:18px;margin-top:6px}
#game-start-screen .game-start-card #opening-confirm-message strong{font-size:17px}
#game-start-screen .game-start-card #opening-confirm-message b,#game-start-screen .game-start-card #opening-confirm-message .campaign span{font-size:14px}
#game-start-screen .game-start-card #opening-confirm-message .campaign span{margin-left:6px}
}
@media(max-width:700px){
#game-start-screen .game-start-card #opening-confirm-message{padding-bottom:4px;gap:3px 6px}
#game-start-screen .game-start-card .marquis p{font-size:16px}
#game-start-screen .game-start-card #title-save-note{font-size:13px}
#game-start-screen .game-start-card #opening-confirm-screen .btn{font-size:clamp(14px,2.7vw,17px);height:50px}
}
@media(max-width:540px){
#game-start-screen .game-start-card .bts-actions{min-height:332px}
#game-start-screen .game-start-card .marquis{gap:11px 10px;padding:12px 12px 16px}
#game-start-screen .game-start-card .marquis .flex{gap:10px}
#game-start-screen .game-start-card .marquis img{width:84px;height:103px}
#game-start-screen .game-start-card .marquis p{font-size:15px;line-height:1.5}
#game-start-screen .game-start-card #opening-confirm-message strong{font-size:16px}
#game-start-screen .game-start-card #opening-confirm-message b,#game-start-screen .game-start-card #opening-confirm-message .campaign span{font-size:12px}
#game-start-screen .game-start-card #opening-confirm-screen .btn{height:46px;font-size:17px}
#game-start-screen .game-start-card #opening-confirm-screen{gap:8px}
}
@media(max-width:365px){
#game-start-screen .game-start-card .marquis img{width:70px;height:86px}
#game-start-screen .game-start-card .marquis p{font-size:clamp(13px,4.1vw,15px);letter-spacing:-.04em}
#game-start-screen .game-start-card #opening-confirm-message .campaign{font-size:12px}
}
@media(max-height:705px) and (min-width:651px){
#game-start-screen .game-start-card .marquis img{width:89px;height:108px}
#game-start-screen .game-start-card #opening-confirm-screen .btn{height:48px}
#game-start-screen .game-start-card #opening-confirm-screen{gap:7px}
}

/* Short screens: keep both answers in view without changing the main menu. */
@media(max-width:700px) and (max-height:705px){
#game-start-screen .game-start-card:has(#opening-confirm-screen:not([hidden])) .bts-actions{min-height:0;margin:15px auto 12px}
#game-start-screen .game-start-card:has(#opening-confirm-screen:not([hidden])) .pixel svg{max-width:min(74vw,42vh)}
#game-start-screen .game-start-card:has(#opening-confirm-screen:not([hidden])) .pixel h1 svg+svg{max-width:min(65vw,38vh)}
}
@media(max-width:540px) and (max-height:620px){
#game-start-screen .game-start-card:has(#opening-confirm-screen:not([hidden])) .brand :is(h2,.subtitle){display:none}
#game-start-screen .game-start-card:has(#opening-confirm-screen:not([hidden])) .bts-actions{margin-bottom:6px}
}
@media(max-height:555px){
#game-start-screen .game-start-card:has(#opening-confirm-screen:not([hidden])) .brand{padding-top:19px;min-height:55px;justify-content:center}
#game-start-screen .game-start-card:has(#opening-confirm-screen:not([hidden])) .brand :is(h1,h2,.subtitle){display:none}
#game-start-screen .game-start-card:has(#opening-confirm-screen:not([hidden])) .pixel>svg{width:min(33vw,255px)}
#game-start-screen .game-start-card:has(#opening-confirm-screen:not([hidden])) .bts-actions{min-height:0;margin:6px auto}
#game-start-screen .game-start-card:has(#opening-confirm-screen:not([hidden])) footer{padding-bottom:14px}
#game-start-screen .game-start-card:has(#opening-confirm-screen:not([hidden])) footer a{display:inline}
#game-start-screen .game-start-card .marquis{gap:8px 12px;padding:10px 12px 14px}
#game-start-screen .game-start-card .marquis img{width:70px;height:86px}
#game-start-screen .game-start-card .marquis p{margin-top:4px;font-size:clamp(13px,4vw,16px)}
#game-start-screen .game-start-card #opening-confirm-screen .btn{height:44px}
}
@keyframes bts-edge{0%,100%{border-color:#fff7bd}48%{border-color:white;box-shadow:inset 0 0 0 4px #ffcf65,0 0 9px #f6bb5b}}
@keyframes bts-arrive{from{opacity:.35;transform:translateY(5px)}to{opacity:1;transform:translateY(0)}}
    #game-almanac-screen{position:fixed;inset:0;z-index:780;display:flex;flex-direction:column;background:#10181d;color:#f1ead7}
    #game-almanac-screen[hidden]{display:none!important}
    .game-almanac-toolbar{display:flex;justify-content:flex-end;padding:8px 14px;background:#1c2b32;border-bottom:2px solid #b89442}
    #game-almanac-close{padding:8px 16px;border:1px solid #c9a03b;background:#42351d;color:#ffe5a2;font-size:16px;cursor:pointer}
    #game-almanac-frame{flex:1;min-height:0;width:100%;border:0;background:#10181d}
  `;document.head.appendChild(style);
  const start=document.createElement('div');
  start.id='game-start-screen';
  start.innerHTML=`<section class="game-start-card" aria-label="BEFORE THE STARS">
<i class="corner"></i><i class="corner"></i><i class="corner"></i><i class="corner"></i>
<span class="edge version">Ver.1.1 β10</span><button id="bgm-toggle-title" class="edge bgm-toggle-button" type="button">BGM ON</button>
<header class="brand">
<div class="pixel"><svg aria-hidden="true" width="402" height="48" viewBox="0 0 402 48" fill="#eab965" shape-rendering="crispEdges"><path transform="translate(15 37) scale(1.7) translate(-5.5 -5)" d="M5 0h1v2h1v2h4v1h-1v1H9v1H8v1h1v3H8v-1H6V9H5v1H3v1H2V8h1V7H2V6H1V5H0V4h4V2h1Z"/><path transform="translate(46 31) scale(1.7) translate(-5.5 -5)" d="M5 0h1v2h1v2h4v1h-1v1H9v1H8v1h1v3H8v-1H6V9H5v1H3v1H2V8h1V7H2V6H1V5H0V4h4V2h1Z"/><path transform="translate(77 25) scale(1.7) translate(-5.5 -5)" d="M5 0h1v2h1v2h4v1h-1v1H9v1H8v1h1v3H8v-1H6V9H5v1H3v1H2V8h1V7H2V6H1V5H0V4h4V2h1Z"/><path transform="translate(108 21) scale(1.7) translate(-5.5 -5)" d="M5 0h1v2h1v2h4v1h-1v1H9v1H8v1h1v3H8v-1H6V9H5v1H3v1H2V8h1V7H2V6H1V5H0V4h4V2h1Z"/><path transform="translate(139 18) scale(1.7) translate(-5.5 -5)" d="M5 0h1v2h1v2h4v1h-1v1H9v1H8v1h1v3H8v-1H6V9H5v1H3v1H2V8h1V7H2V6H1V5H0V4h4V2h1Z"/><path transform="translate(170 17) scale(1.7) translate(-5.5 -5)" d="M5 0h1v2h1v2h4v1h-1v1H9v1H8v1h1v3H8v-1H6V9H5v1H3v1H2V8h1V7H2V6H1V5H0V4h4V2h1Z"/><path transform="translate(201 16) scale(2.4) translate(-5.5 -5)" d="M5 0h1v2h1v2h4v1h-1v1H9v1H8v1h1v3H8v-1H6V9H5v1H3v1H2V8h1V7H2V6H1V5H0V4h4V2h1Z"/><path transform="translate(232 17) scale(1.7) translate(-5.5 -5)" d="M5 0h1v2h1v2h4v1h-1v1H9v1H8v1h1v3H8v-1H6V9H5v1H3v1H2V8h1V7H2V6H1V5H0V4h4V2h1Z"/><path transform="translate(263 18) scale(1.7) translate(-5.5 -5)" d="M5 0h1v2h1v2h4v1h-1v1H9v1H8v1h1v3H8v-1H6V9H5v1H3v1H2V8h1V7H2V6H1V5H0V4h4V2h1Z"/><path transform="translate(294 21) scale(1.7) translate(-5.5 -5)" d="M5 0h1v2h1v2h4v1h-1v1H9v1H8v1h1v3H8v-1H6V9H5v1H3v1H2V8h1V7H2V6H1V5H0V4h4V2h1Z"/><path transform="translate(325 25) scale(1.7) translate(-5.5 -5)" d="M5 0h1v2h1v2h4v1h-1v1H9v1H8v1h1v3H8v-1H6V9H5v1H3v1H2V8h1V7H2V6H1V5H0V4h4V2h1Z"/><path transform="translate(356 31) scale(1.7) translate(-5.5 -5)" d="M5 0h1v2h1v2h4v1h-1v1H9v1H8v1h1v3H8v-1H6V9H5v1H3v1H2V8h1V7H2V6H1V5H0V4h4V2h1Z"/><path transform="translate(387 37) scale(1.7) translate(-5.5 -5)" d="M5 0h1v2h1v2h4v1h-1v1H9v1H8v1h1v3H8v-1H6V9H5v1H3v1H2V8h1V7H2V6H1V5H0V4h4V2h1Z"/></svg><h1 aria-label="BEFORE THE STARS"><svg aria-hidden="true" viewBox="0 0 108 13" width="540" height="65" shape-rendering="crispEdges"><path fill="#020915" transform="translate(1 2)" d="M2 0h8v1h-8zM13 0h10v1h-10zM24 0h10v1h-10zM38 0h4v1h-4zM46 0h8v1h-8zM58 0h10v1h-10zM74 0h10v1h-10zM85 0h5v1h-5zM91 0h5v1h-5zM97 0h10v1h-10zM4 1h2v1h-2zM9 1h2v1h-2zM15 1h2v1h-2zM21 1h2v1h-2zM26 1h2v1h-2zM32 1h2v1h-2zM37 1h2v1h-2zM41 1h2v1h-2zM48 1h2v1h-2zM53 1h2v1h-2zM60 1h2v1h-2zM66 1h2v1h-2zM74 1h2v1h-2zM78 1h2v1h-2zM82 1h2v1h-2zM86 1h2v1h-2zM93 1h2v1h-2zM99 1h2v1h-2zM105 1h2v1h-2zM4 2h2v1h-2zM9 2h2v1h-2zM15 2h2v1h-2zM22 2h1v1h-1zM26 2h2v1h-2zM33 2h1v1h-1zM36 2h2v1h-2zM42 2h2v1h-2zM48 2h2v1h-2zM54 2h2v1h-2zM60 2h2v1h-2zM67 2h1v1h-1zM74 2h1v1h-1zM78 2h2v1h-2zM83 2h1v1h-1zM86 2h2v1h-2zM93 2h2v1h-2zM99 2h2v1h-2zM106 2h1v1h-1zM3 3h2v1h-2zM8 3h2v1h-2zM14 3h2v1h-2zM18 3h1v1h-1zM25 3h2v1h-2zM29 3h1v1h-1zM34 3h2v1h-2zM42 3h2v1h-2zM47 3h2v1h-2zM53 3h2v1h-2zM59 3h2v1h-2zM63 3h1v1h-1zM77 3h2v1h-2zM85 3h2v1h-2zM92 3h2v1h-2zM98 3h2v1h-2zM102 3h1v1h-1zM3 4h2v1h-2zM8 4h2v1h-2zM14 4h2v1h-2zM18 4h1v1h-1zM25 4h2v1h-2zM29 4h1v1h-1zM34 4h2v1h-2zM42 4h2v1h-2zM47 4h2v1h-2zM52 4h2v1h-2zM59 4h2v1h-2zM63 4h1v1h-1zM77 4h2v1h-2zM85 4h2v1h-2zM92 4h2v1h-2zM98 4h2v1h-2zM102 4h1v1h-1zM3 5h6v1h-6zM14 5h5v1h-5zM25 5h5v1h-5zM34 5h2v1h-2zM42 5h2v1h-2zM47 5h6v1h-6zM59 5h5v1h-5zM77 5h2v1h-2zM85 5h9v1h-9zM98 5h5v1h-5zM3 6h2v1h-2zM8 6h2v1h-2zM14 6h2v1h-2zM18 6h1v1h-1zM25 6h2v1h-2zM29 6h1v1h-1zM34 6h2v1h-2zM42 6h2v1h-2zM47 6h2v1h-2zM51 6h2v1h-2zM59 6h2v1h-2zM63 6h1v1h-1zM77 6h2v1h-2zM85 6h2v1h-2zM92 6h2v1h-2zM98 6h2v1h-2zM102 6h1v1h-1zM2 7h2v1h-2zM8 7h2v1h-2zM13 7h2v1h-2zM17 7h1v1h-1zM24 7h2v1h-2zM28 7h1v1h-1zM33 7h2v1h-2zM41 7h2v1h-2zM46 7h2v1h-2zM51 7h2v1h-2zM58 7h2v1h-2zM62 7h1v1h-1zM76 7h2v1h-2zM84 7h2v1h-2zM91 7h2v1h-2zM97 7h2v1h-2zM101 7h1v1h-1zM2 8h2v1h-2zM8 8h2v1h-2zM13 8h2v1h-2zM20 8h1v1h-1zM24 8h2v1h-2zM34 8h2v1h-2zM40 8h2v1h-2zM46 8h2v1h-2zM51 8h2v1h-2zM58 8h2v1h-2zM65 8h1v1h-1zM76 8h2v1h-2zM84 8h2v1h-2zM91 8h2v1h-2zM97 8h2v1h-2zM104 8h1v1h-1zM2 9h2v1h-2zM7 9h2v1h-2zM13 9h2v1h-2zM19 9h2v1h-2zM24 9h2v1h-2zM35 9h2v1h-2zM39 9h2v1h-2zM46 9h2v1h-2zM52 9h2v1h-2zM58 9h2v1h-2zM64 9h2v1h-2zM76 9h2v1h-2zM84 9h2v1h-2zM91 9h2v1h-2zM97 9h2v1h-2zM103 9h2v1h-2zM0 10h8v1h-8zM11 10h10v1h-10zM22 10h6v1h-6zM36 10h4v1h-4zM44 10h6v1h-6zM52 10h3v1h-3zM56 10h10v1h-10zM74 10h6v1h-6zM83 10h5v1h-5zM89 10h5v1h-5zM95 10h10v1h-10z"/><path fill="#98603d" transform="translate(0 1)" d="M2 0h8v1h-8zM13 0h10v1h-10zM24 0h10v1h-10zM38 0h4v1h-4zM46 0h8v1h-8zM58 0h10v1h-10zM74 0h10v1h-10zM85 0h5v1h-5zM91 0h5v1h-5zM97 0h10v1h-10zM4 1h2v1h-2zM9 1h2v1h-2zM15 1h2v1h-2zM21 1h2v1h-2zM26 1h2v1h-2zM32 1h2v1h-2zM37 1h2v1h-2zM41 1h2v1h-2zM48 1h2v1h-2zM53 1h2v1h-2zM60 1h2v1h-2zM66 1h2v1h-2zM74 1h2v1h-2zM78 1h2v1h-2zM82 1h2v1h-2zM86 1h2v1h-2zM93 1h2v1h-2zM99 1h2v1h-2zM105 1h2v1h-2zM4 2h2v1h-2zM9 2h2v1h-2zM15 2h2v1h-2zM22 2h1v1h-1zM26 2h2v1h-2zM33 2h1v1h-1zM36 2h2v1h-2zM42 2h2v1h-2zM48 2h2v1h-2zM54 2h2v1h-2zM60 2h2v1h-2zM67 2h1v1h-1zM74 2h1v1h-1zM78 2h2v1h-2zM83 2h1v1h-1zM86 2h2v1h-2zM93 2h2v1h-2zM99 2h2v1h-2zM106 2h1v1h-1zM3 3h2v1h-2zM8 3h2v1h-2zM14 3h2v1h-2zM18 3h1v1h-1zM25 3h2v1h-2zM29 3h1v1h-1zM34 3h2v1h-2zM42 3h2v1h-2zM47 3h2v1h-2zM53 3h2v1h-2zM59 3h2v1h-2zM63 3h1v1h-1zM77 3h2v1h-2zM85 3h2v1h-2zM92 3h2v1h-2zM98 3h2v1h-2zM102 3h1v1h-1zM3 4h2v1h-2zM8 4h2v1h-2zM14 4h2v1h-2zM18 4h1v1h-1zM25 4h2v1h-2zM29 4h1v1h-1zM34 4h2v1h-2zM42 4h2v1h-2zM47 4h2v1h-2zM52 4h2v1h-2zM59 4h2v1h-2zM63 4h1v1h-1zM77 4h2v1h-2zM85 4h2v1h-2zM92 4h2v1h-2zM98 4h2v1h-2zM102 4h1v1h-1zM3 5h6v1h-6zM14 5h5v1h-5zM25 5h5v1h-5zM34 5h2v1h-2zM42 5h2v1h-2zM47 5h6v1h-6zM59 5h5v1h-5zM77 5h2v1h-2zM85 5h9v1h-9zM98 5h5v1h-5zM3 6h2v1h-2zM8 6h2v1h-2zM14 6h2v1h-2zM18 6h1v1h-1zM25 6h2v1h-2zM29 6h1v1h-1zM34 6h2v1h-2zM42 6h2v1h-2zM47 6h2v1h-2zM51 6h2v1h-2zM59 6h2v1h-2zM63 6h1v1h-1zM77 6h2v1h-2zM85 6h2v1h-2zM92 6h2v1h-2zM98 6h2v1h-2zM102 6h1v1h-1zM2 7h2v1h-2zM8 7h2v1h-2zM13 7h2v1h-2zM17 7h1v1h-1zM24 7h2v1h-2zM28 7h1v1h-1zM33 7h2v1h-2zM41 7h2v1h-2zM46 7h2v1h-2zM51 7h2v1h-2zM58 7h2v1h-2zM62 7h1v1h-1zM76 7h2v1h-2zM84 7h2v1h-2zM91 7h2v1h-2zM97 7h2v1h-2zM101 7h1v1h-1zM2 8h2v1h-2zM8 8h2v1h-2zM13 8h2v1h-2zM20 8h1v1h-1zM24 8h2v1h-2zM34 8h2v1h-2zM40 8h2v1h-2zM46 8h2v1h-2zM51 8h2v1h-2zM58 8h2v1h-2zM65 8h1v1h-1zM76 8h2v1h-2zM84 8h2v1h-2zM91 8h2v1h-2zM97 8h2v1h-2zM104 8h1v1h-1zM2 9h2v1h-2zM7 9h2v1h-2zM13 9h2v1h-2zM19 9h2v1h-2zM24 9h2v1h-2zM35 9h2v1h-2zM39 9h2v1h-2zM46 9h2v1h-2zM52 9h2v1h-2zM58 9h2v1h-2zM64 9h2v1h-2zM76 9h2v1h-2zM84 9h2v1h-2zM91 9h2v1h-2zM97 9h2v1h-2zM103 9h2v1h-2zM0 10h8v1h-8zM11 10h10v1h-10zM22 10h6v1h-6zM36 10h4v1h-4zM44 10h6v1h-6zM52 10h3v1h-3zM56 10h10v1h-10zM74 10h6v1h-6zM83 10h5v1h-5zM89 10h5v1h-5zM95 10h10v1h-10z"/><path fill="#fff9dc" d="M2 0h8v1h-8zM13 0h10v1h-10zM24 0h10v1h-10zM38 0h4v1h-4zM46 0h8v1h-8zM58 0h10v1h-10zM74 0h10v1h-10zM85 0h5v1h-5zM91 0h5v1h-5zM97 0h10v1h-10z"/><path fill="#fff9dc" d="M4 1h2v1h-2zM9 1h2v1h-2zM15 1h2v1h-2zM21 1h2v1h-2zM26 1h2v1h-2zM32 1h2v1h-2zM37 1h2v1h-2zM41 1h2v1h-2zM48 1h2v1h-2zM53 1h2v1h-2zM60 1h2v1h-2zM66 1h2v1h-2zM74 1h2v1h-2zM78 1h2v1h-2zM82 1h2v1h-2zM86 1h2v1h-2zM93 1h2v1h-2zM99 1h2v1h-2zM105 1h2v1h-2z"/><path fill="#ffeec0" d="M4 2h2v1h-2zM9 2h2v1h-2zM15 2h2v1h-2zM22 2h1v1h-1zM26 2h2v1h-2zM33 2h1v1h-1zM36 2h2v1h-2zM42 2h2v1h-2zM48 2h2v1h-2zM54 2h2v1h-2zM60 2h2v1h-2zM67 2h1v1h-1zM74 2h1v1h-1zM78 2h2v1h-2zM83 2h1v1h-1zM86 2h2v1h-2zM93 2h2v1h-2zM99 2h2v1h-2zM106 2h1v1h-1z"/><path fill="#ffeec0" d="M3 3h2v1h-2zM8 3h2v1h-2zM14 3h2v1h-2zM18 3h1v1h-1zM25 3h2v1h-2zM29 3h1v1h-1zM34 3h2v1h-2zM42 3h2v1h-2zM47 3h2v1h-2zM53 3h2v1h-2zM59 3h2v1h-2zM63 3h1v1h-1zM77 3h2v1h-2zM85 3h2v1h-2zM92 3h2v1h-2zM98 3h2v1h-2zM102 3h1v1h-1z"/><path fill="#ffeec0" d="M3 4h2v1h-2zM8 4h2v1h-2zM14 4h2v1h-2zM18 4h1v1h-1zM25 4h2v1h-2zM29 4h1v1h-1zM34 4h2v1h-2zM42 4h2v1h-2zM47 4h2v1h-2zM52 4h2v1h-2zM59 4h2v1h-2zM63 4h1v1h-1zM77 4h2v1h-2zM85 4h2v1h-2zM92 4h2v1h-2zM98 4h2v1h-2zM102 4h1v1h-1z"/><path fill="#ffeec0" d="M3 5h6v1h-6zM14 5h5v1h-5zM25 5h5v1h-5zM34 5h2v1h-2zM42 5h2v1h-2zM47 5h6v1h-6zM59 5h5v1h-5zM77 5h2v1h-2zM85 5h9v1h-9zM98 5h5v1h-5z"/><path fill="#ffeec0" d="M3 6h2v1h-2zM8 6h2v1h-2zM14 6h2v1h-2zM18 6h1v1h-1zM25 6h2v1h-2zM29 6h1v1h-1zM34 6h2v1h-2zM42 6h2v1h-2zM47 6h2v1h-2zM51 6h2v1h-2zM59 6h2v1h-2zM63 6h1v1h-1zM77 6h2v1h-2zM85 6h2v1h-2zM92 6h2v1h-2zM98 6h2v1h-2zM102 6h1v1h-1z"/><path fill="#f4d993" d="M2 7h2v1h-2zM8 7h2v1h-2zM13 7h2v1h-2zM17 7h1v1h-1zM24 7h2v1h-2zM28 7h1v1h-1zM33 7h2v1h-2zM41 7h2v1h-2zM46 7h2v1h-2zM51 7h2v1h-2zM58 7h2v1h-2zM62 7h1v1h-1zM76 7h2v1h-2zM84 7h2v1h-2zM91 7h2v1h-2zM97 7h2v1h-2zM101 7h1v1h-1z"/><path fill="#f4d993" d="M2 8h2v1h-2zM8 8h2v1h-2zM13 8h2v1h-2zM20 8h1v1h-1zM24 8h2v1h-2zM34 8h2v1h-2zM40 8h2v1h-2zM46 8h2v1h-2zM51 8h2v1h-2zM58 8h2v1h-2zM65 8h1v1h-1zM76 8h2v1h-2zM84 8h2v1h-2zM91 8h2v1h-2zM97 8h2v1h-2zM104 8h1v1h-1z"/><path fill="#f4d993" d="M2 9h2v1h-2zM7 9h2v1h-2zM13 9h2v1h-2zM19 9h2v1h-2zM24 9h2v1h-2zM35 9h2v1h-2zM39 9h2v1h-2zM46 9h2v1h-2zM52 9h2v1h-2zM58 9h2v1h-2zM64 9h2v1h-2zM76 9h2v1h-2zM84 9h2v1h-2zM91 9h2v1h-2zM97 9h2v1h-2zM103 9h2v1h-2z"/><path fill="#f4d993" d="M0 10h8v1h-8zM11 10h10v1h-10zM22 10h6v1h-6zM36 10h4v1h-4zM44 10h6v1h-6zM52 10h3v1h-3zM56 10h10v1h-10zM74 10h6v1h-6zM83 10h5v1h-5zM89 10h5v1h-5zM95 10h10v1h-10z"/></svg><svg aria-hidden="true" viewBox="0 0 60 13" width="480" height="104" shape-rendering="crispEdges"><path fill="#020915" transform="translate(1 2)" d="M4 0h5v1h-5zM10 0h2v1h-2zM13 0h10v1h-10zM29 0h2v1h-2zM37 0h8v1h-8zM51 0h5v1h-5zM57 0h2v1h-2zM3 1h2v1h-2zM8 1h4v1h-4zM13 1h2v1h-2zM17 1h2v1h-2zM21 1h2v1h-2zM28 1h3v1h-3zM39 1h2v1h-2zM44 1h2v1h-2zM50 1h2v1h-2zM55 1h4v1h-4zM2 2h2v1h-2zM10 2h2v1h-2zM13 2h1v1h-1zM17 2h2v1h-2zM22 2h1v1h-1zM28 2h4v1h-4zM39 2h2v1h-2zM45 2h2v1h-2zM49 2h2v1h-2zM57 2h2v1h-2zM1 3h2v1h-2zM10 3h1v1h-1zM16 3h2v1h-2zM26 3h2v1h-2zM29 3h2v1h-2zM38 3h2v1h-2zM44 3h2v1h-2zM48 3h2v1h-2zM57 3h1v1h-1zM2 4h3v1h-3zM16 4h2v1h-2zM26 4h2v1h-2zM30 4h2v1h-2zM38 4h2v1h-2zM43 4h2v1h-2zM49 4h3v1h-3zM4 5h4v1h-4zM16 5h2v1h-2zM25 5h2v1h-2zM30 5h2v1h-2zM38 5h6v1h-6zM51 5h4v1h-4zM7 6h3v1h-3zM16 6h2v1h-2zM25 6h2v1h-2zM30 6h3v1h-3zM38 6h2v1h-2zM42 6h2v1h-2zM54 6h3v1h-3zM0 7h1v1h-1zM8 7h2v1h-2zM15 7h2v1h-2zM23 7h9v1h-9zM37 7h2v1h-2zM42 7h2v1h-2zM47 7h1v1h-1zM55 7h2v1h-2zM0 8h2v1h-2zM8 8h2v1h-2zM15 8h2v1h-2zM23 8h2v1h-2zM30 8h2v1h-2zM37 8h2v1h-2zM42 8h2v1h-2zM47 8h2v1h-2zM55 8h2v1h-2zM0 9h4v1h-4zM7 9h2v1h-2zM15 9h2v1h-2zM23 9h2v1h-2zM31 9h2v1h-2zM37 9h2v1h-2zM43 9h2v1h-2zM47 9h4v1h-4zM54 9h2v1h-2zM0 10h2v1h-2zM3 10h5v1h-5zM13 10h6v1h-6zM22 10h5v1h-5zM29 10h5v1h-5zM35 10h6v1h-6zM43 10h3v1h-3zM47 10h2v1h-2zM50 10h5v1h-5z"/><path fill="#a05228" transform="translate(0 1)" d="M4 0h5v1h-5zM10 0h2v1h-2zM13 0h10v1h-10zM29 0h2v1h-2zM37 0h8v1h-8zM51 0h5v1h-5zM57 0h2v1h-2zM3 1h2v1h-2zM8 1h4v1h-4zM13 1h2v1h-2zM17 1h2v1h-2zM21 1h2v1h-2zM28 1h3v1h-3zM39 1h2v1h-2zM44 1h2v1h-2zM50 1h2v1h-2zM55 1h4v1h-4zM2 2h2v1h-2zM10 2h2v1h-2zM13 2h1v1h-1zM17 2h2v1h-2zM22 2h1v1h-1zM28 2h4v1h-4zM39 2h2v1h-2zM45 2h2v1h-2zM49 2h2v1h-2zM57 2h2v1h-2zM1 3h2v1h-2zM10 3h1v1h-1zM16 3h2v1h-2zM26 3h2v1h-2zM29 3h2v1h-2zM38 3h2v1h-2zM44 3h2v1h-2zM48 3h2v1h-2zM57 3h1v1h-1zM2 4h3v1h-3zM16 4h2v1h-2zM26 4h2v1h-2zM30 4h2v1h-2zM38 4h2v1h-2zM43 4h2v1h-2zM49 4h3v1h-3zM4 5h4v1h-4zM16 5h2v1h-2zM25 5h2v1h-2zM30 5h2v1h-2zM38 5h6v1h-6zM51 5h4v1h-4zM7 6h3v1h-3zM16 6h2v1h-2zM25 6h2v1h-2zM30 6h3v1h-3zM38 6h2v1h-2zM42 6h2v1h-2zM54 6h3v1h-3zM0 7h1v1h-1zM8 7h2v1h-2zM15 7h2v1h-2zM23 7h9v1h-9zM37 7h2v1h-2zM42 7h2v1h-2zM47 7h1v1h-1zM55 7h2v1h-2zM0 8h2v1h-2zM8 8h2v1h-2zM15 8h2v1h-2zM23 8h2v1h-2zM30 8h2v1h-2zM37 8h2v1h-2zM42 8h2v1h-2zM47 8h2v1h-2zM55 8h2v1h-2zM0 9h4v1h-4zM7 9h2v1h-2zM15 9h2v1h-2zM23 9h2v1h-2zM31 9h2v1h-2zM37 9h2v1h-2zM43 9h2v1h-2zM47 9h4v1h-4zM54 9h2v1h-2zM0 10h2v1h-2zM3 10h5v1h-5zM13 10h6v1h-6zM22 10h5v1h-5zM29 10h5v1h-5zM35 10h6v1h-6zM43 10h3v1h-3zM47 10h2v1h-2zM50 10h5v1h-5z"/><path fill="#fff2b4" d="M4 0h5v1h-5zM10 0h2v1h-2zM13 0h10v1h-10zM29 0h2v1h-2zM37 0h8v1h-8zM51 0h5v1h-5zM57 0h2v1h-2z"/><path fill="#fff2b4" d="M3 1h2v1h-2zM8 1h4v1h-4zM13 1h2v1h-2zM17 1h2v1h-2zM21 1h2v1h-2zM28 1h3v1h-3zM39 1h2v1h-2zM44 1h2v1h-2zM50 1h2v1h-2zM55 1h4v1h-4z"/><path fill="#ffd36d" d="M2 2h2v1h-2zM10 2h2v1h-2zM13 2h1v1h-1zM17 2h2v1h-2zM22 2h1v1h-1zM28 2h4v1h-4zM39 2h2v1h-2zM45 2h2v1h-2zM49 2h2v1h-2zM57 2h2v1h-2z"/><path fill="#ffd36d" d="M1 3h2v1h-2zM10 3h1v1h-1zM16 3h2v1h-2zM26 3h2v1h-2zM29 3h2v1h-2zM38 3h2v1h-2zM44 3h2v1h-2zM48 3h2v1h-2zM57 3h1v1h-1z"/><path fill="#ffd36d" d="M2 4h3v1h-3zM16 4h2v1h-2zM26 4h2v1h-2zM30 4h2v1h-2zM38 4h2v1h-2zM43 4h2v1h-2zM49 4h3v1h-3z"/><path fill="#ffd36d" d="M4 5h4v1h-4zM16 5h2v1h-2zM25 5h2v1h-2zM30 5h2v1h-2zM38 5h6v1h-6zM51 5h4v1h-4z"/><path fill="#ffd36d" d="M7 6h3v1h-3zM16 6h2v1h-2zM25 6h2v1h-2zM30 6h3v1h-3zM38 6h2v1h-2zM42 6h2v1h-2zM54 6h3v1h-3z"/><path fill="#efad49" d="M0 7h1v1h-1zM8 7h2v1h-2zM15 7h2v1h-2zM23 7h9v1h-9zM37 7h2v1h-2zM42 7h2v1h-2zM47 7h1v1h-1zM55 7h2v1h-2z"/><path fill="#efad49" d="M0 8h2v1h-2zM8 8h2v1h-2zM15 8h2v1h-2zM23 8h2v1h-2zM30 8h2v1h-2zM37 8h2v1h-2zM42 8h2v1h-2zM47 8h2v1h-2zM55 8h2v1h-2z"/><path fill="#efad49" d="M0 9h4v1h-4zM7 9h2v1h-2zM15 9h2v1h-2zM23 9h2v1h-2zM31 9h2v1h-2zM37 9h2v1h-2zM43 9h2v1h-2zM47 9h4v1h-4zM54 9h2v1h-2z"/><path fill="#efad49" d="M0 10h2v1h-2zM3 10h5v1h-5zM13 10h6v1h-6zM22 10h5v1h-5zM29 10h5v1h-5zM35 10h6v1h-6zM43 10h3v1h-3zM47 10h2v1h-2zM50 10h5v1h-5z"/></svg></h1></div>
<h2>星々が輝く前</h2><div class="subtitle">アメリカ独立戦争</div>
</header>
<div class="bts-actions">
<section id="title-menu" aria-label="陣営選択">
<div class="resume-row"><button id="game-continue-button" hidden>続きから</button><button id="title-other" hidden>他の記録</button></div>
<p id="title-prompt">陣営を選択</p>
<div class="flex">
<button class="btn blue side" data-start-faction="PATRIOT">アメリカ独立派<small>大陸会議と大陸軍を指揮</small></button>
<button class="btn red side" data-start-faction="BRITISH">イギリス王党派<small>本国議会と北米英軍を指揮</small></button>
</div>
<nav id="title-aux"><button id="game-open-almanac">人物図鑑</button><span></span><a href="../about.html" target="_blank" rel="noopener">遊び方</a></nav>
</section>
<section id="opening-confirm-screen" aria-labelledby="opening-confirm-message" hidden>
<div class="marquis">
  <img src="assets/commander_portraits/lafayette.png" alt="" width="104" height="126">
  <div>
    <h3 id="opening-confirm-message" tabindex="-1"><strong>ラファイエット侯爵</strong><span class="campaign"><b></b><span>1775年6月</span></span></h3>
    <p id="opening-question"><span>進め方と勝利条件を、</span><span>私がご案内しましょうか？</span></p>
  </div>
  <div class="flex" role="group" aria-labelledby="opening-question">
    <button id="opening-confirm-execute" class="btn">そのまま始める</button>
    <button id="tutorial-opt-in" class="btn">チュートリアルから始める</button>
  </div>
</div>
<p id="title-save-note" hidden></p>
<button class="title-back" id="opening-confirm-cancel">← 陣営選択に戻る</button>
</section>
<section id="title-records" aria-label="他の記録" hidden>
<h3 id="title-records-heading" tabindex="-1">他の記録</h3>
<div id="title-record-list"></div>
<button class="title-back" id="title-record-back">← タイトルに戻る</button>
</section>
</div>
<footer>© 2026 さつまいモナ（satumaimona）　<a href="../about.html" target="_blank" rel="noopener">クレジット・利用条件</a></footer>
</section>
`;
  document.body.appendChild(start);
  const menu=$('title-menu'),confirmPanel=$('opening-confirm-screen'),records=$('title-records');
  let choosing=false,delayId=null,lastFaction=null,unlockAt=0;
  const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  // The two title effects are independent of the game clock and input.
  const sky=start.querySelector('.pixel > svg');
  const titleStars=[...sky.querySelectorAll('path')];
  const metal=[...start.querySelectorAll('.pixel h1 svg')];
  const svgNode=(name,attrs={})=>{
    const node=document.createElementNS('http://www.w3.org/2000/svg',name);
    for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
    return node;
  };
  const titleMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const flares=titleStars.map(star=>{
    const mount=svgNode('g',{transform:star.getAttribute('transform')});
    const light=svgNode('g',{'class':'bts-starlight'});
    const rays=svgNode('path',{d:'M5.5 -4 L6.2 4 14 5.3 6.3 6.1 5.5 14 4.7 6.1 -3 5.3 4.8 4Z',fill:'#fff7cb',opacity:0});
    star.replaceWith(mount);
    star.removeAttribute('transform');
    mount.append(light);
    light.append(rays,star);
    return {light,rays};
  });
  const bands=metal.map((line,index)=>{
    const id='bts-gilt-'+index, width=line.viewBox.baseVal.width;
    const face=line.querySelectorAll('path')[1].getAttribute('d');
    const defs=svgNode('defs'),clip=svgNode('clipPath',{id:id+'-cut'});
    clip.append(svgNode('path',{d:face}),svgNode('path',{d:face,transform:'translate(0 1)'}));
    const gradient=svgNode('linearGradient',{id,x1:'0%',x2:'100%'});
    for(const [offset,color,opacity] of [[0,'#ed9e32',0],[.14,'#ffca46',.55],[.31,'#fff3a9',.96],[.43,'#fff',1],[.55,'#fff',1],[.61,'#fff1a2',.9],[.68,'#fff',0],[.75,'#fff',0],[.79,'#fff',.94],[.83,'#fff',.94],[.85,'#ffe379',.35],[1,'#fff3be',0]]){
      gradient.append(svgNode('stop',{offset,'stop-color':color,'stop-opacity':opacity}));
    }
    defs.append(clip,gradient);
    const glint=svgNode('g',{'clip-path':'url(#'+id+'-cut)'});
    const stripe=svgNode('g',{opacity:0,'class':'bts-reflection'});
    stripe.append(svgNode('rect',{x:-width*.158,y:-1,width:width*.316,height:16,transform:'skewX(-22)',fill:'url(#'+id+')'}));
    glint.append(stripe);
    line.append(defs,glint);
    return {width,stripe};
  });
  const sparkle=svgNode('path',{d:'M0 -3.4 .35 -.55 2.6 0 .35 .5 0 3.4 -.35 .5 -2.6 0 -.35 -.55Z',opacity:0,fill:'#ffffe4',style:'filter:drop-shadow(0 0 .4px #ffd364)'});
  const jewel=svgNode('g');jewel.append(sparkle);metal[1].append(jewel);
  let effects=[],skyFrame=0;
  function endEffects(){
    cancelAnimationFrame(skyFrame);
    for(const fx of effects)fx.cancel();
    effects=[];
  }
  titleMotion.addEventListener?.('change',endEffects);
  function illuminate(){
    endEffects();
    if(reduced()||start.hidden||menu.hidden||choosing||start.inert)return;
    skyFrame=requestAnimationFrame(()=>{
      flares.forEach(({light,rays},i)=>{
        const timing={duration:325,delay:180+45*i,easing:'ease-in-out'};
        effects.push(light.animate([
          {transform:'scale(1)',fill:'#eab965',filter:'none'},
          {transform:'scale(1.32)',fill:'#ffffed',filter:'drop-shadow(0 0 1.8px #ffd765)',offset:.4},
          {transform:'scale(1)',fill:'#eab965',filter:'none'}
        ],timing),rays.animate([{opacity:0},{opacity:1,offset:.4},{opacity:0}],timing));
      });
    });
  }
  function polish(blue){
    endEffects();
    if(reduced())return;
    // Both inscriptions share a single plane of light, even though the rows use different pixel grids.
    for(const {width,stripe} of bands){
      const span=width===108?80:50;
      const center=width/2+(width===108?-2:2);
      const go=blue?1:-1;
      effects.push(stripe.animate([
        {transform:'translateX('+(center-go*span)+'px)',opacity:0},
        {opacity:1,offset:.12},{opacity:1,offset:.88},
        {transform:'translateX('+(center+go*span)+'px)',opacity:0}
      ],{duration:625,easing:'linear'}));
    }
    jewel.setAttribute('transform',blue?'translate(57 1)':'translate(1.5 10)');
    effects.push(sparkle.animate([{opacity:0,transform:'scale(.2)'},{opacity:1,transform:'scale(1.15)',offset:.38},{opacity:0,transform:'scale(.15)'}],{delay:390,duration:255}));
  }


  function displayPanel(panel,focus){
    clearTimeout(delayId);
    choosing=false;
    for(const p of [menu,confirmPanel,records]){
      p.hidden=p!==panel;
      p.classList.toggle('arrive',p===panel&&p!==menu);
    }
    start.querySelector('.picked')?.classList.remove('picked');
    if(focus)focus.focus({preventScroll:true});
  }
  function resetTitle(focus=false){
    endEffects();
    displayPanel(menu,focus?lastFaction:null);
    window.BeforeTheStarsSaveSystem?.refreshContinueButton?.();
  }
  function selectSide(side){
    if(choosing||menu.hidden)return false;
    const blue=side==='PATRIOT',button=menu.querySelector('[data-start-faction="'+side+'"]');
    if(!button)return false;
    choosing=true;
    lastFaction=button;
    confirmPanel.className=blue?'blue':'red';
    $('opening-confirm-message').querySelector('b').textContent=button.firstChild.textContent;
    const note=$('title-save-note');
    note.textContent=window.BeforeTheStarsSaveSystem?.newGameNote?.()||'';
    note.hidden=!note.textContent;
    const fast=reduced();
    unlockAt=performance.now()+(fast?0:285);
    polish(blue);
    if(!fast)button.classList.add("picked");
    const reveal=()=>{
      displayPanel(confirmPanel,$('opening-confirm-message'));
      if(!fast){
        const actions=confirmPanel.querySelector('.flex');
        actions.inert=true;
        setTimeout(()=>{actions.inert=false;},145);
      }
    };
    if(fast)reveal();else delayId=setTimeout(reveal,145);
    return true;
  }
  function titleReady(event){
    return !choosing&&!confirmPanel.hidden&&(!event||!event.detail||performance.now()>=unlockAt);
  }
  $('title-other').onclick=()=>{
    if(choosing)return;
    endEffects();
    const list=$('title-record-list');
    list.replaceChildren();
    for(const record of window.BeforeTheStarsSaveSystem.otherRecords()){
      const b=document.createElement('button');
      b.textContent=record.label;
      b.dataset.record=record.kind;
      b.onclick=()=>window.BeforeTheStarsSaveSystem.restoreRecord(record);
      list.appendChild(b);
    }
    if(list.childElementCount)displayPanel(records,$('title-records-heading'));
  };
  $('title-record-back').onclick=()=>displayPanel(menu,$('title-other'));
  start.addEventListener('keydown',e=>{
    if(e.key==='Escape'){
      if(choosing||!confirmPanel.hidden)$('opening-confirm-cancel').click();
      else if(!records.hidden)$('title-record-back').click();
      return;
    }
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
    const buttons=(menu.hidden?confirmPanel:menu).querySelectorAll('.btn');
    if(![...buttons].includes(e.target)&&e.target!==$('opening-confirm-message'))return;
    e.preventDefault();buttons[e.key==='ArrowLeft'?0:1].focus();
  });

	  function dismissGameOverlays(){document.querySelectorAll('#political-phase-modal,#opinion-command-modal,#routine-order-confirm,#field-army-modal,#battle-modal,#event-notification-modal').forEach(el=>{if(el)el.hidden=true;});}
  function showStart(){window.__politicalPhaseBGM?.stop?.(true);window.__commandPhaseBGM?.stop?.(true);dismissGameOverlays();start.hidden=false;start.inert=false;resetTitle();illuminate();window.__bgmControl?.render?.();window.__bgmControl?.syncAll?.();}
  function clearCampaignCache(){storage.removeItem(SAVE_KEY);storage.removeItem(CITY_SAVE_KEY);}
  function freshRandomSeed(){return Math.floor(Math.random()*2147483646)+1;}
  function manualSave(){if(window.__phase2UI?.saveState)window.__phase2UI.saveState();}
  function manualLoad(){if(window.__phase2UI?.loadState)window.__phase2UI.loadState();}
  function startNew(faction,guide=false){
    if(!['PATRIOT','BRITISH'].includes(faction))return;
    try{
      storage.setItem(PENDING_KEY,faction);
      storage.setItem(PENDING_RANDOM_SEED_KEY,String(freshRandomSeed()));
      storage.setItem(STARTED_KEY,'1');
      storage.setItem(AUTO_START_KEY,'1');
      window.BeforeTheStarsSaveSystem.protectCampaign();
      clearCampaignCache();
    }catch(error){
      for(const key of [PENDING_KEY,PENDING_RANDOM_SEED_KEY,AUTO_START_KEY]){
        try{storage.removeItem(key);}catch{}
      }
      window.alert('新規開始を中止しました。今の戦局を保護できませんでした。保存容量や記録をご確認ください。');
      return;
    }
    window.__openingBGM?.stop?.(true);
    window.BTSTutorial?.prepare(guide?faction:null);
    location.reload();
  }

  function requestNew(faction){if(window.BeforeTheStarsOpening?.requestStart)window.BeforeTheStarsOpening.requestStart(faction);else startNew(faction);}

  function savedFlowPhase(state){
    const phase=state?.runtime_flow_phase;
    if(phase==='POLITICAL'||phase==='COMMAND')return phase;
    /* Backward compatibility: old saves did not persist phase. Only a genuinely unopened political month defaults to POLITICAL. */
    const key=`${state?.calendar?.year}-${state?.calendar?.month}`;
    const opened=state?.political_phase?.last_opened;
    const openedKey=opened?`${opened.year}-${opened.month}`:'';
    return window.POLITICAL_PHASE_CONFIG?.political_months?.includes(state?.calendar?.month)&&openedKey!==key?'POLITICAL':'COMMAND';
  }
  function resumeSavedFlow(){
    if(start.hidden===false)return;
    window.__openingBGM?.stop?.(true);
    const state=window.__phase2UI.getState();
    window.__cityCommandUI.setFaction(state.current_faction);
    window.__cityCommandUI.syncCalendar(state.calendar);
    document.querySelectorAll('#political-phase-modal,#political-notice-modal,#political-close-confirm').forEach(el=>{if(el)el.hidden=true;});
    const resume=()=>{if(window.__eventNotificationUI?.resumeCommandFlow)window.__eventNotificationUI.resumeCommandFlow();else window.__battleUI?.resumePendingBattle?.();};
    if(savedFlowPhase(state)==='POLITICAL')window.__politicalPhaseUI.open(resume);else resume();
    window.__bgmControl?.syncAll?.();
  }
  start.querySelectorAll('[data-start-faction]').forEach(button=>button.addEventListener('click',()=>requestNew(button.dataset.startFaction)));
  $('game-continue-button').addEventListener('click',()=>{window.__openingBGM?.stop?.(true);start.hidden=true;resumeSavedFlow();});
  const almanac=document.createElement('section');almanac.id='game-almanac-screen';almanac.hidden=true;
  almanac.setAttribute('role','dialog');almanac.setAttribute('aria-modal','true');almanac.setAttribute('aria-label','人物図鑑');
  almanac.innerHTML='<div class="game-almanac-toolbar"><button id="game-almanac-close" type="button">ゲーム本体へ戻る</button></div><iframe id="game-almanac-frame" title="人物図鑑"></iframe>';
  document.body.appendChild(almanac);
  const almanacFrame=$('game-almanac-frame');
  let almanacFocus=null,almanacOverflow='';
  function closeAlmanac(){
    if(almanac.hidden)return;
    almanac.hidden=true;start.inert=false;document.body.style.overflow=almanacOverflow;
    almanacFrame.removeAttribute('src');
    almanacFocus?.focus();
    almanacFocus=null;
  }
  function openAlmanac(){
    if(!almanac.hidden)return;
    almanacFocus=document.activeElement;almanacOverflow=document.body.style.overflow;
    if(!almanacFrame.getAttribute('src'))almanacFrame.src='almanac.html?embedded=1';
    almanac.hidden=false;start.inert=true;document.body.style.overflow='hidden';$('game-almanac-close').focus();
  }
  $('game-open-almanac').addEventListener('click',openAlmanac);
  $('game-almanac-close').addEventListener('click',closeAlmanac);
  window.addEventListener('message',event=>{
    if(event.source===almanacFrame.contentWindow&&event.data?.type==='BTS_ALMANAC_CLOSE')closeAlmanac();
  });
  almanac.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();closeAlmanac();}});
  const launch=storage.getItem(AUTO_START_KEY),autoStart=launch==='1'||launch==='resume';storage.removeItem(AUTO_START_KEY);start.hidden=autoStart;window.BTSTutorial?.resume(launch==='1');if(!autoStart)showStart();else setTimeout(resumeSavedFlow,0);window.__bgmControl?.render?.();
  window.__gameStartUI={showStart,startNew,requestNew,selectSide,titleReady,resetTitle,newCampaign:launch==='1',manualSave,manualLoad,storageKeys:{military:SAVE_KEY,city:CITY_SAVE_KEY},isActive:()=>!start.hidden};
  if(new URLSearchParams(location.search).get('almanac')==='1')openAlmanac();
})();
