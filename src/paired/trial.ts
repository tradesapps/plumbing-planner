import { linkCover } from "./link-cover";
import { interpretation, compatible, type Reading } from "./survey";
import { fromHeld } from "./infer";
import { outletCover } from "./outlet";
import { terminalReport } from "./terminal";
import { coverage, agrees } from "./spacing";
import { compareStops } from "./datum";
import {
  findPair,
  original,
  reproduce,
  type PairSite,
  type Policy,
} from "./search";
import { type Pin, holds, pin, type TubeId } from "./assembly";
import { Vector3 as V } from "three";

export const examples = {
  trade: {
    name: "Swap bend sides",
    site: {
      A: { x: 23.584538, diameter: 2.67717 },
      B: { x: 29.258091, diameter: 2.701078 },
    },
  },
  glued: {
    name: "Glued B · 1/64″ off center",
    site: {
      A: { x: 24, diameter: 2.625 },
      B: { x: 26.390625, diameter: 2.625 },
    },
  },
  shifted: {
    name: "Glued B · 1/32″ off center",
    site: {
      A: { x: 24, diameter: 2.625 },
      B: { x: 26.40625, diameter: 2.625 },
    },
  },
  contact: {
    name: "Glued B · 3/32″ off center",
    site: {
      A: { x: 24, diameter: 2.625 },
      B: { x: 26.46875, diameter: 2.625 },
    },
  },
  fourth: {
    name: "Both branches offset",
    site: { A: { x: 24, diameter: 2.625 }, B: { x: 26.375, diameter: 2.625 } },
  },
  bridge: {
    name: "Held link · tight allowance",
    site: {
      A: { x: 20.835463, diameter: 2.591598 },
      B: { x: 30.643146, diameter: 2.577441 },
    },
  },
  edgeLink: {
    name: "Held link · close to wood",
    site: {
      A: { x: 20.835463, diameter: 2.466503 },
      B: { x: 30.643146, diameter: 2.452373 },
    },
  },
  survey: {
    name: "Tape readings",
    site: { A: { x: 24, diameter: 2.579 }, B: { x: 30, diameter: 2.625 } },
  },
  original: { name: "Shared drain", site: original },
  outlet: {
    name: "Short main · A at 25⅞″",
    site: { A: { x: 25.875, diameter: 2.7 }, B: { x: 26.25, diameter: 2.75 } },
  },
  reduced: {
    name: "Short main · A at 25 15/16″",
    site: { A: { x: 25.9375, diameter: 2.7 }, B: { x: 26.25, diameter: 2.75 } },
  },
  exhausted: {
    name: "Short main · A at 26″",
    site: { A: { x: 26, diameter: 2.7 }, B: { x: 26.25, diameter: 2.75 } },
  },
  long: {
    name: "Beyond the menu",
    site: {
      A: { x: 24.868989, diameter: 2.676138 },
      B: { x: 27.135021, diameter: 2.68158 },
    },
  },
  sliver: {
    name: "Almost touching",
    site: {
      A: { x: 24.790802, diameter: 2.625 },
      B: { x: 26.553093, diameter: 2.625 },
    },
  },
  tight: {
    name: "Close wyes",
    site: { A: { x: 25, diameter: 2.75 }, B: { x: 26.375, diameter: 2.75 } },
  },
  inside: {
    name: "Room in the holes",
    site: { A: { x: 25, diameter: 2.75 }, B: { x: 26.71875, diameter: 2.75 } },
  },
  rim: {
    name: "Clear wood only",
    site: { A: { x: 25, diameter: 2.75 }, B: { x: 26.5625, diameter: 2.75 } },
  },
  narrow: {
    name: "Between grades",
    site: {
      A: { x: 21.267041, diameter: 2.570228 },
      B: { x: 31.471558, diameter: 2.680662 },
    },
  },
  near: {
    name: "Allowance short",
    site: {
      A: { x: 20.672401, diameter: 2.545776 },
      B: { x: 31.272555, diameter: 2.616284 },
    },
  },
  blocked: {
    name: "Wood interference",
    site: {
      A: { x: 20.890062, diameter: 2.628832 },
      B: { x: 31.389174, diameter: 2.386319 },
    },
  },
};
export type Settings = {
  site: PairSite;
  budget: number;
  policy: Policy;
  error: number;
  pins: Pin[];
  reading?: Reading;
  useLink?: boolean;
};
export const settings: Settings = {
  site: examples.sliver.site,
  policy: "adaptive",
  budget: 100,
  error: 1 / 32,
  pins: [],
};
export const errors = [0, 1 / 64, 1 / 32, 1 / 16];
export const budgets = [0, 1, 5, 21, 64, 100, 200];
export const policies = {
  menu: "Presets",
  adaptive: "Free cut",
  tape: "1/16″ cut",
  slide: "Use room",
  opposite: "Bends on B",
  combined: "All three",
  roomier: "Balance",
  both: "Both sides",
};
export function solve(s: Settings) {
  if (
    !errors.includes(s.error) ||
    !budgets.includes(s.budget) ||
    typeof s.policy !== "string" ||
    !Object.hasOwn(policies, s.policy)
  )
    throw Error("Invalid settings");
  if (
    !Array.isArray(s.pins) ||
    s.pins.length > 17 ||
    new Set(s.pins.map((p) => p.id)).size !== s.pins.length
  )
    throw Error("Invalid held pipes");
  const pins = s.pins.map((pin) => {
    const vec = (p: V) => {
      if (![p.x, p.y, p.z].every(Number.isFinite))
        throw Error("Invalid coordinate");
      return new V(p.x, p.y, p.z);
    };
    if (
      typeof pin.id !== "string" ||
      !/^([AB]\.(arm|stub|wall|vent|drop|branch)|[AB]\.(before|middle)|inlet|bridge|outlet)$/.test(
        pin.id,
      ) ||
      ![1.5, 2, 3].includes(pin.size)
    )
      throw Error("Invalid cut");
    return { ...pin, a: vec(pin.a), z: vec(pin.z) };
  });
  if (
    s.policy === "both" &&
    !pins.some((p) => p.id === "bridge" && p.size === 3)
  )
    throw Error("Keep a 3″ link for this test.");
  const reading = s.reading;
  if (
    reading !== undefined &&
    (!reading || !["roomier", "combined"].includes(s.policy))
  )
    throw Error("Tape readings require the joint search.");
  const heldGrade =
    reading && fromHeld("A", pins).find((g) => compatible(reading, g));
  const survey =
    reading && interpretation(reading, s.site.vents?.A ?? heldGrade);
  const constraints = survey ? [...pins, survey.target] : pins;
  if (s.useLink !== undefined && typeof s.useLink !== "boolean")
    throw Error("Invalid held link option");
  const query = findPair(s.site, s.budget, constraints, s.policy, s.useLink);
  const entries = [...query.fit, ...query.near];
  const proof = coverage(s.site);
  const outlet = outletCover(s.site, proof);
  const link = linkCover(s.site, pins);
  for (const q of entries) {
    if (q.secondCut) continue;
    if (link?.excluded)
      throw Error("Unexpected straight branch with excluded stations");
    if (reading && (!survey?.band || !compatible(reading, q.A.grade)))
      throw Error("Result outside tape reading");
    if (q.offsetSide === "B") {
      const mode =
        q.status === "fit"
          ? q.A.x === s.site.A.x && q.B.x === s.site.B.x
            ? "centered"
            : "reserve"
          : "physical";
      if (outlet[mode].b?.excluded)
        throw Error("Witness contradicts downstream bound");
      continue;
    } // coverage only encloses direct and A-offset geometry
    const key = q.cut ? "jog" : "direct";
    const centered = q.A.x === s.site.A.x && q.B.x === s.site.B.x;
    const use =
      q.status === "fit"
        ? centered
          ? proof.centered
          : proof.reserve
        : proof.physical;
    if (
      use[key].excluded ||
      q.linkGap + 8 > (use[key].upperMicros ?? 0) / 1e6 + 1e-9
    )
      throw Error("Witness contradicts the spacing bound");
  }
  return { s: { ...s, pins }, query, entries, proof, outlet, survey, link };
}
export type Trial = ReturnType<typeof solve>;
export function select(t: Trial, index = 0) {
  if (
    !Number.isInteger(index) ||
    index < 0 ||
    index >= Math.max(1, t.entries.length)
  )
    throw Error("Missing selected route");
  const choice = t.entries[index];
  if (!choice) return null;
  const { r, c } = reproduce(t.s.site, choice, t.s.pins);
  if (t.survey && !holds(r, [t.survey.target]))
    throw Error("Recovered cut disagrees with tape scenario");
  return { r, c, choice, index };
}
export function sensitivity(
  row: NonNullable<ReturnType<typeof select>>,
  error: number,
) {
  const { r } = row;
  const spare =
    Math.min(r.A.independent.reserve[0], r.B.independent.reserve[0]) - error;
  const air =
    Math.min(r.A.independent.physical[0], r.B.independent.physical[0]) - error;
  const minBranch = Math.min(
    r.A.model.pipe.branch.fall,
    r.B.model.pipe.branch.fall,
  );
  return {
    spare,
    air,
    minBranch,
    atMinimum: minBranch <= 0.25000001,
    verdict: air < 0 ? "contact" : spare < 0 ? "allowance" : "clear",
  };
}
export function serialize(t: Trial, index = 0) {
  const row = select(t, index);
  return {
    survey: t.survey,
    link: t.link ?? undefined,
    schema: t.s.reading
      ? "reach-site-3"
      : t.s.site.vents
        ? "reach-site-2"
        : "reach-site-1",
    terminals: row ? terminalReport(row.r, t.s.site.vents) : null,
    terminalConflicts: t.query.terminalConflicts,
    units: "in",
    settings: t.s,
    index,
    verdict: t.query.answer,
    probes: t.query.tried,
    spacing: t.proof,
    outlet: t.outlet,
    selected: row?.choice ?? null,
    adjustment: t.query.adjustments[index] ?? null,
    comparison: row ? compareStops(row.r, t.s.pins) : null,
    ends: row
      ? Object.fromEntries(
          Object.entries(row.r.cuts).map(([key, q]) => [
            key,
            { size: q.size, a: q.a, z: q.z },
          ]),
        )
      : null,
    limits:
      "Synthetic wall planes, nominal fittings. One site study. No real-world feasibility claim.",
  };
}
export function restore(x: ReturnType<typeof serialize>) {
  if (
    !x ||
    x.schema !==
      (x.settings?.reading
        ? "reach-site-3"
        : x.settings?.site?.vents
          ? "reach-site-2"
          : "reach-site-1") ||
    x.units !== "in"
  )
    throw Error("Expected a site study");
  const t = solve(x.settings);
  if (t.survey) {
    const a = x.survey,
      b = t.survey;
    if (
      !a ||
      a.grade !== b.grade ||
      a.literal !== b.literal ||
      a.run !== b.run ||
      a.drop !== b.drop ||
      a.band?.lo !== b.band?.lo ||
      a.band?.hi !== b.band?.hi
    )
      throw Error("Changed tape interpretation");
  }
  if (x.link !== undefined && JSON.stringify(x.link) !== JSON.stringify(t.link))
    throw Error("Changed held-link enclosure");
  if (x.spacing !== undefined && !agrees(t.s.site, x.spacing))
    throw Error("Changed spacing calculation");
  if (x.outlet !== undefined) {
    if (x.outlet.requiredMicros !== t.outlet.requiredMicros)
      throw Error("Changed outlet requirement");
    for (const mode of ["centered", "reserve", "physical"] as const) {
      const a = x.outlet[mode],
        b = t.outlet[mode];
      if (
        a.excluded !== b.excluded ||
        a.b?.excluded !== b.b?.excluded ||
        a.b?.reason !== b.b?.reason ||
        a.b?.upperMicros !== b.b?.upperMicros
      )
        throw Error("Changed outlet bound");
    }
  }
  const row = select(t, x.index);
  if (t.s.site.vents) {
    for (const side of ["A", "B"] as const)
      if (t.s.site.vents[side] !== x.spacing?.site?.vents?.[side])
        throw Error("Changed vent direction");
    if (
      x.terminalConflicts?.length !== t.query.terminalConflicts.length ||
      t.query.terminalConflicts.some(({ side, lean, cause }, i) => {
        const saved = x.terminalConflicts[i];
        return (
          saved.side !== side || saved.lean !== lean || saved.cause !== cause
        );
      })
    )
      throw Error("Changed vent verdict");
  }
  if (
    !Number.isInteger(x.index) ||
    x.verdict !== t.query.answer ||
    x.probes !== t.query.tried
  )
    throw Error("Changed verdict");
  if (row) {
    const keys = Object.keys(row.r.cuts);
    if (
      !x.ends ||
      Object.keys(x.ends).length !== keys.length ||
      !keys.every((k) => Object.hasOwn(x.ends!, k)) ||
      !Object.values(x.ends).every((q) =>
        [q.a.x, q.a.y, q.a.z, q.z.x, q.z.y, q.z.z].every(Number.isFinite),
      ) ||
      !holds(
        row.r,
        Object.entries(x.ends).map(([k, v]) => ({
          id: k as Pin["id"],
          a: v.a,
          z: v.z,
          size: v.size,
        })),
      )
    )
      throw Error("Changed cut");
    if (
      x.selected?.cut !== row.choice.cut ||
      x.selected.secondCut !== row.choice.secondCut ||
      (x.selected.offsetSide ?? "A") !== row.choice.offsetSide ||
      x.selected.A.x !== row.choice.A.x ||
      x.selected.B.x !== row.choice.B.x ||
      Math.abs(x.selected.A.grade - row.choice.A.grade) > 1e-10 ||
      Math.abs(x.selected.B.grade - row.choice.B.grade) > 1e-10 ||
      ![x.selected.A.grade, x.selected.B.grade].every(Number.isFinite) ||
      x.selected?.status !== row.choice.status
    )
      throw Error("Changed selection");
  } else if (x.selected !== null || x.ends !== null)
    throw Error("Unexpected endpoints");
  return { t, index: x.index };
}

// Changing a pin creates a fresh set of suggestions. If the budget or
// search family misses a known positive after adding a constraint, keep
// the current trial visible instead of clearing it or moving the pin.
export function pinInTrial(t: Trial, index: number, id: TubeId) {
  const release = t.s.pins.some((p) => p.id === id);
  const row = select(t, index);
  if (!release && (!row || row.r.status !== "fit"))
    throw Error("Only a nominal fit can supply a pin.");
  const pins = release
    ? t.s.pins.filter((p) => p.id !== id)
    : [...t.s.pins, pin(row!.r, id)];
  const next = solve({
    ...t.s,
    pins,
    ...(id === "bridge" ? { useLink: !release } : {}),
    ...(id === "bridge" && release && t.s.policy === "both"
      ? { policy: "roomier" as const }
      : {}),
  });
  // Releasing a pin may activate a different tape hypothesis, for which
  // the old slope is no longer the one being tested.
  const differentReading =
    release &&
    next.survey &&
    t.survey &&
    next.survey.target.z.distanceTo(t.survey.target.z) > 1e-9;
  if (
    !(id === "bridge" && release && t.s.policy === "both") &&
    !differentReading &&
    row?.r.status === "fit" &&
    !next.query.fit.length
  )
    throw Error(
      "Search missed the known route with these pins. Current trial retained. Try a higher probe limit or Use room.",
    );
  return next;
}
