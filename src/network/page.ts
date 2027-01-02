import { staging, shortage } from "./feed";
import { viewport } from "./scene";
import { samples, run, type Packet, type Sample } from "./run";
import { bathroom, customRoom } from "./bath";
import { collector, obstruction, offset, crossing } from "./sites";
import { dist } from "../geom";
import { hubDepth } from "../route-fit";
import type { Vec3 } from "../types";
import type { Result } from "./model";
import type { Variant } from "../forecast/rooms";

type Intro = { name: string; title: string; story: string; kind?: string };
type Extra = Intro & { packet: Packet; group: string; head: string };
const extras: Record<string, Extra> =
  (window as Window & { localEvidence?: Record<string, Extra> })
    .localEvidence ?? {};
const info: Record<string, Intro> = {
  design: {
    name: "Design",
    title: "From fixtures to a shared drain",
    story:
      "Choose fixture locations, then compare the paths to one vertical stack.",
  },
  side: {
    name: "Side wall",
    title: "One stack, two fixtures",
    story:
      "The lavatory drain turns along the walls above the floor. A separate vent rises back to the stack. The toilet stays in its joist bay.",
  },
  swap: {
    name: "Swap",
    title: "Can the toilet cross the room?",
    story:
      "Only the lavatory is connected. The closet and stack lie on opposite sides of a continuous joist. No 3″ drilling, end run or route below the floor is allowed.",
  },
  opposite: {
    name: "Opposite wall",
    title: "The corner sets the limit",
    story:
      "The closest drain trial overlaps a corner stud. Change the first side stud to 8″ to test the same 16″ spacing with a different starting position.",
  },
  phase: {
    name: "Opposite wall",
    title: "Same spacing, different first stud",
    story:
      "This sensitivity changes only the side-wall stud positions. The long perimeter run now has a drain and a dry vent. Confirm actual locations.",
  },
  collector: {
    name: "Four inlets",
    title: "Where should the branches meet?",
    story:
      "B and C can share a branch. Compare separate wyes, then put a pad in the shorter path. Length is a proxy for cost, not a price.",
  },
  post: {
    name: "Four inlets",
    title: "Blocking changes the preferred order",
    story:
      "The pad blocks the shared branch. Separate wyes avoid the conflict. The outlet and the four sources stay fixed.",
  },
  offset: {
    name: "Overshoot",
    title: "Turn past the target and back",
    story:
      "Both end pipes point down. A first angled link needs more sideways travel than the offset. The trial requires ¼″ between hub mouths.",
  },
  pair: {
    name: "Overshoot",
    title: "Room for two elbows",
    story:
      "Move the outlet farther sideways and two elbows can connect the same vertical axes. The first and last pipe remain plumb.",
  },
  joists: {
    name: "Joists",
    title: "Through both faces of each joist",
    story:
      "The proposed round bores include the tilted pipe and its drift through 1½″ of wood. A structural check is still required.",
  },
  limit: {
    name: "Work limit",
    title: "What does a search miss mean?",
    story:
      "This is the four-inlet problem with a one-path budget. Restore the budget to see the routes the first pass skipped.",
  },
  tight: {
    name: "Missed route",
    title: "Can a tighter search recover it?",
    story:
      "With a 15° roll step the search connects only two inlets. Switch to 2° to try the same terminals and work budget.",
  },
  refine: {
    name: "Missed route",
    title: "Same endpoints, smaller angular steps",
    story:
      "Two 22½° bends now join A into the main. The 15° pass missed a real solution. The finer pass still has a work limit.",
  },
  ...extras,
};
const $ = (id: string) => document.getElementById(id)!;
const num = (x: number) => String(+x.toFixed(3));
const inch = (x: number) => num(x) + "″";
const point = (p: Vec3) => [p.x, p.y, p.z].map(num).join(" / ");
const names = [
  "design",
  "side",
  "swap",
  "opposite",
  "collector",
  "offset",
  "joists",
  "limit",
  "tight",
  ...Object.keys(extras).filter((k) => extras[k].group === k),
];
const group = (k: string) =>
  extras[k]?.group ??
  (
    {
      refine: "tight",
      phase: "opposite",
      post: "collector",
      pair: "offset",
    } as Record<string, string>
  )[k] ??
  k;
const tabs = ["Sections", "Fittings", "Bores", "Feed", "Terminals"] as const;
type Tab = (typeof tabs)[number];
let packet: Packet,
  code = "",
  tab: Tab = "Sections",
  selected = -1,
  choice = 0,
  runId = 0;
type Item = {
  r?: Result;
  title: string;
  state: "candidate" | "partial" | "rejected" | "open";
};
let choices: Item[] = [];
const cached = new Map<string, Packet>();
const scene = viewport($("stage"), (ref) => chooseRow(ref.tab, ref.index));
const preset = (id: string) => (Object.hasOwn(info, id) ? id : "side");
function button(
  parent: HTMLElement,
  label: string,
  key: string,
  current: boolean,
  onClick: () => void,
) {
  const b = document.createElement("button");
  b.textContent = label;
  b.setAttribute("aria-pressed", String(current));
  b.dataset.key = key;
  b.onclick = onClick;
  parent.appendChild(b);
}
function options(
  label: string,
  id: string,
  entries: string[],
  index: number,
  select: (v: number) => void,
) {
  const box = document.createElement("label");
  box.append(label);
  const menu = document.createElement("select");
  menu.id = id;
  entries.forEach((e, i) => menu.add(new Option(e, String(i))));
  menu.selectedIndex = index;
  menu.onchange = () => select(menu.selectedIndex);
  box.appendChild(menu);
  $("settings").appendChild(box);
}
const editor = $("editor") as HTMLFormElement;
function solveInput() {
  const values = [
    "wall",
    "origin",
    "wcX",
    "wcZ",
    "station",
    "drill",
    "outlet",
  ].map((k) => ($(k) as HTMLInputElement).value);
  const [k, phase, x, z, lav, bore, destination] = values;
  return load("design", values.join("/"), () =>
    run(
      "design",
      customRoom(
        k as Variant,
        +phase,
        +x,
        +z,
        +lav,
        bore === "yes",
        destination === "upper",
      ),
    ),
  );
}
editor.oninput = () => {
  $("pending").hidden = false;
  ($("save") as HTMLButtonElement).disabled = true;
};
editor.onsubmit = (e) => {
  e.preventDefault();
  solveInput();
};
$("resetLayout").onclick = () => {
  editor.reset();
  load("design");
};
function settings() {
  editor.hidden = code !== "design";
  if (!editor.hidden) editor.reset();
  const base = group(code);
  $("cases").replaceChildren();
  $("settings").replaceChildren();
  for (const k of names)
    button($("cases"), info[k].name, k, k === base, () => load(k));
  if (extras[code]) {
    const keys = Object.keys(extras).filter((k) => group(k) === base);
    options(
      "Input",
      "source",
      keys.map((k) => extras[k].head),
      keys.indexOf(code),
      (i) => load(keys[i]),
    );
  } else if (base === "tight") {
    options(
      "Roll step",
      "resolution",
      ["15°", "2°"],
      code === "refine" ? 1 : 0,
      (i) => load(i ? "refine" : "tight"),
    );
  } else if (base === "opposite") {
    options(
      "First side stud",
      "phase",
      ["12″ from front", "8″ from front"],
      code === "phase" ? 1 : 0,
      (i) => load(i ? "phase" : "opposite"),
    );
  } else if (base === "collector") {
    options(
      "Blocking",
      "pad",
      ["None", "Add pad"],
      code === "post" ? 1 : 0,
      (i) => load(i ? "post" : "collector"),
    );
    options("Inlet A", "load", ["32 DFU", "28 DFU", "36 DFU"], 0, (i) =>
      load(code, "load" + i, () => {
        const s = code === "post" ? obstruction() : collector();
        s.sources[0].dfu = [32, 28, 36][i];
        return run(code, s, { maxBends: 0 });
      }),
    );
  } else if (base === "offset") {
    options(
      "Offset",
      "spread",
      ["¼″", "1″", "2″", "3″"],
      code === "pair" ? 2 : 0,
      (i) =>
        load(i > 1 ? "pair" : "offset", "x" + i, () =>
          run("offset", offset([0.25, 1, 2, 3][i])),
        ),
    );
  } else if (base === "joists") {
    options("Pipe", "diameter", ["1½″", "2″", "3″"], 1, (i) =>
      load(code, "pipe" + i, () =>
        run(code, crossing(([1.5, 2, 3] as const)[i]), { maxBends: 0 }),
      ),
    );
  } else if (base === "limit") {
    button($("settings"), "Restore search budget", "restore", false, () =>
      load("collector"),
    );
  } else if (base === "side") {
    options("Stud bores", "bore", ["Propose", "No new holes"], 0, (i) =>
      load(code, "holes" + i, () => {
        const s = bathroom(code as Variant);
        s.studBores = !i;
        return run(code, s);
      }),
    );
  }
}
async function load(id: string, variant = "", custom?: () => Packet) {
  const seq = ++runId;
  $("pending").hidden = true;
  code = id;
  if (!custom) settings();
  $("src").textContent =
    extras[code]?.kind ?? "Synthetic fixture study  /  ABS";
  $("title").textContent = info[id].title;
  $("wait").hidden = false;
  $("wait").textContent = "Searching the layout…";
  ($("save") as HTMLButtonElement).disabled = true;
  for (const el of [
    "choices",
    "status",
    "cautions",
    "inspect",
    "metrics",
    "table",
    "method",
    "tabs",
  ])
    $(el).replaceChildren();
  if (location.protocol.startsWith("http"))
    history.replaceState(null, "", "?case=" + id);
  await new Promise((r) => setTimeout(r, 48));
  if (seq !== runId) return;
  try {
    const key = id + variant;
    packet =
      cached.get(key) ??
      (custom ? custom() : (extras[id]?.packet ?? samples[id as Sample]()));
    cached.set(key, packet);
    const r = packet.result;
    choices = r.solutions.map((q, i) => ({
      r: q,
      title: labelFor(q, i),
      state: "candidate",
    }));
    if (r.partial)
      choices.push({
        r: r.partial,
        title: "Connected portion",
        state: "partial",
      });
    for (const q of r.rejected.slice(0, 3))
      choices.push({ r: q, title: "Rejected trial", state: "rejected" });
    if (!choices.length)
      choices.push({ title: "Terminals only", state: "open" });
    if (code === "design")
      choices.sort((a, b) => {
        const rank = (c: Item) =>
          c.state !== "candidate"
            ? 1000
            : c.r!.warnings.includes("Trap tee vent remains open")
              ? 500
              : c.r!.strokes.some((s) => s.blocked.length)
                ? 200 + c.r!.pieces
                : c.r!.pieces;
        return rank(a) - rank(b);
      });
    const first =
      group(id) === "opposite" && !r.solutions.length
        ? choices.findIndex((c) => c.state === "rejected")
        : 0;
    tab = "Sections";
    show(Math.max(first, 0), true);
    ($("save") as HTMLButtonElement).disabled = !$("pending").hidden;
    $("wait").hidden = true;
  } catch (e) {
    $("wait").textContent = "Could not display this case. " + String(e);
    console.error(e);
  }
}
function labelFor(q: Result, i: number) {
  if (code === "design") {
    const branch = q.joins.some((j) => j.parent === "WC");
    return (
      (q.warnings.includes("Trap tee vent remains open")
        ? "Drain only"
        : branch
          ? "Floor wye"
          : "Wall route") +
      " · " +
      q.pieces +
      " parts"
    );
  }
  if (group(code) === "collector")
    return (
      (q.joins.some((j) => j.parent !== "A") ? "Shared" : "Separate") +
      " · " +
      q.pieces +
      " parts"
    );
  if (q.warnings.includes("Trap tee vent remains open")) return "Drain only";
  if (q.legs.some((l) => l.run === "Vent")) return "Drain + vent";
  if (group(code) === "offset")
    return q.bends.map((b) => b.angle + "°").join(" / ");
  return "Option " + (i + 1) + " · " + q.pieces + " parts";
}
function show(index: number, reset = false) {
  choice = index;
  selected = -1;
  const { site, result: r } = packet,
    { r: q, state } = choices[index];
  scene.show(site, q, r.blocked, reset);
  if (reset)
    document
      .querySelectorAll<HTMLButtonElement>("[data-view]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.view === "orbit")),
      );
  const open = state !== "candidate",
    blocked = r.blocked.length > 0,
    partial = state === "partial";
  let verdict = blocked
    ? "Excluded under stated limits"
    : partial
      ? "Partial network"
      : state === "rejected"
        ? "Rejected trial"
        : state === "open"
          ? "Unresolved"
          : q?.warnings.length
            ? "Conditional layout"
            : "Geometry passes";
  const connected = site.sources
    .filter((p) => q?.legs.some((l) => l.from === p.id))
    .filter((p) => p.fixture !== "stack");
  const total = site.sources.filter((p) => p.fixture !== "stack").length;
  const closed = q?.warnings.includes("Trap tee vent remains open")
    ? " · vent open"
    : "";
  let heading =
    open && !r.solutions.length
      ? "No complete route returned"
      : state === "rejected"
        ? "Clearance check failed"
        : connected.length + " of " + total + " inlets connected" + closed;
  if (state === "rejected" && blocked) verdict = "Excluded under stated limits";
  let story = info[code].story;
  if (code === "design") {
    const branch = q?.joins.some((j) => j.parent === "WC");
    const other = choices.find(
      (c) =>
        c.state === "candidate" &&
        !c.r?.warnings.includes("Trap tee vent remains open") &&
        c.r?.joins.some((j) => j.parent === "WC") !== branch,
    );
    if (open)
      story =
        "No complete route passed the selected menu. Check unconnected terminals and framing. A different fitting or connection order could change the result.";
    else if (other?.r && q) {
      const count = Math.abs(q.pieces - other.r.pieces),
        delta = Math.abs(q.length - other.r.length);
      story =
        (branch
          ? "A wye joins the lavatory to the closet drain. Check the joist bore."
          : "This layout keeps the lavatory drain above the joists.") +
        " The two options differ by " +
        count +
        " fittings and " +
        inch(delta) +
        " of centerline.";
    } else
      story = branch
        ? "A reducing wye lets the lavatory share the closet drain. Confirm the wet vent arrangement and any proposed bores."
        : "The lavatory connects at the stack. Confirm stud holes, venting and clearance at the corners.";
  }
  if (!r.solutions.length && code === "side")
    story =
      "The selected bore policy removes all of the wall routes on this menu. The joist and vent constraints remain active.";
  if (group(code) === "collector" && !r.solutions.length)
    story =
      "Inlet A already exceeds the model’s 35 DFU limit for a 3″ horizontal pipe. A downstream increase cannot repair the inlet.";
  if (group(code) === "joists" && !r.solutions.length)
    story =
      "A bore for a 3″ pipe is outside the permitted drilling policy. The straight trial crosses the joists.";
  if (group(code) === "offset" && q)
    story =
      q.bends.length === 2
        ? "Two elbows connect the selected vertical axes. No lateral overshoot is needed."
        : "The intermediate turn reaches X = " +
          inch(q.bends[1].at.x) +
          " before returning to X = " +
          inch(site.out.point.x) +
          ". Each hub pair needs ¼″ clear.";
  if (
    q &&
    state === "candidate" &&
    q.warnings.includes("Trap tee vent remains open")
  )
    story =
      "This shorter drain connects the fixtures but leaves the top of the trap tee open. Select Drain + vent for the return.";
  if (state === "rejected" && r.solutions.length)
    story =
      "The highlighted trial fails the model. Select a connected option to see what changes.";
  if (site.ventOut && q && q.legs.some((l) => l.to === site.ventOut!.id)) {
    story =
      "A separate plumb vent can end 60″ above the floor at the assumed upper connection. This changes the available endpoints. Confirm it exists and can continue.";
  }
  if (code === "collector" && q && state === "candidate")
    story = q.joins.some((j) => j.parent !== "A")
      ? "B and C share a branch. Compare separate wyes, then put a pad in the shorter path. Length is a proxy for cost."
      : "Each branch joins the main separately. Compare the shared option at the same inlet locations.";
  $("status").innerHTML =
    '<span class="' +
    (blocked || state === "rejected"
      ? "red"
      : open || q?.warnings.length
        ? "amber"
        : "") +
    '">' +
    verdict +
    "</span><h2>" +
    heading +
    "</h2><p>" +
    story +
    "</p>";
  if (r.blocked.length)
    $("status").innerHTML += "<p>" + r.blocked.join(" ") + "</p>";
  if (!r.solutions.length && q && state === "partial")
    $("status").innerHTML +=
      '<p class="quiet">Showing ' +
      connected.length +
      " of " +
      total +
      " inputs. Red terminals are open.</p>";
  if (q && state === "rejected")
    $("status").innerHTML +=
      '<p class="quiet">Showing a failed layout for diagnosis only.</p>';
  const metrics = [
    ["Fittings", q?.pieces ?? "—"],
    ["Centerline", q ? (q.length / 12).toFixed(2) + "′" : "—"],
    ["Bores", q?.bores.length ?? "—"],
  ];
  $("metrics").innerHTML = metrics
    .map(([k, v]) => "<div><b>" + v + "</b><small>" + k + "</small></div>")
    .join("");
  $("choices").replaceChildren();
  for (const [i, c] of choices.entries()) {
    const b = document.createElement("button");
    b.className = "choice";
    b.setAttribute("aria-pressed", String(i === index));
    b.innerHTML =
      "<strong>" +
      c.title +
      "</strong><em>" +
      (c.r ? inch(c.r.length) : "—") +
      "</em>";
    b.onclick = () => show(i);
    $("choices").appendChild(b);
    if (i === index) b.classList.add("selected");
  }
  const view = $("choices"),
    sel = view.querySelector<HTMLElement>(".selected");
  if (sel)
    view.scrollTop +=
      sel.getBoundingClientRect().top - view.getBoundingClientRect().top - 50;
  const issues = [...(q?.warnings ?? []), ...r.notes];
  const feed = q ? staging(site, q) : [];
  const tight = feed.filter((m) => shortage(m) > 1e-6);
  if (tight.length)
    issues.unshift(
      tight.length +
        " of " +
        feed.length +
        " cuts need another feed method. See Feed for clear lengths.",
    );
  else if (feed.length)
    issues.unshift(
      "Straight feed clears framing for " +
        feed.length +
        " cut(s). Check assembly order.",
    );
  if (site.ventOut && q && !q.legs.some((l) => l.to === site.ventOut!.id))
    issues.unshift("Separate vent terminal is unconnected");
  $("cautions").innerHTML =
    '<div class="k">Check before use</div>' +
    (q?.conflicts ?? [])
      .map((m) => '<p class="issue fail">' + m + "</p>")
      .join("") +
    issues.map((m) => '<p class="issue">' + m + "</p>").join("") +
    (issues.length || q?.conflicts.length
      ? ""
      : "<p>Trial geometry only. Confirm actual fitting bodies and installation order.</p>");
  const s = r.stats;
  $("method").innerHTML =
    "<p>" +
    s.paths +
    " generated paths · " +
    s.assemblies +
    " sized assemblies · " +
    s.orders +
    " complete connection orders tried · " +
    s.pruned +
    " pruning events or discarded states" +
    (s.budget ? " · work budget reached" : "") +
    ".</p><p>Read elevations in inches from each case’s own datum. Grade is fall per horizontal foot. Vent grades run back toward the trap tee. Cut totals include modeled insertions at the listed fittings, with open boundary connections excluded.</p><p>" +
    (site.floor && site.sources.some((p) => p.fixture === "stack")
      ? "The wall menu tries fixture offsets, pitches at ¼″ per foot, depth choices, perimeter paths and an overhead return at least 6″ above the assumed rim. 3½″ walls, 9¼″ joists and 16″ spacing. Stack chase and deck openings need confirmation. A nominal turn can differ by up to 1.194°. No joint play is assumed."
      : "Directed search samples up to " +
        (packet.options.maxBends ?? 3) +
        " turns on the first run and up to " +
        Math.min(packet.options.maxBends ?? 3, 2) +
        " on incoming branches. Loads are horizontal DFU screens. Missing loads leave sizing unverified.") +
    "</p><p>Design puts connected vents and clear individual strokes first, then counts fittings. Other cases rank conflicts, cautions, fittings, bores and centerline. The room view prioritizes a connected vent. Shaded shells add ¼″ radially to pipe radius at hubs. Seating checks move one fitting toward its outlet, with downstream parts present. Hand access and complete assembly sequence remain untested.</p>";
  chooseRow(q ? tab : "Terminals", -1);
}
function data(t: Tab) {
  const { site } = packet,
    q = choices[choice].r;
  const legs = q?.legs ?? [];
  const rows: string[][] = [];
  let headers: string[] = [];
  if (t === "Sections") {
    headers = [
      "From → to",
      "Size",
      "Start Y",
      "End Y",
      "Fall / ft",
      "DFU",
      "Exposed",
      "Cut*",
    ];
    for (const l of legs) {
      const pitch =
        l.grade === null
          ? "Plumb"
          : l.vent
            ? "Vent " + inch(Math.abs(l.grade))
            : inch(l.grade);
      const faces =
        Number(l.start > 0 || l.from === "Vent") + Number(l.end > 0);
      rows.push([
        l.from + " → " + l.to,
        inch(l.size),
        inch(l.a.y),
        inch(l.b.y),
        pitch,
        l.vent
          ? "—"
          : q!.warnings.some((s) => s.startsWith("Loads unknown"))
            ? "?"
            : String(l.dfu),
        inch(l.exposed),
        inch(l.exposed + faces * hubDepth[l.size]),
      ]);
    }
  } else if (t === "Fittings") {
    headers = [
      "Part",
      "At",
      "Nominal",
      "Function",
      "X / Y / Z",
      "Seat travel",
      "Movement",
    ];
    if (q) {
      const parts: [string, string, string, string, Vec3][] = [
        ...q.bends.map(
          (b) =>
            [
              b.part,
              b.id,
              inch(b.size),
              b.trap ? "Trap tee" : b.angle + "° bend",
              b.at,
            ] as [string, string, string, string, Vec3],
        ),
        ...q.joins.map(
          (j) =>
            [
              j.part,
              "@" + j.child,
              j.sizes,
              j.inverted ? "Vent tee" : j.tee ? "Drain tee" : "Wye",
              j.point,
            ] as [string, string, string, string, Vec3],
        ),
        ...q.increasers.map(
          (i) =>
            [
              i.part,
              "@@" + i.from,
              i.before + "→" + i.after,
              "Increaser",
              i.point,
            ] as [string, string, string, string, Vec3],
        ),
      ];
      for (const [part, node, size, fn, p] of parts) {
        const motion = q.strokes.find((m) => m.node === node)!;
        rows.push([
          "#" + part,
          node,
          size,
          fn,
          point(p),
          inch(motion.travel),
          motion.blocked.length
            ? "Check " + motion.blocked.join(", ")
            : "Clear in trial",
        ]);
      }
    }
  } else if (t === "Feed") {
    headers = [
      "Section",
      "Members",
      "Cut",
      "From start",
      "From end",
      "Extra needed",
      "Stops",
    ];
    if (q)
      for (const f of staging(site, q)) {
        const l = q.legs[f.leg];
        rows.push([
          l.from + " → " + l.to,
          f.openings.join(", "),
          inch(f.cut),
          inch(f.fromStart),
          inch(f.fromEnd),
          shortage(f) > 1e-6 ? inch(shortage(f)) : "Clear",
          f.startStop + " / " + f.endStop,
        ]);
      }
  } else if (t === "Bores") {
    headers = [
      "Member",
      "Center X / Y / Z",
      "Diameter",
      "Least margin",
      "Direction",
    ];
    for (const b of q?.bores ?? [])
      rows.push([
        b.wood,
        point(b.at),
        inch(b.diameter),
        inch(b.reserve),
        point(b.axis),
      ]);
  } else {
    headers = ["Terminal", "Service", "X / Y / Z", "Size", "Direction", "DFU"];
    for (const p of [
      ...site.sources,
      site.out,
      ...(site.ventOut ? [site.ventOut] : []),
    ]) {
      const s = site.sources.find((s) => s.id === p.id);
      rows.push([
        p.id,
        s
          ? (s.fixture ?? (s.vent ? "Vent trial" : "Drain"))
          : p.id === site.ventOut?.id
            ? "Vent boundary"
            : "Receiver",
        point(p.point),
        inch(p.size),
        p.axis ? point(p.axis) : "Free",
        String(s?.dfu ?? "—"),
      ]);
    }
  }
  return { headers, rows };
}
function chooseRow(t: Tab, index: number) {
  tab = t;
  selected = index;
  const { headers, rows } = data(t);
  const q = choices[choice].r;
  $("tabs").replaceChildren();
  for (const k of tabs)
    button($("tabs"), k, k, k === t, () => chooseRow(k, -1));
  $("table").innerHTML =
    "<thead><tr>" +
    headers.map((h) => "<th>" + h + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        (row, i) =>
          '<tr data-index="' +
          i +
          '" class="' +
          (i === selected ? "current" : "") +
          '"><td><button>' +
          row[0] +
          "</button></td>" +
          row
            .slice(1)
            .map((c) => "<td>" + c + "</td>")
            .join("") +
          "</tr>",
      )
      .join("") +
    (rows.length
      ? ""
      : '<tr><td colspan="' +
        headers.length +
        '">None in this view</td></tr>') +
    "</tbody>";
  for (const row of Array.from(
    document.querySelectorAll<HTMLTableRowElement>("tr[data-index]"),
  ))
    row.onclick = () => chooseRow(t, +row.dataset.index!);
  ($("focus") as HTMLButtonElement).disabled = index < 0;
  scene.select(
    index < 0
      ? undefined
      : t === "Feed"
        ? { tab: "Sections", index: staging(packet.site, q!)[index].leg }
        : { tab: t, index },
  );
  let head = "Select a pipe or a schedule row",
    body = q
      ? "Shortest exposed section " +
        inch(q.space) +
        " · estimated cuts " +
        inch(q.cutLength) +
        ". Excludes terminal allowances."
      : "Use Terminals to inspect the required endpoints.";
  if (t === "Feed") {
    head = "Straight feed before fittings";
    body =
      "Checks whether a whole loose cut can slide along its axis through the bores from either side. Room edges are closed. Open framing, splices or another sequence may help.";
  }
  if (index >= 0 && rows[index]) {
    head = rows[index][0];
    body = rows[index]
      .slice(1)
      .map((e, j) => headers[j + 1] + " " + e)
      .join(" · ");
    if (t === "Sections") {
      const l = q!.legs[index];
      head += "  ·  " + inch(dist(l.a, l.b)) + " centerline";
      if (l.feeds.length) body += " · Carries " + l.feeds.join(" + ");
    }
  } else if (
    group(code) === "collector" &&
    q &&
    packet.result.solutions.length
  ) {
    const alt = packet.result.solutions.find(
      (r) => r.order !== q.order && r.pieces === q.pieces,
    );
    if (alt) {
      head = q.joins.some((j) => j.parent !== "A")
        ? "Shared inlet branch"
        : "Separate connections";
      body =
        "This order uses " +
        inch(Math.abs(q.length - alt.length)) +
        (alt.length > q.length ? " less" : " more") +
        " centerline than the other " +
        q.pieces +
        "-fitting order. Select a part to inspect it.";
    }
  }
  $("inspect").innerHTML = "<h3>" + head + "</h3><p>" + body + "</p>";
}
for (const b of Array.from(
  document.querySelectorAll<HTMLButtonElement>("[data-view]"),
))
  b.onclick = () => {
    for (const a of Array.from(
      document.querySelectorAll<HTMLButtonElement>("[data-view]"),
    ))
      a.setAttribute("aria-pressed", String(a === b));
    scene.fit(b.dataset.view!);
  };
$("focus").onclick = () => scene.focus();
const check = (id: string) => ($(id) as HTMLInputElement).checked;
for (const name of ["frame", "names", "bodies"])
  $(name).onchange = () =>
    scene.visible(check("frame"), check("names"), check("bodies"));
$("save").onclick = () => {
  const blob = new Blob(
    [
      JSON.stringify(
        {
          case: code,
          selected: choices[choice],
          feed: choices[choice].r
            ? staging(packet.site, choices[choice].r!)
            : [],
          ...packet,
        },
        null,
        2,
      ),
    ],
    { type: "application/json" },
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "Reach-" + code + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
};
load(preset(new URLSearchParams(location.search).get("case") ?? "design"));
