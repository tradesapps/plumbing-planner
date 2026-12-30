import { Vector3 as V } from "three";
import { relativeRolls, replayChain } from "../triple/street";
import type { DataSet } from "../triple/headroom";

// One opposing pair of lateral legs around a forward graded connector.
// Inlet of #323 is a spigot. All other inlets and all exits are hubs.
export function fourB(
  depth: number,
  source: DataSet,
  frame: Parameters<typeof replayChain>[3],
  side: 1 | -1,
) {
  const [a, tip, b, d] =
    source === "print" ? [1.25, 2.125, 1.46875, 0.5] : [1.31, 2.38, 1.5, 0.69];
  const parts = [
    { angle: 60, outlet: a, tip: 0 },
    { angle: 45, outlet: b, tip },
    { angle: 22.5, outlet: d, tip: 0 },
    { angle: 22.5, outlet: d, tip: 0 },
  ];
  const c = 1 / Math.hypot(1, 1 / 48),
    s = c / 48;
  const v = new V(0, -s, c);
  const z = (Math.SQRT1_2 - s / 2) / c;
  const u = new V(-side * Math.sqrt(0.75 - z * z), -0.5, z);
  const forward = (Math.cos(Math.PI / 8) - s * s) / c;
  const out = new V(side * Math.sqrt(c * c - forward * forward), -s, forward);
  const axes = [new V(0, -1, 0), u, v, out, v];
  const first = a + tip,
    bridge = 4;
  const lateral = (0.375 - first * u.x) / out.x;
  const travel = u
    .clone()
    .multiplyScalar(first)
    .addScaledVector(v, bridge)
    .addScaledVector(out, lateral);
  const tail = (frame.z - travel.z) / c;
  const lead = 3.9375 + depth + travel.y - tail * s;
  const plan = {
    rolls: relativeRolls(axes),
    cuts: [lead - a, null, bridge - b - d, lateral - 2 * d, tail - d],
  };
  return { plan, check: replayChain(depth, plan, parts, frame) };
}

// Force the second intermediate pipe onto grade. Its cone about the
// receiver fixes the plan bearing. Use the left-first root of the 60° pair.
export function nearThree(
  depth: number,
  frame: Parameters<typeof replayChain>[3],
) {
  const c = 1 / Math.hypot(1, 1 / 48),
    s = c / 48;
  const az = Math.acos((Math.cos(Math.PI / 8) - s * s) / (c * c));
  const first = az - Math.acos((0.5 - 0.5 * s) / (Math.sqrt(0.75) * c));
  const u = new V(
    Math.sqrt(0.75) * Math.sin(first),
    -0.5,
    Math.sqrt(0.75) * Math.cos(first),
  );
  const v = new V(c * Math.sin(az), -s, c * Math.cos(az));
  const between = 1.25 + 2.1875;
  const length = (0.375 - between * u.x) / v.x;
  const final = (frame.z - between * u.z - length * v.z) / c;
  const drop = 3.9375 + depth - 0.5 * between - (length + final) * s;
  const plan = {
    rolls: relativeRolls([new V(0, -1, 0), u, v, new V(0, -s, c)]),
    cuts: [drop - 1.25, null, length - 1.3125 - 0.5, final - 0.5],
  };
  const parts = [
    { angle: 60, outlet: 1.25, tip: 0 },
    { angle: 60, outlet: 1.3125, tip: 2.1875 },
    { angle: 22.5, outlet: 0.5, tip: 0 },
  ];
  return { plan, check: replayChain(depth, plan, parts, frame) };
}
