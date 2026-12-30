"""Replay measured rays and exercise the read-only Dynamo adapter on test objects."""
import json
import math
from pathlib import Path
import runpy
import sys
from types import SimpleNamespace as Mock


def test_adapter():
    def end(z):
        return Mock(ConnectorType="End",Domain="DomainPiping",IsConnected=False,
                    Shape="Round",Radius=1/12,CoordinateSystem=Mock(BasisZ=z))
    rise=math.hypot(1,48)
    ports=[end(Mock(X=0,Y=0,Z=1)),end(Mock(X=0,Y=48/rise,Z=-1/rise))]
    obj=Mock(Symbol=Mock(Family=Mock(Name="Pipe-Fitting_P-Trap_ABS-DWV_706-X_Charlotte_2017")),
             MEPModel=Mock(ConnectorManager=Mock(Connectors=ports)))
    node=runpy.run_path(str(Path(__file__).with_name("706x_dynamo.py")),
                        init_globals={"IN":[obj],"UnwrapElement":lambda e:e})
    packet=json.loads(node["OUT"])
    assert packet["kind"]=="revit" and packet["ports"][0]["out"]==[0,0,12]
    assert abs(packet["ports"][1]["out"][2]+12/rise)<1e-12
    for field,value in [("Radius",1.5/24),("IsConnected",True),("Shape","Rectangular")]:
        old=getattr(ports[0],field)
        setattr(ports[0],field,value)
        try:
            node["axes"](obj)
        except ValueError:
            pass
        else:
            raise AssertionError(field)
        setattr(ports[0],field,old)


def verify(item):
    r=item["row"]
    m=item["measurement"]
    axes=[]
    spread=0
    for p in r["ports"]:
        v=[a-b for a,b in zip(p["out"],p["start"])]
        length=math.hypot(*v)
        axes.append([x/length for x in v])
        # Tangency to the error ball gives a right triangle.
        radius=2*r["errorIn"]
        spread+=math.degrees(math.atan2(radius,math.sqrt(length**2-radius**2)))
    angle=math.degrees(math.acos(max(-1,min(1,sum(x*y for x,y in zip(*axes))))))
    assert abs(m["angle"]-angle)<1e-8
    assert abs(m["hi"]-min(180,angle+spread))<1e-8
    assert abs(m["lo"]-max(0,angle-spread))<1e-8
    for name,target in [("square",90),("pitched",90+math.degrees(math.atan2(1,48)))]:
        assert m[name]==(abs(target-angle)<=spread+1e-10)


if __name__=="__main__":
    test_adapter()
    data=json.load(sys.stdin)
    rows=data.get("trials",[data])
    for item in rows:
        verify(item)
    print(len(rows),"port checks passed. Dynamo adapter tested on mocks only.")
