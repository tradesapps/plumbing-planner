import { tickPanel, drawTicks } from "./fall-tick-panel";
import { fallEnvelope } from "./fall-envelope";
import { fallRange } from "./fall-range";
import { fallError } from "./fall-error";
import type { Limits } from "./fall-aim";
import type { Session } from "./session";
import { fixedBy, type Pose } from "./model";

export const errorPanel = `<div id="gradeRisk">
<label><input id="checkDrift" type="checkbox"> Check roll errors</label>
<div id="driftInputs" hidden>
<div class="row"><label for="driftFirst">First ±°</label><input id="driftFirst" type="number" min="0" max="180" step="any" value="0.5"></div>
<div class="row"><label for="driftSecond">Second ±°</label><input id="driftSecond" type="number" min="0" max="180" step="any" value="0.5"></div>
<div id="driftResult" role="status"></div>
<div id="driftChoices"></div>${tickPanel}
<small>Fixed lengths. Held rolls have zero drift. This check leaves the assembly unchanged.</small>
</div></div>`;

export function drawDrift(
  s: Session,
  pose: Pose | undefined,
  minimum: number,
  limits: Limits | undefined,
  preview: (turn: number, roll?: number) => void,
) {
  const input = (id: string) => document.getElementById(id) as HTMLInputElement;
  const enabled = input("checkDrift").checked;
  input("driftInputs").hidden = !enabled;
  if (!enabled) return;
  const choices = document.getElementById("driftChoices")!;
  choices.replaceChildren();
  input("driftTape").hidden = true;
  const first = input("driftFirst"),
    second = input("driftSecond");
  first.disabled = !!fixedBy(s.locks, "first");
  second.disabled = !!fixedBy(s.locks, "last");
  const out = input("driftResult");
  const number = (v: number) => Number(v.toFixed(5));
  try {
    const r = fallError(
      pose ? { ...s, pose } : s,
      minimum,
      first.disabled ? 0 : first.valueAsNumber,
      second.disabled ? 0 : second.valueAsNumber,
      limits,
    );
    const grade = (name: string, peak: typeof r.exit) => {
      const value =
        peak.rate === null
          ? peak.z > 0
            ? "vertical up"
            : "vertical down"
          : number(peak.rate) +
            " in/ft (" +
            (peak.margin! >= 0 ? "+" : "") +
            number(peak.margin!) +
            " margin)";
      return (
        name +
        " · " +
        (peak.meets ? "meets" : "misses") +
        " · " +
        value +
        "\nAt " +
        number(peak.roll) +
        "° / " +
        number(peak.turn) +
        "°"
      );
    };
    out.dataset.state =
      !r.exit.meets || !r.connector.meets || r.end?.status === "miss"
        ? "miss"
        : r.end?.status === "unresolved"
          ? "open"
          : "covered";
    out.textContent =
      (pose ? "Trial" : "Accepted") +
      " · worst fall with ±" +
      number(r.first) +
      "° / ±" +
      number(r.second) +
      "°\n" +
      grade("Connector", r.connector) +
      "\n" +
      grade((pose ?? s.pose).tail !== null ? "Outlet" : "Exit axis", r.exit) +
      (r.end ? "\nRemembered end · " + r.end.status : "");
    if (!r.secondHeld) {
      const range = fallRange(
        pose ? { ...s, pose } : s,
        minimum,
        r.first,
        r.second,
        limits,
      );
      const intro = document.createElement("small");
      intro.textContent =
        range.reason ||
        "Second settings that keep fall" +
          (limits
            ? " and meet the nominal end. Each button shows the end check under roll error."
            : ".");
      choices.append(intro);
      range.choices.forEach(({ turn, end }, i) => {
        const [a, b] = range.intervals[i];
        const button = document.createElement("button");
        button.type = "button";
        button.textContent =
          number(a) +
          "° to " +
          number(b) +
          "°\nPreview " +
          number(turn) +
          "°" +
          (end ? " · end " + end : "");
        button.onclick = () => preview(turn);
        choices.append(button);
      });
      if (limits)
        drawTicks(
          pose ? { ...s, pose } : s,
          minimum,
          r.first,
          r.second,
          limits,
          preview,
        );
      if (limits && range.intervals.length) {
        const solve = document.createElement("button");
        solve.id = "checkEnvelope";
        solve.type = "button";
        solve.textContent = "Keep both fall and end under error";
        choices.append(solve);
        solve.onclick = () => {
          const summary = document.createElement("small");
          summary.id = "envelopeWidths";
          solve.replaceWith(summary);
          try {
            const result = fallEnvelope(
              pose ? { ...s, pose } : s,
              minimum,
              r.first,
              r.second,
              limits,
            );
            const { covered, excluded, unresolved } = result.widths;
            const width = (v: number) =>
              v > 0 && v < 1e-5 ? "<0.00001°" : number(v) + "°";
            summary.textContent =
              "Within the settings above · " +
              width(covered) +
              " covered · " +
              width(excluded) +
              " excluded · " +
              width(unresolved) +
              " unresolved.";
            result.choices.forEach(({ turn }, i) => {
              const [a, b] = result.groups[i];
              const pick = document.createElement("button");
              pick.type = "button";
              pick.className = "envelopeChoice";
              pick.textContent =
                number(a) +
                "° to " +
                number(b) +
                "°\nPreview " +
                number(turn) +
                "° · both covered";
              pick.onclick = () => preview(turn);
              choices.append(pick);
            });
          } catch (e) {
            summary.textContent = (e as Error).message;
          }
        };
      }
    }
  } catch (e) {
    out.dataset.state = "open";
    out.textContent = (e as Error).message;
  }
}
