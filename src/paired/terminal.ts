import type { Side, Assembly } from "./assembly";

// Rise is positive Y. A fixed terminal axis is specified by X travel
// per foot up. A null value denotes a point with unspecified direction.
export type Terminals = Record<Side, number | null>;
export type TerminalConflict = {
  side: Side;
  lean: number;
  cause: "wall" | "branch" | "timber" | "allowance";
};
const units = 1_000_000;
function micros(x: number) {
  const scaled = Math.round(x * units);
  if (!Number.isFinite(x) || Math.abs(x) > 4 || scaled / units !== x)
    throw Error("Use a number with up to six decimal places.");
  return BigInt(scaled);
}
export function validateTerminals(t: Terminals | undefined) {
  if (t === undefined) return;
  if (!t || typeof t !== "object" || Object.keys(t).sort().join(",") !== "A,B")
    throw Error("Specify both vent directions.");
  for (const lean of [t.A, t.B]) if (lean !== null) micros(lean);
}

// With one straight vent, the orthogonal tee fixes G=lean. The sweep
// and wye require (2305 G)^2 >= 2 (576+G)^2. For the coaxial plate
// and deck the optimum lateral placement is centered. Test the full
// diameter in integer millionths of an inch, without floating roots.
export function terminalConflict(
  side: Side,
  lean: number | null | undefined,
  bore: number,
): TerminalConflict | null {
  if (lean == null) return null;
  const u = BigInt(units),
    g = micros(lean);
  if (g * 4n < u || g * 2n > u) return { side, lean, cause: "wall" };
  if ((2305n * g) ** 2n < 2n * (576n * u + g) ** 2n)
    return { side, lean, cause: "branch" };
  const h = 12n * u;
  const remaining = micros(bore) * h - 2250000n * g;
  const misses = (d: bigint) =>
    remaining < 0n || remaining ** 2n < d * d * (h * h + g * g);
  if (misses(2375000n)) return { side, lean, cause: "timber" };
  if (misses(2500000n)) return { side, lean, cause: "allowance" };
  return null;
}

type Point = { x: number; y: number; z: number };
type Pipe = { a: Point; z: Point };
export function ventAxis(pipe: Pipe, required?: number | null) {
  const dx = pipe.z.x - pipe.a.x,
    dy = pipe.z.y - pipe.a.y,
    dz = pipe.z.z - pipe.a.z;
  if (!(dy > 0 && [dx, dy, dz].every(Number.isFinite)))
    throw Error("Invalid vent orientation.");
  const lean = (12 * dx) / dy;
  const residual = Math.hypot(dx - (dy * (required ?? lean)) / 12, dz);
  const degrees = (Math.atan2(Math.hypot(dx, dz), dy) * 180) / Math.PI;
  return {
    lean,
    required: required ?? null,
    residual,
    degrees,
    plumbMiss: Math.hypot(dx, dz),
    rise: dy,
  };
}

export function terminalReport(r: Assembly, t?: Terminals) {
  const report = (side: Side) => {
    const { vent, stub } = r[side].model.pipe;
    const axis = ventAxis(vent, t?.[side]);
    const across = Math.abs(stub.z.z - stub.a.z);
    return {
      ...axis,
      stubFall:
        (12 * (stub.a.y - stub.z.y)) / Math.hypot(across, stub.z.x - stub.a.x),
      stubYaw: (Math.atan2(stub.z.x - stub.a.x, across) * 180) / Math.PI,
      stubPoint: stub.a,
    };
  };
  return { A: report("A"), B: report("B") };
}
