// Run the production player order handler with a stub confirmation and audio sink.
// Exercise the real map-location layout with measured-rectangle fixtures (not a browser).
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {ctx}=require('./stage3-battle-scenario.cjs');
const read=name=>fs.readFileSync(__dirname+'/../runtime/'+name,'utf8');
const source=read('army_phase2_ui_v0_77_portraits.js');
const handler=source.slice(source.indexOf('async function formSelectedFieldArmy()'),source.indexOf('function garrisonErrorLabel'));
async function run(side,mode){
 const E=ctx.ArmyPhase2Engine,F=ctx.PHASE2_CONFIG,c=ctx.CITY_COMMAND_DATA;
 const state=ctx.PoliticalPhaseEngine.ensureState(structuredClone(ctx.PHASE2_STATE_SEED),ctx.POLITICAL_PHASE_CONFIG);
 state.current_faction=state.player_faction=side;state.factions[side].commands_remaining=1;
 const reserves=state.political_phase.commander_reserves[side],sounds=[],log=[];
 const site=side==='PATRIOT'?'MA_02':'VA_04';
 const g={window:null,fieldArmyFormation:{},E,PHASE2_CONFIG:F,CITY_COMMAND_DATA:c,selectedCityId:site,
  state,currentFaction:()=>side,fieldArmyReserves:()=>reserves,$:id=>({value:reserves[0].id}),
  markCityBenefitUsed(){},closeFieldArmyFormation(){},render(){},fieldArmyFormationErrorLabel:e=>e,
  __cityCommandUI:{confirmRoutineOrder:async()=>{if(mode==='invalid')g.state.factions[side].commands_remaining=0;return mode!=='cancel';},addLog:(...args)=>log.push(args)},
  __gameSFX:{play:name=>{sounds.push(name);if(mode==='audio-failure')throw Error('simulated');}},console:{warn(){}}};
 g.window=g;vm.createContext(g);vm.runInContext(handler,g);await g.formSelectedFieldArmy();
 const success=['success','audio-failure'].includes(mode);
 assert.deepEqual(sounds,success?['status_up']:[]);assert.equal(log.length,success?1:0);
 assert.equal(g.state.factions[side].commands_remaining,mode==='cancel'?1:0);
 assert.equal(g.state.political_phase.commander_reserves[side].length,reserves.length-(success?1:0));
 console.log('PASS formation',side,mode,sounds.join(','));
}
function layoutChecks(){
 const src=read('tutorial_v1.js');
 const dock=src.slice(src.indexOf('function locationDock'),src.indexOf('function createView'));
 const locate=src.slice(src.indexOf('function locate('),src.indexOf('function layout()'));
 let count=0;
 const box=(left,top,width,height)=>({left,top,width,height,right:left+width,bottom:top+height});
 const html=read('game.html');
 for(const [w,h] of [[1920,1080],[1366,768],[1280,720],[1024,768],[960,540],[390,844]]){
  const portrait=w<=720&&h>w,sw=portrait?w:Math.max(350,Math.min(760,.47*w));
  const bw=portrait?w:Math.min(1080,w-sw),bh=portrait?h*.36:h;
  const hudRect=box(portrait?0:bw,portrait?bh:0,sw,h-(portrait?bh:0));
  const starRect=box(hudRect.left+sw-175,hudRect.top+109,140,25);
  for(const id of ['MD_03','VA_05','VA_04','NC_04']){
   const path=html.match(new RegExp('<path[^>]* d="([^"]+)"[^>]*id="unit-'+id+'"'))[1];
   const coords=path.match(/-?[\d.]+/g).map(Number),xs=coords.filter((_,i)=>i%2===0),ys=coords.filter((_,i)=>i%2);
   const scale=1.5*Math.max(860,bw)/1448, left=Math.min(...xs)*scale,top=Math.min(...ys)*scale;
   const width=Math.max(...xs)*scale-left,height=Math.max(...ys)*scale-top;
   const board={scrollLeft:0,scrollTop:0,clientWidth:bw-15,clientHeight:bh-15,getBoundingClientRect:()=>box(0,0,bw,bh)};
   for(const [key,max] of [['scrollLeft',1448*scale-board.clientWidth],['scrollTop',1086*scale-board.clientHeight]]){
    let offset=max;Object.defineProperty(board,key,{get:()=>offset,set:x=>offset=Math.max(0,Math.min(x,max))});
   }
   const city={getBoundingClientRect:()=>box(left-board.scrollLeft,top-board.scrollTop,width,height)};
   const stars={closest:()=>({getBoundingClientRect:()=>hudRect}),getBoundingClientRect:()=>starRect};
   const panel={style:{},getBoundingClientRect:()=>box(0,0,sw-24,Math.min(310,h-starRect.bottom-36))},secondRing={style:{},isConnected:true},shade={setAttribute(){}};
   const g={step:{mapCity:'#unit-'+id,target:'#unit-'+id},panel,shade,secondRing,byId:()=>board,visible:()=>true,positionRing:r=>{g.ring=r}};
   vm.createContext(g);vm.runInContext(dock+locate,g);assert(g.locate(city,stars,w,h));
   const p=panel.style, r=g.ring;
   assert(r.left>7&&r.right<bw-7&&r.top>7&&r.bottom<bh-7,id+' inside map');
   assert(parseFloat(p.top)>starRect.bottom+7);
   assert(parseFloat(p.left)>=bw+7||parseFloat(p.top)>bh+7);
   assert(parseFloat(p.left)+parseFloat(p.width)<=w);
   assert(parseFloat(p.maxHeight)>220);assert(parseFloat(p.top)+panel.getBoundingClientRect().height<=h-10);assert(!secondRing.hidden);count++;
  }
 }
 console.log('PASS simulated map + star geometry:',count);
}
(async()=>{layoutChecks();for(const s of ['PATRIOT','BRITISH'])for(const m of ['success','cancel','invalid','audio-failure'])await run(s,m);})().catch(e=>{console.error(e);process.exitCode=1;});
