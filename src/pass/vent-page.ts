import "../bay/style.css";
import "../bay/tags.css";
import "./join.css";
import "./end.css";
import "./vent.css";
import { demo, receiverFromJob } from "./receiver";
import { endScene, type Lens } from "./end-scene";
import type { VentView } from "./vent-scene";
import { initial, plumb, plumbPacket, type Hand } from "./plumb";
import {
  localVent,
  recoverVent,
  exampleWall,
  holdVent,
  readWall,
  type HeldVent,
} from "./vent";
const get = (id: string) => document.getElementById(id)!;
const f = (id: string) => get(id) as HTMLInputElement;
const write = (id: string, v: string) => (get(id).textContent = v);
const buttons = (sel: string) =>
  Array.from(document.querySelectorAll<HTMLButtonElement>(sel));
const press = (b: HTMLElement, active: boolean) =>
  b.setAttribute("aria-pressed", String(active));
const inch = (n: number, d = 3) => +n.toFixed(d) + "″";
const ledger = (id: string, rows: [string, string][]) =>
  (get(id).innerHTML = rows
    .map(([k, v]) => `<span>${k}</span><b>${v}</b>`)
    .join(""));
let site = demo(),
  deck = 0.75,
  required = 0,
  wall = exampleWall;
let hand: Hand = 1,
  wood = true,
  tags = true,
  mode: VentView["mode"] = "wall",
  lens: Lens = "wall",
  held: HeldVent | undefined;
const stage = endScene(get("space"), focus);
function result() {
  const a = plumb(site, {
    ...initial,
    source: f("reference").value === "print" ? "print" : "table",
    side: hand,
    deck,
    required,
    pitch: +f("pitch").value,
    fraction: +f("station").value / 100,
  });
  const pin = held ? recoverVent(a, wall, held) : undefined;
  const trial =
    pin?.trial ?? localVent(a, { wall, arm: +f("arm").value, hole: 2.125 });
  return { a, trial, pin };
}
function focus(target: Lens) {
  lens = target;
  if ((lens === "bore" || lens === "rise") && mode !== "local") lens = "wall";
  render(true);
}
function render(move = false) {
  const { a, trial: v, pin } = result();
  const { bound: b, tap: t, result: why } = v;
  const local = mode === "local",
    strict = mode === "wall";
  const open = why === "local" || why === "allowance";
  const loss = strict ? b.floor : b.hubShort;
  const excluded = loss > 0;
  const label = strict
    ? excluded
      ? "Cannot reach wall before floor"
      : "Height test open"
    : excluded
      ? "Return hub reaches deck"
      : "Turn needs closer check";
  const reason = strict
    ? `Even the closest end of the feed has ${inch(b.direct)} to the wall and ${inch(b.rise)} of rise to floor level. ${excluded ? "At least " + inch(b.floor) + " short at one up for one across." : "Check the rest of the path."}`
    : `A low return at ¼″/ft leaves at most ${inch(b.returnDepth)} of depth at the wall. ${excluded ? "Even the 300 hub center needs " + inch(b.hubShort) + " more." : "No route established."}`;
  const messages = {
    drain: [
      "Drain trial unavailable",
      "The shower branch misses its own checks. Reset the diagonal fall.",
    ],
    pin: [
      "Held vent would move",
      `Aligning to the held start leaves an endpoint error of ${inch(pin?.err ?? 0, 5)}. Release the hold or undo the last change.`,
    ],
    arm: [
      "Outside the arm band",
      "The selected station exceeds the projected weir or length screen.",
    ],
    deck: [
      "Tee reaches deck",
      `The branch hub screen needs ${inch(-v.teeTop, 4)} more depth.`,
    ],
    bay: ["Too close to joist", "Check the tee body beside the framing."],
    opening: [
      "Held hole missed",
      `The pipe overlaps the opening by ${inch(-v.aperture.radialGap, 4)} radially.`,
    ],
    allowance: [
      "Extra clearance short",
      `The pipe clears. The extra diameter target needs ${inch(-v.aperture.diameterMargin, 4)} more.`,
    ],
    local: [
      "Local rise fits · open stub",
      `${inch(v.teeTop, 4)} above the tee envelope. A separate opening and continued vent are required.`,
    ],
  } as const;
  const [title, detail] =
    !a.exportable || local ? messages[why] : [label, reason];
  const tone = !a.exportable
    ? "wood"
    : local
      ? open
        ? "allowance"
        : "wood"
      : excluded
        ? "wood"
        : "allowance";
  get("result").className = tone;
  get("result").innerHTML = `<h2>${title}</h2><p>${detail}</p>`;
  write(
    "source",
    (site.section.source === "job" ? "Local job" : "Example") +
      " · ¼″ per foot",
  );
  write("readout", title);
  get("readout").dataset.tone = tone === "wood" ? "bad" : "warn";
  write("stationLabel", inch(t.arm, 4));
  f("arm").disabled = !!held;
  write(
    "span",
    local
      ? `Tee placement screen ${inch(v.first)}–${inch(v.last)}. The projected arm spans ${inch(v.weir[0])}–${inch(v.weir[1])}.`
      : "The drawing follows the tap. The bound covers every tap along this straight feed.",
  );
  get("localOnly").hidden = !local;
  get("diagnostic").hidden = local;
  ledger(
    "metrics",
    strict
      ? [
          ["Floor reach deficit", inch(Math.max(b.floor, 0))],
          ["To stack axis at floor", inch(Math.max(b.stack, 0))],
          ["Still short at rim + 6″", inch(Math.max(b.rim, 0))],
        ]
      : [
          ["Max depth at wall", inch(b.returnDepth)],
          ["Hub center needs", inch(b.returnDepth + b.hubShort)],
        ],
  );
  write(
    "explain",
    strict
      ? "This assumes a continuous rise at least equal to the horizontal travel. Try New riser for a separate opening near the shower."
      : "This is an optimistic depth bound for a 2″ quarter bend. A low vent needs a separate decision about grade, fitting type and permission.",
  );
  const w = pin?.allowance;
  write(
    "lock",
    !pin
      ? `The trial 2⅛″ opening follows the vent. Hold it and switch the 326 offset to try the opposite hand.`
      : (held?.pipe ? "Hole and both pipe ends held. " : "Hole held. ") +
          (w
            ? `Allowance window ${inch(w.lo, 5)}–${inch(w.hi, 5)} from the trap stop.`
            : "No station clears the allowance here."),
  );
  write(
    "pinNote",
    local
      ? `Vent center ${inch(v.point.z)} from wall datum. Hole center ${inch(v.aperture.bore.center.z)}. Radial gap ${inch(v.aperture.radialGap, 4)}.`
      : "",
  );
  write("pitchValue", inch(a.settings.pitch) + "/ft");
  write("stationValue", inch(a.base.trial.q.pastEnd));
  write(
    "limits",
    `${site.section.limits.smallBends ? "" : "Requires 22½° bends, currently off. "}Assumes an open end bay, no header, a 1¼″ trap radius and an unobstructed side bay. ${local ? "The new riser is a separate site change." : "Unverified pipe and vent space."}`,
  );
  ledger("cuts", [
    ["Arm cut", inch(v.cuts[0])],
    ["Feed after tee", inch(v.cuts[1])],
    ["Riser to open end", inch(v.cuts[2])],
  ]);
  buttons("[data-lens]").forEach((b) => {
    press(b, lens === b.dataset.lens);
    b.disabled = !local && ["rise", "bore"].includes(b.dataset.lens!);
  });
  buttons("[data-mode]").forEach((b) => press(b, b.dataset.mode === mode));
  buttons("[data-lock]").forEach((b) => {
    const k = b.dataset.lock;
    press(
      b,
      k === "pipe" ? !!held?.pipe : k === "hole" ? !!held && !held.pipe : false,
    );
    b.disabled = k === "none" ? !held : !!held || !open;
  });
  get("save").hidden = !local || !open;
  press(get("wood"), wood);
  press(get("tags"), tags);
  stage.draw(a.base, lens, wood, tags, move, a, { trial: v, held, mode });
}
buttons("[data-lens]").forEach(
  (b) => (b.onclick = () => focus(b.dataset.lens as Lens)),
);
buttons("[data-mode]").forEach(
  (b) =>
    (b.onclick = () => {
      mode = b.dataset.mode as VentView["mode"];
      focus(mode === "local" ? "rise" : "wall");
    }),
);
buttons("[data-lock]").forEach(
  (b) =>
    (b.onclick = () => {
      const k = b.dataset.lock;
      held = k === "none" ? undefined : holdVent(result().trial, k === "pipe");
      render(true);
    }),
);
get("save").onclick = () => {
  const { a, trial: v } = result();
  if (mode !== "local" || !["allowance", "local"].includes(v.result)) return;
  const data = {
    scope:
      "Separate proposed opening and incomplete vent. 401 proxy only. Confirm the fitting selection, permission, vent and actual clearances.",
    drain: plumbPacket(a),
    tap: v.tap,
    opening: v.aperture.bore,
    held,
    teeCuts: v.cuts,
    terminal: v.end,
  };
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  link.download = "Reach-local-rise.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
f("hand").onchange = () => {
  hand = +f("hand").value as Hand;
  render(true);
};
f("reference").onchange = () => render(true);
f("station").oninput = () => render(lens === "joint");
f("pitch").oninput = () => render(true);
f("arm").oninput = () => render(true);
get("wood").onclick = () => {
  wood = !wood;
  render();
};
get("tags").onclick = () => {
  tags = !tags;
  render();
};
get("plus").onclick = () => stage.zoom(1.35);
get("minus").onclick = () => stage.zoom(1 / 1.35);
function reset() {
  mode = "wall";
  held = undefined;
  hand = 1;
  wood = true;
  tags = true;
  f("hand").value = "1";
  f("reference").value = "table";
  f("arm").value = "24";
  f("station").value = "50";
  f("pitch").value = ".5";
  focus("wall");
}
get("reset").onclick = reset;
let token = 0;
get("restore").onclick = () => {
  token++;
  deck = 0.75;
  required = 0;
  site = demo();
  wall = exampleWall;
  f("file").value = "";
  write("message", "");
  reset();
};
f("file").onchange = async () => {
  const file = f("file").files?.[0];
  if (!file) return;
  const id = ++token;
  try {
    const data = JSON.parse(await file.text());
    if (id !== token) return;
    const r = receiverFromJob(data),
      w = readWall(data.job);
    const d =
      Number(data.job.subfloorLayerIn) * Number(data.job.subfloorLayers);
    const req = Number(data.job.constraints?.trapBottomClearanceIn ?? 0);
    if (!(
      d > 0 &&
      d <= 6 &&
      req >= 0 &&
      req < r.section.joistDepth &&
      data.job.material === "ABS" &&
      +data.job.drainSize === 3 &&
      r.section.grade === 0.25 &&
      r.main.sign === 1
    ))
      throw Error("Use a supported ABS section and an outbound main.");
    for (const side of [-1, 1] as const)
      localVent(plumb(r, { ...initial, side, deck: d, required: req }), {
        wall: w,
        hole: 2.125,
        arm: 24,
      });
    site = r;
    wall = w;
    deck = d;
    required = req;
    write("message", "");
    reset();
  } catch (e) {
    if (id === token)
      write(
        "message",
        "Previous section retained. " +
          (e instanceof Error ? e.message : "Check file."),
      );
  }
};
reset();
if (new URLSearchParams(location.search).get("case") === "local") {
  mode = "local";
  focus("rise");
}
