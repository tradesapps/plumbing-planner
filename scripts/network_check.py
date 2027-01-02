"""Replay selected hub assemblies without using the TypeScript search.

Read newline packets from scripts/network.ts, or a downloaded evidence file.
Stops below are inches from the ABS rows, DC-DWV April 2026. Positions
are pinned, including both ends of every shared downstream section.
"""
import json,math,sys
from collections import Counter

TOL=2e-6
DEPTH={1.5:.687,2:.75,3:1.5,4:1.75}
OD={1.5:1.9,2:2.375,3:3.5,4:4.5}
CAP={1.5:1,2:8,3:35,4:216}
BENDS={
    '324':(22.5,.5,.5,13/16,1),
    '321':(45,1+1/8,1.5,1.75,2+3/16),
    '319':(60,1,1.25,1+11/16,2),
    '300':(90,1.75,2.25,3+1/16,3+7/8),
    '304':(90,2.75,3.25,4,4+15/16),
    '331':(90,1+3/16,1.5,1+7/8),
}
ADAPT={(1.5,2):2+3/32,(1.5,3):3+11/32,(2,3):3+17/32,(2,4):4+1/16,(3,4):4+3/16}
# vertical span, below, side. Wyes use A,B,C. Tees use B,C,A.
JOINS={
    ('400','3×3×3'):(4+13/16,3+1/32,3+1/32),
    ('401','3×3×1.5'):(2+5/8,1+23/32,2.5),
    ('401','2×2×1.5'):(3,1+15/16,2+3/16),
    ('401','3×3×2'):(3.25,2+1/32,2+7/8),
    ('600','2×2×2'):(5,1+3/8,3+5/8),
    ('600','3×3×3'):(6+5/8,1+5/8,5),
    ('600','4×4×4'):(8+1/16,1.75,6+5/16),
    ('601','2×2×1.5'):(4.25,11/32,3+3/8),
    ('601','3×3×1.5'):(4+3/16,.5,4+9/32),
    ('601','3×3×2'):(5,13/16,4+21/32),
    ('601','4×4×2'):(5,.25,5+9/16),
    ('601','4×4×3'):(6+19/32,1,6),
}
count=Counter()
def close(a,b):
    assert abs(a-b)<TOL,(a,b)
def xyz(v):
    return (v['x'],v['y'],v['z'])
def vector(a,b):
    return tuple(y-x for x,y in zip(a,b))
def angle(u,w):
    t=sum(i*j for i,j in zip(u,w))/(math.hypot(*u)*math.hypot(*w))
    return math.degrees(math.acos(min(1,max(-1,t))))
def direction(l):
    return vector(xyz(l['a']),xyz(l['b']))
def verify(site,q,full):
    count['layouts']+=1
    reach={}
    assert not q['conflicts']
    legs=q['legs']
    out=site['out']
    outgoing={l['from']:l for l in legs}
    assert len(outgoing)==len(legs)
    def prior(k,run):
        items=[l for l in legs if l['to']==k and l['run']==run]
        assert len(items)==1
        return items[0]
    def verify_corner(k,run,want):
        a=prior(k,run)
        b=outgoing[k]
        close(math.dist(xyz(a['b']),xyz(b['a'])),0)
        measured=angle(direction(a),direction(b))
        err=abs(measured-want)
        if err>1e-5:
            assert site.get('floor') or site.get('nominalPitch')
            assert err<1.194 and any('Nominal' in s for s in q['warnings'])
            count['nominal']+=1
        return a,b
    for c in q['bends']:
        u=c['size']
        if c.get('trap'):
            assert c['part']=='400' and u==1.5
            turn,stop=90,1+23/32
            if 'Vent' in outgoing:
                x,y,z=xyz(c['at'])
                close(math.dist((x,y+2+21/32-stop+DEPTH[u],z),xyz(outgoing['Vent']['a'])),0)
        else:
            row=BENDS[c['part']]
            turn,stop=row[0],row[[1.5,2,3,4].index(u)+1]
        a,b=verify_corner(c['id'],c['run'],turn)
        close(math.dist(xyz(c['at']),xyz(a['b'])),0)
        assert u==a['size']==b['size']
        reach[(a['from'],'end')]=reach[(b['from'],'start')]=stop+DEPTH[u]
    for j in q['joins']:
        k='@'+j['child']
        a,b=verify_corner(k,j['parent'],0)
        c,_=verify_corner(k,j['child'],90 if j.get('tee') else 45)
        close(math.dist(xyz(j['point']),xyz(a['b'])),0)
        sizes=tuple(map(float,j['sizes'].split('×')))
        assert sizes==(b['size'],a['size'],c['size'])
        assert b['size']>=max(a['size'],c['size'])
        total,down,side=JOINS[j['part'],j['sizes']]
        if j.get('inverted'):down=total-down
        reach[(a['from'],'end')]=total-down+DEPTH[a['size']]
        reach[(b['from'],'start')]=down+DEPTH[b['size']]
        reach[(c['from'],'end')]=side+DEPTH[c['size']]
    for i in q['increasers']:
        a,b=verify_corner('@@'+i['from'],i['run'],0)
        close(math.dist(xyz(i['point']),xyz(a['b'])),0)
        reach[(a['from'],'end')]=reach[(b['from'],'start')]=ADAPT[(a['size'],b['size'])]/2
    if 'Upper' in (l['to'] for l in legs):
        top=site['ventOut']
        assert 'Vent' in outgoing
        close(math.dist(xyz(outgoing['Vent']['b']),xyz(top['point'])),0)
        close(angle(xyz(top['axis']),direction(outgoing['Vent'])),0)
        assert outgoing['Vent']['size']==top['size']
    loads=Counter()
    visited=set()
    for p in site['sources']:
        if p['id'] not in outgoing:
            assert not full
            continue
        l=outgoing[p['id']]
        assert l['size']==p['size']
        close(math.dist(xyz(p['point']),xyz(l['a'])),0)
        if p.get('axis'):assert angle(xyz(p['axis']),direction(l))<1e-5
        seen=set()
        while True:
            assert l['from'] not in seen
            visited.add(l['from'])
            seen.add(l['from'])
            loads[l['from']]+=p.get('dfu',0)
            if l['to']==out['id']:
                assert l['size'] in [out['size']]+site.get('extraOutlets',[])
                close(math.dist(xyz(out['point']),xyz(l['b'])),0)
                assert angle(xyz(out['axis']),direction(l))<1e-5
                break
            l=outgoing[l['to']]
    assert set(outgoing)-visited<=set(l['from'] for l in legs if l['run']=='Vent')
    total=0
    cuts=0
    for l in legs:
        count['legs']+=1
        size=l['size']
        assert l['dfu']==loads[l['from']]<=CAP[size]
        d=direction(l)
        length=math.hypot(*d)
        total+=length
        h=math.hypot(d[0],d[2])
        direction_sign=1 if l['vent'] else -1
        if not l['vent'] or l['run']=='Vent':
            assert d[1]*direction_sign+TOL>=h/(96 if size==4 and site.get('allowEighth') else 48)
        if h>1e-7:close(l['grade'],-12*d[1]/h)
        free=length
        for edge in ['start','end']:
            amount=reach.get((l['from'],edge),0)
            close(l[edge],amount)
            free-=amount
            if amount>0:cuts+=DEPTH[size]
        if l['from']=='Vent':cuts+=DEPTH[size]
        assert free>=-TOL
        if l['start'] and l['end']:assert free+TOL>=site.get('extraGap',0)
        close(free,l['exposed'])
        cuts+=free
    close(total,q['length'])
    close(cuts,q['cutLength'])
    assert q['pieces']==len(q['bends'])+len(q['joins'])+len(q['increasers'])==len(q['strokes'])
    for b in q['bores']:
        w=next(w for w in site['wood'] if w['id']==b['wood'])
        axis=xyz(b['axis']).index(1)
        lo,hi=xyz(w['min']),xyz(w['max'])
        close(xyz(b['at'])[axis],(lo[axis]+hi[axis])/2)
        closest=min(legs,key=lambda l:abs(math.dist(xyz(l['a']),xyz(b['at']))+math.dist(xyz(l['b']),xyz(b['at']))-math.hypot(*direction(l))))
        d=direction(closest)
        assert closest['size']<=2
        # Independently trace the ellipse at both faces.
        for face in [lo[axis],hi[axis]]:
            a=xyz(closest['a'])
            f=(face-a[axis])/d[axis]
            assert 0<f<1
            shift=math.hypot(*(a[j]+f*d[j]-xyz(b['at'])[j] for j in range(3) if j!=axis))
            outer=OD[closest['size']]*math.hypot(*d)/abs(d[axis])/2
            close(shift+outer+.0625,b['diameter']/2)
            count['faces']+=1
        assert b['reserve']>=-TOL
def check(packet):
    r=packet['result']
    assert not(r['blocked'] and r['solutions'])
    for q in r['solutions']:verify(packet['site'],q,True)
    if r.get('partial'):verify(packet['site'],r['partial'],False)
    count['inputs']+=1
if __name__=='__main__':
    if len(sys.argv)>1:
        for path in sys.argv[1:]:
            with open(path) as f:check(json.load(f))
    else:
        for line in sys.stdin:check(json.loads(line))
    print(dict(count))
