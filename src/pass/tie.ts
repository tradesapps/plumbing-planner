import { Vector3 as V } from "three";
import rows from "./tie-bim.json";
import { insert, plumb, shell } from "./riser";
import type { Hand } from "./head";
import type { Dimensions } from "./fall-budget";
import type { LowSettings } from "./low";
export type Tie = { hand: Hand; part: "321" | "323"; cut: number };
const at = (p: V, d: V, n: number) => p.clone().addScaledVector(d, n);
export function terminalParts(source: Dimensions, choice: Tie) {
  const print = source === "print",
    street = choice.part === "323";
  const w = print ? { A: 4.25, B: 1 + 1 / 32, C: 3.375 } : rows["601"].row;
  const elbow = print ? { A: 1 + 1 / 16, B: 1.875 } : rows["323"].row;
  const hub = print ? 1.125 : 1.13;
  const inlet = street ? elbow.A : hub,
    exit = street ? elbow.B : hub;
  const cut = street ? 0 : choice.cut;
  if (!street && !(cut >= 2 * insert && cut <= 24))
    throw Error("Check branch connector cut");
  return {
    hand: choice.hand,
    part: choice.part,
    cut,
    inlet,
    exit,
    spacing: w.C + exit + cut,
    w,
  };
}
type Parts = ReturnType<typeof terminalParts>;
export function endTurn(
  upper: Parts,
  low: LowSettings,
  third: V,
  out: V,
  branch: V,
) {
  const { wall, bay } = low,
    { w, inlet, exit, spacing } = upper;
  const join = at(third, branch, spacing);
  const stop = at(third, out, -inlet),
    lip = at(stop, out, -insert);
  const spigot = at(third, branch, exit);
  const branchStop = at(join, branch, -w.C);
  const socket = at(branchStop, branch, -insert);
  // The branch points downward from the junction. The shorter B
  // takeoff of the through barrel is on the upward side.
  const below = at(join, plumb, w.B - w.A),
    above = at(join, plumb, w.B);
  const depth = (p: V) => Math.min(p.z, wall.face - p.z);
  const body = [lip, stop, third, spigot, branchStop, socket, join];
  const bend = Math.min(...body.map((p) => depth(p) - shell));
  const barrel = depth(join) - 1.5;
  const pipe = depth(join) - 2.375 / 2;
  const passStud = Math.min(
    ...bay.studs.map(
      (x) =>
        Math.max(
          ...[-1, 1].map((s) =>
            Math.min(
              s * (join.x - x) - 1.5,
              ...body.map((p) => s * (p.x - x) - shell),
            ),
          ),
        ) -
        bay.studWidth / 2,
    ),
  );
  return {
    ...upper,
    join,
    third,
    branch,
    stop,
    spigot,
    branchStop,
    socket,
    below,
    above,
    bend,
    barrel,
    pipe,
    passStud,
  };
}
