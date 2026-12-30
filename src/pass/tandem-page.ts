import { seatB, seatPanel, type SeatPlan } from "./seat-b";
import type { TapeSetting } from "./cross-tape";
import { bridge, bridgePacket, lowerStop } from "./cross-b";
import { crossingPanel, crossingTitle } from "./cross-panel";
import { diskChoice, diskPlot } from "./disk-plot";
import { travelPlot } from "./travel-plot";
import { throughFive } from "./five-bound";
import { port } from "./tandem";
import { throughThree } from "./three-bound";
import { overshootPlot } from "./overshoot-plot";
import { throughFour } from "./four-bound";
import { dropB, wallPacket } from "./drop-b";
import { barrierPanel } from "./barrier-panel";
import { combine, combinedPacket, type Combined } from "./combine";
import "../bay/style.css";
import "../bay/tags.css";
import "./section.css";
import "./tandem.css";
import {
  solveTandem,
  tandemPacket,
  minimum,
  screened,
  type Held,
} from "./tandem";
import { tandemScene, type Camera } from "./tandem-scene";
const e = (k: string) => document.getElementById(k) as HTMLInputElement;
const press = (b: Element, value: boolean) =>
  b.setAttribute("aria-pressed", String(value));
const fmt = (v: number) => +v.toFixed(5) + "″";
const view = tandemScene(e("space"), focus);
const params = new URLSearchParams(location.search);
const bounds = barrierPanel();
const fifth = throughFive(0.75 - port.y, 0.375);
if (params.get("feed") === "held") e("keep").checked = true;
let camera: Camera = "joints",
  hold: Held = params.get("pin") === "b" ? "b" : "a",
  applied = false,
  wood = true,
  tags = true;
// Holding B's long feed also fixes the 321 and its diagonal.
const effectiveHold = (): Held =>
  e("keep").checked ? (hold === "a" || hold === "both" ? "both" : "b") : hold;
const calculate = () =>
  solveTandem({ a: +e("a").value, b: +e("b").value }, effectiveHold());
let t = calculate();
let tie: Combined | undefined;
const option = () => combine(t.initial, hold, e("keep").checked);
let other = option();
function focus(v: Camera) {
  camera = v;
  paint(true);
}
const accessSetting = () => ({
  plan: e("seatOrder").value as SeatPlan,
  headroom: +e("ceiling").value,
});
const tapeSetting = (): TapeSetting => ({
  ticks: +e("offsetCut").value,
  mark: e("offsetMark").value as TapeSetting["mark"],
});
const dropSettings = () =>
  [
    e("keep").checked,
    ["bridge", "shift", "near", "print", "left", "right"].includes(
      e("drop").value,
    )
      ? "print"
      : "table",
    e("drop").value === "bridge"
      ? lowerStop
      : e("drop").value === "disk"
        ? diskChoice(e("disk").value)
        : e("drop").value === "shift"
          ? { bends: 3 as const, shift: -Number(e("travel").value) / 64 }
          : e("drop").value === "slide"
            ? { bends: 5 as const, shift: Number(e("travel").value) / 64 }
            : e("drop").value === "five"
              ? "five"
              : e("drop").value === "near"
                ? "near"
                : e("drop").value === "street"
                  ? +e("rollB").value
                  : e("drop").value === "left"
                    ? "left"
                    : ["four", "right"].includes(e("drop").value)
                      ? "right"
                      : undefined,
  ] as const;
function paint(move = false) {
  const q = tie?.layout ?? (applied && t.result ? t.result : t.initial);
  bounds(e("keep").checked, t.initial.b);
  const { A, B, main, kind } = q;
  const both = t.hold === "both",
    held = both
      ? "Both diagonals"
      : t.hold === "free"
        ? "Neither diagonal"
        : t.hold === "a"
          ? "Shower A"
          : "Branch B";
  const tone = main ? "clear" : kind === "unresolved" ? "allowance" : "wood";
  const label = main
    ? "Two branches clear the screen"
    : kind === "crossing"
      ? "Straight pipes intersect"
      : kind === "short"
        ? "Wyes too close"
        : "Profile check needed";
  const reason = main
    ? "One continuous main with " + fmt(q.exposed) + " visible between hubs."
    : kind === "crossing"
      ? "A’s diagonal runs through B’s straight pipe. B needs to enter the main first."
      : kind === "short"
        ? fmt(minimum - Math.abs(q.delta)) + " short of the two seated sockets."
        : "Sockets fit. The conservative envelopes leave this spacing unresolved.";
  e("result").className = tone;
  e("result").innerHTML = `<h2>${label}</h2><p>${reason}</p>`;
  e("readout").textContent =
    `A ${fmt(q.a)} · B ${fmt(q.b)} · ${t.hold === "free" ? "Free" : both ? "Both pinned" : t.hold.toUpperCase() + " pinned"}`;
  e("A").textContent = fmt(t.initial.a);
  e("B").textContent = fmt(t.initial.b);
  const action = e("solve");
  action.disabled = !t.result || (!applied && !!main);
  action.textContent = applied
    ? "Show original"
    : main
      ? "Already clear"
      : t.result
        ? "Solve remainder"
        : "No screened placement";
  const note =
    t.state === "excluded"
      ? `B must enter first. Even the best ordered spacing is ${fmt(t.shortage)} short of ${minimum}″ within this family.${hold === "b" && other.proposal ? " Try joining before the main." : ""}`
      : t.state === "unresolved"
        ? `Best ordered spacing ${fmt(t.best)}. The sockets need ${minimum}″. The screen asks for ${fmt(screened)}. Keep this case open.`
        : applied
          ? `A moved ${fmt(q.a - t.initial.a)} · B moved ${fmt(q.b - t.initial.b)}. Both wall stops stayed fixed.`
          : main
            ? "Both wyes already clear the selected envelopes."
            : "Solve with the same inlet and main ends.";
  e("progress").innerHTML = `<strong>${held} pinned</strong><p>${note}</p>`;
  e("progress").dataset.verdict = t.state;
  e("save").hidden = !main;
  const data = [
    ["Shower diagonal", A.pipes.diagonal.length],
    ["B diagonal", B.pipes.diagonal.length],
    ...(main
      ? main.map((p, i) => [["Main in", "Shared cut", "Main out"][i], p.length])
      : []),
  ];
  e("combine").disabled = !other.proposal;
  e("combine").textContent = tie
    ? "Show original"
    : other.why || "Try a 600 wye";
  if (tie) {
    const { diagonal, link, feed } = tie;
    e("save").hidden = false;
    e("result").className = "allowance";
    e("result").innerHTML =
      `<h2>One main tie · conditional fit</h2><p>A and B meet before B’s elbow. ${fmt(tie.exposed)} between hubs. Verify shared 2″ capacity and venting.</p>`;
    e("readout").textContent = "600 wye · B diagonal unchanged";
    e("progress").innerHTML =
      `<strong>${held} pinned</strong><p>The shower diagonal shortens by ${fmt(t.initial.A.pipes.diagonal.length - diagonal.length)}. B’s feed becomes two cuts. Its main connection stays fixed.</p>`;
    e("progress").dataset.verdict = "combined";
    action.textContent = "Back to two main ties";
    action.disabled = false;
    data.splice(
      0,
      data.length,
      ["Shower diagonal", diagonal.length],
      ["B feed", feed.length],
      ["B to 321", link.length],
      ["B diagonal", B.pipes.diagonal.length],
      ["Main in", B.pipes.upstream.length],
      ["Main out", B.pipes.downstream.length],
    );
  }
  const d =
    e("drop").value === "none" ? undefined : dropB(q, tie, ...dropSettings());
  const over =
    e("drop").value === "bridge" && d
      ? bridge(q, d, e("bridge").value, tapeSetting())
      : undefined;
  const access = accessSetting();
  const stroke =
    over && e("bridge").value === "seat"
      ? {
          seat: seatB(over, access.headroom, access.plan),
          fraction: +e("stroke").value / 100,
        }
      : undefined;
  e("seatControl").hidden = !stroke;
  e("bridgeControl").hidden = !over;
  e("landing").hidden = !d;
  if (d) {
    const disk = e("drop").value === "disk";
    const moving = disk || ["shift", "slide"].includes(e("drop").value);
    e("diskControl").hidden = !disk;
    e("moveControl").hidden = !moving || disk;
    if (disk) e("diskMap").innerHTML = diskPlot(d);
    else if (moving) {
      e("travelBand").innerHTML = travelPlot(d);
      const side = d.parts.length === 3 ? "left" : "right";
      for (const o of Array.from(
        document.querySelectorAll<HTMLOptionElement>("#travel option"),
      ))
        if (o.value !== "0")
          o.textContent =
            o.textContent!.replace(/ (left|right)$/, "") + " " + side;
    }
    e("rollControl").hidden = !d.compact;
    e("rollValue").textContent = e("rollB").value + "°";
    const { check, limits } = d;
    const title =
      check.deckGap < 0
        ? "First hub hits deck"
        : !check.pairs.separate
          ? "Bend clearance unresolved"
          : d.pass
            ? over
              ? "Lower three bends clear"
              : "Wall drop clears model"
            : "Wall drop unresolved";
    const end = d.coupling
      ? "Held feed · 100 coupling"
      : "One pipe to " + (tie ? "600 wye" : "B elbow");
    e("fitB").dataset.state = d.pass
      ? "clear"
      : check.deckGap < 0
        ? "deck"
        : "open";
    e("fitB").innerHTML = `<strong>${title}</strong>
    <p>${Math.abs(check.deckGap) < 0.00001 ? Math.abs(check.deckGap).toFixed(8) + "″" : fmt(Math.abs(check.deckGap))} ${check.deckGap < 0 ? "overlap" : "under deck"} · ${fmt(check.pairs.margin)} between trial shells.</p>
    <p>${end}. ${!d.pass ? "Compare the other arrangements." : check.deckGap < 1 / 64 ? "Too close to rely on in the field." : "Check actual fittings."}</p>`;
    const bound = throughFour(0.75 - q.B.inlet.y, 0.375);
    e("boundB").textContent = bound?.excluded
      ? `Use only 319, 320, 321, 323, 324 and 326, in either compatible orientation, at ¼″/ft or steeper. With Revit takeoffs, only one prefix has enough depth. Even with continuous rolls its sideways travel is at least ${Math.floor(bound.three * 1000) / 1000}″ for three bends or ${Math.floor(bound.four * 1000) / 1000}″ for four. We need ⅜″. ${fifth?.excluded ? "The 45 compatible two-bend endings also fail with five bends total." : "Five remains open."}`
      : "No short-chain conclusion.";
    if (disk) {
      e("fitB").innerHTML +=
        "<p>" +
        (d.pass
          ? "Five bends clear this model. Verify the real parts."
          : check.deckGap < 0
            ? "Try the forward move to shorten the run."
            : "Moving right uses up space between bends 3 and 4.") +
        "</p>";
      e("boundB").textContent =
        "Using the Revit takeoffs and full corner spheres, every move through 0.0045″ fails with up to five bends. The diagonal test clears at 0.004699″ after a 0.282° roll. This compares calculated geometry only. The 1/32″ forward move needs no extra roll.";
    } else if (moving) {
      if (d.parts.length === 3) {
        e("fitB").innerHTML +=
          "<p>319 → 323 → 326. Both street tips seat directly. " +
          (d.pass
            ? "Three is the catalog minimum at this position."
            : "Move the loose inlet left 1/32″ or 3/64″. For a centered pipe, compare four bends.") +
          "</p>" +
          overshootPlot(d);
        e("boundB").textContent =
          "The fixed hole allows ⅛″ of travel either way. Of 835 catalog orders through three bends including quarter bends, only this one survives within that travel. The darker band also requires enough drop. Recheck actual dimensions.";
      } else {
        e("fitB").innerHTML +=
          "<p>319 → 326 → 326 → 321 → 326. " +
          (check.cutMargin < 0
            ? "Too short to seat the connector."
            : check.deckGap >= 0
              ? "The cut seats, but the assumed corner of bend 3 reaches into hub 4. Measure the outlet profile."
              : "Compare 1/32″ right, then check the outlet profile.") +
          "</p>";
        e("boundB").textContent =
          "With Revit takeoffs and the full 1½″ corner sphere, all 101 five-bend endings fail over the entire ⅛″ travel each way. Without that profile assumption one remains open. A modeled overlap does not prove physical interference.";
      }
    }
    if (
      !over &&
      !moving &&
      d.source === "print" &&
      d.parts.length <= 4 &&
      throughThree(0.75 - q.B.inlet.y, 0.375).excluded
    ) {
      e("fitB").innerHTML +=
        d.parts.length === 3
          ? "<p>319 → 320 → 324. All 246 catalog orders through three bends are excluded here. Compare four bends.</p>"
          : "<p>Four is the catalog minimum for this wall and the six listed elbows.</p>";
    }
    if (!moving && d.source === "table" && fifth?.excluded) {
      if (d.parts.length === 5)
        e("fitB").innerHTML +=
          "<p>319 → 326 → 326 → 321 → 326. Another 0.00011″ of depth would clear this wall trial. Treat this as a measurement question.</p>";
      e("fitB").innerHTML +=
        "<p>Six is the minimum for B with the table dimensions and listed bends. Check the actual parts.</p>";
    }
    if (d.parts.length === 4) {
      e("fitB").innerHTML += overshootPlot(d);
      e("fitB").innerHTML +=
        d.source === "print"
          ? "<p>319 → 323 → 324 → 324. Overshoot returns to the original line.</p>"
          : "<p>Revit takeoffs rule out up to four of the six listed bends. Try six with the last street elbow.</p>";
    }
    e("singleB").textContent =
      `A square bend misses grade by ${d.squareMiss.toFixed(5)}°. Even a matching molded angle leaves a ${fmt(d.sideMiss)} sideways deficit after pipe clearance. The listed hub-only bends need at least ${fmt(limits.hubs.minimum)} depth from the deck top. We have ${fmt(0.75 - q.B.inlet.y)}. The two sources give different results.`;
    if (camera === "drop" || camera === "b")
      e("readout").textContent =
        camera === "drop" ? `${fmt(check.deckGap)} deck gap · cutaway` : end;
    if (!d.pass) {
      e("save").hidden = true;
      e("result").innerHTML =
        "<h2>" +
        title +
        "</h2><p>Main only · " +
        e("result").querySelector("h2")!.textContent +
        "</p>";
      e("result").className = check.deckGap < 0 ? "wood" : "allowance";
    }
    if (tie) data.splice(1, 1);
    data.unshift(
      ...d.plan.cuts
        .slice(0, -1)
        .flatMap((x, i) =>
          x === null
            ? []
            : [[i === 0 ? "B plumb" : "B bends " + i + "–" + (i + 1), x]],
        ),
      ...(d.tail ? [["B to coupling", d.tail.length]] : []),
      [d.coupling ? "B held feed" : "B full feed", d.feedCut.length],
    );
  }
  if (over) {
    e("offsetControl").hidden = !over.tape;
    e("offsetValue").textContent = fmt(+e("offsetCut").value / 16);
    e("bridgeMap").innerHTML = stroke ? seatPanel(stroke) : crossingPanel(over);
    e("boundB").textContent =
      "A separate 2⅜″ swept diameter staying inside this bay has to pass the 1.9″ vent somewhere. Even the most favorable location needs at least 1.2526″ behind the wall or 1.6489″ in front. Leaving the bay, changing the vent or joining it requires another analysis.";
    if (over.limit)
      e("boundB").textContent +=
        " With 1½″ balls at all corners, the best possible vent crossing needs at least 1.572″ extra behind the bay. Keeping the original X needs 1.6011″. These are envelope limits. The vent slopes slightly toward the front as it travels right.";
    if (camera === "bridge") e("readout").textContent = crossingTitle(over);
    if (stroke) {
      if (camera === "bridge")
        e("readout").textContent = stroke.seat.pass
          ? "Final stroke clear"
          : "Insufficient headroom";
      if (!stroke.seat.pass || stroke.fraction !== 1) e("save").hidden = true;
      if (!stroke.seat.pass)
        e("result").innerHTML =
          "<h2>Insufficient headroom</h2><p>Change order or available space.</p>";
    }
    if (!over.pass) {
      e("save").hidden = true;
      e("result").innerHTML =
        "<h2>" +
        crossingTitle(over) +
        "</h2><p>Check the upper crossing before saving.</p>";
      e("result").className = over.clearance < 0 ? "wood" : "allowance";
    }
    data.unshift(
      ...over.pipes.map((p, i) => ["Upper B · " + (i + 1), p.length]),
    );
  }
  e("cuts").innerHTML = data
    .map(([s, x]) => `<div><span>${s}</span><b>${fmt(+x)}</b></div>`)
    .join("");
  document.querySelectorAll<HTMLButtonElement>("[data-view]").forEach((b) => {
    const k = b.dataset.view as Camera;
    press(b, camera === k);
    b.onclick = () => focus(k);
  });
  document.querySelectorAll<HTMLButtonElement>("[data-pin]").forEach((b) => {
    const k = b.dataset.pin as Held;
    press(b, k === hold);
    b.onclick = () => {
      hold = k;
      update();
    };
  });
  if (e("keep").checked)
    e("progress").innerHTML += "<p>B’s feed fixes both B stops.</p>";
  press(e("wood"), wood);
  press(e("tags"), tags);
  view.draw(q, camera, wood, tags, move, tie, d, over, stroke);
}
function update() {
  applied = false;
  t = calculate();
  tie = undefined;
  other = option();
  paint(true);
}
const choices: Record<string, [number, number]> = {
  cross: [120, 134],
  tight: [120, 115],
  edge: [141, 132],
  clean: [128, 100],
};
function preset(k: string) {
  if (!Object.hasOwn(choices, k)) k = "cross";
  e("preset").value = k;
  const [a, b] = choices[k];
  e("a").value = String(a);
  e("b").value = String(b);
  camera = "joints";
  update();
}
e("preset").onchange = () => preset(e("preset").value);
for (const id of ["a", "b"])
  e(id).oninput = () => {
    e("preset").value = "custom";
    update();
  };
e("drop").onchange = () =>
  focus(
    e("drop").value === "none"
      ? "joints"
      : e("drop").value === "bridge"
        ? "bridge"
        : "drop",
  );
e("offsetCut").oninput = () =>
  camera === "bridge" ? paint() : focus("bridge");
e("offsetMark").onchange = () => focus("bridge");
e("stroke").oninput = () => (camera === "bridge" ? paint() : focus("bridge"));
for (const key of ["seatOrder", "ceiling"])
  e(key).onchange = () => {
    e("stroke").value = "0";
    focus("bridge");
  };
e("bridge").onchange = () => focus("bridge");
e("disk").onchange = () => focus("drop");
e("travel").onchange = () => focus("drop");
e("rollB").oninput = () => {
  if (camera === "drop") paint();
  else focus("drop");
};
e("reset").onclick = () => {
  e("drop").value = "none";
  e("rollB").value = "-2";
  e("travel").value = "3";
  e("disk").value = "forward";
  e("bridge").value = "straight";
  e("seatOrder").value = "whole";
  e("ceiling").value = ".8125";
  e("stroke").value = "0";
  e("offsetCut").value = "76";
  e("offsetMark").value = "degrees";
  wood = tags = true;
  hold = "a";
  e("keep").checked = false;
  preset("cross");
};
e("solve").onclick = () => {
  if (tie) {
    tie = undefined;
    applied = false;
  } else applied = !applied;
  paint(true);
};
e("combine").onclick = () => {
  applied = false;
  tie = tie ? undefined : (other.proposal ?? undefined);
  focus("joints");
};
e("keep").onchange = () => {
  update();
};
e("wood").onclick = () => {
  wood = !wood;
  paint();
};
e("tags").onclick = () => {
  tags = !tags;
  paint();
};
e("plus").onclick = () => view.zoom(1.25);
e("minus").onclick = () => view.zoom(0.8);
e("save").onclick = () => {
  const q = tie?.layout ?? (applied && t.result ? t.result : t.initial);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify(
          {
            ...(e("drop").value === "bridge"
              ? bridgePacket(
                  q,
                  tie,
                  e("keep").checked,
                  e("bridge").value,
                  tapeSetting(),
                  accessSetting(),
                )
              : e("drop").value !== "none"
                ? wallPacket(q, tie, ...dropSettings())
                : tie
                  ? combinedPacket(tie)
                  : tandemPacket(q)),
            pins: {
              hold: t.hold,
              fixedFeed: e("keep").checked ? t.initial.B.pipes.feed : null,
              start: { a: t.initial.a, b: t.initial.b },
              initialA: t.initial.A.pipes.diagonal,
              initialB: t.initial.B.pipes.diagonal,
            },
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    ),
  );
  a.download =
    e("drop").value !== "none"
      ? "reach-wall-main.json"
      : tie
        ? "reach-combined.json"
        : "reach-shared-main.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
};
preset(params.get("case") ?? "cross");
if (params.get("join") === "600" && other.proposal) {
  tie = other.proposal;
  paint(true);
}

const mode = params.get("drop");
if (
  mode &&
  [
    "bridge",
    "disk",
    "shift",
    "slide",
    "five",
    "near",
    "left",
    "right",
    "four",
    "print",
    "table",
    "street",
  ].includes(mode)
) {
  e("drop").value = mode;
  if (mode === "slide") e("travel").value = "2";
  if (mode === "bridge" && params.get("space") === "extra")
    e("bridge").value = "chase";
  if (
    mode === "bridge" &&
    ["seat", "tape", "flat", "rolled", "roomy", "shallow"].includes(
      params.get("space") || "",
    )
  )
    e("bridge").value = params.get("space")!;
  focus(mode === "bridge" ? "bridge" : "drop");
}
