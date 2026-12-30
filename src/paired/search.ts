import { dualCandidates } from "./double";
import {
  validateTerminals,
  terminalConflict,
  type Terminals,
} from "./terminal";
import { stations, arrangements } from "./slide";
import { connectorWindow, downstreamWindow } from "./window";
import { grades } from "../wall/model";
import { gradeWindow } from "../study/search";
import { existing, validate } from "../study/site";
import { exclude, verify } from "../study/proof";
import {
  assemble,
  branch,
  holds,
  type Assembly,
  type Pin,
  type Branch,
} from "./assembly";
import { connectorCuts } from "./offset";
import { checkAssembly, fixedBound } from "./verify";

type Wall = { x: number; diameter: number };
export type PairSite = { A: Wall; B: Wall; vents?: Terminals };
export const original: PairSite = {
  A: { x: 24, diameter: 2.625 },
  B: { x: 30, diameter: 2.625 },
};
const patterns = [0, ...connectorCuts];
function prepare(w: Wall, shift: number, lean?: number | null) {
  // Local coordinates for the grade proof. The floor and the stack are
  // unchanged. The center is validated separately in world coordinates.
  if (
    !Number.isFinite(w.x) ||
    w.x < 20 + shift ||
    w.x > 26 + shift ||
    Math.round(w.x * 1e6) / 1e6 !== w.x
  )
    throw Error("Center outside paired trial");
  const s = {
    ...existing,
    center: Math.round((w.x - shift) * 1e6) / 1e6,
    diameter: w.diameter,
  };
  validate(s);
  const strict = gradeWindow(s),
    air = gradeWindow(s, false);
  const proof = exclude(s, true) ?? exclude(s, false);
  if (proof && !verify(s, proof)) throw Error("Invalid grade certificate");
  // The old four grades stay first. If they miss an entire allowed band,
  // give that band an interior witness without a planted hint.
  const conflict = terminalConflict(shift ? "B" : "A", lean, w.diameter);
  if (lean != null) {
    const values = conflict && conflict.cause !== "allowance" ? [] : [lean];
    return {
      values,
      proof,
      conflict,
      strict: conflict ? null : { lo: lean, hi: lean },
    };
  }
  const values: number[] = [...grades];
  for (const range of [strict, air]) {
    if (range && !values.some((v) => v >= range.lo && v <= range.hi))
      values.push((range.lo + range.hi) / 2);
  }
  return { values, proof, strict, conflict };
}
export function margins(r: Assembly) {
  const clearance = Math.min(
    ...r.A.independent.reserve,
    ...r.B.independent.reserve,
  );
  const body = Math.min(
    r.A.hardware.gap,
    r.B.hardware.gap,
    r.A.model.profile.gap,
    r.B.model.profile.gap,
    r.cross?.profile ?? Infinity,
  );
  const gap = Math.min(...Object.values(r.cuts).map((p) => p.gap));
  const branchFall = Math.min(
    r.A.model.pipe.branch.fall,
    r.B.model.pipe.branch.fall,
  );
  return { clearance, body, gap, branchFall };
}
export function suggestion(r: Assembly, cut: number) {
  const { clearance, body, gap, branchFall } = margins(r);
  const dual = r.A.model.offset && r.B.model.offset;
  return {
    ...(dual ? { secondCut: dual.middle.cut } : {}),
    A: r.A.placement,
    B: r.B.placement,
    cut,
    offsetSide: r.B.model.offset ? ("B" as const) : ("A" as const),
    window:
      cut && !dual
        ? (r.B.model.offset ? downstreamWindow : connectorWindow)(
            r.A.placement,
            r.B.placement,
          )
        : null,
    clearance,
    body,
    gap,
    branchFall,
    linkGap: r.main.gap,
    status: r.status,
  };
}
type Suggestion = ReturnType<typeof suggestion>;
function priority(a: Suggestion, b: Suggestion) {
  // Compare the worst physical space to the 1/8-inch inspection flag.
  // Within equivalent classes favor simpler assemblies and more leeway.
  const tight = (q: Suggestion) => Number(Math.min(q.body, q.gap) < 0.125);
  return (
    tight(a) - tight(b) ||
    Number(!!a.cut) - Number(!!b.cut) ||
    Number(a.branchFall <= 0.25000001) - Number(b.branchFall <= 0.25000001) ||
    b.clearance - a.clearance ||
    Math.min(b.body, b.gap) - Math.min(a.body, a.gap) ||
    b.branchFall - a.branchFall ||
    b.linkGap - a.linkGap
  );
}

export type Policy =
  | "menu"
  | "length"
  | "adaptive"
  | "tape"
  | "slide"
  | "opposite"
  | "combined"
  | "roomier"
  | "both";
export function findPair(
  site: PairSite,
  budget = 100,
  pins: Pin[] = [],
  policy: Policy = "adaptive",
  useLink = false,
) {
  if (
    ![
      "menu",
      "length",
      "adaptive",
      "tape",
      "slide",
      "opposite",
      "combined",
      "roomier",
      "both",
    ].includes(policy)
  )
    throw Error("Unknown search policy");
  if (!Number.isSafeInteger(budget) || budget < 0 || budget > 1000)
    throw Error("Invalid pair budget");
  validateTerminals(site.vents);
  const A = prepare(site.A, 0, site.vents?.A),
    B = prepare(site.B, 6, site.vents?.B);
  const terminalConflicts = [A.conflict, B.conflict]
    .filter((q) => q !== null)
    .sort(
      (a, b) =>
        Number(a.cause === "allowance") - Number(b.cause === "allowance"),
    );
  const directBound =
    Number.isInteger(site.A.x) &&
    Number.isInteger(site.B.x) &&
    Math.max(site.A.diameter, site.B.diameter) <= 2.625
      ? fixedBound(site.A.x, site.B.x)
      : null;
  const cache = new Map<string, Branch>();
  const at = (side: "A" | "B", grade: number, cut: number, station: number) => {
    const key = side + "/" + grade + "/" + cut + "/" + station;
    let q = cache.get(key);
    if (!q) {
      const { x, diameter } = site[side];
      q = branch(side, { x: station, grade }, diameter, false, cut, x);
      cache.set(key, q);
    }
    return q;
  };
  const fit: Suggestion[] = [],
    near: Suggestion[] = [];
  const counter = (cut: number) => ({
    cut,
    tried: 0,
    pinnedOut: 0,
    branch: 0,
    overlap: 0,
    unresolved: 0,
    fit: 0,
    reserve: 0,
  });
  const opposite = policy === "opposite";
  const joint = policy === "combined" || policy === "roomier";
  const counts =
    opposite || joint || policy === "both" ? [] : patterns.map(counter);
  let total = A.values.length * B.values.length * counts.length;
  let tried = 0;
  function probe(
    ga: number,
    gb: number,
    row: ReturnType<typeof counter>,
    ax = site.A.x,
    bx = site.B.x,
    onB = opposite,
    replace = false,
    secondCut = 0,
  ) {
    tried++;
    row.tried++;
    const r = assemble(
      at("A", ga, onB ? 0 : row.cut, ax),
      at("B", gb, onB ? row.cut : secondCut, bx),
      secondCut > 0,
    );
    if (!holds(r, pins)) {
      row.pinnedOut++;
      return;
    }
    row[r.status]++;
    if (r.status !== "fit" && r.status !== "reserve") return;
    const q = checkAssembly(r, pins, site.vents);
    if (
      q.errors.some((e) => !["A allowance", "B allowance"].includes(e)) ||
      q.ok !== (r.status === "fit")
    )
      throw Error("Disagreement in pair replay");
    if (!row.cut && !secondCut && directBound?.excluded)
      throw Error("Counterexample to spacing certificate");
    if (
      [A, B].some(
        (w) => w.proof && (r.status === "fit" || w.proof.scope === "physical"),
      )
    )
      throw Error("Counterexample to opening certificate");
    const choice = suggestion(r, row.cut);
    if (!replace) (r.status === "fit" ? fit : near).push(choice);
    return choice;
  }
  // Preserve the frozen menu order first. Analytic probes get the
  // remaining budget only on sites where that menu did not find a fit.
  outer: for (const ga of A.values)
    for (const gb of B.values)
      for (const row of counts) {
        if (tried >= budget) break outer;
        probe(ga, gb, row);
      }
  const menuProbes = tried;
  const extra: { ga: number; gb: number; cut: number }[] = [];
  if (policy === "both") {
    if (A.values.length && B.values.length) {
      const options = dualCandidates(
        site,
        pins,
        { A: A.values, B: B.values },
        at,
      );
      total = options.length;
      for (const o of options) {
        if (tried >= budget) break;
        const row = counter(o.A.cut);
        counts.push(row);
        probe(
          o.A.grade,
          o.B.grade,
          row,
          site.A.x,
          site.B.x,
          false,
          false,
          o.B.cut,
        );
      }
    }
  } else if (opposite) {
    for (const ga of A.values)
      for (const gb of B.values) {
        const w = downstreamWindow(
          { x: site.A.x, grade: ga },
          { x: site.B.x, grade: gb },
        );
        if (w) extra.push({ ga, gb, cut: w.tape?.best ?? w.best });
      }
  } else if (
    !joint &&
    policy !== "menu" &&
    !fit.length &&
    tried === total &&
    A.strict &&
    B.strict
  ) {
    function add(ga: number, gb: number) {
      if (extra.some((p) => p.ga === ga && p.gb === gb)) return;
      const window = connectorWindow(
        { x: site.A.x, grade: ga },
        { x: site.B.x, grade: gb },
      );
      if (!window) return;
      const cut = policy === "tape" ? window.tape?.best : window.best;
      if (cut === undefined) return;
      if (
        A.values.includes(ga) &&
        B.values.includes(gb) &&
        patterns.some((p) => p === cut)
      )
        return;
      extra.push({ ga, gb, cut });
    }
    const valid = (grades: number[], w: { lo: number; hi: number }) =>
      grades.filter((g) => g >= w.lo && g <= w.hi);
    for (const ga of valid(A.values, A.strict))
      for (const gb of valid(B.values, B.strict)) add(ga, gb);
    // A continuous cut cannot compensate for every missed wall grade.
    // Try the box corners too. No negative claim follows from their failure.
    if (policy !== "length")
      for (const ga of [A.strict.hi, A.strict.lo])
        for (const gb of [B.strict.lo, B.strict.hi]) add(ga, gb);
  }
  if (extra.length) {
    total += extra.length;
    for (const { ga, gb, cut } of extra) {
      if (tried >= budget) break;
      const row = counter(cut);
      counts.push(row);
      probe(ga, gb, row);
    }
  }
  const centeredProbes = tried;
  if (
    policy === "slide" &&
    A.values.length &&
    B.values.length &&
    !fit.length &&
    tried === total
  ) {
    for (const strict of [true, false]) {
      if (fit.length || tried < total) break;
      const candidates = stations(site, pins, strict);
      total += candidates.length;
      for (const { ga, gb, ax, bx, cut } of candidates) {
        if (tried >= budget) break;
        const row = counter(cut);
        counts.push(row);
        probe(ga, gb, row, ax, bx);
      }
    }
  }
  if (joint && A.values.length && B.values.length) {
    for (const strict of [true, false]) {
      if (fit.length || tried < total) break;
      const proposals = arrangements(
        site,
        pins,
        strict,
        {
          A: A.values,
          B: B.values,
        },
        useLink,
      );
      total += proposals.length;
      for (const q of proposals) {
        if (tried >= budget) break;
        const row = counter(q.cut);
        counts.push(row);
        probe(q.ga, q.gb, row, q.ax, q.bx, q.pattern === "B");
      }
    }
  }
  fit.sort(priority);
  near.sort((a, b) => b.clearance - a.clearance || priority(a, b));
  // Preserve order for comparisons. Each left/right toggle represents
  // identical grades, positions, pattern and pins. Only free cuts may move.
  const adjustments: {
    prior: Suggestion;
    result: "direct" | "limited" | "budget" | "pin" | "rejected" | "improved";
  }[] = [];
  if (policy === "roomier") {
    for (const list of [fit, near])
      for (const [index, prior] of list.entries()) {
        const { A: a, B: b, window: w } = prior;
        if (!prior.cut || !w || w.spare <= prior.gap + 1e-9) {
          adjustments.push({ prior, result: prior.cut ? "limited" : "direct" });
          continue;
        }
        total++;
        if (tried >= budget) {
          adjustments.push({ prior, result: "budget" });
          continue;
        }
        const row = counter(w.best);
        counts.push(row);
        const next = probe(
          a.grade,
          b.grade,
          row,
          a.x,
          b.x,
          prior.offsetSide === "B",
          true,
        );
        // Do not accept a worse bore or smaller modeled body separation.
        if (
          !next ||
          next.status !== prior.status ||
          next.gap <= prior.gap + 1e-9 ||
          next.clearance + 1e-10 < prior.clearance ||
          next.body + 1e-10 < prior.body
        ) {
          adjustments.push({
            prior,
            result: row.pinnedOut ? "pin" : "rejected",
          });
          continue;
        }
        list[index] = next;
        adjustments.push({ prior, result: "improved" });
      }
  }
  const cutoff = tried < total;
  const proofs = [A.proof, B.proof];
  const answer = terminalConflicts.some((q) => q.cause !== "allowance")
    ? "terminal-conflict"
    : terminalConflicts.length
      ? "terminal-allowance"
      : fit.length
        ? "found"
        : proofs.some((p) => p?.scope === "physical")
          ? "openings-block-patterns"
          : proofs.some((p) => p?.scope === "reserve")
            ? "allowance-blocks-patterns"
            : cutoff
              ? "cutoff"
              : "menu-miss";

  return {
    site,
    policy,
    terminalConflicts,
    adjustments,
    menuProbes,
    centeredProbes,
    answer,
    counts,
    tried,
    total,
    cutoff,
    fit,
    near,
    directBound,
    proofs,
  };
}
export function reproduce(site: PairSite, q: Suggestion, pins: Pin[] = []) {
  validateTerminals(site.vents);
  for (const side of ["A", "B"] as const) {
    const lean = site.vents?.[side];
    if (lean != null && lean !== q[side].grade)
      throw Error("Vent direction changed");
  }
  const r = assemble(
    branch(
      "A",
      { x: q.A.x, grade: q.A.grade },
      site.A.diameter,
      false,
      q.secondCut ? q.cut : q.offsetSide === "B" ? 0 : q.cut,
      site.A.x,
    ),
    branch(
      "B",
      { x: q.B.x, grade: q.B.grade },
      site.B.diameter,
      false,
      q.secondCut ?? (q.offsetSide === "B" ? q.cut : 0),
      site.B.x,
    ),
    !!q.secondCut,
  );
  const c = checkAssembly(r, pins, site.vents);
  if (
    !holds(r, pins) ||
    r.status !== q.status ||
    (r.status !== "fit" && r.status !== "reserve") ||
    c.errors.some((e) => !["A allowance", "B allowance"].includes(e))
  )
    throw Error("Cannot reproduce the reported pair");
  return { r, c };
}
