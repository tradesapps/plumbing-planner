"""Reproducible whole-wall sensitivity study. No application or photo input."""
import json
from math import asin, degrees, radians, sin, sqrt
from time import perf_counter

from crossing import LEAD, rise_budget
from offsets import OD
from rolled import G, N, main
from wall import benchmark, solve
from wall_check import audit_wall


def bounds(job):
    """Best case for a graded approach parallel to the host and a 45° wye."""
    needed = sqrt(2)*N*sin(radians(job['vent_entry']))-G
    available = -main(job,0)[2]-OD[1.5]/2-job['pad']
    rise = (LEAD[1.5]+job['stub'])*N*needed/sqrt(2)
    return dict(crossing=rise_budget(job,1.5,job['pad'],job['stub']),
                dry_roll_min=degrees(asin(needed)), dry_available=available,
                dry_rise=rise, dry_shortfall=rise-available)


def cases():
    job = benchmark()
    yield 'guided', job, dict(family='shared', crossing='dry above', ties=(26,46))
    yield 'shared', job, dict(family='shared')
    yield 'open', job, {}
    yield 'straight', job, dict(family='shared', straight=True)
    yield 'quarter inch', benchmark(pad=.25), dict(family='shared', crossing='dry above')
    shared = dict(family='shared')
    for width in (16,19.2):
        for shift in (-1,0,1):
            x=51+shift
            yield f'joist {width:g} {shift:+}', benchmark(bay=(x-width/2,x+width/2)), shared
    for shift in (-1,1):
        yield f'stud {shift:+}', benchmark(stud_origin=shift), shared
    for z in (6,8,12,24):
        yield f'washer Z{z}', benchmark(wall=[(24,z,2.375),job['wall'][1]]), shared
    yield 'centered lav', benchmark(wall=[job['wall'][0],(64,24,1.9)]), shared
    yield 'shower next bay', benchmark(external=86), shared
    yield 'deeper studs', benchmark(stud_depth=5.5), shared
    yield 'adjacent WC', benchmark(floor=(70,16,3.5)), shared


if __name__=='__main__':
    rows={}
    for name,job,pins in cases():
        start=perf_counter()
        report=solve(job,**pins)
        report['seconds']=perf_counter()-start
        report['bounds']=bounds(job)
        # Replay on the same data an external caller would receive.
        rows[name]=row=json.loads(json.dumps(report,allow_nan=False))
        labels=[]
        for family,group in row['results'].items():
            for relation,w in group.items():
                status,m=audit_wall(row['job'],w['runs'])
                if status!='connected' or json.loads(json.dumps(m))!=w['metrics']:
                    raise ValueError((name,status))
                labels.append(f"{family} / {relation} / {m['strict_status']}")
        print(name, ', '.join(labels) or row.get('blocked',row['counts']),flush=True)
    with open('wall-results.json','w') as f:
        json.dump(rows,f,indent=2,allow_nan=False)
