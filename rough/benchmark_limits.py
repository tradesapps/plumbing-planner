"""Compare the same finite search with and without the necessary-condition filter."""
from time import perf_counter
import json
from rolled import JOB, LENGTH, G, solve
from limits import window

def benchmark(angles,kind,minimum):
    records = []
    sets = []
    for prune in (False,True):
        trace = set()
        start = perf_counter()
        result = solve(JOB,angles,kind,minimum=minimum,prune=prune,trace=trace)
        elapsed = perf_counter()-start
        records.append(dict(seconds=elapsed,audits=sum(result['counts'].values()),
                            survivors=len(trace),best=result['best']))
        sets.append(trace)
    if sets[0]!=sets[1] or records[0]['best']!=records[1]['best']:
        raise AssertionError('Pruning changed the feasible set or winner')
    return dict(raw=records[0],filtered=records[1],same_layouts=True,
                common_rolls=sorted(set(t[4] for t in sets[0] if t[4]==t[5])))

if __name__=='__main__':
    report = {}
    for label,angles,kind,threshold in [
            ('original',None,'street',22.5),
            ('geometry_only',[i/10 for i in range(0,341)],'street',0),
            ('hub',[i/10 for i in range(300,341)],'hub',22.5)]:
        row=benchmark(angles,kind,threshold)
        row['angle_window']=window(JOB,LENGTH[kind],G,threshold)
        report[label]=row
        print(label,[(row[k]['audits'],row[k]['survivors'],round(row[k]['seconds'],3))
                     for k in ('raw','filtered')],row['common_rolls'][:1],row['common_rolls'][-1:],flush=True)
    with open('limits-results.json','w') as f:
        json.dump(report,f,indent=2)
