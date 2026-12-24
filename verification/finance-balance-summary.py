"""Aggregate only recorded engine trial data; no forecasts or invented results."""
import json, pathlib, sys
from collections import Counter
root=pathlib.Path(sys.argv[1] if len(sys.argv)>1 else 'validation/finance/balance_dec10')
profiles=['current','reduced','increased','early','delayed']
factions=['PATRIOT','BRITISH']
def read(p):
    return [json.loads(s) for s in p.read_text().splitlines() if s.strip()]
def seq(r):
    return [(a['f'],[(x['type'],x.get('origin'),x.get('target'),x.get('route'),x.get('ids'),x.get('result')) for x in a['log']]) for a in r['actions']]
out=[]
for starter,seed in [('PATRIOT',11),('BRITISH',29)]:
    stem=f'beta10_campaign_{starter.lower()}_seed{seed}_'
    prefix=read(root/(stem+'prefix.jsonl'))
    cp=root/(stem+'current.jsonl')
    if not cp.exists():continue
    current=read(cp)
    for p in profiles:
        fp=root/(stem+p+'.jsonl')
        if not fp.exists():continue
        branch=read(fp)
        if not branch:continue
        rows=prefix+branch
        sf=root/(stem+p+'_summary.json')
        status=json.loads(sf.read_text()) if sf.exists() else {}
        complete=(len(prefix)==6 and len(branch)==12 and status.get('completed_months')==12 and not status.get('failures') and not status.get('jointRankAttacks'))
        divergence=next((b['month'] for a,b in zip(current,branch) if seq(a)!=seq(b)),None)
        for f in factions:
            actions=[x for r in rows for a in r['actions'] if a['f']==f for x in a['log']]
            spends=Counter()
            for a in actions:spends[a['type']]+=max(0,a['funds_before']-a['funds_after'])
            counts=Counter(a['type'] for a in actions)
            end=rows[-1]['after']
            receipts=end['finance_grants'][f]
            monthly=[x['after']['treasury'][f] for x in rows]
            allcash=monthly+[r['before']['treasury'][f] for r in rows]+[a[k] for a in actions for k in ('funds_before','funds_after')]
            proposal=[x for r in rows for item in r['politics'] if item.get('f')==f for x in item.get('proposals',[])]
            budget=sum(x['grant'] for x in proposal)
            first_grant=next((r['month'] for r in rows if r['after']['finance_grants'][f]>0),None)
            out.append(dict(starter=starter,seed=seed,profile=p,faction=f,months=len(rows),complete=complete,first_grant=first_grant,grant=receipts,parliament_budget=budget,expense=sum(spends.values()),expense_by_type=dict(spends),min_cash=min(allcash),end_cash=end['treasury'][f],months_below150=sum(v<150 for v in monthly),months_below500=sum(v<500 for v in monthly),votes=end['votes'][f],star=end['star'][f],troops=end['troops'][f],trust=end['trust'][f],war_will=end['war_will'][f],national_budget=end['national_budget'][f],commands=dict(counts),first_action_divergence=divergence,proposal_count=len(proposal),proposal_approved=sum(x['approved'] for x in proposal),diplomacy=end['diplomacy'][f],german=end['german'].get(f),failures=status.get('failures'),invariant_checks=status.get('invariantChecks')))
(root/'balance-summary.json').write_text(json.dumps(out,ensure_ascii=False,indent=2))
for a in out:
 print(a['starter'],a['profile'],a['faction'],a['months'],a['complete'],'grant',a['grant'],'budget',a['parliament_budget'],'spend',a['expense'],'cash',a['min_cash'],a['end_cash'],'low',a['months_below150'],'vote',a['votes'],'star',a['star'],'trust',a['trust'],'will',a['war_will'],'diverge',a['first_action_divergence'])
