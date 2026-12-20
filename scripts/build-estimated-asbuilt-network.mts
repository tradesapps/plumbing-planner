import { writeFile } from "node:fs/promises";
import bathroom from "../tests/fixtures/thomas-bathroom-2026-12-08.json";
import type { JobInput } from "../src/job";
import { adaptJobToLane3 } from "../src/lane3/job-input-adapter";
import type { Lane3Site } from "../src/lane3/site";
import type { NetworkFitting, NetworkPipe, NetworkPort, PortNetwork, PortPoint } from "../src/lane3/port-network-checker";

const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput, { maxTopologies: 1, maxBoxes: 1, coarseStepIn: 12 });
if (adapted.status !== "ready") throw new Error(adapted.missingInputs.join(", "));
const { site, input } = adapted;
const points = new Map<string, NetworkPort>();
const pipes: NetworkPipe[] = [];
const fittings: NetworkFitting[] = [];
const connections: PortNetwork["connections"] = [];
const fixtures: PortNetwork["fixtures"] = [];
const unit = (v: PortPoint): PortPoint => { const n = Math.hypot(v.x,v.y,v.z); return {x:v.x/n,y:v.y/n,z:v.z/n}; };
const minus = (v: PortPoint): PortPoint => ({x:-v.x,y:-v.y,z:-v.z});
const sub = (a: PortPoint,b: PortPoint): PortPoint => ({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
const plus = (a: PortPoint,b: PortPoint): PortPoint => ({x:a.x+b.x,y:a.y+b.y,z:a.z+b.z});
const scale = (a: PortPoint,k:number): PortPoint => ({x:a.x*k,y:a.y*k,z:a.z*k});
function port(id:string,componentId:string,role:string,point:PortPoint,axis:PortPoint):string {
  if (points.has(id)) throw new Error(`duplicate port ${id}`);
  points.set(id,{id,componentId,role,point,axis:unit(axis)}); return id;
}
function connect(aPortId:string,bPortId:string) { connections.push({aPortId,bPortId}); }
function addPipe(id:string,a:PortPoint,b:PortPoint,sizeIn:number,service:NetworkPipe["service"],flow=true) {
  const direction=unit(sub(b,a)); const fromPortId=port(`${id}.from`,id,"from",a,minus(direction));
  const toPortId=port(`${id}.to`,id,"to",b,direction);
  pipes.push({id,fromPortId,toPortId,sizeIn,service,...(flow&&service!=="dry-vent"?{drainFlow:[fromPortId,toPortId] as [string,string]}:{})});
  return {fromPortId,toPortId};
}
function fittingPort(fittingId:string,role:string,point:PortPoint,axis:PortPoint) {
  return port(`${fittingId}.${role}`,fittingId,role,point,axis);
}
function addElbow(id:string,p:PortPoint,inDirection:PortPoint,outDirection:PortPoint) {
  const inPort=fittingPort(id,"in",p,minus(unit(inDirection)));
  const outPort=fittingPort(id,"out",p,unit(outDirection));
  fittings.push({id,type:"elbow",ports:[{portId:inPort,role:"in"},{portId:outPort,role:"out"}]});
  return {inPort,outPort};
}
function addWye(id:string,center:PortPoint,tangent:PortPoint,branchAxis:PortPoint) {
  const runIn=fittingPort(id,"run-in",center,minus(tangent));
  const runOut=fittingPort(id,"run-out",center,tangent);
  const branchPoint=plus(center,scale(branchAxis,3));
  const branch=fittingPort(id,"branch-in",branchPoint,branchAxis);
  fittings.push({id,type:"wye",ports:[{portId:runIn,role:"run-in"},{portId:runOut,role:"run-out"},{portId:branch,role:"branch-in"}]});
  return {runIn,runOut,branch,branchPoint};
}
function addRoute(fixtureId:string,kind:PortNetwork["fixtures"][number]["kind"],sizeIn:number,ventSizeIn:number,
  outlet:PortPoint,path:PortPoint[],takeoffIndex:number,wyeBranchPort:string,wyeBranchPoint:PortPoint,
  includeTrap=false) {
  const fixturePort=`${fixtureId}.drain-outlet`;
  const firstDirection=unit(sub(path[1],outlet));
  port(fixturePort,fixtureId,"drain",outlet,firstDirection);
  const segmentIds=path.slice(1).map((_,i)=>`drain.${fixtureId}.segment-${i+1}`);
  const segmentPorts=path.slice(1).map((p,i)=>addPipe(segmentIds[i],i===0?outlet:path[i],p,sizeIn,"drain"));
  if(includeTrap) {
    const trapId=`p-trap.${fixtureId}`;
    const trapIn=fittingPort(trapId,"in",outlet,{x:0,y:1,z:0});
    const trapOut=fittingPort(trapId,"out",outlet,{x:0,y:-1,z:0});
    fittings.push({id:trapId,type:"p-trap",ports:[{portId:trapIn,role:"in"},{portId:trapOut,role:"out"}]});
    connect(fixturePort,trapIn); connect(trapOut,segmentPorts[0].fromPortId);
  } else connect(fixturePort,segmentPorts[0].fromPortId);
  let airPortId="";
  for(let i=1;i<path.length-1;i++) {
    const p=path[i]; const prior=unit(sub(p,path[i-1])); const next=unit(sub(path[i+1],p));
    const before=segmentPorts[i-1].toPortId; const after=segmentPorts[i].fromPortId;
    if(i===takeoffIndex) {
      const id=`vent-takeoff.${fixtureId}`;
      const drainIn=fittingPort(id,"drain-in",p,minus(prior));
      const drainOut=fittingPort(id,"drain-out",p,next);
      const ventPoint={x:p.x,y:p.y+0.25,z:p.z};
      const vent=fittingPort(id,"vent",ventPoint,{x:0,y:1,z:0});
      fittings.push({id,type:"vent-takeoff",ports:[{portId:drainIn,role:"drain-in"},{portId:drainOut,role:"drain-out"},{portId:vent,role:"vent"}]});
      connect(before,drainIn); connect(drainOut,after); airPortId=vent;
    } else {
      if(Math.abs(prior.x*next.x+prior.y*next.y+prior.z*next.z)>=0.99) {
        connect(before,after);
      } else {
        const elbow=addElbow(`elbow.drain.${fixtureId}.${i}`,p,prior,next);
        connect(before,elbow.inPort); connect(elbow.outPort,after);
      }
    }
  }
  connect(segmentPorts.at(-1)!.toPortId,wyeBranchPort);
  fixtures.push({id:fixtureId,type:kind,kind,drainPortId:fixturePort,airPortId:airPortId||fixturePort,
    ventMode:"dry",floodRimElevationIn:input.fixtures.find(f=>f.id===fixtureId)!.floodRimElevationIn});
  return {airPortId,ventPoint:points.get(airPortId)!.point,ventSizeIn};
}

const tangent=unit({x:0,y:-1/48,z:1});
const branchHorizontal=Math.sqrt(1-(1/48)**2)/Math.SQRT2;
const branchAxis=unit({x:branchHorizontal,y:1/48,z:-branchHorizontal});
// Estimated layout is based on the photo's qualitative topology: a side run parallels the main, then angles into it later.
const stations=[
  {fixtureId:"fixture-2",z:90,riserY:51},
  {fixtureId:"fixture-4",z:120,riserY:56},
  {fixtureId:"fixture-3",z:128,riserY:61},
  {fixtureId:"fixture-1",z:140,riserY:66},
];
const mainStart={x:54,y:-6,z:72}; const mainEnd={x:54,y:-9,z:216};
const mainPoint=(z:number):PortPoint=>({x:54,y:-6-(z-72)/48,z});
const branchApproach=(center:PortPoint):PortPoint=>plus(center,scale(branchAxis,18));
const wyes=stations.map(s=>{const c=mainPoint(s.z);return {...s,center:c,...addWye(`wye.${s.fixtureId}`,c,tangent,branchAxis)}});
const mainSource=port("main.source","main.source","drain",mainStart,tangent);
let previous=mainSource; let previousPoint=mainStart;
for(const wye of wyes) {
  const segment=addPipe(`main.segment.${wye.fixtureId}`,previousPoint,wye.center,3,"drain");
  connect(previous,segment.fromPortId); connect(segment.toPortId,wye.runIn);
  previous=wye.runOut; previousPoint=wye.center;
}
const mainTerminal=port("main.terminal","main.terminal","drain",mainEnd,minus(tangent));
const finalMain=addPipe("main.segment.outlet",previousPoint,mainEnd,3,"drain");
connect(previous,finalMain.fromPortId); connect(finalMain.toPortId,mainTerminal);

const routeDefinitions:Record<string,{points:PortPoint[];takeoff:number}>={
  "fixture-2":{points:[{x:54,y:0,z:16},{x:54,y:-3,z:16},{x:60,y:-4,z:45},branchApproach(wyes[0].center),wyes[0].branchPoint],takeoff:2},
  "fixture-4":{points:[{x:96,y:0,z:30},{x:96,y:-3,z:30},{x:82,y:-4.5,z:75},{x:66,y:-5.3,z:82},
    {x:66,y:-5.52,z:92},{x:66,y:-5.71,z:101},branchApproach(wyes[1].center),wyes[1].branchPoint],takeoff:4},
  "fixture-3":{points:[{x:24,y:24,z:1.75},{x:24,y:12,z:1.75},{x:40,y:11,z:1.75},{x:54,y:10.125,z:1.75},{x:54,y:-2,z:1.75},{x:60,y:-4.5,z:82},branchApproach(wyes[2].center),wyes[2].branchPoint],takeoff:2},
  "fixture-1":{points:[{x:64,y:24,z:1.75},{x:64,y:12,z:1.75},{x:60,y:11.5,z:1.75},{x:54,y:10.75,z:1.75},{x:54,y:-2,z:1.75},{x:60,y:-4.5,z:94},branchApproach(wyes[3].center),wyes[3].branchPoint],takeoff:2},
};
const routeInfo=new Map<string,{airPortId:string;ventPoint:PortPoint;ventSizeIn:number}>();
for(const station of wyes) {
  const inputFixture=input.fixtures.find(f=>f.id===station.fixtureId)!;
  routeInfo.set(station.fixtureId,addRoute(station.fixtureId,inputFixture.kind,inputFixture.sizeIn,inputFixture.ventSizeIn,
    inputFixture.outletPosition,routeDefinitions[station.fixtureId].points,routeDefinitions[station.fixtureId].takeoff,
    station.branch,station.branchPoint,station.fixtureId==="fixture-4"));
}

// Estimated stack tees and laterals rise above every fixture flood rim before turning horizontal.
const stackPoint=(y:number):PortPoint=>({x:-18,y,z:70});
const stackBaseY=50; const stackBase=port("stack.base","stack.base","air",stackPoint(stackBaseY),{x:0,y:1,z:0});
const teeByFixture=new Map<string,{branch:string;point:PortPoint}>();
for(const station of wyes) {
  const p=stackPoint(station.riserY);
  const ventTakeoff=routeInfo.get(station.fixtureId)!;
  const elbowPoint={x:ventTakeoff.ventPoint.x,y:station.riserY,z:ventTakeoff.ventPoint.z};
  const branchDirection=unit(sub(elbowPoint,p));
  const id=`vent-stack-tee.${station.fixtureId}`;
  const runIn=fittingPort(id,"run-in",p,{x:0,y:-1,z:0});
  const runOut=fittingPort(id,"run-out",p,{x:0,y:1,z:0});
  const branch=fittingPort(id,"branch-in",p,branchDirection);
  fittings.push({id,type:"tee",ports:[{portId:runIn,role:"run-in"},{portId:runOut,role:"run-out"},{portId:branch,role:"branch-in"}]});
  teeByFixture.set(station.fixtureId,{branch,point:p});
}
const sortedStations=[...stations].sort((a,b)=>a.riserY-b.riserY);
let stackPrevious=stackBase; let stackPreviousPoint=stackPoint(stackBaseY);
for(const station of sortedStations) {
  const tee=teeByFixture.get(station.fixtureId)!;
  const runIn=`vent-stack-tee.${station.fixtureId}.run-in`;
  const runOut=`vent-stack-tee.${station.fixtureId}.run-out`;
  const segment=addPipe(`vent-stack.segment.${station.fixtureId}`,stackPreviousPoint,tee.point,1.5,"dry-vent",false);
  connect(stackPrevious,segment.fromPortId); connect(segment.toPortId,runIn);
  stackPrevious=runOut; stackPreviousPoint=tee.point;
}
const stackTerminalPoint={x:-18,y:94.8125,z:70};
const stackTerminal=port("stack.terminal","stack.terminal","air",stackTerminalPoint,{x:0,y:-1,z:0});
const topSegment=addPipe("vent-stack.segment.top",stackPreviousPoint,stackTerminalPoint,1.5,"dry-vent",false);
connect(stackPrevious,topSegment.fromPortId); connect(topSegment.toPortId,stackTerminal);

for(const station of stations) {
  const info=routeInfo.get(station.fixtureId)!;
  const tee=teeByFixture.get(station.fixtureId)!;
  const riseStart=info.ventPoint; const riseEnd={x:riseStart.x,y:station.riserY,z:riseStart.z};
  const rise=addPipe(`dry-rise.${station.fixtureId}`,riseStart,riseEnd,info.ventSizeIn,"dry-vent",false);
  connect(info.airPortId,rise.fromPortId);
  const elbowId=`elbow.vent.${station.fixtureId}`;
  const directionToTee=unit(sub(tee.point,riseEnd));
  const elbow=addElbow(elbowId,riseEnd,{x:0,y:1,z:0},directionToTee);
  connect(rise.toPortId,elbow.inPort);
  const lateral=addPipe(`vent-lateral.${station.fixtureId}`,riseEnd,tee.point,info.ventSizeIn,"dry-vent",false);
  connect(elbow.outPort,lateral.fromPortId); connect(lateral.toPortId,tee.branch);
}

const network:PortNetwork={ports:[...points.values()],pipes,fittings,connections,fixtures,
  terminals:{drainPortId:mainTerminal,airPortId:stackTerminal}};
// The input confirms 16-in O.C. framing. Thomas says the wall was locally reframed around the vanity/medicine-cabinet opening.
// Estimated sister/cripple positions are supplied as site geometry only so the checker can expose remaining conflicts.
const siteOverride:Lane3Site=structuredClone(site);
siteOverride.members=siteOverride.members.filter(member=>member.id!=="stud-5");
for(const [id,x,label] of [["estimated-vanity-opening-left",56,"Estimated left stud beside vanity/medicine-cabinet opening"],
  ["estimated-vanity-opening-right",72,"Estimated right stud beside vanity/medicine-cabinet opening"]] as const) {
  siteOverride.members.push({id,kind:"stud",label,box:{min:{x:x-0.75,y:1.5,z:0},max:{x:x+0.75,y:93,z:3.5}},
    engineered:false,bearing:false,depthIn:3.5,thicknessIn:1.5});
}
const estimates={
  mainWyeStations:stations.map(s=>({estimate:"estimated, selected to describe the late angled joins rather than from surveyed positions",fixture:s.fixtureId,point:mainPoint(s.z)})),
  drainWaypoints:Object.fromEntries(Object.entries(routeDefinitions).map(([fixtureId,route])=>[fixtureId,
    route.points.slice(1).map(point=>({estimate:"estimated from qualitative photo topology; not measured",point}))])),
  ventStackTees:stations.map(s=>({estimate:"estimated height above fixture flood rim",fixture:s.fixtureId,point:stackPoint(s.riserY)})),
  ventTakeoffs:stations.map(s=>{const p=routeDefinitions[s.fixtureId].points[routeDefinitions[s.fixtureId].takeoff];
    return {estimate:"estimated takeoff position on the drain route; vent port is 0.25 in above drain centerline",fixture:s.fixtureId,
      drainTakeoff:p,airPort:{x:p.x,y:p.y+0.25,z:p.z},riseTop:{x:p.x,y:s.riserY,z:p.z}};}),
  stackTerminal:{estimate:"project input, transformed to world coordinates",point:stackTerminalPoint},
  vanityReframe:[{estimate:"estimated local cabinet opening framing, not surveyed",studId:"estimated-vanity-opening-left",centerXIn:56},
    {estimate:"estimated local cabinet opening framing, not surveyed",studId:"estimated-vanity-opening-right",centerXIn:72}],
  fittingLocations:"Every wye, drain elbow, vent takeoff, vent elbow, P-trap, and stack tee location in this trial is estimated; fitting type/placement is inferred from the photos and is not a field survey."
};
const document={
  title:"Estimated as-built topology trial from Thomas's photos (unverified)",
  source:"Independent hand-authored trial; no geometry copied from search candidate 1835.",
  coordinateNotes:[
    "All fixture outlet coordinates and the original framing layout come from the measured bathroom JobInput.",
    "The fixed main is exactly (54,-6,72) to (54,-9,216); it is not estimated or moved.",
    "The dry-fit top view suggests a branch assembly that runs beside the main then jogs into it; all new junction stations and fitting centers are estimates.",
    "The framing photo plus Thomas's confirmation establish 16-in O.C. studs and joists; this sidecar estimates a local pair of studs at x=56 and x=72 around the vanity/medicine-cabinet opening, replacing the modeled stud at x=64.",
    "The wall view shows low horizontal drain runs through studs. Exact bore centers/sizes are not visible; no hidden bores are invented in the site override, so the checker may flag these as framing conflicts.",
    "The toilet air branch is 2 in. Lavatory, shower, and washer air branches are 1.5 in per the measured input and Thomas's clarification.",
    "The shower includes an estimated P-trap. The route is a review hypothesis, not a claim that the pictured fittings map to these fixture IDs or coordinates."
  ],
  estimates,
  network,
  siteOverride
};
await writeFile("findings/phase6/as-built-estimated-route.json",JSON.stringify(document,null,2)+"\n");
