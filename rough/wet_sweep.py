"""Hold the downstream route fixed and vary only the wet lead and its wall drop."""
import json
from rolled import JOB, LENGTH, branch, assemble
from roll_check import audit

def sweep(seed):
    routes = [list(map(tuple,p)) for name,_,p in seed['runs'] if name=='branch']
    wet = JOB['wet_index']
    start = routes[wet]
    side = 1 if start[0][0]>start[-1][0] else -1
    output = []
    for i in range(901):
        a = i/10
        lead = branch(JOB,start[-1][1],side,a,LENGTH['street'],0,0)
        routes[wet] = lead
        status,metrics = audit(JOB,assemble(JOB,routes),'street',minimum=0)
        if status=='pass' and metrics['entry'][1-wet]<22.5:
            raise ValueError('Downstream control changed')
        output.append(dict(roll=a,status=status,wet_x=lead[0][0],
                           wet_top_gap=-lead[0][2]-1.4375,metrics=metrics))
    return output

if __name__=='__main__':
    with open('limits-results.json') as f:
        rows=sweep(json.load(f)['original']['filtered']['best'])
    ok=[r['roll'] for r in rows if r['status']=='pass']
    print(len(ok),min(ok),max(ok),rows[300])
    with open('wet-sweep.json','w') as f:
        json.dump(rows,f,indent=1)
