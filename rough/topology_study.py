"""Small generic graph-only topology counts with independent replay."""
import json
from pathlib import Path
from time import perf_counter

from topology import enumerate_topologies
from topology_check import check_topology


def fixture_job(count):
    labels=("washer","lavatory","toilet","shower")[:count]
    fixtures=[]
    for i,name in enumerate(labels):
        fixtures.append({"id":name,"type":name,"size":2,
                         "outlet":{"x":24+i*14,"y":10+i*4,"z":0},
                         "wetVentHosts":["lavatory"] if name=="toilet" and "lavatory" in labels else []})
    return {"fixtures":fixtures,"framing":{"studSpacing":16,"joistSpacing":16,"existingHoles":[]},
            "main":{"id":"main","size":3,"outlet":{"x":54,"y":96,"z":-5.7}},
            "stack":{"id":"stack","x":52,"z":96}}


if __name__=="__main__":
    report={}
    for count in (2,3,4):
        job=fixture_job(count)
        t=perf_counter()
        search=enumerate_topologies(job,limit=50000)
        checked=sum(check_topology(job,tree)["valid"] for tree in search["topologies"])
        report[str(count)]={"fixtures":count,"status":search["status"],
                            "topologies":len(search["topologies"]),"examined":search["examined"],
                            "checker_valid":checked,"seconds":perf_counter()-t}
        print(count,report[str(count)],flush=True)
    Path(__file__).with_name("topology-results.json").write_text(json.dumps(report,indent=2)+"\n")
