import {
  boreMargins,
  compareMoves,
  toleratesSettingError,
  reference,
  sinkWindow,
  stud,
  type Pair,
} from "./window";
import type { ElevationRange } from "../grade";

const $ = (id: string) => document.getElementById(id)!;
const input = (id: string) => $(id) as HTMLInputElement;
const button = (id: string) => $(id) as HTMLButtonElement;
const ink = "#122e34",
  muted = "#4f676b",
  teal = "#007864",
  rust = "#a5511d",
  red = "#b33535";
const inch = (n: number, d = 4) => Number(n.toFixed(d)) + "″";
const span = (w: ElevationRange | null) =>
  !w
    ? "none"
    : w.low === w.high
      ? inch(w.low, 5)
      : inch(w.low, 5) + "–" + inch(w.high, 5);
const text = (
  x: number,
  y: number,
  t: string,
  c = ink,
  size = 18,
  align = "middle",
) =>
  `<text x="${x}" y="${y}" text-anchor="${align}" fill="${c}" font-size="${size}" font-weight="600">${t}</text>`;
const line = (
  x: number,
  y: number,
  a: number,
  b: number,
  c: string,
  width = 1,
  dash = "",
) =>
  `<line x1="${x}" y1="${y}" x2="${a}" y2="${b}" stroke="${c}" stroke-width="${width}" stroke-dasharray="${dash}"/>`;
const dot = (x: number, y: number, c: string, r = 6) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="white" stroke-width="2"/>`;

function profile(
  p: Pair,
  bore: boolean,
  entry: ElevationRange | null,
  front: string,
  back: string,
) {
  const y = (d: number) => 53 + 55 * d;
  const a = y(0.5),
    b = y(p.depth),
    c = y(0.5 + p.move);
  let svg =
    '<svg viewBox="0 0 680 314" role="img" aria-label="Side elevation unfolded at the wall entry">';
  svg += '<rect width="680" height="314" fill="#f6f9f7" rx="10"/>';
  for (let i = 0; i <= 14; i++) {
    svg += line(
      50,
      y(i / 4),
      644,
      y(i / 4),
      i % 4 ? "#e7edeb" : "#c3d1cd",
      1,
      i % 4 ? "4 4" : "",
    );
    if (i % 4 === 0) svg += text(33, y(i / 4) + 6, i / 4 + "″", muted, 17);
  }
  svg +=
    line(261, 38, 261, 258, "#bccac7", 2, "5 4") +
    line(613, 38, 613, 260, "#cdd9d6", 21);
  if (bore) {
    svg +=
      '<defs><pattern id="wood" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#f1ddbc"/><path d="M0 8L8 0" stroke="#cda779"/></pattern></defs>';
    const upper = y(1.25 - stud.hole / 2),
      lower = y(1.25 + stud.hole / 2);
    svg += `<path d="M426 39h22V${upper}h-22z M426 ${lower}h22V259h-22z" fill="url(#wood)" stroke="#be915c"/>`;
    // Show the pipe silhouette at both stud faces, with the vertical semiaxis of the ellipse.
    const h =
      ((55 * stud.od) / 2) * Math.hypot(1, (0.5 + p.move - p.depth) / 24);
    const l = b + ((c - b) * 15) / 32,
      r = b + ((c - b) * 17) / 32;
    svg += `<path d="M426 ${l - h}L448 ${r - h}V${r + h}L426 ${l + h}Z" fill="${back}" fill-opacity=".14" stroke="${back}" stroke-dasharray="4 2"/>`;
    svg += text(437, 25, "Stud", rust);
  }
  if (entry)
    svg += line(261, y(entry.low) - 2, 261, y(entry.high) + 2, "#8acaba", 19);
  for (const [x1, y1, x2, y2, color] of [
    [85, a, 261, b, front],
    [261, b, 613, c, back],
  ] as const) {
    svg += line(x1, y1, x2, y2, "white", 14) + line(x1, y1, x2, y2, color, 9);
    const x = (x1 + x2) / 2 + (x1 === 261 ? 69 : 0),
      h = y1 + ((y2 - y1) * (x - x1)) / (x2 - x1);
    svg += `<path d="M-6 -5L2 0L-6 5" transform="translate(${x} ${h}) rotate(${(Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI})" stroke="white" stroke-width="2.5" fill="none"/>`;
  }
  svg += dot(85, a, front, 8) + dot(261, b, ink, 9) + dot(613, c, back, 8);
  svg += text(85, 25, "Arm") + text(261, 25, "Entry") + text(613, 25, "Tee");
  for (const [x1, x2, t] of [
    [85, 261, "12″"],
    [261, 613, "24″"],
  ] as const) {
    const mid = (x1 + x2) / 2;
    svg +=
      line(x1, 284, mid - 25, 284, muted) +
      line(mid + 25, 284, x2, 284, muted) +
      text(mid, 290, t, muted);
    for (const x of [x1, x2]) svg += line(x, 277, x, 291, muted);
  }
  return svg + "</svg>";
}

type Choices = ReturnType<typeof compareMoves>;
function plot(p: Pair, withBore: boolean, full: Choices, pipe: Choices) {
  // Detail view covers the fixed bore interval for every error setting.
  const zoom = withBore && p.move >= 0.75 && p.move <= 1.5;
  const track = $("moves").querySelector(".cap span")!;
  track.textContent = zoom ? "DETAIL · ¾–1½ IN" : "0–3 IN";
  const min = zoom ? 0.75 : 0,
    max = zoom ? 1.5 : 3;
  const x = (d: number) => 39 + (602 * (d - min)) / (max - min);
  let svg =
    '<svg viewBox="0 0 680 107" role="img" aria-label="Tee movement range and current setting">';
  svg += line(39, 43, 641, 43, "#e8ecea", 22);
  for (const [c, color, size] of [
    [pipe, "#dea34e", 22],
    [full, "#158569", 14],
  ] as const) {
    const w = c.travel;
    if (!w) continue;
    svg += line(x(w.low), 43, x(w.high), 43, color, size);
    if (w.high - w.low < 0.0001) svg += dot(x(w.low), 43, color, 9);
  }
  for (let i = min * 16; i <= max * 16; i++) {
    const labeled = (i - min * 16) % (zoom ? 2 : 8) === 0;
    svg += line(
      x(i / 16),
      58,
      x(i / 16),
      labeled ? 73 : 65,
      muted,
      labeled ? 1.6 : 1,
    );
    if (labeled) svg += text(x(i / 16), 94, inch(i / 16), muted, 17);
  }
  return (
    svg +
    line(x(p.move), 14, x(p.move), 57, ink, 3) +
    dot(x(p.move), 15, ink, 6) +
    "</svg>"
  );
}

const presets = {
  original: { move: 0, depth: 3, bore: false, pin: true, error: 0 },
  opening: { move: 1, depth: 0.9375, bore: true, pin: false, error: 0 },
  narrow: { move: 1, depth: 0.9375, bore: true, pin: false, error: 1 / 16 },
};
let p: Pair;
const show = (id: string, value: string) => {
  $(id).textContent = value;
};
function render() {
  const held = input("pin").checked,
    bore = input("bore").checked,
    error = Number(input("error").value);
  const pin = { low: p.depth, high: p.depth };
  const site = {
    ...reference,
    entry: held ? pin : reference.entry,
    bore: bore ? 1.25 : undefined,
    error,
  };
  const active = { ...site, tee: site.tee + p.move };
  const fixed = sinkWindow({ ...active, entry: pin }),
    atTee = sinkWindow(active);
  const nominal = sinkWindow({ ...active, entry: pin, error: 0 });
  const full = compareMoves(site, "full"),
    pipe = compareMoves(site, "physical");
  const target = full.exact ? full : pipe;
  const physicalOnly = !full.exact && !!pipe.exact;
  const tone = fixed.full ? teal : fixed.physical ? rust : red;
  const frontBad = fixed.stop?.section === 1;
  const marked = Object.entries(presets).find(
    ([, q]) =>
      q.move === p.move &&
      q.depth === p.depth &&
      q.error === error &&
      q.pin === held &&
      q.bore === bore,
  );
  for (const k of Object.keys(presets))
    button(k).setAttribute("aria-pressed", String(marked?.[0] === k));
  input("entry").value = String(p.depth);
  input("tee").value = String(p.move);
  show("entry-val", inch(p.depth, 6));
  show("tee-val", inch(p.move, 6));
  $("diagram").innerHTML = profile(
    p,
    bore,
    atTee.full ?? atTee.physical,
    frontBad ? red : teal,
    frontBad ? muted : tone,
  );
  $("drawing").style.setProperty("--tone", tone);
  const off = nominal.physical && !fixed.physical;
  let title = "",
    reason = "";
  if (fixed.stop) {
    title = off ? "Fall is uncertain" : "Too little fall";
    reason =
      (frontBad ? "Front arm" : "Wall run") +
      " falls short by " +
      inch(fixed.stop.shortfallIn, 5) +
      (error ? " at the worst readings." : ".");
    if (!bore && !frontBad && fixed.stop.shortfallIn + p.move <= 3)
      reason +=
        " Lower the tee by another " +
        inch(fixed.stop.shortfallIn, 5) +
        " for this entry height.";
  } else if (bore) {
    const gap = (extra: number) => {
      const m = boreMargins(active, p.depth, extra);
      return Math.min(m.top, m.bottom);
    };
    title = fixed.full
      ? "Allowance met"
      : fixed.physical
        ? "Model clears wood · allowance short"
        : off
          ? "Possible wood conflict"
          : "Pipe hits the stud";
    reason = fixed.physical
      ? "Minimum pipe gap " +
        inch(gap(0), 6) +
        ". " +
        (fixed.full
          ? "Spare beyond the allowance "
          : "Extra clearance short by ") +
        inch(Math.abs(gap(stud.allowance)), 6) +
        " radially."
      : "The pipe overlaps wood by " +
        inch(-gap(0), 5) +
        (error ? " at the worst readings." : ".");
  } else {
    title = "Both sections meet grade";
    reason =
      "The wall entry can drop " +
      span(atTee.band) +
      " with these settings. Framing is off.";
  }
  show("verdict", title);
  show("reason", reason);
  show(
    "searchMode",
    held
      ? "Keep the entry at " + inch(p.depth, 6) + " and vary only the tee."
      : "Allow entry drops from 0 to 3″. Each tee move can use a different entry.",
  );
  $("chart").innerHTML = plot(p, bore, full, pipe);
  $("moves").classList.toggle("simple", !bore);
  show(
    "range",
    bore
      ? (full.travel
          ? "With allowance, the tee move spans " + span(full.travel) + "."
          : "No move keeps the full allowance.") +
          (pipe.travel
            ? " The pipe alone fits at " + span(pipe.travel) + "."
            : " No common pipe setting was found.")
      : full.travel
        ? "Grade permits a tee move of " + span(full.travel) + "."
        : "No tee move in this range meets grade.",
  );
  const entryBand = atTee.full ?? atTee.physical;
  show(
    "available",
    held
      ? ""
      : entryBand
        ? "At this tee, the entry can drop " +
          span(entryBand) +
          (atTee.full ? "." : " for the pipe alone.")
        : "No entry setting covers the current tee and readings.",
  );
  const policy = physicalOnly ? "physical" : "full";
  const stable = target.pairs.filter((pair) =>
    toleratesSettingError(site, pair, policy),
  );
  show(
    "drift",
    !fixed.physical
      ? ""
      : (toleratesSettingError(site, p, fixed.full ? "full" : "physical")
          ? "Keeps this result"
          : "Loses this result") +
          (held
            ? " with ±1/64″ tee placement error."
            : " with ±1/64″ placement error at each end."),
  );
  button("buffer").disabled = !stable.length;
  show(
    "buffer",
    stable.length
      ? "Try ±1/64″ placement · " +
          stable.length +
          (stable.length === 1 ? " choice" : " choices")
      : "No mark keeps ±1/64″ placement",
  );
  const count = target.pairs.length;
  show(
    "count",
    (physicalOnly ? "Pipe alone · " : "") +
      count +
      " " +
      (held ? "tee setting" : "pair") +
      (count === 1 ? "" : "s") +
      " on 1/16″ marks.",
  );
  const first = target.pairs[0];
  button("tape").disabled = !count;
  button("continuous").disabled = !target.exact;
  show(
    "tape",
    count ? "Try first mark · " + inch(first.move) : "No tape setting",
  );
  show(
    "continuous",
    target.exact ? "Try continuous setting" : "No setting in this range",
  );
  show(
    "guide",
    physicalOnly
      ? "This comparison gives up the extra ⅛″ diameter. No full setting covers all readings."
      : !target.exact
        ? "Release a pin or narrow the reading error if better measurements support it."
        : !bore && held
          ? "Uncheck Hold entry to compare the smallest tee move."
          : "The first mark uses the smallest tee move. Continuous uses the midpoint of each range.",
  );
  const apply = (pair: Pair) => {
    p = { ...pair };
    render();
  };
  button("buffer").onclick = () => apply(stable[0]);
  button("tape").onclick = () => apply(first);
  button("continuous").onclick = () => apply(target.exact!);
}
function load(key: keyof typeof presets) {
  const q = presets[key];
  p = { depth: q.depth, move: q.move };
  input("pin").checked = q.pin;
  input("bore").checked = q.bore;
  input("error").value = String(q.error);
  render();
}
for (const key of Object.keys(presets) as (keyof typeof presets)[])
  button(key).onclick = () => load(key);
button("reset").onclick = () => load("original");
input("entry").oninput = () => {
  p.depth = Math.round(Number(input("entry").value) * 64) / 64;
  render();
};
input("tee").oninput = () => {
  p.move = Math.round(Number(input("tee").value) * 64) / 64;
  render();
};
for (const id of ["bore", "pin", "error"]) input(id).onchange = render;
const start = new URLSearchParams(location.search).get("case");
load(start === "narrow" || start === "opening" ? start : "original");
