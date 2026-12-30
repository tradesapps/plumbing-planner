import "../bay/style.css";
import "../bay/tags.css";
import "./join.css";
import "./end.css";
import "./vent.css";
import "./reverse.css";
import "./head.css";
import { direct } from "./direct";
import { head, headPacket, headerSite, type Hand } from "./head";
import { headScene, type Lens } from "./head-scene";
const e = (n: string) => document.getElementById(n) as HTMLInputElement;
const text = (n: string, s: string) => (e(n).textContent = s);
const pressed = (b: HTMLElement, v: boolean) =>
  b.setAttribute("aria-pressed", String(v));
const inches = (n: number) => +n.toFixed(4) + "″";
const query = new URLSearchParams(location.search).get("case");
const scene = headScene(e("space"), focus);
const lenses = Array.from(
  document.querySelectorAll<HTMLButtonElement>("[data-lens]"),
);
function section(data?: { job: Record<string, unknown> }) {
  const { site, station, allow } = headerSite(data);
  const base = direct(site, "inclined", "table", 1, 2.625);
  const middle = site.low.wall.face / 2;
  if (!base.pass || !Number.isFinite(station)) throw Error();
  for (const z of [station, 0, middle])
    for (const hand of [-1, 1] as const)
      for (const link of [1.5, 6]) {
        const q = head(base, z, hand, link);
        if (!q.hits.length || Math.abs(q.out.x) < 0.6 || q.run > 170)
          throw Error();
      }
  const enabled = !data || Number(data.job.ventSize) === 2;
  if (enabled)
    for (const z of [station, 0, middle, 1.515625, 1.984375])
      for (const hand of [-1, 1] as const)
        for (const rear of [-1, 1] as const)
          for (const link of [1.5, 6]) {
            const q = head(base, z, hand, link, 2.125, allow, {
              part: "321",
              hand: rear,
              cut: 1.5,
            });
            if (!q.hits.length || Math.abs(q.out.x) < 0.6) throw Error();
          }
  return { base, station, allow, middle, local: !!data, enabled };
}
let current = section(),
  hand: Hand = -1,
  lens: Lens = "wall",
  wood = true,
  tags = true,
  index = 0,
  id = 0;
function trial(sign = hand) {
  const { base, station, middle, allow } = current;
  const z =
    e("stationZ").value === "in"
      ? 1.515625
      : e("stationZ").value === "out"
        ? 1.984375
        : e("stationZ").value === "center"
          ? middle
          : e("stationZ").value === "face"
            ? 0
            : station;
  return head(
    base,
    z,
    sign,
    +e("link").value,
    +e("hole").value,
    allow && e("drill").checked,
    e("finish").value === "open"
      ? undefined
      : {
          hand: e("rear").value === "1" ? 1 : -1,
          part: e("finish").value === "321" ? "321" : "323",
          cut: 1.5,
        },
  );
}
function focus(v: Lens) {
  lens = v;
  draw(true);
}
function draw(move = false) {
  const q = trial(),
    other = trial(hand === 1 ? -1 : 1);
  const bad = q.status === "blocked",
    short = q.status === "allowance";
  const label = bad
    ? q.issues[0]
    : short
      ? "Extra space short"
      : "Conditional path";
  const t = q.fitting,
    mark = t?.join ?? q.end;
  e("rearChoice").hidden = !t;
  const diff = Math.abs(mark.z - current.station);
  const sub = bad
    ? [
        t && t.bend < 0
          ? "Branch envelope exceeds wall by " + inches(-t.bend) + "."
          : "",
        ...q.issues.slice(1),
      ]
        .filter(Boolean)
        .join(" · ")
    : short
      ? "Pipe clears. Add " +
        inches(-2 * q.reserve) +
        " of diameter to meet the extra ⅛″ target."
      : t
        ? "Nominal closure only. Smallest stack margin " +
          inches(Math.min(t.bend, t.barrel, t.passStud)) +
          ". Verify the actual shells."
        : "Pipe and extra diameter clear the proposed holes. The stack connection is still open.";
  const alternate =
    other.status === "blocked"
      ? other.issues[0]
      : other.status === "allowance"
        ? "Pipe clears without full allowance"
        : "Conditional path";
  e("result").className = bad ? "wood" : short ? "allowance" : "clear";
  e("result").innerHTML =
    "<h2>" +
    label +
    "</h2>" +
    (sub ? "<p>" + sub + "</p>" : "") +
    "<p>Other roll · " +
    alternate +
    "</p>";
  text("readout", label);
  e("readout").dataset.tone = bad ? "bad" : short ? "warn" : "ok";
  text("source", (current.local ? "Local section" : "Example") + " · 1½″ ABS");
  text(
    "stamp",
    diff < 1e-8
      ? "Original stack mark · both pipe ends held"
      : "Stack mark moved " + inches(diff) + " · both pipe ends held",
  );
  const gap = (n: number) => (n < 0 ? inches(-n) + " short" : inches(n));
  e("metrics").innerHTML = [
    ["Bend to wall limit", gap(q.edge), q.edge < 0],
    ["Bend to stud", gap(q.studGap), q.studGap < 0],
    ["Pipe to wall limit", gap(q.wallGap), q.wallGap < 0],
    ["Side step", inches(q.offset), false],
    [t ? "Straight cut" : "Run to mark", inches(q.run), false],
    ...(t
      ? [
          ["Branch to wall", gap(t.bend), t.bend < 0],
          ["601 barrel to wall", gap(t.barrel), t.barrel < 0],
          ["Stack turn to stud", gap(t.passStud), t.passStud < 0],
          ["Wye height", inches(mark.y - q.base.h.settings.deck), false],
        ]
      : [["Open end height", inches(q.end.y - q.base.h.settings.deck), false]]),
  ]
    .map(
      ([k, v, m]) =>
        "<span>" + k + "</span><b data-miss='" + m + "'>" + v + "</b>",
    )
    .join("");
  const h = q.hits[0];
  if (!h) throw Error("No crossed stud in this trial");
  text(
    "posts",
    inches(h.physical) +
      " for the pipe · " +
      inches(h.target) +
      " with allowance. Diameter includes oblique crossing.",
  );
  index = Math.min(index, q.hits.length - 1);
  e("marks").innerHTML = q.hits
    .map(
      (a, i) =>
        `<button data-index="${i}" aria-pressed="${i === index && lens === "post"}"><strong>${i + 1}</strong>${inches(a.height)} high · ${inches(a.p.z)} deep<span>${a.wood < 0 ? "Open edge" : inches(a.wood) + " edge"}</span></button>`,
    )
    .join("");
  e("save").hidden = bad;
  pressed(e("left"), hand === -1);
  pressed(e("right"), hand === 1);
  pressed(e("wood"), wood);
  pressed(e("tags"), tags);
  for (const b of lenses) pressed(b, b.dataset.lens === lens);
  scene.draw(q, lens, index, wood, tags, move);
}
e("finish").onchange = () => {
  index = 0;
  focus("end");
};
e("rear").onchange = () => draw();
e("marks").onclick = (ev) => {
  const b = (ev.target as HTMLElement).closest("button");
  if (b) {
    index = Number(b.dataset.index);
    focus("post");
  }
};
for (const b of lenses) b.onclick = () => focus(b.dataset.lens as Lens);
for (const n of ["link", "hole", "stationZ", "drill"])
  e(n).onchange = () => draw();
e("wood").onclick = () => {
  wood = !wood;
  draw();
};
e("tags").onclick = () => {
  tags = !tags;
  draw();
};
e("plus").onclick = () => scene.zoom(1.35);
e("minus").onclick = () => scene.zoom(1 / 1.35);
e("left").onclick = () => {
  hand = -1;
  draw();
};
e("right").onclick = () => {
  hand = 1;
  draw();
};
e("save").onclick = () => {
  const q = trial();
  if (q.status === "blocked") return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(headPacket(q), null, 2)], {
      type: "application/json",
    }),
  );
  a.download = "Reach-upper-vent.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
function init(name: string | null = null) {
  text("error", "");
  index = 0;
  wood = tags = true;
  hand = name === "turn" ? 1 : -1;
  e("finish").disabled = !current.enabled;
  e("finish").value = name === "wye" || name === "street" ? "323" : "open";
  e("rear").value = "-1";
  e("stationZ").value =
    name === "street" ? "in" : name === "face" ? "face" : "asIs";
  const options = (e("stationZ") as unknown as HTMLSelectElement).options;
  options[0].text = "As entered · " + inches(current.station);
  options[2].text = "Wall center · " + inches(current.middle);
  e("drill").checked = current.allow;
  e("drill").disabled = !current.allow;
  e("link").value = "1.5";
  e("hole").value = name === "close" ? "2" : "2.125";
  focus(
    name === "street" || name === "wye"
      ? "end"
      : name === "turn"
        ? "turn"
        : name === "face"
          ? "end"
          : name === "close"
            ? "post"
            : "wall",
  );
}
e("reset").onclick = () => {
  id++;
  e("file").value = "";
  current = section();
  init();
};
e("file").onchange = async () => {
  const file = e("file").files?.[0];
  if (!file) return;
  const key = ++id;
  try {
    const data = JSON.parse(await file.text());
    if (key !== id) return;
    if (!data?.job) throw Error();
    current = section(data);
    init();
  } catch {
    if (key === id)
      text("error", "Unsupported section. Previous placement retained.");
  }
};
init(query);
