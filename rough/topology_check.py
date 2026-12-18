"""Independent graph-only validation of a serialized DWV topology."""
def check_topology(job, topology):
    fixtures=job.get("fixtures",[])
    ids={f.get("id") for f in fixtures}
    if not ids or None in ids or len(ids)!=len(fixtures):
        return {"valid":False,"reason":"invalid fixture IDs"}
    drain=topology.get("drain")
    vent=topology.get("vent")
    if not isinstance(drain,dict) or not isinstance(vent,dict) or set(drain)!=ids or set(vent)!=ids:
        return {"valid":False,"reason":"missing or extra parent"}
    if any(parent not in ids|{"main"} or parent==child for child,parent in drain.items()):
        return {"valid":False,"reason":"invalid drain edge"}
    if any(not isinstance(edge,(list,tuple)) or len(edge)!=2 for edge in vent.values()):
        return {"valid":False,"reason":"invalid vent edge"}
    fixture_by_id={f["id"]:f for f in fixtures}
    def to_main(start):
        seen=set()
        node=start
        while node!="main":
            if node not in ids or node in seen:
                return False
            seen.add(node)
            node=drain[node]
        return True
    def to_stack(start):
        seen=set()
        node=start
        while node!="stack":
            if node not in ids or node in seen:
                return False
            seen.add(node)
            kind,target=vent[node]
            if kind=="stack" and target=="stack":
                node="stack"
            elif kind=="dry" and target in ids and target!=node:
                node=target
            elif kind=="wet" and target in ids and target!=node:
                # A wet tie enters that fixture's drain. It is air-connected only
                # when the host has a path to main and its vent reaches the stack.
                if not to_main(target):
                    return False
                node=target
            else:
                return False
        return True
    if not all(to_main(f) for f in ids):
        return {"valid":False,"reason":"drain path does not reach main"}
    for fixture in fixtures:
        fid=fixture["id"]
        kind,target=vent[fid]
        if kind=="wet" and target not in fixture.get("wetVentHosts",[]):
            return {"valid":False,"reason":f"{fid} is not allowed to wet-vent through {target}"}
    if not all(to_stack(f) for f in ids):
        return {"valid":False,"reason":"air path does not reach stack"}
    return {"valid":True,"reason":None}
