/* BEFORE THE STARS - Experimental staged wartime finance.
 * No periodic cash drip. All direct grants are single-use milestones.
 * Budget recovery is a temporary, masked, non-stacking diplomatic benefit.
 * Can be disabled for paired trials with ?warfinance=off / BTS_FINANCE_MODE=off.
 */
(function(root,factory){
  const api=factory(root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  else{root.BTSStagedWarFinance=api;if(root.PoliticalPhaseEngine)api.attach(root.PoliticalPhaseEngine,root.POLITICAL_PHASE_CONFIG);}
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
  'use strict';
  const F=['PATRIOT','BRITISH'],STAGES=['WATCHING','SECRET','SUSTAINED','FULL'];
  const starRewards={PATRIOT:[[20,500],[40,900],[60,1500],[80,1800]],BRITISH:[[10,500],[25,800],[50,1400],[75,1800]]};
  // Candidate C: no direct cash rewards for state votes.
  const foreignRewards={FRANCE:[0,1000,1800,2300],SPAIN:[0,400,800,1200],NETHERLANDS:[0,300,600,900],GERMAN_AUXILIARIES:[0,500,900,1400]};
  const warRewards={PATRIOT:[[24,800],[48,1200]],BRITISH:[[24,800],[48,1000],[72,1200]]};
  const order={PATRIOT:['FRANCE','SPAIN','NETHERLANDS'],BRITISH:['GERMAN_AUXILIARIES']};
  const period=(m)=>`${m.calendar?.year}-${m.calendar?.month}`;
  const elapsed=m=>Math.max(0,Number.isFinite(Number(m.calendar?.turn_index))?Number(m.calendar.turn_index):(Number(m.calendar?.year||1775)-1775)*12+Number(m.calendar?.month||6)-6);
  const int=n=>Math.max(0,Math.floor(Number(n)||0));
  const stageRank=n=>int(n)>=75?3:int(n)>=50?2:int(n)>=25?1:0;
  const sourceRank=(m,f,source)=>source==='GERMAN_AUXILIARIES'?stageRank(m.political_phase?.german_auxiliaries?.BRITISH):stageRank(m.political_phase?.foreign_intervention?.PATRIOT?.[source]);
  function enabled(){const query=(typeof root.location?.search==='string'?root.location.search:'');return root.BTS_FINANCE_MODE!=='off'&&!/(?:\?|&)warfinance=off(?:&|$)/.test(query) && (typeof process==='undefined'||process.env?.BTS_FINANCE_MODE!=='off');}
  function init(m,legacyOverride){
    const p=m.political_phase||(m.political_phase={});
    if(p.staged_war_finance_v1)return p.staged_war_finance_v1;
    const legacy=legacyOverride===undefined?Boolean(p.last_opened):Boolean(legacyOverride);
    const record={version:1,paid:{PATRIOT:{},BRITISH:{}},bonus:{PATRIOT:null,BRITISH:null},history:[],last_opening:null};
    if(legacy){
      // Never pay already-earned milestones twice when loading old saves.
      const prev=p.evaluation_snapshot||{};
      const votes=p.last_state_votes||{};
      for(const f of F){
        const value=int(prev[f]?.strategic_stars);
        for(const [n] of starRewards[f])if(value>=n)record.paid[f][`star:${n}`]=true;
        for(const source of order[f])for(let rank=1;rank<=sourceRank(m,f,source);rank++)record.paid[f][`foreign:${source}:${rank}`]=true;
        if(f==='PATRIOT'){const rank=Math.max(...order[f].map(s=>sourceRank(m,f,s)));for(let x=2;x<=rank;x++)record.paid[f][`budget:${x}`]=true;}
        else {const rank=sourceRank(m,f,'GERMAN_AUXILIARIES'),votesNow=int(prev[f]?.state_votes);if(votesNow>=2&&rank>=1)record.paid[f]['parliament_budget:2']=true;if(votesNow>=4&&rank>=2)record.paid[f]['parliament_budget:3']=true;}
        for(const [n] of warRewards[f])if(elapsed(m)>=n&&requirements(m,f,elapsed(m),int(prev[f]?.state_votes),int(prev[f]?.strategic_stars))[n])record.paid[f][`war:${n}`]=true;
      }
    }
    p.staged_war_finance_v1=record;
    return record;
  }
  function grant(m,f,key,amount,reason,events){
    const rec=init(m);
    if(rec.paid[f][key])return;
    rec.paid[f][key]=true;
    m.factions[f].treasury=(Number(m.factions[f].treasury)||0)+amount;
    const e={type:'STAGED_WAR_FINANCE_GRANT',faction:f,key,amount,reason,period:period(m)};
    rec.history.push(e);if(rec.history.length>250)rec.history.shift();events.push(e);
  }
  function activate(m,f,stage,events){
    const boost=stage===2?2:stage===3?4:0;
    if(!boost)return;
    const rec=init(m),existing=rec.bonus[f];
    if(existing&&existing.stage>=stage&&existing.remaining>0)return;
    rec.bonus[f]={stage,remaining:8,boost};
    events.push({type:'STAGED_WAR_FINANCE_BUDGET_START',faction:f,stage});
  }
  function foreign(m,f,events){
    for(const source of order[f]){
      const r=sourceRank(m,f,source);
      for(let rank=1;rank<=r;rank++){
        const amount=foreignRewards[source][rank];
        grant(m,f,`foreign:${source}:${rank}`,amount,source==='GERMAN_AUXILIARIES'?'本国議会が補助軍契約に伴う追加戦費を承認':`${({FRANCE:'フランス',SPAIN:'スペイン',NETHERLANDS:'オランダ'})[source]}との外交進展による臨時戦費`,events);
      }
    }
    if(f==='BRITISH')return; // British recovery is parliamentary, not an automatic German grant.
    const rank=Math.max(...order[f].map(x=>sourceRank(m,f,x)));
    const rec=init(m),existing=rec.bonus[f];
    // Existing contracts run to their expiration; upgrades replace them.
    if(rank>=2 && (!existing || existing.remaining<=0 || existing.stage<rank)) {
      // One-time stage contracts: an expired stage cannot be renewed without a new higher stage.
      if(!rec.paid[f][`budget:${rank}`]){
        for(let n=2;n<=rank;n++)rec.paid[f][`budget:${n}`]=true;
        activate(m,f,rank,events);
      }
    }
  }
  function britainSupport(m,events,votes){
    const f='BRITISH',rank=sourceRank(m,f,'GERMAN_AUXILIARIES'),rec=init(m);
    const levels=[votes>=1?1:0,votes>=2&&rank>=1?2:0,votes>=4&&rank>=2?3:0];
    const level=Math.max(...levels);
    // Budget advantage for Parliament's financing of deployments, separate from German force events.
    if(level>=2){const stage=level===3?3:2;
      if(!rec.paid[f][`parliament_budget:${stage}`]){
        for(let n=2;n<=stage;n++)rec.paid[f][`parliament_budget:${n}`]=true;activate(m,f,stage,events);
      }
    }
  }
  function requirements(m,f,elapsedMonths,votes,stars){
    const rank=Math.max(...order[f].map(src=>sourceRank(m,f,src)));
    if(f==='PATRIOT')return {24:rank>=1,48:rank>=2||stars>=40};
    return {24:votes>=1,48:votes>=2||rank>=1,72:votes>=4||rank>=2};
  }
  function onOpen(out,oldState,city,P,C,prepaid={}){
    if(!enabled())return out;
    const m=out.state,prev=oldState.political_phase?.last_opened,
      first=!prev||`${prev.year}-${prev.month}`!==period(m);
    if(!first)return out;
    const rec=init(m,Boolean(prev));
    if(rec.last_opening===period(m))return out;
    const ev=[];
    const stars=P.strategicStars(city,m,C),votes=P.voteTally(city,C);
    for(const f of F){
      // Important: original opening already completed normal +4 recovery and war-will evaluation.
      const bonus=rec.bonus[f];
      const rank=f==='PATRIOT'?Math.max(...order[f].map(src=>sourceRank(m,f,src))):sourceRank(m,f,'GERMAN_AUXILIARIES');
      const eligible=bonus&&bonus.remaining>0 && rank>=(f==='BRITISH'?bonus.stage-1:bonus.stage) &&(f==='PATRIOT'||votes.BRITISH>= (bonus.stage===3?4:2));
      if(eligible){
        const before=Number(m.political_phase.national_budget_value[f])||0;
        const after=prepaid[f]?before:Math.min(100,before+bonus.boost);
        m.political_phase.national_budget_value[f]=after;
        bonus.last_applied=period(m);
        m.political_phase.national_budget_level[f]=P.budgetBandRecord(C,after).level;
        ev.push({type:'STAGED_WAR_FINANCE_RECOVERY',faction:f,benefit:prepaid[f]?.gain??after-before,stage:bonus.stage});
      }
      if(bonus&&bonus.remaining>0){bonus.remaining--;if(bonus.remaining===0)ev.push({type:'STAGED_WAR_FINANCE_BUDGET_END',faction:f});}
      for(const [n,amt] of starRewards[f])if(stars[f]>=n)grant(m,f,`star:${n}`,amt,'戦略支配拡大を受けた臨時戦費承認',ev);
      const months=elapsed(m),allows=requirements(m,f,months,votes[f],stars[f]);
      for(const [n,amt] of warRewards[f])if(months>=n&&allows[n])grant(m,f,`war:${n}`,amt,'長期戦に対応する臨時特別予算',ev);
      foreign(m,f,ev);
    }
    britainSupport(m,ev,votes.BRITISH);
    rec.last_opening=period(m);
    out.events.push(...ev);
    return out;
  }
  function onProposal(out,f,P,C,city){
    if(!enabled()||!out.result?.approved)return out;
    const e=[],m=out.state,kind=out.result.foreign_effect;
    if(kind && ((f==='PATRIOT'&&order.PATRIOT.includes(kind.country))||(f==='BRITISH'&&kind.country==='GERMAN_AUXILIARIES'))){
      init(m);foreign(m,f,e);
      if(f==='BRITISH')britainSupport(m,e,P.voteTally(city,C).BRITISH);
    }
    if(e.length)out.result.war_finance_events=e;
    return out;
  }
  function benefitActive(m,f,city,P,C){const record=m?.political_phase?.staged_war_finance_v1?.bonus?.[f];if(!enabled()||!record||(record.remaining<=0&&record.last_applied!==period(m)))return false;
    const rank=f==='PATRIOT'?Math.max(...order[f].map(s=>sourceRank(m,f,s))):sourceRank(m,f,'GERMAN_AUXILIARIES');
    return rank>=(f==='BRITISH'?record.stage-1:record.stage)&&(f!=='BRITISH'||(city&&P&&C?P.voteTally(city,C).BRITISH:int(m.political_phase?.evaluation_snapshot?.BRITISH?.state_votes))>=(record.stage===3?4:2));
  }
  function attach(P,C){
    if(!P||P.__btsWarFinanceAttached)return P;
    const open=P.openPoliticalPhase.bind(P),submit=P.submitProposal.bind(P);
    P.openPoliticalPhase=(m,city,cfg)=>{
      const config=cfg||C,opened=m.political_phase?.last_opened;
      const nextKey=period(m),first=!opened||`${opened.year}-${opened.month}`!==nextKey;
      let input=m,prepaid={};
      if(enabled()&&first&&m.political_phase?.staged_war_finance_v1){
        const votes=P.voteTally(city,config);
        for(const f of F){
          const b=m.political_phase.staged_war_finance_v1.bonus[f];
          if(!b||b.remaining<=0)continue;
          const rank=f==='PATRIOT'?Math.max(...order[f].map(x=>sourceRank(m,f,x))):sourceRank(m,f,'GERMAN_AUXILIARIES');
          if(rank<(f==='BRITISH'?b.stage-1:b.stage)||(f==='BRITISH'&&votes.BRITISH<(b.stage===3?4:2)))continue;
          if(input===m)input=JSON.parse(JSON.stringify(m));
          const before=Number(input.political_phase.national_budget_value[f])||0;
          const after=Math.min(Number(config.national_budget?.recovery_cap)||100,before+b.boost);
          input.political_phase.national_budget_value[f]=after;
          const recovery=Number(config.national_budget?.natural_recovery_per_phase)||0;
          prepaid[f]={gain:Math.min(100,after+recovery)-Math.min(100,before+recovery)};
        }
      }
      return onOpen(open(input,city,config),m,city,P,config,prepaid);
    };
    P.submitProposal=(m,city,f,id,cfg)=>{
      let input=m;
      if(enabled()&&!m.political_phase?.staged_war_finance_v1){
        input=JSON.parse(JSON.stringify(m));init(input);
      }
      return onProposal(submit(input,city,f,id,cfg),f,P,cfg||C,city);
    };
    P.__btsWarFinanceAttached=true;
    return P;
  }
  return {attach,enabled,benefitActive,stageRank};
});
