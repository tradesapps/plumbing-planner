import "../bay/style.css";
import "../bay/tags.css";
import "./join.css";
import "./end.css";
import "./vent.css";
import "./reverse.css";
import "./head.css";
import "./studs.css";
import { direct } from "./direct";
import { headerSite } from "./head";
import { fixedPacket, tapeRows, template } from "./fixed-posts";
import { headScene, type Lens } from "./head-scene";
const seed = template(direct(headerSite().site, "inclined", "table", 1, 2.625));
const e = (n: string) => document.getElementById(n) as HTMLInputElement;
const txt = (n: string, s: string) => (e(n).textContent = s);
const pressed = (b: HTMLElement, v: boolean) =>
  b.setAttribute("aria-pressed", String(v));
const fmt = (n: number) => +n.toFixed(5) + "″";
const lenses = Array.from(
  document.querySelectorAll<HTMLButtonElement>("[data-lens]"),
);
const scene = headScene(e("space"), focus);
let index = 5,
  lens: Lens = "post",
  tags = true,
  wood = true,
  error = 3 / 32,
  slice = -1;
const trials = () => tapeRows(seed, +e("offset").value / 64, error);
const state = (v: number) => (v < 0 ? "short" : "clear");
const label = (v: number) => (v < 0 ? fmt(-v) + " short" : fmt(v) + " clear");
function focus(v: Lens) {
  lens = v;
  draw(true);
}
function draw(move = false) {
  const rows = trials(),
    a = rows[index],
    q = a.fixed;
  const bad = q.status === "blocked",
    warn = q.status === "allowance";
  const closest = bad ? a.physical : a.extra;
  const which =
    slice < 0 ? closest.i * 2 + (closest.side === "entry" ? 0 : 1) : slice;
  const i = Math.floor(which / 2),
    face = a.posts[i].pair[which % 2];
  const name = bad
    ? q.issues[0]
    : warn
      ? "Only the pipe clears"
      : "Allowance retained";
  const hint = q.issues.some((k) => k !== "Pipe hits wood")
    ? "Check the separate bend and barrel limits. "
    : "";
  txt("readout", name);
  e("readout").dataset.tone = bad ? "bad" : warn ? "warn" : "ok";
  e("result").className = bad ? "wood" : warn ? "allowance" : "clear";
  e("result").innerHTML =
    `<h2>${fmt(a.cut)} · ${name}</h2><p>${hint}Tightest pipe gap at stud ${a.physical.i + 1}, ${a.physical.side} face · ${label(a.physical.gap)}.</p>`;
  txt("by", (a.shift > 0 ? "+" : "") + fmt(a.shift));
  e("tape").innerHTML = rows
    .map(
      (r, j) =>
        `<button data-cut="${j}" data-state="${r.fixed.status}" aria-pressed="${index === j}" aria-label="${fmt(r.cut)} · ${r.fixed.status}">${j + 6}/16</button>`,
    )
    .join("");
  const pass = rows.filter((r) => r.fixed.status === "conditional").length;
  const soft = rows.filter((r) => r.fixed.status === "allowance").length;
  txt(
    "summary",
    "4″ plus the marked fraction · " +
      pass +
      " full, " +
      soft +
      " pipe only, " +
      (9 - pass - soft) +
      " blocked",
  );
  e("slices").innerHTML =
    "<span>Stud</span><span>Entry gap</span><span>Exit gap</span>" +
    a.posts
      .map(
        (post, k) =>
          "<strong>" +
          (k + 1) +
          "</strong>" +
          post.pair
            .map(
              (f, j) =>
                `<button data-slice="${k * 2 + j}" aria-pressed="${which === k * 2 + j}" data-state="${f.gap < 0 ? "blocked" : f.reserve < 0 ? "allowance" : "conditional"}">${fmt(f.gap)}</button>`,
            )
            .join(""),
      )
      .join("");
  const dx = (face.p.z - face.center.z) * 48,
    dy = (face.center.y - face.p.y) * 48;
  const angle = (Math.atan2(-q.out.y, q.out.z) * 180) / Math.PI;
  e("faceCard").innerHTML =
    `<svg viewBox="0 0 120 120" role="img" aria-label="Pipe and allowance at the selected opening"><circle cx="60" cy="60" r="51" fill="white" stroke="#995922" stroke-width="2"/>
 <g transform="translate(${60 + dx} ${60 + dy}) rotate(${angle})">
 <ellipse rx="${(48 * 1.0125) / Math.abs(q.out.x)}" ry="48.6" fill="none" stroke="#ac6a0a" stroke-dasharray="4 3"/>
 <ellipse rx="${(48 * 0.95) / Math.abs(q.out.x)}" ry="45.6" fill="#cce5e5" stroke="${face.gap < 0 ? "#c44526" : "#006653"}"/>
 <circle r="2" fill="#006653"/></g></svg><div><strong>Stud ${i + 1} · ${face.side} face</strong>
 <p data-gap="${state(face.gap)}">Pipe · ${label(face.gap)}</p><p data-gap="${state(face.reserve)}">Extra · ${label(face.reserve)}</p>
 <p>Radial margins · true scale ratio</p></div>`;
  txt(
    "newHoles",
    "With new holes · " +
      (a.fresh.status === "conditional"
        ? "full allowance"
        : a.fresh.status === "allowance"
          ? "pipe only"
          : "blocked") +
      ". Straight cut " +
      fmt(q.run) +
      ".",
  );
  e("save").hidden = bad;
  pressed(e("asDrawn"), !error);
  pressed(e("asRead"), !!error);
  pressed(e("wood"), wood);
  pressed(e("tags"), tags);
  for (const b of lenses) pressed(b, b.dataset.lens === lens);
  scene.draw(q, lens, i, wood, tags, move);
}
for (const b of lenses) b.onclick = () => focus(b.dataset.lens as Lens);
e("tape").onclick = (ev) => {
  const b = (ev.target as HTMLElement).closest("button");
  if (b) {
    index = Number(b.dataset.cut);
    slice = -1;
    draw(true);
  }
};
e("slices").onclick = (ev) => {
  const b = (ev.target as HTMLElement).closest("button");
  if (b) {
    slice = Number(b.dataset.slice);
    focus("post");
  }
};
e("offset").oninput = () => {
  slice = -1;
  draw(true);
};
e("asRead").onclick = () => {
  error = 3 / 32;
  slice = -1;
  draw(true);
};
e("asDrawn").onclick = () => {
  error = 0;
  slice = -1;
  draw(true);
};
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
e("save").onclick = () => {
  const a = trials()[index];
  if (a.fixed.status === "blocked") return;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(fixedPacket(a), null, 2)], {
      type: "application/json",
    }),
  );
  link.download = "Reach-locked-openings.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
e("reset").onclick = () => {
  tags = wood = true;
  error = 3 / 32;
  slice = -1;
  index = 5;
  e("offset").value = "0";
  focus("post");
};
draw(true);
