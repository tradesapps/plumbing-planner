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
  view.draw(q, camera, wood, tags, move, tie);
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
e("reset").onclick = () => {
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
            ...(tie ? combinedPacket(tie) : tandemPacket(q)),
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
  a.download = tie ? "reach-combined.json" : "reach-shared-main.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
};
preset(params.get("case") ?? "cross");
if (params.get("join") === "600" && other.proposal) {
  tie = other.proposal;
  paint(true);
}
