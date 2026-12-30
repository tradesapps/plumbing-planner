import { barrier } from "./barrier";
const fmt = (x: number) => +x.toFixed(5) + "″";
export function barrierPanel() {
  const el = document.querySelector<HTMLElement>("#barrier")!;
  el.innerHTML = `<strong>Could extra bends get past B?</strong>
 <p>Hold B intact to the main. Start A at the joist end. Let A turn or overshoot any number of times, falling at least ¼″/ft.</p>
 <label for="lift">Test A’s starting height</label>
 <select id="lift"><option value="0">Original outlet</option><option value=".125">⅛″ higher</option><option value=".25">¼″ higher</option></select>
 <div id="proof" aria-live="polite"></div>
 <details><summary>Conditions of this test</summary>
 <p>Only the shown 3″ main and two separate 601 wyes. Keep both ends, B’s entire path and all sockets. B moves forward to the main with no reversal. Demand at least 1″ between axes wherever the paths overlap in plan. No entry into B, pumps, other outlets or relaxed grade.</p>
 <p>The height experiment changes only the bound. The 3D assembly and saved cuts retain their original coordinates. Open means the bound cannot decide.</p></details>`;
  const lift = el.querySelector<HTMLSelectElement>("#lift")!;
  const proof = el.querySelector<HTMLElement>("#proof")!;
  let mark = 134;
  function paint() {
    const r = barrier(mark, +lift.value),
      b = r.bounds;
    const grade = r.before === "grade";
    const first = grade
      ? "Even a straight plan path to the latest upstream tie needs more fall."
      : r.before === "barrier"
        ? `A cannot go around either end of B. At a crossing, even the most generous height gap is ${fmt(b.depthSpread)}, below 1″.`
        : "The extra travel budget may allow a detour. An upstream tie stays open.";
    const last =
      r.after === "spacing"
        ? `The remaining main is ${fmt(b.shortage)} short for a seated downstream tie.`
        : "The main has room by length. A downstream tie still needs geometry checks.";
    const width = (8 * 48) / Math.hypot(48, 1);
    const scale = 240 / Math.max(10, b.extra + 1);
    const end = 18 + width * scale;
    const reach = 18 + Math.max(0, b.extra) * scale;
    const chart = grade
      ? ""
      : `<svg viewBox="0 0 296 84" role="img" aria-label="Maximum overshoot ${fmt(b.extra)}. B at ${fmt(width)} beyond last upstream tie."><text x="14" y="15">Last upstream tie</text>
 <path d="M18 21V52H278" stroke="#95a6aa" fill="none"/>
 <rect x="18" y="29" rx="3" width="${reach - 18}" height="14" fill="#148474"/>
 <path d="M${end} 20v34" stroke="#bd6c20" stroke-width="3"/>
 <text x="18" y="70">${fmt(b.extra)} max</text><text x="278" text-anchor="end" y="70">B · ${fmt(width)}</text></svg>`;
    proof.dataset.bound = r.closed ? "closed" : "open";
    proof.innerHTML = `<h2>${r.closed ? "No separate tie under these conditions" : "At least one side remains open"}</h2>${chart}
 <p><b>Upstream</b> · ${first}</p><p><b>Downstream</b> · ${last}</p>`;
  }
  lift.onchange = paint;
  return (locked: boolean, station: number) => {
    mark = station;
    el.hidden = !locked;
    if (!locked) lift.value = "0";
    else paint();
  };
}
