import { bendTrial, threeFamilies } from "./three-families";
import { threeCutsAt, type Placement } from "./three-cuts";
import type { Target, Pose } from "./model";
import type { Session } from "./session";
import type { CutLimits } from "./cut-limits";
import { fallTurns } from "./fall-turn";
import { partLabel } from "./outlet-handoff";
type Angle = Pose["angle"];
const fmt = (v: number) => Number(v.toFixed(4));
const fall = (n: number | null) =>
  n === null ? "vertical" : fmt(n) + " in/ft";
export function familyPanel(
  root: HTMLElement,
  change: (angle: Angle, h?: number) => void,
  update: () => void,
  overlay: boolean,
) {
  root.innerHTML = `<div class="pairTabs"><button id="family22"></button><button id="family45"></button></div>
 <div id="grades"></div>
 <label id="otherLabel"><input type="checkbox" id="otherPair"> Show other pair in purple</label>
 <div id="otherMetrics"></div>`;
  const button = (a: Angle) =>
    root.querySelector<HTMLButtonElement>(
      a === 45 ? "#family45" : "#family22",
    )!;
  const other = root.querySelector<HTMLInputElement>("#otherPair")!;
  other.checked = overlay;
  other.onchange = update;
  const label = root.querySelector<HTMLElement>("#otherLabel")!,
    text = root.querySelector<HTMLElement>("#otherMetrics")!,
    grades = root.querySelector<HTMLElement>("#grades")!;
  let groups: ReturnType<typeof threeFamilies>["groups"] = [];
  function refresh(
    s: Session,
    t: Target,
    limits?: CutLimits,
    minimum?: number,
  ) {
    groups = threeFamilies(s, t, limits, minimum).groups;
    root.hidden = false;
  }
  function draw(
    s: Session,
    t: Target,
    limits: CutLimits | undefined,
    angle: Angle,
    h: number,
    fit?: Placement,
    minimum?: number,
  ) {
    let alt: Placement | undefined;
    for (const g of groups) {
      const btn = button(g.angle);
      btn.disabled = !!g.blockedBy;
      btn.setAttribute("aria-pressed", String(angle === g.angle));
      const n = g.intervals.length;
      btn.textContent = "2 × " + g.angle + "°";
      const detail = document.createElement("small");
      detail.textContent = g.blockedBy
        ? "Held by " + partLabel[g.blockedBy]
        : n +
          " range" +
          (n === 1 ? "" : "s") +
          (g.trades.length ? " + slide" : "");
      btn.append(detail);
      btn.onclick = null;
      if (angle === g.angle || g.blockedBy) continue;
      const probe =
        Number.isFinite(h) && Math.abs(h) <= 180
          ? threeCutsAt(bendTrial(s, g.angle), t, h, undefined, limits, minimum)
          : null;
      const slide = g.trades[0];
      alt =
        probe?.status === "found"
          ? probe.choice
          : probe && "span" in probe
            ? probe.span.midpoint
            : (g.intervals[0]?.witness ??
              (slide && "span" in slide ? slide.span.midpoint : undefined));
      const candidate = alt?.pose.trap;
      btn.onclick = () => change(g.angle, candidate ?? undefined);
    }
    label.hidden = !(alt && fit);
    text.textContent = "";
    grades.textContent = "";
    if (!fit) return;
    const report = fallTurns({ ...s, pose: fit.pose });
    grades.textContent =
      "Fall · connector " +
      fall(report.connector) +
      " · outlet " +
      fall(report.exit);
    if (!alt || !other.checked) return;
    const p = alt.pose;
    text.textContent =
      p.angle +
      "° pair at " +
      fmt(p.trap!) +
      "° · cuts " +
      [alt.leadCut, alt.connectorCut, alt.tailCut]
        .map((v) => fmt(v) + "″")
        .join(" / ") +
      " · connector " +
      fall(fallTurns({ ...s, pose: p }).connector);
    return p;
  }
  return {
    refresh,
    draw,
    hide: () => (root.hidden = true),
    clear: () => (other.checked = false),
  };
}
