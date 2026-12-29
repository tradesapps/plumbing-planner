import { firstSteps, type firstMap } from "./first-map";
import { reading, suggest } from "./cut-plot";
import type { LabRequest, Mode } from "./lab-connector";
import type { Session } from "./session";
import type { Span } from "./segment";

export const firstPanel = `<div id="firstPanel">
<button type="button" id="firstReuse">Map measured pipe</button>
<button type="button" id="firstStart">Map first rolls for new pipe</button>
<div id="firstResult" hidden>
 <div id="firstNote" role="status"></div>
 <div id="firstBars"></div>
 <details id="firstUnknown" hidden><summary>Unresolved ranges</summary><div></div></details>
 <div id="firstPicker" hidden>
 <label id="firstCaption" for="firstRow">Checked settings · each has its own cut</label>
 <select id="firstRow"></select>
 <div id="firstDetails"></div>
 <div id="firstMove">
 <div class="row presets"><button id="firstLeft">Low</button><button id="firstMid">Middle</button><button id="firstRight">High</button></div>
 <div class="row"><label for="firstExact">Try roll (°)</label><input id="firstExact" type="number" step="any"></div>
 </div>
 <button id="firstPreview">Preview placement</button>
 <div id="firstMessage" role="status"></div>
 </div>
</div></div>`;
type Report = ReturnType<typeof firstMap>;
const fmt = (n: number) => Number(n.toFixed(7));
const range = ([a, b]: Span) => fmt(a) + "° to " + fmt(b) + "°";
export function describeMap(m: Report) {
  const scope =
    m.tested +
    " of " +
    m.budget +
    " first cells · " +
    m.turnCells +
    " turn cells";
  const material =
    m.mode === "existing"
      ? "measured " + fmt(m.measuredCut!) + "″ pipe"
      : "new pipe";
  if (m.status === "excluded")
    return (
      "No first roll works with " + material + " at these limits.\n" + scope
    );
  return [
    m.mode === "existing"
      ? "Measured " + fmt(m.measuredCut!) + "″ · no saw error"
      : "New pipe · saw allowance included",
    m.covered.length +
      " checked ranges · " +
      m.excluded.length +
      " excluded · " +
      m.pending.length +
      " unresolved",
    scope,
    ...(m.pending.length
      ? [
          m.status === "budget_exhausted"
            ? "Budget reached. Other fits may exist."
            : "Unknown edges remain at " + m.resolution + "°.",
        ]
      : []),
  ].join("\n");
}
export function bands(m: Report, mark?: number) {
  const blocks = m.possible
    .map(([a, b]) => {
      const x = (n: number) => (b === a ? 150 : 4 + (292 * (n - a)) / (b - a));
      const strip = ([l, h]: Span, color: string) =>
        l < a || h > b
          ? ""
          : '<rect x="' +
            x(l) +
            '" y="7" width="' +
            Math.max(0.25, x(h) - x(l)) +
            '" height="14" fill="' +
            color +
            '"/>';
      return `<svg viewBox="0 0 300 40" role="img" aria-label="First roll ${range([a, b])}">
  ${m.excluded.map((c) => strip(c.arc, "#bfcad2")).join("")}
  ${m.covered.map((c) => strip(c.arc, "#007d75")).join("")}
  ${m.pending.map((c) => strip(c, "#ecac34")).join("")}
  ${mark !== undefined && mark >= a && mark <= b ? '<circle cx="' + x(mark) + '" cy="14" r="4" stroke="white" stroke-width="2" fill="#102e42"/>' : ""}
  <g fill="#344f61" font-size="11"><text x="4" y="35">${fmt(a)}°</text><text x="296" y="35" text-anchor="end">${fmt(b)}°</text></g></svg>`;
    })
    .join("");
  return blocks
    ? blocks +
        "<small>Teal checked · gray excluded · amber unresolved. Thin edges may be hard to see.</small>"
    : "";
}

export function connectFirstPanel(
  get: () => { s: Session; r: LabRequest },
  preview: (roll: number, turn: number, cut: number, mode: Mode) => void,
) {
  const el = (id: string) => document.getElementById("first" + id)!;
  const start = el("Start"),
    reuse = el("Reuse"),
    out = el("Result"),
    picker = el("Picker"),
    note = el("Note"),
    msg = el("Message"),
    bars = el("Bars"),
    row = el("Row") as HTMLSelectElement,
    field = el("Exact") as HTMLInputElement,
    unknown = el("Unknown") as HTMLDetailsElement,
    use = el("Preview");
  const idle = start.textContent!;
  function resetButtons() {
    start.textContent = idle;
    reuse.textContent = "Map measured pipe";
    (start as HTMLButtonElement).disabled = (
      reuse as HTMLButtonElement
    ).disabled = false;
  }
  let frame = 0;
  function clear() {
    cancelAnimationFrame(frame);
    frame = 0;
    resetButtons();
    out.hidden = picker.hidden = unknown.hidden = true;
    note.textContent = msg.textContent = bars.textContent = "";
    row.onchange = field.oninput = use.onclick = null;
  }
  function fail(e: unknown) {
    clear();
    out.hidden = false;
    note.textContent = (e as Error).message;
  }
  function show(m: Report, verify: () => void) {
    resetButtons();
    el("Caption").textContent =
      m.mode === "existing"
        ? "Checked settings · same measured pipe"
        : "Checked settings · each has its own cut";
    note.textContent = describeMap(m);
    bars.innerHTML = bands(m);
    unknown.hidden = !m.pending.length;
    unknown.open = false;
    unknown.querySelector("div")!.textContent = m.pending.map(range).join("\n");
    const choices = m.covered.map((c) => ({
      arc: c.arc,
      pair: c.pair,
      point: false,
    }));
    if (m.probe)
      choices.unshift({
        arc: [m.probe.roll, m.probe.roll],
        pair: m.probe,
        point: true,
      });
    if (!choices.length) return;
    picker.hidden = false;
    row.replaceChildren(
      ...choices.map(
        (c, i) =>
          new Option(
            c.point ? "Single fit · " + fmt(c.pair.roll) + "°" : range(c.arc),
            String(i),
          ),
      ),
    );
    const widest = choices.reduce((a, b) =>
      b.arc[1] - b.arc[0] > a.arc[1] - a.arc[0] ? b : a,
    );
    row.selectedIndex = choices.indexOf(widest);
    function update() {
      const {
        arc: [a, b],
        pair,
        point,
      } = choices[row.selectedIndex];
      const roll = point ? pair.roll : reading(field);
      const valid = Number.isFinite(roll) && roll >= a && roll <= b;
      msg.textContent = valid ? "" : "Enter a roll in the selected range.";
      (use as HTMLButtonElement).disabled = !valid;
      bars.innerHTML = bands(m, valid ? roll : undefined);
      return { roll, pair, valid };
    }
    function select() {
      const {
        arc: [a, b],
        pair,
        point,
      } = choices[row.selectedIndex];
      el("Move").hidden = point;
      el("Details").textContent =
        "Cut ≈" + fmt(pair.cut) + "″ · second ≈" + fmt(pair.turn) + "°";
      const choose = (roll: number) => {
        suggest(field, roll);
        update();
      };
      el("Left").onclick = () => choose(a);
      el("Mid").onclick = () => choose(pair.roll);
      el("Right").onclick = () => choose(b);
      choose(pair.roll);
    }
    row.onchange = select;
    field.oninput = update;
    select();
    use.onclick = () => {
      try {
        verify();
        const { pair, valid, roll } = update();
        if (!valid) return;
        preview(roll, pair.turn, pair.cut, pair.mode);
        msg.textContent = "Previewing " + fmt(roll) + "°. Apply or pin below.";
      } catch (e) {
        msg.textContent = (e as Error).message;
      }
    };
  }
  function run(mode: Mode) {
    if (frame) {
      clear();
      return;
    }
    clear();
    out.hidden = false;
    try {
      const { s, r } = get();
      const verify = () => {
        const now = get();
        if (now.s !== s || JSON.stringify(now.r) !== JSON.stringify(r))
          throw Error("Repeat the map with the current assembly.");
      };
      const iter = firstSteps(s, r, undefined, undefined, undefined, mode);
      const [active, other] = mode === "new" ? [start, reuse] : [reuse, start];
      active.textContent = "Cancel map";
      (other as HTMLButtonElement).disabled = true;
      note.textContent = "Checking first settings…";
      function step() {
        frame = 0;
        try {
          verify();
          const end = performance.now() + 12;
          do {
            const x = iter.next();
            if (x.done) {
              show(x.value, verify);
              return;
            }
            note.textContent = x.value + " of 64 first cells checked…";
          } while (performance.now() < end);
          frame = requestAnimationFrame(step);
        } catch (e) {
          fail(e);
        }
      }
      frame = requestAnimationFrame(step);
    } catch (e) {
      fail(e);
    }
  }
  start.onclick = () => run("new");
  reuse.onclick = () => run("existing");
  return clear;
}
