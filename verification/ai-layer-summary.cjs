'use strict';
// node verification/ai-layer-summary.cjs <campaign-dir> [more ...]
const {ctx}=require('./stage3-battle-scenario.cjs');
const {load,summarize,monthly}=require('./one-action-summary.cjs');
function opinion(support,city='VA_04'){
 const c=ctx.CITY_COMMAND_DATA,group=Object.values(c.cities).filter(x=>x.state_id===c.cities[city].state_id);
 const total=group.reduce((n,x)=>n+x.bases.population,0);
 const weighted=group.reduce((n,x)=>n+x.bases.population*support[x.city_id],0);
 return {local:support[city],state:Math.round(weighted/total),min:Math.round((weighted-c.cities[city].bases.population*support[city])/total)};
}
function stats(dir,partial=false){
 const t=load(dir,partial),s=summarize(t),end=t.rows.at(-1).after;
 const data=t.rows.map((r,i)=>monthly(r,t.rows[i-1]));
 const orders=data.flatMap(x=>x.ops.map(o=>({...o,date:x.mo})));
 const focus=orders.filter(o=>o.f==='BRITISH'&&o.target==='MA_03'&&['REGULAR_RECRUITMENT','TRAINING'].includes(o.operational_reason));
 const links=orders.filter(o=>o.layer_link).map(o=>[o.date,o.f,o.target,o.layer_link.effect,+o.layer_link.gap.toFixed(2),o.support_before,o.support_after]);
 const north=t.rows.map(x=>['MA_02','MA_03'].map((id,i)=>x.fronts.positions.filter(a=>a[0]===(i?'BRITISH':'PATRIOT')&&a[4]===id).reduce((n,a)=>n+a[3],0)));
 return {dir,...s,links,north,paired:north.filter(x=>x.every(n=>n>0)).length,boston:data.filter(r=>r.control.MA_03==='BRITISH').length,boost:focus.length,
  south:orders.filter(o=>o.f==='BRITISH'&&/^(VA|NC|SC|GA)_/.test(o.target)).length,aid:orders.filter(o=>o.f==='BRITISH'&&o.type==='STOCKPILE_AID'&&o.target==='VA_04').length,
  virginia:opinion(end.support_by_city),shortages:t.rows.reduce((n,r)=>n+r.closed.shortages,0),
  funding:end.treasury,active:end.armies,reserves:end.reserves,
  strikes:orders.filter(o=>o.type==='ATTACK').map(o=>[o.date,o.f,o.origin,o.target,o.ids.length])};
}
module.exports={opinion,stats};
if(require.main===module)for(const dir of process.argv.slice(2))console.log(JSON.stringify(stats(dir)));
