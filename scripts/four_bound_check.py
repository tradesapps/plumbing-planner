"""An independent rational certificate for B. No sampled rolls or geometry imports."""
from fractions import Fraction as F
from itertools import product
import sys

D=F('5.379156996358521')
half=F(1,2)
# Enclose sin and cos by squaring rational endpoints.
assert F('.707106')**2 < half < F('.707107')**2
assert F('.923879')**2 < (1+F('.707106'))/2
assert F('.923881')**2 > (1+F('.707107'))/2
assert F('.382685')**2 > (1-F('.707106'))/2
assert F('.866026')**2 > F(3,4)
coslo={60:half,45:F('.707106'),22:F('.923879')}
sinhi={60:F('.866026'),45:F('.707107'),22:F('.382685')}
# Here integer 22 designates 22.5 degrees. Each symbol is a part
# (angle, inlet hundredths, outlet hundredths), negative for spigot.
stock=[(60,131,131),(45,150,150),(22,69,69),(60,131,-219),
       (45,150,-238),(22,69,-150)]
stock.extend([(turn,b,a) for turn,a,b in stock[3:]])
expanded="--quarters" in sys.argv
if expanded:
    stock.extend([(90,225,225),(90,F("231.25"),-F("318.75")),
                  (90,-F("318.75"),F("231.25")),(90,325,325)])
    sinhi[90],coslo[90]=F(1),F(0)
def span(a,b):
    assert max(a,b)>0
    return F(abs(a)+abs(b)+(150 if min(a,b)>0 else 0),100)

# Expand actual sequences instead of prefix compression. The direction of
# the receiver requires >=88 degrees, every remaining straight costs >=0.
survivors=set()
counts=[]
for n in range(1,5):
    count=0
    for chain in product(stock,repeat=n):
        if chain[0][1]<0 or chain[-1][2]<0:continue
        if any(max(i[2],j[1])<0 for i,j in zip(chain,chain[1:])):continue
        count+=1
        if chain[0][0]==90:continue
        if sum(45 if t==22 else 2*t for t,_,_ in chain)<176:continue
        (a,x,y),(b,h,k)=chain[:2]
        minimum=F(3,2)+F(185,192)+F(x,100)+span(y,h)*(coslo[a]-sinhi[a]/48)
        if a+b<89:
            # We can charge the second gap when a+b is strictly
            # below 88 degrees. All such pairs turn at most 82.5.
            assert n>=3
            y2=coslo[a]*coslo[b]-sinhi[a]*sinhi[b]
            minimum+=span(k,chain[2][1])*(y2-F(1,48))
        if minimum<=D+F('.00011'):
            survivors.add(chain[:3])
            assert D+F('.00011')-minimum<F('.01121')
            if n==4:assert span(chain[2][2],chain[3][1])>=F('2.19')
    counts.append(count)
assert survivors=={(stock[0],stock[8],stock[8])}
# Deliberately looser decimal bounds suffice. Reserve can increase y2
# by no more than spare / 2.19. y3 <= grade + spare / 2.19.
C=coslo[22]
assert half*C-sinhi[60]*sinhi[22]>F('.1305')

# Use the lower estimate charged above itself in the excess test.
y2=half*C-sinhi[60]*sinhi[22]
assert y2+F('.01121')/F('2.19')<F('.136')
assert F(1,48)+F('.01121')/F('2.19')<F('.026')
assert 1-y2**2<F('.992')**2
assert F('.923881')**2*(1+F(1,48)**2)<F('.925')**2
assert C-F('.136')*F('.026')-F('.992')*F('.925')>0
assert F(3,4)-((C-F('.136')/2)/F('.992'))**2 < F('.08')**2
for vertical,lateral in [('.136','.35'),('.026','.37')]:
    assert 1-F(vertical)**2-F('.925')**2>F(lateral)**2
    assert F('2.19')*F(lateral)-F('2.81')*F('.08')>F(1,2)
print(counts, "compatible orders. Only 319/326R/326R survives depth. Both offsets exceed 1/2 inch.")
