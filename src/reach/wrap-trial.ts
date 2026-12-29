import { wrapPairs } from "./wrap-pairs";
import { type Session, recall } from "./session";
import { targetAt } from "./solve";
import { circumference, fraction } from "./wrap-panel";
import type { Pose, Target } from "./model";

type Report = ReturnType<typeof wrapPairs>;
const miss = (r: Report["nearest"]) =>
  r.distance.toFixed(5) + "″ / " + r.degrees.toFixed(4) + "°";

export function connectWrapTrials(
  current: () => Session,
  repaint: () => void,
  accept: (pose: Pose) => void,
) {
  const el = (id: string) => document.getElementById(id)!;
  const field = (id: string) => el(id) as HTMLInputElement;
  const panel = el("wrapPanel") as HTMLDetailsElement;
  const plan = el("wrapPlan") as HTMLSelectElement;
  const summary = el("wrapSummary");
  const find = el("findWrap") as HTMLButtonElement;
  let study:
    | { report: Report; target: Target; source: Session; key: string }
    | undefined;
  const key = () =>
    [
      "wrapTarget",
      "wrapTick",
      "wrapFirst",
      "wrapLast",
      "wrapPosition",
      "wrapDirection",
    ]
      .map((id) => field(id).value)
      .join("|");

  function clear() {
    study = undefined;
    el("wrapPlans").hidden = true;
    summary.textContent = "";
  }
  function active() {
    const s = study;
    if (!s) return;
    if (
      s.source !== current() ||
      !panel.open ||
      find.disabled ||
      s.key !== key()
    ) {
      clear();
      return;
    }
    const chosen = s.report.choices[plan.selectedIndex];
    if (!chosen) return;
    el("wrapMiss").textContent = miss(chosen);
    return { pose: chosen.pose, target: s.target };
  }
  find.onclick = () => {
    clear();
    try {
      const source = current();
      const target =
        field("wrapTarget").value === "saved"
          ? recall(source)
          : targetAt(source.pose);
      const report = wrapPairs(
        source,
        target,
        circumference("wrapFirst"),
        circumference("wrapLast"),
        Number(field("wrapTick").value),
        field("wrapPosition").valueAsNumber,
        field("wrapDirection").valueAsNumber,
      );
      study = { source, target, report, key: key() };
      const { choices, nearest, division, tested, count } = report;
      const mark = (n: number | null) =>
        n === null
          ? "held"
          : n === 0
            ? "zero"
            : fraction(Math.abs(n), division) + "″ " + (n < 0 ? "CCW" : "CW");
      const label = (r: typeof nearest) =>
        mark(r.first) + " · " + mark(r.second);
      summary.textContent =
        "Nearest " +
        label(nearest) +
        "\n" +
        miss(nearest) +
        (nearest.fits ? " · fits" : " · misses") +
        "\n" +
        count.toLocaleString() +
        " of " +
        tested.toLocaleString() +
        " pairs fit" +
        (count > choices.length ? " · best six shown" : "");
      plan.replaceChildren(
        ...choices.map(
          (r, j) => new Option(j + 1 + ". " + label(r), String(j)),
        ),
      );
      el("wrapPlans").hidden = !choices.length;
    } catch (e) {
      summary.textContent = (e as Error).message;
    }
    repaint();
  };
  el("cancelWrap").onclick = () => {
    clear();
    repaint();
  };
  panel.addEventListener("input", (e) => {
    if (e.target === plan) return;
    const redraw = !!study;
    clear();
    if (redraw) repaint();
  });
  panel.addEventListener("toggle", () => {
    if (!panel.open && study) {
      clear();
      repaint();
    }
  });
  plan.onchange = repaint;
  el("applyWrap").onclick = () => {
    const selected = active();
    if (!selected) return;
    clear();
    accept(selected.pose);
  };
  return (blocked: boolean, open: boolean) => {
    find.disabled = blocked;
    el("wrapHint").textContent = blocked
      ? "Finish the active trial before comparing the accepted assembly."
      : "Each way from zero through the first tick at or past a half turn. Cuts and trap held.";
    if (!open || blocked) clear();
    return active();
  };
}
