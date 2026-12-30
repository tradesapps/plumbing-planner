import "../bay/style.css";
import "../bay/tags.css";
import "./join.css";
import "./end.css";
import "./vent.css";
import "./reverse.css";
import { receiverFromJob } from "./receiver";
import { initial } from "./plumb";
import { exampleWall, readWall } from "./vent";
import {
  reverse,
  reverseInput,
  reverseExample,
  checkReverse,
  nearTurn,
  reversePacket,
} from "./reverse";
import { heldPanel } from "./held-panel";
import { heldTurn } from "./held-turn";
import { marginPanel } from "./margin-panel";
import { rollPanel } from "./roll-panel";
import { reverseScene, type ReverseLens } from "./reverse-scene";
const get = (id: string) => document.getElementById(id)!;
const f = (id: string) => get(id) as HTMLInputElement;
const write = (id: string, v: string) => (get(id).textContent = v);
const buttons = (sel: string) =>
  Array.from(document.querySelectorAll<HTMLButtonElement>(sel));
const press = (el: HTMLElement, yes: boolean) =>
  el.setAttribute("aria-pressed", String(yes));
const inch = (v: number, k = 3) => +v.toFixed(k) + "″";
const ledger = (id: string, a: [string, number][]) =>
  (get(id).innerHTML = a
    .map(
      ([name, v]) =>
        "<span>" +
        name +
        '</span><b data-miss="' +
        (v < 0) +
        '">' +
        inch(v, 4) +
        "</b>",
    )
    .join(""));
let r = reverseExample(),
  low = reverseInput(r, exampleWall);
let mode = "tilted",
  wood = true,
  tags = true,
  deck = 0.75,
  required = 0,
  token = 0;
let lens: ReverseLens = "bay";
const viewer = reverseScene(get("space"), focus);
let precise: number | undefined;
let span = nearTurn.span,
  tail = nearTurn.tail;
const linked = heldPanel((next, room) => {
  if (!panel.held()) return;
  span = next;
  if (room !== undefined) f("behind").value = String(room);
  if (lens === "bay") render();
  else focus("bay");
});
const panel = rollPanel(
  (angle) => {
    precise = angle;
    f("roll").value = String(angle);
    focus("bore");
  },
  () => render(),
);
const comparison = marginPanel(
  (t) => {
    if (panel.held()) return;
    const { settings, choice } = t.h;
    f("reference").value = settings.source;
    f("hand").value = String(settings.side);
    span = choice.span;
    precise = choice.roll;
    f("roll").value = String(precise);
    focus("bore");
  },
  () => {
    span = nearTurn.span;
    focus("bay");
  },
);
f("layout").onchange = () => focus("bore");
function solve() {
  const settings = {
    ...initial,
    pitch: 0.25,
    deck,
    required,
    header: mode === "closed",
    source:
      f("reference").value === "print"
        ? ("print" as const)
        : ("table" as const),
    side: f("hand").value === "1" ? (1 as const) : (-1 as const),
    fraction: +f("station").value / 100,
  };
  const anchor = panel.anchor();
  if (anchor) {
    const t = heldTurn(
      anchor,
      span,
      +f("behind").value,
      mode === "vertical" ? "square" : "angled",
      settings.fraction,
      settings.header,
    );
    tail = t.h.choice.tail;
    return t;
  }
  const layout = f("layout").value,
    x = r.section.extent.shower;
  const framing =
    r.section.source === "job" || layout === "site"
      ? low
      : {
          ...low,
          bay: {
            ...low.bay,
            studs: [x - (layout === "blocked" ? 14.8 : 15), x, x + 12.75],
          },
        };
  const result = reverse(r, settings, framing, {
    ...nearTurn,
    tail,
    span,
    roll: precise ?? +f("roll").value,
  });
  return checkReverse(
    result,
    mode === "vertical" ? "square" : "angled",
    +f("behind").value,
  );
}
function focus(l: ReverseLens) {
  lens = l;
  render(true);
}
function render(move = false) {
  const t = solve(),
    { h } = t;
  get("frames").hidden = r.section.source === "job";
  const fixed = panel.draw(t);
  comparison.draw(t, panel.held());
  linked(panel.anchor(), t);
  write("tailRead", inch(h.choice.tail, 5));
  const msgs: Record<keyof typeof t.checks, [string, string]> = {
    header: [
      "Header blocks the turn",
      "The arm and return cross the header. Restore the open end only if that space exists.",
    ],
    rear: [
      "More space needed",
      "The turn envelope extends " +
        inch(-t.rear) +
        " beyond the available space.",
    ],
    bore: [
      "Pipe overlaps the bore",
      "A vertical opening misses the tilted pipe by " +
        inch(-t.boreGap) +
        " radially. A tilted opening has to be checked separately.",
    ],
    stud: [
      "Vent reaches a stud",
      "The riser needs " +
        inch(-t.stud) +
        " more room at the stud. Try a different roll.",
    ],
    seat: [
      "Bore reaches stud seat",
      "The proposed hole extends " +
        inch(-t.studSeat) +
        " into the stud footprint.",
    ],
    edge: [
      "Bore extends past plate",
      "The opening needs " + inch(-t.edge) + " more room.",
    ],
    wall: [
      "Vent leaves wall",
      "The vent exceeds the wall face limit by " + inch(-t.wallGap) + ".",
    ],
    ventHub: [
      "Tee reaches deck",
      "The tilted lip needs " +
        inch(-h.ventTop) +
        " more space below the floor.",
    ],
    ventRise: [
      "Rise short",
      "The vent must rise at least as much as it travels in plan.",
    ],
    arm: [
      "Arm out of range",
      "The projected weir range fails the length or fall test.",
    ],
    elbow: [
      "Inlet lip reaches deck",
      "The first street bend needs " + inch(-h.lip) + " more space.",
    ],
    body: [
      "Trap outside limits",
      "The exterior envelope or ceiling clearance fails.",
    ],
    links: [
      "Pipe too short",
      "At least one cut cannot span the modeled sockets.",
    ],
    geometry: [
      "Downstream run unresolved",
      "Check the adjacent bay, the available main length and clear space at the far end.",
    ],
    first: [
      "First bay too tight",
      "The inlet assembly misses its side clearance.",
    ],
    next: [
      "Return too close to joist",
      "The next bay needs " +
        inch(-t.nextRoom) +
        " more room for the return envelope.",
    ],
    ventBay: ["Vent reaches joist", "Check the takeoff side clearance."],
    turns: [
      "Sweep clearance unresolved",
      "The modeled bend envelope overlaps an end of timber.",
    ],
    ceiling: [
      "Below the joists",
      "The drain extends " +
        inch(-t.ceiling) +
        " below the modeled ceiling plane.",
    ],
    deck: ["Turn reaches deck", "Check the operating depth below the floor."],
    shower: [
      "Shower opening too small",
      "The opening is smaller than the drain.",
    ],
  };
  const reasons = (Object.keys(msgs) as (keyof typeof msgs)[])
    .filter((k) => !t.checks[k])
    .map((k) => msgs[k]);
  const title =
    reasons[0]?.[0] ??
    (t.status === "allowance"
      ? "Extra clearance short"
      : "Conditional fit · open ends");
  const explain = reasons.length
    ? reasons.map((a) => "<p>" + a[1] + "</p>").join("")
    : "<p>The drain needs " +
      inch(t.behindNeed) +
      " behind the wall. The blue vent reaches the wall opening and ends above the assumed rim.</p>";
  get("result").innerHTML = "<h2>" + title + "</h2>" + explain;
  get("result").className = reasons.length ? "wood" : "allowance";
  write("readout", title);
  get("readout").dataset.tone = reasons.length ? "bad" : "warn";
  write(
    "source",
    (r.section.source === "job" ? "Local job" : "Example") + " · ¼″ per foot",
  );
  write("spanRead", inch(span, 5));
  write("rollValue", +h.choice.roll.toFixed(4) + "°");
  write("behindValue", inch(t.behind, 4));
  write("stationValue", inch(h.q.pastEnd));
  ledger("metrics", [
    ["Vent to stud", t.stud],
    ["Bore to plate edge", t.edge],
    ["Bore radial gap", t.boreGap],
    ["First bend to deck", h.lip],
    ["Tee to deck", h.ventTop],
  ]);
  ledger("extra", [
    ["Behind the wall", t.behindNeed],
    ["Wye beyond far end", h.q.pastEnd],
    ["Plate hole to stud seat", t.studSeat],
    ["Extra bore diameter", t.extra],
    ["Return to joist", t.nextRoom],
    ["Turn to joist limit", t.crossRoom],
    ["Pipe to ceiling limit", t.ceiling],
    ["Trap to ceiling limit", h.body.lower],
  ]);
  ledger(
    "cuts",
    t.lengths.map((x, i) => [
      [
        "Plumb inlet",
        "Trap arm",
        "Tee to turn",
        "Between sweeps",
        "Parallel return",
        "Diagonal",
        "Upstream main",
        "Downstream main",
        "Vent to open end",
      ][i],
      x,
    ]),
  );
  write(
    "limits",
    (r.section.limits.smallBends
      ? ""
      : "Requires two 22½° bends, currently off. ") +
      "New opening through deck and plate. Verify both ends, fittings and venting before relying on this layout.",
  );
  buttons("[data-lens]").forEach((el) => press(el, lens === el.dataset.lens));
  buttons("[data-case]").forEach((el) => press(el, mode === el.dataset.case));
  buttons("[data-roll]").forEach((el) =>
    press(el, h.choice.roll === Number(el.dataset.roll)),
  );
  press(get("wood"), wood);
  press(get("tags"), tags);
  get("save").hidden = !!t.fails.length || !fixed;
  if (!fixed) {
    write("readout", "Held vent moved");
    write("result", "No trial under this pin.");
  }
  viewer.draw(t, lens, wood, tags, move);
}
buttons("[data-lens]").forEach(
  (el) => (el.onclick = () => focus(el.dataset.lens as ReverseLens)),
);
buttons("[data-case]").forEach(
  (el) =>
    (el.onclick = () => {
      mode = el.dataset.case!;
      focus(mode === "closed" ? "bay" : "bore");
    }),
);
buttons("[data-roll]").forEach(
  (el) =>
    (el.onclick = () => {
      precise = undefined;
      f("roll").value = el.dataset.roll!;
      focus("bore");
    }),
);
get("wood").onclick = () => {
  wood = !wood;
  render();
};
get("tags").onclick = () => {
  tags = !tags;
  render();
};
get("plus").onclick = () => viewer.zoom(1.35);
get("minus").onclick = () => viewer.zoom(1 / 1.35);
for (const [id, key] of [
  ["station", "far"],
  ["behind", "bay"],
  ["roll", "bore"],
] as const)
  f(id).oninput = () => {
    if (id === "roll") precise = undefined;
    if (lens !== key || key === "far") focus(key);
    else render();
  };
for (const id of ["reference", "hand"]) f(id).onchange = () => render(true);
get("save").onclick = () => {
  const t = solve();
  if (t.fails.length || get("save").hidden) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(reversePacket(t), null, 2)], {
      type: "application/json",
    }),
  );
  a.download = "Reach-reverse.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
function reset() {
  panel.clear();
  comparison.reset();
  tail = nearTurn.tail;
  span = nearTurn.span;
  precise = undefined;
  f("layout").value = "site";
  token++;
  mode = "tilted";
  f("roll").value = "39";
  f("station").value = "50";
  f("behind").value = "6";
  f("hand").value = "-1";
  f("reference").value = "table";
  wood = tags = true;
  f("file").value = "";
  write("message", "");
  const demo = new URLSearchParams(location.search).get("case");
  if (
    (demo === "narrow" || demo === "reserve" || demo === "cut") &&
    r.section.source === "control"
  ) {
    f("layout").value = "narrow";
    f("roll").value = demo === "reserve" ? "37.5" : "40";
    if (demo === "reserve")
      (get("reservePanel") as HTMLDetailsElement).open = true;
    if (demo === "cut") {
      f("roll").value = "40.625";
      f("reserve").value = "0.0625";
      f("hand").value = "1";
      (get("reservePanel") as HTMLDetailsElement).open = true;
    }
    focus("bore");
  } else {
    focus("bay");
    if (demo === "hold" && r.section.source === "control") {
      get("hold").click();
      span = 8;
      f("behind").value = "5.8125";
      render();
    }
  }
}
get("reset").onclick = reset;
get("restore").onclick = () => {
  r = reverseExample();
  low = reverseInput(r, exampleWall);
  deck = 0.75;
  required = 0;
  reset();
};
f("file").onchange = async () => {
  const file = f("file").files?.[0];
  if (!file) return;
  const id = ++token;
  try {
    const data = JSON.parse(await file.text());
    if (id !== token) return;
    const site = receiverFromJob(data),
      j = data.job;
    const d = Number(j.subfloorLayerIn) * Number(j.subfloorLayers),
      req = Number(j.constraints?.trapBottomClearanceIn ?? 0);
    if (!(
      d > 0 &&
      d <= 6 &&
      req >= 0 &&
      req < site.section.joistDepth &&
      j.material === "ABS" &&
      +j.drainSize === 3
    ))
      throw Error("Check the ABS section.");
    const cl = reverseInput(site, readWall(j), j);
    for (const side of [-1, 1] as const)
      for (const source of ["table", "print"] as const)
        for (const roll of [0, 45]) {
          const t = reverse(
            site,
            { ...initial, deck: d, required: req, pitch: 0.25, side, source },
            cl,
            { ...nearTurn, roll },
          );
          if (!Number.isFinite(t.residual) || t.arm < 1 || t.feed < 1)
            throw Error("Check the available arm and main length.");
        }
    r = site;
    low = cl;
    deck = d;
    required = req;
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
