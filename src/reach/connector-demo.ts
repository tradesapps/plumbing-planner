import { searchConnector } from "./connector-search";
import { fresh, apply, remember, type Session } from "./session";
import { targetAt } from "./solve";
import { fixedBy, DEPTH, type Pose } from "./model";

export function connectorDemo() {
  const start = apply(fresh(), {
    type: "place",
    change: { trap: 0, lead: 1, roll: 23.456, turn: -75, gap: 2.75 },
  });
  return apply(remember(start, targetAt(start.pose)), {
    type: "place",
    change: { roll: -28, turn: 0, gap: 3.25 },
  });
}
export const connectorGuide = `<section id="connectorGuide" class="demoBand">
 <div class="row"><strong>Will a shorter cut work?</strong><a href="./" id="returnLab">Return to lab</a></div>
 <small>Try the same outlet with both elbows free. Choose the first-roll allowance. Presets use ±0.5° on the second and ±1/32″ on new cuts. This example saves in this tab.</small>
 <div class="row presets" id="changeDrift"><button id="drift4">±0.4°</button><button id="drift5">±0.5°</button></div>
 <div id="guidedCheck" role="status"></div>
 <div class="row presets"><button id="guidedPin">Apply &amp; pin first</button><button class="plain" id="guidedRestart">Restart demo</button></div>
</section>`;
const el = (id: string) => document.getElementById(id)!;
const button = (id: string) => el(id) as HTMLButtonElement;
const field = (id: string) => el(id) as HTMLInputElement;
export function showConnectorGuide(s: Session, trial?: Pose) {
  const held = fixedBy(s.locks, "first");
  const ok = !!trial && !el("linkResults").hidden;
  const report = el("guidedCheck");
  if (!el("swingCancel").hidden) {
    report.textContent = trial
      ? el("swingCheck").textContent
      : "Check the trap heading below.";
    report.dataset.state = trial ? "pass" : "idle";
    button("guidedPin").disabled = true;
    return;
  }
  const last = el("linkCheck").textContent?.split("\n").at(-1);
  report.dataset.state = ok
    ? "pass"
    : el("linkNotice").textContent
      ? "fail"
      : "idle";
  el("changeDrift").hidden = !!held;
  button("guidedPin").hidden = !!held;
  button("guidedPin").disabled = !ok;
  const fmt = (v: number) => Number(v.toFixed(5));
  for (const k of [4, 5])
    button("drift" + k).setAttribute(
      "aria-pressed",
      String(field("link-firstError").valueAsNumber === k / 10),
    );
  const heading = held ? "First held at " + fmt(s.pose.roll) + "°. " : "";
  report.textContent =
    heading +
    (trial && ok
      ? (held
          ? "Second roll " + fmt(trial.turn) + "° · "
          : "First " +
            fmt(trial.roll) +
            "° · second " +
            fmt(trial.turn) +
            "°\n") +
        "Trial cut " +
        fmt(trial.gap + 2 * DEPTH) +
        "″ · " +
        fmt(trial.gap) +
        "″ exposed\n" +
        last
      : el("linkNotice").textContent || "Compare below to try a new setting.");
}
export function connectGuide(current: () => Session, restart: () => void) {
  function run(drift: number) {
    const s = current();
    if (!s.outlet || fixedBy(s.locks, "last")) return;
    const panel = el("labConnector") as HTMLDetailsElement;
    panel.open = true;
    const held = fixedBy(s.locks, "first");
    for (const [name, value] of Object.entries({
      firstError: drift,
      roll: 0.5,
      saw: 1 / 32,
      stock: 4.5,
      grade: 0.25,
      point: 1 / 16,
      axis: 1,
    }))
      field("link-" + name).value = String(value);
    button("linkCompare").click();
    // Use the same search result for both tolerance trials. The larger
    // uncertainty may have filtered out the reference solution entirely.
    if (!held && !el("linkResults").hidden) {
      const pick = searchConnector(s, {
        limits: { position: 1 / 16, direction: 1 },
        minimum: 0.25,
        error: 0.5,
        firstError: 0.4,
        maxCut: 4.5,
        saw: 1 / 32,
      }).best;
      if (!pick || pick.mode !== "new") return;
      const input = (id: string, value: number) => {
        const control = field(id);
        control.value = String(value);
        control.dispatchEvent(new Event("input", { bubbles: true }));
      };
      input("linkFirst", pick.roll);
      if (!el("linkWork").hidden && !el("linkPlot").hidden) {
        input("linkAngle", pick.turn);
        input("linkCut", Number(pick.cut.toFixed(10)));
      }
    }
    el("connectorGuide").scrollIntoView({ block: "start" });
  }
  button("drift4").onclick = () => run(0.4);
  button("drift5").onclick = () => run(0.5);
  button("guidedPin").onclick = () => {
    if (button("linkFirstPin").disabled || el("linkWork").hidden) return;
    button("linkFirstPin").click();
    if (fixedBy(current().locks, "first")) run(0);
  };
  button("guidedRestart").onclick = () => {
    restart();
    run(0.4);
  };
  run(0.4);
}
