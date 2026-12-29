import data from "../../examples/pin-window.json";
import { read } from "./session";
import { pinWindow } from "./pin-window";
import { finish } from "./finish";
import { View } from "./view";
import { tapeLabel } from "./tape-label";
const s = read(JSON.stringify(data.start)),
  r = data.commands[0].request;
const key = "dwv.reach.finish.pin.angle";
const id = (k: string) => document.getElementById(k) as HTMLButtonElement;
export function clearBend() {
  sessionStorage.removeItem(key);
}
export function bendStep() {
  const prior = sessionStorage.getItem(key);
  const base = pinWindow(s, r, 60);
  if (!base.plan) throw Error("No turn for this target.");
  const [lo, hi] = base.turns[0];
  function choose(turn: number) {
    if (!Number.isFinite(turn) || turn < lo || turn > hi)
      throw Error("Choose a turn inside the interval.");
    const p = pinWindow(s, r, turn).plan!;
    if (p.turn !== turn) throw Error("Cannot use this exact turn.");
    return {
      locked: p.locked,
      start: s,
      commands: p.replay.commands.slice(0, 2),
    };
  }
  if (prior !== null) return choose(Number(prior));
  id("body").hidden = false;
  id("socket").hidden = true;
  id("legend").textContent = "Orange · Installed connector";
  id("active").textContent = "Roll preview";
  document.querySelector("aside")!.innerHTML = `
 <div class="steps"><span>01 · Choose bend</span><span>02 · Fit pipe</span></div>
 <h1>Before you pin</h1>
 <p>The connector is installed. Set the loose elbow so the last pipe can still reach the goal.</p>
 <fieldset><label>Last roll · degrees<input type="number" step="any" id="tryRoll"></label>
 <input type="range" id="slide" min="${lo}" max="${hi}" step="any" aria-label="Last elbow roll">
 <div class="tools"><button id="rollLo">${lo.toFixed(5)}°</button><button id="rollMiddle">60°</button><button id="rollHi">${hi.toFixed(5)}°</button></div></fieldset>
 <div id="summary"><span>Suggested cut<strong id="suggested"></strong></span><span>Tip margin<strong id="spare"></strong></span></div>
 <p id="span"></p><div id="info" role="status"></div>
 <button id="action">Pin elbow only</button>
 <p class="foot">The pipe is a preview. Pinning saves the elbow angle in this tab and leaves the socket open.</p>
 <details><summary>How this range was checked</summary><p>One model cut of ${base.common.toFixed(8)}″ covers every roll in this interval. At an individual setting you can often use a simpler tape mark.</p>
 <p>Includes ±0.25° roll, ±0.01″ per piece, 0.0345″ tip radius and 1° direction allowance. Both outgoing pipe runs need ¼″/ft of fall. 2″ ABS nominal dimensions.</p></details>`;
  const input = document.querySelector<HTMLInputElement>("#tryRoll")!,
    slide = document.querySelector<HTMLInputElement>("#slide")!;
  const view = new View(
    id("view"),
    () => {},
    () => {},
  );
  const show = (b: number, typing = false) => {
    if (!typing) input.value = String(b);
    if (Number.isFinite(b)) slide.value = String(b);
    const action = id("action"),
      info = id("info");
    action.disabled = true;
    let state = s;
    try {
      const { locked } = choose(b);
      const { plan, range } = finish(locked, r);
      if (!plan || !range.span) throw Error("No outlet cut at this roll.");
      state = plan.next;
      id("span").textContent =
        "Cut interval · " +
        range.span.map((n) => Number(n.toFixed(8)) + "″").join(" to ");
      id("suggested").textContent = Number.isInteger(plan.cut * 128)
        ? tapeLabel(plan.cut)
        : plan.cut.toFixed(8) + "″";
      id("spare").textContent =
        Number(Math.max(0, r.tolerance - plan.worst.miss).toFixed(7)) + "″";
      info.textContent = range.marks.length
        ? "A 1/" + range.marks[0].d + "″ tape mark fits."
        : "Custom cut only through 1/128″. Try the middle for more room.";
      info.className = "good";
      action.disabled = false;
      action.onclick = () => {
        try {
          choose(b);
          sessionStorage.setItem(key, String(b));
          location.reload();
        } catch (e) {
          info.textContent = e instanceof Error ? e.message : "Could not save.";
        }
      };
    } catch (err) {
      info.textContent = err instanceof Error ? err.message : "Invalid roll.";
      info.className = "bad";
      id("span").textContent = "";
      id("spare").textContent = id("suggested").textContent = "—";
    }
    view.showOutlet(
      { ...state, locks: s.locks },
      undefined,
      { mode: "cone", curves: [], caption: "" },
      r.point,
    );
  };
  for (const [k, b] of [
    ["rollLo", lo],
    ["rollMiddle", 60],
    ["rollHi", hi],
  ] as const)
    id(k).onclick = () => show(b);
  input.oninput = () => show(input.valueAsNumber, true);
  slide.oninput = () => show(slide.valueAsNumber);
  id("front").onclick = () => view.preset("front");
  id("iso").onclick = () => view.preset("cone");
  show(60);
  view.preset("cone");
  return null;
}
