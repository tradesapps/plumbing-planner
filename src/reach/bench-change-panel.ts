import { compareBench, readBench, type BenchRecord } from "./bench";
import { benchChange, changeSchema, type ChangeResult } from "./bench-change";
import { format, signed, span } from "./bench-report";
import { downloadJSON } from "./outlet-handoff";

function plot({ intervals: i }: ChangeResult) {
  const ranges = [
    ["B · Gap", i.gap],
    ["C · Offset", i.fromOffset],
    ["D · Advance", i.fromAdvance],
    ["Shared", i.common],
  ] as const;
  const points = [...i.gap, ...i.fromOffset, ...i.fromAdvance];
  const min = Math.min(...points),
    max = Math.max(...points);
  const place = (n: number) =>
    max - min < 1e-10 ? 50 : 3 + (94 * (n - min)) / (max - min);
  return `<figure><figcaption>Possible change in gap · inches</figcaption>
    ${ranges.map(([label, b]) => `<div class="strip"><span>${label}</span><div aria-hidden="true">${b ? `<i style="left:${place(b[0])}%;width:${place(b[1]) - place(b[0])}%"></i>` : ""}</div><strong>${span(b)}</strong></div>`).join("")}
    <p>Each bar uses the same horizontal scale. The bottom bar shows where all three overlap.</p></figure>`;
}
function summary(r: BenchRecord, index: string) {
  const status = compareBench(r).conditionCompatible ? "consistent" : "recheck";
  return `<tr><th scope="row">${index} · ${r.condition === "dry" ? "Dry" : "Assembled"} · ${status}</th><td>${format(r.gap)}</td><td>${format(r.offset)}</td><td>${format(r.advance)}</td></tr>`;
}
function report(r: ChangeResult) {
  const { first, second, observed: o, predicted: p, residual: d } = r;
  const meaning = {
    inconsistent: [
      "Movement disagrees",
      "No change in visible length explains both distances. Check that the same elbows and open axes stayed aligned.",
    ],
    indistinct: [
      "The gaps are too close",
      "The two gap readings overlap within their uncertainty. Try a larger change between two dry setups.",
    ],
    compatible: [
      "Movement follows the bend angle",
      "One change in visible length explains both distances. A fixed fitting error can still affect both readings equally.",
    ],
  };
  const [title, details] = meaning[r.outcome];
  return `<div class="verdict ${r.outcome === "compatible" ? "" : "warn"}"><h2>${title}</h2><p>${details}</p></div>
  <div class="changeGrid"><div><table><caption>Second minus first · ${r.angle}°</caption>
    <thead><tr><th scope="col">Seat check</th><th scope="col">B · Gap</th><th scope="col">C · Offset</th><th scope="col">D · Advance</th></tr></thead>
    <tbody>${summary(first, "1")}${summary(second, "2")}
    <tr><th scope="row">Change</th><td>${signed(o.gap)}</td><td>${signed(o.offset)}</td><td>${signed(o.advance)}</td></tr>
    <tr><th scope="row">Predicted</th><td>—</td><td>${signed(p.offset)}</td><td>${signed(p.advance)}</td></tr>
    <tr><th scope="row">Difference</th><td>—</td><td>${signed(d.offset)}</td><td>${signed(d.advance)}</td></tr></tbody>
    </table><p>The seat check uses each record separately. Movement uses B, C, D and the two reading errors (±${format(first.error)} and ±${format(second.error)}).</p></div>
  ${plot(r)}</div>`;
}

const storageKey = "dwv.bench.first.v1";
function restore() {
  try {
    const r = readBench(
      JSON.parse(sessionStorage.getItem(storageKey) ?? "null"),
    );
    if (r.source === "observation") return r;
  } catch {
    /* An empty tab has no first reading. */
  }
}
export function changePanel(
  section: HTMLElement,
  edited: () => void,
  example: () => void,
) {
  section.innerHTML = `<div class="title"><h2>Compare two setups</h2>
  <div class="actions"><button id="tryChange">Try example</button><button id="holdFirst">Keep as first</button><button id="removeFirst">Release first</button><button id="saveBoth">Export both</button></div></div>
  <p>Use the same two elbows, in the same order, with parallel ends. Keep one reading here, then edit the form or open another record. The first reading stays fixed.</p>
  <p id="kept"></p><div id="variation" aria-live="polite"></div>`;
  const button = (k: string) =>
    section.querySelector<HTMLButtonElement>("#" + k)!;
  const kept = section.querySelector<HTMLElement>("#kept")!;
  const result = section.querySelector<HTMLElement>("#variation")!;
  const first: { example?: BenchRecord; observation?: BenchRecord } = {
    observation: restore(),
  };
  const hold = button("holdFirst"),
    remove = button("removeFirst"),
    save = button("saveBoth");
  let stored = true;
  function set(source: BenchRecord["source"], record?: BenchRecord) {
    first[source] = record;
    if (source === "observation") {
      try {
        if (record) sessionStorage.setItem(storageKey, JSON.stringify(record));
        else sessionStorage.removeItem(storageKey);
        stored = true;
      } catch {
        stored = false;
      }
    }
  }
  function display(source: BenchRecord["source"], current?: BenchRecord) {
    const a = first[source];
    remove.hidden = save.hidden = !a;
    hold.disabled = !current;
    hold.textContent = a ? "Replace first" : "Keep as first";
    hold.onclick = () => {
      if (
        !current ||
        (a &&
          source === "observation" &&
          !confirm("Replace the first reading?"))
      )
        return;
      edited();
      set(source, current);
      display(source, current);
    };
    remove.onclick = () => {
      if (
        source === "observation" &&
        !confirm("Release the first reading in this tab?")
      )
        return;
      edited();
      set(source);
      display(source, current);
    };
    button("tryChange").onclick = example;
    save.disabled = true;
    save.onclick = null;
    kept.textContent = "";
    result.replaceChildren();
    if (!a) return;
    kept.textContent =
      (source === "example" ? "Simulated pair" : "My readings") +
      " · First held · " +
      a.model +
      " · cut " +
      format(a.cut) +
      " · gap " +
      format(a.gap) +
      " · ±" +
      format(a.error) +
      (a.note ? " · " + a.note : "") +
      (source === "observation" && !stored
        ? " · Storage unavailable, export before leaving."
        : "");
    if (!current) {
      result.textContent = "Complete the second reading above.";
      return;
    }
    try {
      const record = { schema: changeSchema, first: a, second: current };
      result.innerHTML = report(benchChange(record));
      save.disabled = false;
      save.onclick = () =>
        downloadJSON(
          record,
          "bench-change-" + a.model + "-" + source + ".json",
        );
    } catch (e) {
      result.textContent = (e as Error).message;
    }
  }
  return {
    display,
    set,
    hasFirst: (source: BenchRecord["source"]) => !!first[source],
  };
}
