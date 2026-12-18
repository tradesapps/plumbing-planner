"""Bridge generic fixture trees to the current two-port wall geometry family.

This adapter makes the scope limit explicit. It maps only the two supported
wall-port connection classes to geometry generation and leaves other trees
as unsupported by this wall model.
"""
from collections import Counter
from time import perf_counter

from topology import enumerate_topologies
from topology_check import check_topology
from wall import benchmark, solve as solve_wall
from wall_check import audit_wall


def wall_job():
    job=benchmark()
    return {
        "fixtures":[
            {"id":"washer","type":"clothes-washer","size":2,
             "outlet":{"x":24,"z":10},"wetVentHosts":[]},
            {"id":"lavatory","type":"lavatory","size":1.5,
             "outlet":{"x":66,"z":24},"wetVentHosts":[]},
            {"id":"toilet","type":"water-closet","size":3,
             "outlet":{"x":54,"y":16,"z":0},"wetVentHosts":["lavatory"]},
        ],
        "framing":{"studSpacing":job["stud"],"studOrigin":job["stud_origin"],
                   "studDepth":job["stud_depth"],"joistBay":job["bay"],
                   "existingHoles":[]},
        "main":{"id":"main","size":3,"outlet":{"x":54,"y":96,"z":-5.7}},
        "stack":{"id":"stack","x":52,"z":96},
        "wallJob":job,
    }


def classify(topology):
    """Map exact fixture relationships to one of the wall engine's two classes."""
    drain=topology["drain"]
    if drain.get("toilet")!="main":
        return None,"toilet is not tied directly to the modeled main"
    pair=(drain.get("washer"),drain.get("lavatory"))
    if pair==("main","main"):
        family="separate"
    elif pair in (("lavatory","main"),("main","washer")):
        family="shared"
    elif pair in (("washer","main"),("main","lavatory")):
        family="shared"
    else:
        return None,"wall geometry supports only separate drops or a two-port shared drop"
    vent=topology["vent"]
    if vent.get("toilet")!=("wet","lavatory"):
        return None,"modeled toilet vent tie must use the allowed lavatory wet vent"
    if vent.get("lavatory")!=("stack","stack"):
        return None,"modeled lavatory vent must terminate at the stack"
    if vent.get("washer") not in (("stack","stack"),("dry","lavatory")):
        return None,"modeled washer vent must reach the stack or merge at the lavatory vent"
    return family,None


def search(model=None, *, topology_limit=10000):
    model=model or wall_job()
    graph=enumerate_topologies(model,limit=topology_limit)
    counts=Counter()
    groups={}
    for topology in graph["topologies"]:
        if not check_topology(model,topology)["valid"]:
            counts["independent topology rejection"]+=1
            continue
        family,reason=classify(topology)
        if reason:
            counts[reason]+=1
            continue
        key=(family,topology["drain"]["washer"],topology["drain"]["lavatory"])
        groups.setdefault(key,[]).append(topology)
    geometric={}
    topology_mismatch=Counter()
    for family in sorted({key[0] for key in groups}):
        started=perf_counter()
        report=solve_wall(model["wallJob"],family=family)
        report["seconds"]=perf_counter()-started
        report["independent_replays"]={}
        report["topology_matches"]={}
        for relation,witness in report["results"].get(family,{}).items():
            status,metrics=audit_wall(model["wallJob"],witness["runs"])
            report["independent_replays"][relation]={"status":status,
                "conflicts":metrics.get("conflicts",[]),"warnings":metrics.get("warnings",[])}
            air=metrics.get("vents",{}).get("wc",[])
            if family=="separate":
                matches=(status=="connected" and "drop1" in air and "air1" in air)
                reason=None if matches else "toilet air path does not use the lavatory branch"
            else:
                matches=False
                reason="shared-family geometry vents the toilet through a separate dry return; it does not implement the pinned lavatory wet vent"
            report["topology_matches"][relation]={"matches":matches,"reason":reason,"toilet_air_path":air}
            if not matches:
                topology_mismatch[reason]+=1
        geometric[family]=report
        counts[f"topologies mapped to {family}"]+=sum(len(v) for k,v in groups.items() if k[0]==family)
    return {"topology_status":graph["status"],"topology_count":len(graph["topologies"]),
            "topology_seconds":graph["seconds"],"supported_groups":{str(k):len(v) for k,v in groups.items()},
            "spatial_counts":dict(counts),"topology_mismatch":dict(topology_mismatch),"spatial":geometric,
            "scope":"Spatial solver supports only two wall ports and two topology classes. Other generic trees were not spatially tested."}


if __name__=="__main__":
    import json
    from pathlib import Path
    report=search()
    Path(__file__).with_name("spatial-results.json").write_text(json.dumps(report,indent=2)+"\n")
    for family,result in report["spatial"].items():
        candidates=result.get("results",{}).get(family,{})
        summary={relation:{"ties":row["ties"],"conflicts":row["metrics"]["conflicts"],
                           "gap":round(row["metrics"]["gap"],3),
                           "topology_match":result["topology_matches"][relation]["matches"]}
                 for relation,row in candidates.items()}
        print(family,summary,flush=True)
    print("topology exclusions",report["spatial_counts"])
    print("topology mismatches",report["topology_mismatch"])
