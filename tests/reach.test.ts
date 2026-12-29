import { describe,expect,it } from "vitest";
import { build,initial } from "../src/reach/model";
import { solve,targetAt } from "../src/reach/solve";
import { fresh,apply,read } from "../src/reach/session";

describe("Reach",()=>{
  it.each([[45,5.30330,9.80330],[22.5,2.10476,7.58134]] as const)("hand offset %s",(angle,x,d)=>{
    const m=build({...initial,roll:0,angle});
    expect(m.cut).toBe(4.5);
    expect(m.point.x).toBeCloseTo(x,4);
    expect(m.point.z).toBeCloseTo(-d,4);
    expect(m.axis.z).toBeCloseTo(-1);
  });
  it("preserves a pin on solve, reload and failure",()=>{
    const pin=apply(fresh(),{type:"lock",part:"first",state:"pin"});
    const b=read(JSON.stringify(apply(pin,{type:"solve",target:targetAt({...initial,gap:6})})));
    expect(b.pose.gap).toBeCloseTo(6);
    expect(b.pose.roll).toBe(initial.roll);
    expect(()=>apply(b,{type:"solve",target:targetAt({...initial,roll:100})})).toThrow(/Fixed/);
    expect(b.locks.first).toBe("pin");
  });
  it("guards an installed joint",()=>{
    const s=apply(fresh(),{type:"lock",part:"pipe",state:"installed"});
    expect(()=>apply(s,{type:"lock",part:"pipe",state:"free"})).toThrow();
    expect(()=>apply(s,{type:"place",change:{roll:17}})).toThrow();
    expect(()=>apply(s,{type:"place",change:{gap:2}})).toThrow();
    expect(apply(s,{type:"correct",part:"pipe"}).locks.pipe).toBe("pin");
  });
  it("distinguishes cutoff from an unverified match",()=>{
    expect(solve(initial,fresh().locks,targetAt(initial),0).status).toBe("budget_exhausted");
  });
});
