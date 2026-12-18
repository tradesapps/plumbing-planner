"""Generic labeled DWV connection topologies. No coordinates or route geometry."""
from itertools import product
from time import perf_counter

MAIN = "main"
STACK = "stack"


def validate_job(job):
    fixtures=job.get("fixtures")
    if not isinstance(fixtures,list) or not fixtures:
        raise ValueError("fixtures must be a non-empty list")
    ids=[f.get("id") for f in fixtures]
    if any(not isinstance(x,str) or not x for x in ids) or len(set(ids))!=len(ids):
        raise ValueError("fixture IDs must be unique non-empty strings")
    known=set(ids)
    for f in fixtures:
        if f.get("drainParent") not in (None,):
            raise ValueError("route choices belong in pins, not fixture facts")
        wet=f.get("wetVentHosts",[])
        if not isinstance(wet,list) or any(x not in known or x==f["id"] for x in wet):
            raise ValueError(f"invalid wetVentHosts for {f['id']}")
    return tuple(ids)


def drain_trees(ids, pins=None):
    """Enumerate each acyclic drain-parent map whose paths reach main."""
    pins=pins or {}
    known=set(ids)
    if any(k not in known or v not in known|{MAIN} or k==v for k,v in pins.items()):
        raise ValueError("invalid drain parent pin")
    options={f:((pins[f],) if f in pins else tuple(x for x in (*ids,MAIN) if x!=f)) for f in ids}
    parents={}
    def walk(i):
        if i==len(ids):
            for start in ids:
                seen=set()
                at=start
                while at!=MAIN:
                    if at in seen or at not in parents:
                        return
                    seen.add(at)
                    at=parents[at]
            yield dict(parents)
            return
        fixture=ids[i]
        for parent in options[fixture]:
            parents[fixture]=parent
            yield from walk(i+1)
        parents.pop(fixture,None)
    yield from walk(0)


def vent_trees(fixtures, pins=None):
    """Each air edge targets stack, another fixture vent, or an allowed wet host."""
    ids=tuple(f["id"] for f in fixtures)
    known=set(ids)
    pins=pins or {}
    options={}
    for f in fixtures:
        fid=f["id"]
        wet=tuple(("wet",host) for host in f.get("wetVentHosts",()))
        valid=(("stack",STACK),)+tuple(("dry",other) for other in ids if other!=fid)+wet
        if fid in pins:
            edge=tuple(pins[fid])
            if edge not in valid:
                raise ValueError(f"invalid vent parent pin for {fid}")
            options[fid]=(edge,)
        else:
            options[fid]=valid
    parents={}
    def reaches_stack(start):
        seen=set()
        at=start
        while at!=STACK:
            if at in seen or at not in parents:
                return False
            seen.add(at)
            kind,target=parents[at]
            if kind=="stack":
                at=STACK
            elif kind=="dry":
                at=target
            else:  # a wet tie borrows the host fixture's vented drain path
                at=target
        return True
    def walk(i):
        if i==len(ids):
            if all(reaches_stack(fid) for fid in ids):
                yield dict(parents)
            return
        fid=ids[i]
        for parent in options[fid]:
            parents[fid]=parent
            yield from walk(i+1)
        parents.pop(fid,None)
    yield from walk(0)


def enumerate_topologies(job, *, limit=100000, pins=None):
    """Bounded topology enumeration. complete=False means budget exhausted."""
    if limit<1:
        raise ValueError("limit must be positive")
    start=perf_counter()
    ids=validate_job(job)
    pins=pins or {}
    rows=[]
    examined=0
    complete=True
    drainage=drain_trees(ids,pins.get("drain",{}))
    for d in drainage:
        for v in vent_trees(job["fixtures"],pins.get("vent",{})):
            examined+=1
            row={"drain":d,"vent":v}
            if pins.get("topology") and row!=pins["topology"]:
                continue
            if len(rows)>=limit:
                complete=False
                break
            rows.append(row)
        if not complete:
            break
    return {"topologies":rows,"complete":complete,
            "status":"complete" if complete else "budget exhausted",
            "examined":examined,"seconds":perf_counter()-start,"limit":limit}
