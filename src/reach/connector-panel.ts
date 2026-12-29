import { cutPlot, connectCutPlot } from "./cut-plot";
import { build, type Pose } from "./model";
import type { Session } from "./session";
import {
  connectorBlock,
  planConnector,
  previewConnector,
  keepConnector,
  type Mode,
  type Plan,
} from "./lab-connector";

const fields = [
  ["stock", "Max stock (in)", 13.5],
  ["saw", "Saw ± (in)", 0.03125],
  ["roll", "Roll ± (°)", 0.1],
  ["grade", "Min fall (in/ft)", 0.25],
  ["point", "End miss (in)", 0.0625],
  ["axis", "Axis error (°)", 1],
] as const;
export const connectorPanel = `<details id="labConnector">
 <summary>Finish from a fixed first elbow</summary>
 <div id="linkIntro"></div>
 <div id="linkTools" hidden>
 <div id="linkFields">${fields.map(([id, name, val]) => `<label>${name}<input id="link-${id}" type="number" min="0" step="any" value="${val}" required></label>`).join("")}</div>
 <button id="linkCompare">Compare connector cuts</button>
 <small>Measured pipe uses its current length. Saw error applies only to a new cut. Both options keep the first elbow, tail length and remembered end.</small>
 <div id="linkResults" hidden>
  <div id="linkComparison"></div>
  <label for="linkChoices">Starting option · edits preview in blue</label><select id="linkChoices"></select>
  <div id="linkWork" hidden>
   <div class="row"><label for="linkAngle">Second roll (°)</label><input type="number" step="any" id="linkAngle"></div>
   ${cutPlot}
   <div id="linkRange"></div>
   <div id="linkCheck"></div>
   <div class="row presets"><button id="linkKeep"></button><button id="linkPin">Apply &amp; pin connector</button></div>
  </div>
  <button id="linkCancel" class="plain">Discard comparison</button>
 </div>
 <div role="status" id="linkNotice"></div>
 <small>Model geometry only. Grade covers the connector and exit axis. Check actual parts, clearance and code separately.</small>
 </div>
</details>`;
const num = (v: number) => Number(v.toFixed(7));
const span = (a: number[]) => num(a[0]) + " to " + num(a[1]);
const statusText = {
  stock: "The stock cannot contain both insertions and the saw allowance.",
  grade: "The fixed connector misses the minimum fall.",
  "no arc": "No turn meets the limits with this stock and error allowance.",
  unverified: "Turn replay unresolved.",
  verified: "Checked.",
};

export function connectConnector(
  current: () => Session,
  paint: () => void,
  accept: (s: Session, pin: boolean) => void,
) {
  const el = (id: string) => document.getElementById(id)!;
  const panel = el("labConnector") as HTMLDetailsElement;
  const select = el("linkChoices") as HTMLSelectElement;
  const angle = el("linkAngle") as HTMLInputElement;
  const button = (id: string) => el(id) as HTMLButtonElement;
  const notice = el("linkNotice");
  const input = (id: string) => el("link-" + id) as HTMLInputElement;
  const options: { mode: Mode; turn: number; arc: [number, number] }[] = [];
  const plot = connectCutPlot(() => {
    inspect(false);
    paint();
  });
  let plan: Plan | undefined;
  let blocked = true;
  let trial: Pose | undefined;
  function clear() {
    trial = undefined;
    plan = undefined;
    options.length = 0;
    el("linkResults").hidden = true;
    notice.textContent = "";
  }
  function readRequest() {
    const [maxCut, saw, error, minimum, position, direction] = fields.map(
      ([name, label]) => {
        const x = input(name);
        if (x.disabled) return 0;
        if (!x.validity.valid || !Number.isFinite(x.valueAsNumber))
          throw Error("Check " + label + ".");
        return x.valueAsNumber;
      },
    );
    return { maxCut, saw, error, minimum, limits: { position, direction } };
  }
  function same() {
    return (
      plan &&
      plan.source === current() &&
      JSON.stringify(plan.request) === JSON.stringify(readRequest())
    );
  }
  function inspect(reset: boolean) {
    trial = undefined;
    notice.textContent = "";
    const item = options[select.selectedIndex];
    el("linkWork").hidden = !item;
    if (!item || !plan) return;
    const replace = item.mode === "new";
    if (reset) angle.value = String(item.turn);
    button("linkKeep").textContent = replace ? "Apply new cut" : "Apply turn";
    button("linkPin").hidden = plan.held;
    button("linkPin").textContent = replace ? "Cut & pin" : "Apply & pin";
    el("linkRange").textContent =
      (replace ? "Turn range across cuts ≈" : "Turn range ≈") +
      span(item.arc) +
      "°";
    el("linkCheck").textContent = "";
    try {
      if (!same()) throw Error("Compare again after changing inputs.");
      if (reset) plot.open(plan, replace ? item.arc : undefined);
      plot.update();
      const choice = previewConnector(
        current(),
        plan,
        item.mode,
        angle.valueAsNumber,
        plot.value(),
      );
      const lengths = choice.range?.interval;
      el("linkCheck").textContent = [
        "Cut " + num(choice.cut) + "″ · " + num(choice.pose.gap) + "″ exposed",
        ...(lengths
          ? ["At this turn ≈" + span(lengths) + "″ including insertions"]
          : []),
        ...(choice.range?.margin !== null && choice.range?.margin !== undefined
          ? ["Nearest cut limit ≈" + num(choice.range.margin) + "″ away"]
          : []),
        ...choice.checks.map(
          (c) =>
            num(c.cut) +
            "″ replay · ≤" +
            Math.ceil(c.distance * 1e6) / 1e6 +
            "″ / ≤" +
            Math.ceil(c.degrees * 1e6) / 1e6 +
            "°",
        ),
      ].join("\n");
      trial = choice.pose;
    } catch (error) {
      notice.textContent = (error as Error).message;
    }
    button("linkKeep").disabled = button("linkPin").disabled = !trial;
  }
  function compare() {
    clear();
    try {
      if (blocked || !panel.open) return;
      plan = planConnector(current(), readRequest());
      const { current: cut, existing, replacement } = plan;
      const lines = [
        "Measured " +
          num(cut) +
          "″ · " +
          (plan.reuse
            ? "verified"
            : existing.intervals.length
              ? "replay unresolved"
              : "no matching turn"),
      ];
      select.replaceChildren();
      function add(
        mode: Mode,
        turn: number,
        arc: [number, number],
        length: number,
      ) {
        const name = mode === "new" ? "New cut" : "Measured";
        select.add(
          new Option(
            name + " " + num(length) + "″ · " + num(turn) + "°",
            String(options.length),
          ),
        );
        options.push({ mode, turn, arc });
      }
      existing.choices.forEach((c, i) => {
        if (c.status === "covered")
          add("existing", c.turn, existing.intervals[i], cut);
      });
      if (replacement) {
        lines.push("New · " + statusText[replacement.status]);
        if (replacement.status === "verified")
          replacement.choices.forEach((c, i) => {
            if (c.verified)
              add("new", c.turn, replacement.intervals[i], replacement.cut);
          });
      } else lines.push("Connector held. Only the second roll can change.");
      el("linkComparison").textContent = lines.join("\n");
      el("linkResults").hidden = false;
      select.hidden = el("linkResults").querySelector("label")!.hidden =
        !options.length;
      inspect(true);
      el("linkResults").scrollIntoView({ block: "nearest" });
    } catch (error) {
      clear();
      notice.textContent = (error as Error).message;
    }
    paint();
  }
  function commit(pin: boolean) {
    if (!plan || blocked || !panel.open || !trial) return;
    try {
      if (!same()) throw Error("Compare again after changing inputs.");
      const next = keepConnector(
        current(),
        plan,
        options[select.selectedIndex].mode,
        angle.valueAsNumber,
        pin,
        plot.value(),
      );
      clear();
      accept(next, pin);
    } catch (error) {
      clear();
      notice.textContent = (error as Error).message;
      paint();
    }
  }
  el("linkFields").oninput = () => {
    clear();
    paint();
  };
  panel.ontoggle = () => {
    if (!panel.open) clear();
    paint();
  };
  button("linkCompare").onclick = compare;
  select.onchange = () => {
    inspect(true);
    paint();
  };
  angle.oninput = () => {
    inspect(false);
    paint();
  };
  button("linkCancel").onclick = () => {
    clear();
    paint();
  };
  button("linkKeep").onclick = () => commit(false);
  button("linkPin").onclick = () => commit(true);
  return (busy: boolean) => {
    const s = current();
    const reason = busy
      ? "Finish the active comparison first."
      : connectorBlock(s);
    blocked = !!reason;
    const held = s.locks.pipe !== "free";
    input("stock").disabled = input("saw").disabled = held;
    el("linkIntro").textContent =
      reason ||
      "First " +
        s.pose.roll +
        "° held · " +
        num(build(s.pose).cut) +
        "″ connector" +
        (held ? " held" : "");
    el("linkTools").hidden = blocked;
    if (blocked || !panel.open || (plan && plan.source !== s)) clear();
    return trial;
  };
}
