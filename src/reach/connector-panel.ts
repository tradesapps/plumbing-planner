import { connectSwing, swingPanel } from "./swing-panel";
import { connectDrift, driftPanel } from "./drift-panel";
import { markPanel, connectMarkPanel } from "./mark-panel";
import { firstPanel, connectFirstPanel } from "./first-panel";
import { commonPanel, connectCommonPanel } from "./common-panel";
import { turnPanel, connectTurnPanel } from "./turn-panel";
import { connectorError } from "./connector-error";
import { firstAt } from "./pair-map";
import {
  searchConnector,
  rankPicks,
  applyConnectorPick,
  type Pick,
} from "./connector-search";
import { cutPlot, connectCutPlot, reading, suggest } from "./cut-plot";
import { build, fixedBy, type Pose } from "./model";
import type { Session } from "./session";
import {
  connectorBlock,
  planConnector,
  previewConnector,
  type Mode,
  type Plan,
} from "./lab-connector";

const fields = [
  ["stock", "Max stock (in)", 13.5],
  ["saw", "Saw ± (in)", 0.03125],
  ["firstError", "First roll ± (°)", 0],
  ["roll", "Second roll ± (°)", 0.1],
  ["grade", "Min fall (in/ft)", 0.25],
  ["point", "End miss (in)", 0.0625],
  ["axis", "Axis error (°)", 1],
] as const;
export const connectorPanel = `<details id="labConnector">
 <summary id="linkHeading">Finish from a fixed first elbow</summary>
 <div id="linkIntro"></div>
 <div id="linkTools" hidden>
 <div id="linkFields">${fields.map(([id, name, val]) => `<label>${name}<input id="link-${id}" type="number" min="0" step="any" value="${val}" required></label>`).join("")}</div>
 ${swingPanel}
 <button id="linkCompare">Compare connector cuts</button>
 <small>Measured pipe uses its current length. Saw error applies only to a new cut. Both keep the inlet, tail length and remembered end.</small>
 <div id="linkResults" hidden>
  <div id="linkFinder" hidden>
   <div id="linkCount"></div>
   ${firstPanel}
   <details><summary>Possible first rolls before replay</summary><div id="linkDomains"></div></details>
   <label for="linkRanks">Starting options · measured pipe first</label>
   <select id="linkRanks"></select>
   <div class="row"><label for="linkFirst">First roll (°)</label><input type="number" step="any" min="-180" max="180" id="linkFirst"></div>
  </div>
  ${markPanel}
  ${commonPanel}
  <div id="linkComparison"></div>
  <label for="linkChoices">Starting option · edits preview in blue</label><select id="linkChoices"></select>
  <div id="linkWork" hidden>
   <div class="row"><label for="linkAngle">Second roll (°)</label><input type="number" step="any" id="linkAngle"></div>
   <small id="linkScope" hidden>The plot and turn range assume an exact first roll. Cut marks and the final check include both roll errors.</small>
   ${cutPlot}
   ${turnPanel}
   <div id="linkRange"></div>
   <div id="linkCheck"></div>
   ${driftPanel}
   <button id="linkFirstPin" hidden>Apply &amp; pin first elbow only</button>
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
  accept: (s: Session, pin?: "first" | "pipe" | "trap") => void,
) {
  const el = (id: string) => document.getElementById(id)!;
  const panel = el("labConnector") as HTMLDetailsElement;
  const select = el("linkChoices") as HTMLSelectElement;
  const first = el("linkFirst") as HTMLInputElement;
  const ranks = el("linkRanks") as HTMLSelectElement;
  const free = () => !fixedBy(current().locks, "first");
  let picks: Pick[] = [];
  let source: Session | undefined;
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
  const clearTurns = connectTurnPanel(
    () => {
      if (!plan || !same() || blocked)
        throw Error("Compare the connector again.");
      return {
        source: current(),
        plan,
        turn: reading(angle),
        cut: plot.value(),
      };
    },
    (next, cut) => {
      clearPair();
      chooseTurn(next, cut);
    },
  );
  function chooseTurn(next: number, cut?: number) {
    if (!plan || !same() || blocked)
      throw Error("Compare the connector again.");
    const mode = cut === undefined ? "existing" : "new";
    const i = options.findIndex(
      (o) => o.mode === mode && o.arc[0] <= next && next <= o.arc[1],
    );
    if (i < 0) throw Error("This turn needs a fresh comparison.");
    const option = options[i];
    if (i !== select.selectedIndex) {
      select.selectedIndex = i;
      plot.open(plan, mode === "new" ? option.arc : undefined, current());
    }
    suggest(angle, next);
    if (cut !== undefined) suggest(el("linkCut") as HTMLInputElement, cut);
    inspect(false, true);
    paint();

    if (!trial)
      throw Error(notice.textContent || "Recheck the trial before applying.");
  }
  const clearPair = connectCommonPanel(
    () => {
      if (!plan || !same() || blocked || plan.held)
        throw Error("Compare the adjustable connector again.");
      return { s: current(), r: plan.request, roll: plan.source.pose.roll };
    },
    (next, cut) => {
      clearTurns();
      chooseTurn(next, cut);
    },
  );
  const clearMap = connectFirstPanel(
    () => {
      if (blocked || !free() || source !== current() || !panel.open)
        throw Error("Compare the adjustable assembly again.");
      return { s: current(), r: readRequest() };
    },
    (roll, turn, cut, mode) => {
      applyConnectorPick(current(), readRequest(), {
        mode,
        roll,
        turn,
        cut,
      });
      suggest(first, roll);
      ranks.selectedIndex = 0;
      row();
      chooseTurn(turn, mode === "new" ? cut : undefined);
    },
  );
  const clearMarks = connectMarkPanel(
    () => {
      if (
        blocked ||
        source !== current() ||
        !panel.open ||
        fixedBy(current().locks, "pipe")
      )
        throw Error("Compare the adjustable connector again.");
      return { s: current(), r: readRequest() };
    },
    (roll, turn, cut) => {
      applyConnectorPick(current(), readRequest(), {
        mode: "new",
        roll,
        turn,
        cut,
      });
      if (free()) {
        suggest(first, roll);
        ranks.selectedIndex = 0;
      }
      row();
      chooseTurn(turn, cut);
    },
  );
  const swing = connectSwing(current, readRequest, clear, paint, accept);
  function clear() {
    swing.clear();
    clearMarks();
    clearMap();
    clearPair();
    clearTurns();
    trial = undefined;
    plan = undefined;
    source = undefined;
    picks = [];
    options.length = 0;
    el("linkResults").hidden = true;
    notice.textContent = "";
  }
  function readRequest() {
    const [maxCut, saw, firstError, error, minimum, position, direction] =
      fields.map(([name, label]) => {
        const x = input(name);
        if (x.disabled) return 0;
        if (!x.validity.valid || !Number.isFinite(x.valueAsNumber))
          throw Error("Check " + label + ".");
        return x.valueAsNumber;
      });
    return {
      maxCut,
      saw,
      firstError,
      error,
      minimum,
      limits: { position, direction },
    };
  }
  function same() {
    return (
      plan &&
      source === current() &&
      (!free() || reading(first) === plan.source.pose.roll) &&
      JSON.stringify(plan.request) === JSON.stringify(readRequest())
    );
  }
  const drift = connectDrift(() => {
    inspect(false);
    paint();
  });
  function inspect(reset: boolean, keepTurns = false) {
    drift.reset(current());
    el("firstMessage").textContent = el("marksMessage").textContent = "";
    if (!keepTurns) {
      clearTurns();
      clearPair();
    }
    trial = undefined;
    notice.textContent = "";
    const item = options[select.selectedIndex];
    el("linkWork").hidden = !item;
    if (!item || !plan) return;
    el("linkScope").hidden = !(free() && plan.request.firstError);
    const replace = item.mode === "new";
    if (reset) suggest(angle, item.turn);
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
      if (reset) plot.open(plan, replace ? item.arc : undefined, current());
      plot.update();
      const choice = previewConnector(
        plan.source,
        plan,
        item.mode,
        reading(angle),
        plot.value(),
      );
      const lengths = !el("linkScope").hidden ? null : choice.range?.interval;
      el("linkCheck").textContent = [
        "Cut " + num(choice.cut) + "″ · " + num(choice.pose.gap) + "″ exposed",
        ...(lengths
          ? ["At this turn ≈" + span(lengths) + "″ including insertions"]
          : []),
        ...(lengths &&
        choice.range?.margin !== null &&
        choice.range?.margin !== undefined
          ? ["Nearest cut limit ≈" + num(choice.range.margin) + "″ away"]
          : []),
        ...(el("linkScope").hidden ? choice.checks : []).map(
          (c) =>
            num(c.cut) +
            "″ replay · ≤" +
            Math.ceil(c.distance * 1e6) / 1e6 +
            "″ / ≤" +
            Math.ceil(c.degrees * 1e6) / 1e6 +
            "°",
        ),
      ].join("\n");
      if (free() && plan.request.firstError) {
        const joint = connectorError(
          current(),
          choice.pose,
          item.mode,
          plan.request,
        );
        const message = el("linkCheck");
        if (joint.failure) {
          const { cut, failure: f } = joint.failure;
          const detail =
            "distance" in f
              ? num(f.distance) +
                "″ miss and " +
                num(f.degrees) +
                "° axis error"
              : f.part + " fall outside limit";
          throw Error(
            "Combined errors at " +
              num(cut) +
              "″ with rolls " +
              num(f.roll) +
              "° and " +
              num(f.turn) +
              "° give " +
              detail +
              ". Try another setting.",
          );
        }
        if (joint.status !== "covered")
          throw Error("Combined errors unresolved. Try another setting.");
        const max = (key: "distance" | "degrees") =>
          Math.ceil(Math.max(...joint.checks.map((c) => c.upper![key])) * 1e6) /
          1e6;
        message.textContent +=
          "\nBoth rolls and cut checked · ≤" +
          max("distance") +
          "″ / ≤" +
          max("degrees") +
          "°";
      }
      const yaw = drift.check(current(), choice.pose, plan.request, item.mode);
      if (yaw) el("linkCheck").textContent += "\n" + yaw;
      trial = choice.pose;
    } catch (error) {
      notice.textContent = (error as Error).message;
    }
    button("linkFirstPin").disabled =
      button("linkKeep").disabled =
      button("linkPin").disabled =
        !trial;
  }
  function compare() {
    clear();
    try {
      if (blocked || !panel.open) return;
      source = current();
      el("linkFinder").hidden = button("linkFirstPin").hidden = !free();
      el("cutMarks").hidden = !!fixedBy(source.locks, "pipe");
      el("linkResults").hidden = false;
      if (free()) {
        const result = searchConnector(source, readRequest());
        const count = result.rows.filter(
          (row) => row.choices.length > 0,
        ).length;
        const text = (arcs: number[][]) =>
          arcs.map((x) => span(x) + "°").join(", ") || "none";
        el("linkCount").textContent =
          count +
          " of " +
          result.tested +
          " first rolls matched. Sampled search. Try any first roll below." +
          (result.firstError
            ? " Only checked midpoints are listed. Other settings may work."
            : "");
        el("linkDomains").textContent =
          "Measured · " +
          text(result.bounds.measured) +
          "\nNew · " +
          text(result.bounds.replacement) +
          "\nThese ranges can include misses.";
        picks = result.rows.flatMap((x) => x.choices).sort(rankPicks);
        ranks.replaceChildren(
          new Option("Custom first roll", ""),
          ...picks.map(
            (p, i) =>
              new Option(
                [
                  p.mode === "new" ? "New" : "Reuse",
                  num(p.roll) + "°",
                  num(p.turn) + "°",
                  num(p.cut) + "″",
                ].join(" · "),
                String(i),
              ),
          ),
        );
        ranks.disabled = !picks.length;
        ranks.selectedIndex = picks.length ? 1 : 0;
        suggest(first, picks[0]?.roll ?? source.pose.roll);
      }
      row(picks[0]);
      el("linkResults").scrollIntoView({ block: "nearest" });
    } catch (error) {
      clear();
      notice.textContent = (error as Error).message;
    }
    paint();
  }
  function row(pick?: Pick) {
    clearPair();
    el("linkCommon").hidden = true;
    clearTurns();
    options.length = 0;
    trial = undefined;
    plan = undefined;
    notice.textContent = el("linkComparison").textContent = "";
    const label = el("linkResults").querySelector(
      'label[for="linkChoices"]',
    ) as HTMLLabelElement;
    select.hidden = label.hidden = el("linkWork").hidden = true;
    try {
      if (!source || source !== current())
        throw Error("Compare the assembly again.");
      plan = planConnector(
        free() ? firstAt(source, reading(first)) : source,
        readRequest(),
      );
      el("linkCommon").hidden = plan.held;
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
      if (free() && plan.request.firstError)
        lines.unshift("With first roll exact");
      el("linkComparison").textContent = lines.join("\n");
      el("linkResults").hidden = false;
      select.hidden = label.hidden = !options.length;
      if (pick) {
        const i = options.findIndex(
          (o) => o.mode === pick.mode && o.turn === pick.turn,
        );
        if (i < 0) throw Error("Recheck this first roll.");
        select.selectedIndex = i;
      }
      inspect(true);
    } catch (error) {
      notice.textContent = (error as Error).message;
    }
  }
  function commit(pin?: "first" | "pipe") {
    if (!plan || blocked || !panel.open || !trial) return;
    try {
      if (!same()) throw Error("Compare again after changing inputs.");
      drift.check(
        current(),
        trial,
        plan.request,
        options[select.selectedIndex].mode,
      );
      const next = applyConnectorPick(
        current(),
        plan.request,
        {
          mode: options[select.selectedIndex].mode,
          roll: plan.source.pose.roll,
          turn: reading(angle),
          cut: plot.value(),
        },
        pin,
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
  ranks.onchange = () => {
    const pick = picks[ranks.selectedIndex - 1];
    if (pick) suggest(first, pick.roll);
    row(pick);
    paint();
  };
  first.oninput = () => {
    ranks.selectedIndex = 0;
    row();
    paint();
  };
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
  button("linkKeep").onclick = () => commit();
  button("linkPin").onclick = () => commit("pipe");
  button("linkFirstPin").onclick = () => commit("first");
  return (busy: boolean) => {
    const s = current();
    const reason = busy
      ? "Finish the active comparison first."
      : free() && s.outlet
        ? ""
        : connectorBlock(s);
    el("linkHeading").textContent = free()
      ? "Find both rolls and a connector cut"
      : "Finish from a fixed first elbow";
    el("linkCompare").textContent = free()
      ? "Find connector options"
      : "Compare connector cuts";
    blocked = !!reason;
    const held = !!fixedBy(s.locks, "pipe");
    input("firstError").disabled = !free();
    input("firstError").parentElement!.hidden = !free();
    input("stock").disabled = input("saw").disabled = held;
    el("linkIntro").textContent =
      reason ||
      (free()
        ? "First roll free · enter both allowances. Generated values display rounded. Current cut " +
          num(build(s.pose).cut) +
          "″."
        : "First " +
          s.pose.roll +
          "° held · " +
          num(build(s.pose).cut) +
          "″ connector" +
          (held ? " held" : ""));
    el("linkTools").hidden = blocked;
    if (blocked || !panel.open || (source && source !== s)) clear();
    return swing.draw() ?? trial;
  };
}
