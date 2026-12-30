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
let camera: Camera = "joints",
  hold: Held = params.get("pin") === "b" ? "b" : "a",
  applied = false,
  wood = true,
  tags = true;
const calculate = () =>
  solveTandem({ a: +e("a").value, b: +e("b").value }, hold);
let t = calculate();
function focus(v: Camera) {
  camera = v;
  paint(true);
}
function paint(move = false) {
  const q = applied && t.result ? t.result : t.initial;
  const { A, B, main, kind } = q;
  const both = hold === "both",
    held = both
      ? "Both diagonals"
      : hold === "free"
        ? "Neither diagonal"
        : hold === "a"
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
    `A ${fmt(q.a)} · B ${fmt(q.b)} · ${hold === "free" ? "Free" : both ? "Both pinned" : hold.toUpperCase() + " pinned"}`;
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
      ? `B must enter first. Even the best ordered spacing is ${fmt(t.shortage)} short of ${minimum}″ within this family.${hold === "b" ? " Try pinning A instead." : ""}`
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
  press(e("wood"), wood);
  press(e("tags"), tags);
  view.draw(q, camera, wood, tags, move);
}
function update() {
  applied = false;
  t = calculate();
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
  preset("cross");
};
e("solve").onclick = () => {
  applied = !applied;
  paint(true);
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
  const q = applied && t.result ? t.result : t.initial;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify(
          {
            ...tandemPacket(q),
            pins: {
              hold,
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
  a.download = "reach-shared-main.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
};
preset(params.get("case") ?? "cross");
