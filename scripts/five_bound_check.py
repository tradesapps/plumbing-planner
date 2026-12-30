"""Recheck the unique B prefix using interval bearings rather than vector roots."""
from itertools import product
from three_bound_check import acos, m, iv, pitch, g
from four_bound_check import stock, span, D, F, expanded

def exact(f):
    return m(f.numerator)/f.denominator

def inspect(depth, budget=5000, travel=0, full_corner=False,max_level=36):
    # four_bound_check independently established this for the original D.
    assert D<=depth<=D+F('.00011')
    direct=m('2.81'),m('2.19')
    free=exact(depth)-m('2.81')
    room=free-g*m('46.25')
    rad=iv.pi/180
    # Looser starting bands independently established with rational bounds.
    ranges=[(iv.sin(rad*7.5),m(".136")),(iv.sin(pitch),m(".026")),(iv.sin(pitch),m(".026"))]
    cells=orders=0
    open_orders=[]
    for a,b in product(stock,repeat=2):
        if b[2]<0 or max(a[2],b[1])<0:continue
        orders+=1
        distances=(*direct,exact(span(69,a[1])),exact(span(a[2],b[1])))
        if full_corner and a[1]>0:
            distances=(*direct,exact((F(225)+a[1])/100),distances[3])
        angles=[22.5,22.5]+[22.5 if part[0]==22 else part[0] for part in (a,b)]
        vary=(False,False,a[1]>0,min(a[2],b[1])>0)
        stack=[(ranges,0)]
        while stack:
            spans,level=stack.pop()
            if level>=max_level or cells>=budget:
                open_orders.append((a,b))
                break
            cells+=1
            y=[m(".5")]+[m([lo.a,hi.b]) for lo,hi in spans]+[iv.sin(pitch)]
            h=[iv.sqrt(1-t**2) for t in y]
            # Recover unsigned plan angles and test the 8 choices modulo reflection.
            turns=[acos((iv.cos(rad*angles[i])-y[i]*y[i+1])/(h[i]*h[i+1])) for i in range(4)]
            if any(x is None for x in turns):continue
            for signs in product([1,-1],repeat=3):
                angles_left=[turns[-1]]
                for k in (2,1,0):
                    angles_left.insert(0,angles_left[0]+signs[k]*turns[k])
                rates=[y[i]-g*h[i]*iv.cos(v) for i,v in enumerate(angles_left)]
                cost=sum(d*max(0,r.a) for d,r in zip(distances,rates))
                if cost>room:continue
                # Upper bound each extension using remaining depth and separately
                # the total vertical distance divided by its own down component.
                reach=m(0)
                for d,r,variable,height,length,az in zip(distances,rates,vary,y,h,angles_left):
                    upper=(free/height).b
                    if r.a>0:
                        upper=min(upper,((room-cost)/r).b)
                    reach+=(d+(m([0,upper]) if variable else 0))*length*iv.sin(az)
                if any(reach.a<=dx+travel and reach.b>=dx-travel for dx in (-.375,.375)):
                    break
            else:
                continue
            i=level%3
            lo,hi=spans[i]
            mid=(lo+hi)/2
            for part in [(lo,mid),(mid,hi)]:
                split=spans.copy()
                split[i]=part
                stack.append((split,level+1))
    print(orders,"suffixes",cells,"cells",open_orders,"pending")
    assert orders==(101 if expanded else 45)
    return open_orders

if __name__=="__main__":
    assert not inspect(D)
    assert not inspect(D+F('.00008'))
    assert inspect(D+F('.00011'))==[(stock[1],stock[8])]

    # Independent near-threshold check. Work from the +Z outlet toward
    # the first elbow, using plan angles and station differences.
    rel=lambda deg:acos((iv.cos(deg*iv.pi/180)-iv.sin(pitch)**2)/iv.cos(pitch)**2)
    phi4=-rel(22.5)
    phi3=phi4+rel(45)
    phi2=phi3-acos((iv.cos(iv.pi/8)-iv.sin(pitch)*iv.sin(iv.pi/24))/
                   (iv.cos(pitch)*iv.cos(iv.pi/24)))
    lateral=m('.375')-3*iv.sin(phi4)*iv.cos(pitch)
    first_two=m('2.81')*iv.cos(iv.pi/6)+m('2.19')*iv.cos(iv.pi/24)
    third=(lateral-first_two*iv.sin(phi2))/(iv.cos(pitch)*iv.sin(phi3))
    assert third > m('3.69')
    ahead=first_two*iv.cos(phi2)+iv.cos(pitch)*(third*iv.cos(phi3)+3*iv.cos(phi4))
    assert ahead < 40
    need=m('2.81')+m('2.81')/2+m('2.19')*iv.sin(iv.pi/24)+(third+3)*iv.sin(pitch)+(m('46.25')-ahead)*g
    miss=need-exact(D)
    assert m('.00010802289')<miss<m('.00010802290')
    print('First hub overlap',miss)
