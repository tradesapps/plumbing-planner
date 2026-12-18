"""Paired comparison with the saved variant run. No fallback to previous plans."""
from collections import Counter
import csv
import json
from pathlib import Path
from connections import explore
from variants import cases, run
from roll_check import audit

# Fixture metadata for the benchmark, ordered left to right, independent
# of positions. Only bathroom-group ports may discharge on the wet path.
PORTS = [('washer',False),('lavatory',True)]
ELIGIBLE = {i for i,(_,bathroom) in enumerate(PORTS) if bathroom}


def recheck(job,solution):
    """Check serialized plans including their wet path and enabled bend."""
    j=dict(job,wall=[tuple(p) for p in job['wall']],floor=tuple(job['floor']),
           outlet=tuple(job['outlet']),wet_index=solution['wet_index'],floor_turn=solution['turn'])
    pipes=[(n,d,list(map(tuple,ps))) for n,d,ps in solution['runs']]
    assert j['wet_index'] in ELIGIBLE
    assert audit(j,pipes,'street')[0]=='pass'
    return True


def suggested(job, *, wall_mounted=False):
    """Only retry one moved wall input. Do not modify the fixed-input case."""
    for i in range(1,9):
        for port,(x,z,d) in enumerate(job['wall']):
            if wall_mounted and PORTS[port][0]=='lavatory':
                continue
            for dx in (-i/4,i/4):
                wall=job['wall'].copy()
                wall[port]=(x+dx,z,d)
                trial=dict(job,wall=wall)
                plan=explore(trial,ELIGIBLE)
                if plan['status']=='fit':
                    recheck(trial,plan)
                    return dict(port=PORTS[port][0],dx=dx,job=trial,plan=plan,requires_approval=True)


def compare():
    frozen=Path('variants.json')
    if frozen.exists():
        base=json.loads(frozen.read_text())
    else:
        base=[run(c) for c in cases()]
    rows=[]
    for case,prior in zip(cases(),base,strict=True):
        # The in-memory baseline uses tuples, the optional JSON cache uses lists.
        inputs={k:prior[k] for k in case}
        if json.dumps(inputs,sort_keys=True)!=json.dumps(case,sort_keys=True):
            raise ValueError(f"Variant inputs changed for {case['name']}")
        job=case['job'].copy()
        del job['wet_index']
        result=explore(job,ELIGIBLE)
        paired=explore(job,ELIGIBLE,paired_first=True)
        ok=result['status']=='fit'
        was=prior['status']=='fit'
        if was and not ok:
            raise ValueError(f"Regression in {case['name']}")
        row=dict(name=case['name'],group=case['group'],job=job,before=prior['status'],
                 after=result['status'],plan=result)
        if ok:
            recheck(job,result)
        if paired['status']=='fit' and paired['vent']!='common':
            recheck(job,paired)
            row['alternate']=paired
        if ok and not was:
            row['controls']={str(limit):explore(job,ELIGIBLE,limits=limit)['status']
                             for limit in [(0,1),(0,2),(1,1)]}
        if not ok and 'port hits' in result['status']:
            row['suggestion']=suggested(job)
        rows.append(row)
    return rows


if __name__=='__main__':
    rows=compare()
    with open('connections.json','w') as f:
        json.dump(rows,f,indent=1)
    with open('connections.csv','w',newline='') as f:
        writer=csv.writer(f)
        writer.writerow(['Case','Baseline','Fixed inputs','Toilet elbow (deg)','Wall drops X (in)',
                         'Vent merge','Alternative','Floor clearance (in)','Separate trial only'])
        for r in rows:
            p=r['plan']
            alt=r.get('suggestion')
            delta=f"{alt['port']} {alt['dx']:+} in" if alt else ''
            writer.writerow([r['name'],r['before'],r['after'],p.get('turn'),
                             ' / '.join(f'{ps[0][0]:.3f}' for n,_,ps in p.get('runs',[]) if n=='drop'),
                             p.get('vent'),r.get('alternate',{}).get('vent'),
                             round(p['metrics']['ceiling'],5) if 'metrics' in p else '',delta])
            if delta or r['before']!='fit':
                print(r['name'],r['after'],delta,p.get('vent'),r.get('controls',''))
    print(Counter(r['after'] for r in rows))
    print('Alternative vent plans:',sum('alternate' in r for r in rows))
