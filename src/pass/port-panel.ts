import {
  angleCheck,
  control,
  drawn,
  required,
  separatingSpan,
} from "./port-angle";

export function portPanel() {
  const panel = document.querySelector<HTMLDetailsElement>("#axes")!;
  panel.innerHTML = `<summary>What angle does the 706 X provide?</summary>
<div class="row"><label for="origin706">Evidence</label>
<select id="origin706">
<option value="figure">Catalog drawing</option>
<option value="square">Square example</option>
<option value="pitched">Pitched example</option>
<option value="local">Local axes</option>
</select></div>
<div id="pixel706"><div class="row"><label for="px706">Stroke uncertainty</label><select id="px706"><option value="1">1 px</option><option value="1.25">1¼ px</option><option value="1.5">1½ px</option><option value="2">2 px</option></select></div></div>
<div id="demo706">
<div class="row"><label for="span706">Span per axis</label><select id="span706"><option value="3">3″</option><option value="6">6″</option><option value="12">12″</option><option value="24">24″</option></select></div>
<div class="row"><label for="point706">Error per point</label><select id="point706"><option value="0">Exact</option><option value="0.015625">1/64″</option><option value="0.03125">1/32″</option><option value="0.0625">1/16″</option></select></div>
<button id="template706">Save example JSON ↓</button>
</div>
<div id="import706"><p>Choose two outward axes for a 2″ ABS 706 X. Use the example format in inches. The file stays on this device.</p><input type="file" id="file706" accept=".json,application/json"></div>
<div id="measure706" aria-live="polite"></div>
<p id="caution706"></p><p>Only compares angles. No change to the assembly or socket clearance.</p>`;
  const get = (n: string) =>
    panel.querySelector<HTMLInputElement>("#" + n + "706")!;
  const origin = get("origin"),
    file = get("file");
  let local: ReturnType<typeof angleCheck> | undefined,
    token = 0,
    error = "";
  const example = () =>
    control(
      origin.value === "pitched",
      +get("span").value,
      +get("point").value,
    );
  function render() {
    const drawing = origin.value === "figure",
      loaded = origin.value === "local";
    get("pixel").hidden = !drawing;
    get("demo").hidden = drawing || loaded;
    get("import").hidden = !loaded;
    const box = get("measure"),
      note = get("caution");
    const q = drawing
      ? drawn(+get("px").value)
      : loaded
        ? local
        : angleCheck(example());
    note.textContent = drawing
      ? "Charlotte Pipe catalog, p. 57. A shared illustration can suggest tilt but cannot establish molded pitch."
      : loaded
        ? local
          ? (local.kind === "revit"
              ? "Reported Revit axes. Connector directions do not verify physical parts."
              : local.kind === "control"
                ? "Imported example only."
                : "Recorded points. Verify both outward directions.") +
            " Radial error per point " +
            local.errorIn +
            "″."
          : ""
        : +get("point").value
          ? "For equal spans longer than " +
            separatingSpan(+get("point").value).toFixed(4) +
            "″, no reading can cover both angles at this error."
          : "Exact synthetic axes.";
    if (!q) {
      box.textContent = drawing
        ? "No straight pair fits both strokes at this precision."
        : error || "Waiting for an axis file.";
      return;
    }
    const title = q.square
      ? q.pitched
        ? "Both angles possible"
        : "Square only"
      : q.pitched
        ? "Pitched only"
        : "Neither angle";
    const low = Math.min(89.6, q.lo),
      high = Math.max(required + 0.4, q.hi);
    const x = (v: number) => 12 + (284 * (v - low)) / (high - low);
    box.innerHTML = `<strong>${title}</strong><span>${q.lo.toFixed(4)}° – ${q.hi.toFixed(4)}°</span>
<svg role="img" aria-label="Outward angle range with square and pitched targets" viewBox="0 0 308 80">
<path d="M12 36H296" stroke="#b9cdce" stroke-width="3"/>
<path d="M${x(q.lo)} 36H${x(q.hi)}" stroke="#27888b" stroke-width="11" stroke-linecap="round"/>
<path d="M${x(90)} 19V51M${x(required)} 19V51" stroke="#253943" stroke-dasharray="3 2" stroke-width="1.5"/>
<circle cx="${x(q.angle)}" cy="36" r="5" fill="#153942" stroke="white" stroke-width="1.5"/>
<text x="${Math.max(45, x(90))}" y="14" text-anchor="middle">90° square</text>
<text x="${Math.min(248, x(required))}" y="68" text-anchor="middle">91.1935° pitched</text>
</svg>${q.angle.toFixed(4)}° outward · ${q.flow.toFixed(4)}° flow turn`;
  }
  file.onchange = async () => {
    const f = file.files?.[0],
      id = ++token;
    local = undefined;
    error = "";
    render();
    if (!f) return;
    try {
      const raw = await f.text();
      if (id !== token) return;
      local = angleCheck(JSON.parse(raw));
    } catch {
      if (id !== token) return;
      error = "Invalid axes. Check the part, size, coordinates and precision.";
    }
    render();
  };
  get("template").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(example(), null, 2)], {
        type: "application/json",
      }),
    );
    a.download = "706-X-example.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  for (const n of ["origin", "px", "span", "point"]) get(n).onchange = render;
  panel.open = new URLSearchParams(location.search).get("case") === "axes";
  return () => {
    token++;
    local = undefined;
    error = "";
    file.value = "";
    origin.value = "figure";
    get("px").value = "1.5";
    get("span").value = "3";
    get("point").value = "0.03125";
    render();
  };
}
