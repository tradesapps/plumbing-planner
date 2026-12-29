import { Vector3 } from "three";
import { cutPlan } from "./cuts";
import { DEPTH, MAX_GAP } from "./model";
import type { Session } from "./session";

export const divisions = [8, 16, 32, 64];

// At fixed rotations, changing a cut translates its entire downstream
// section along the pipe axis. Socket insertions drop out of that delta.
export function tape(s: Session, division = 16, holdConnector = false) {
  if (!divisions.includes(division) || typeof holdConnector !== "boolean")
    throw Error(
      "Choose eighth, sixteenth, 32nd or 64th marks and a boolean connector hold.",
    );
  const cuts = cutPlan(s).rows.map((r) => {
    const held =
      r.state !== "free" || !!r.heldBy || (holdConnector && r.part === "pipe");
    const ticks = r.cut * division;
    const marks = held
      ? [r.cut]
      : [
          ...new Set([
            Math.floor(ticks + 1e-10) / division,
            Math.ceil(ticks - 1e-10) / division,
          ]),
        ];
    return {
      ...r,
      held,
      marks,
      nearest: held ? r.cut : Math.round(ticks) / division,
    };
  });
  function measure(lengths: number[]) {
    const shift = new Vector3();
    let minimum = Infinity;
    const changes = cuts.map((r, i) => {
      const cut = lengths[i],
        delta = cut - r.cut;
      shift.addScaledVector(new Vector3(...r.direction), delta);
      const exposed = r.held ? r.exposed : cut - r.sockets * DEPTH;
      minimum = Math.min(minimum, exposed);
      const allowed =
        r.part === "pipe"
          ? exposed >= 0 && exposed <= MAX_GAP
          : exposed > 0 && exposed <= 36;
      return {
        part: r.part,
        label: r.label,
        held: r.held,
        nominal: r.cut,
        cut,
        delta,
        exposed,
        allowed,
      };
    });
    return {
      changes,
      minimum,
      xyz: shift.toArray(),
      distance: shift.length(),
      valid: changes.every((r) => r.allowed),
    };
  }
  const nearest = measure(cuts.map((c) => c.nearest));
  const sets: (typeof nearest)[] = [];
  let best = nearest.valid ? nearest : undefined;
  let tested = 0,
    valid = 0;
  function visit(values: number[]) {
    if (values.length < cuts.length) {
      for (const mark of cuts[values.length].marks) visit([...values, mark]);
      return;
    }
    const fit = measure(values);
    tested++;
    if (!fit.valid) return;
    valid++;
    sets.push(fit);
    if (
      !best ||
      fit.distance < best.distance - 1e-12 ||
      (Math.abs(fit.distance - best.distance) <= 1e-12 &&
        fit.minimum > best.minimum + 1e-12)
    )
      best = fit;
  }
  visit([]);
  return {
    division,
    holdConnector,
    coverage: "adjacent marks",
    tested,
    valid,
    nearest,
    sets,
    best,
  };
}
