import { sidewaysMap } from "./pin-walk";
import type { Offset } from "./side-map";
import type { Session } from "./session";

export function sidePanel(
  el: HTMLElement,
  change: (offset: Offset, ticks: number) => void,
) {
  el.innerHTML =
    '<div class="sideLegend"><span>Keep piece</span><span>1/16″</span><span>Finer cut</span><span>Between marks</span><span>Miss</span></div>' +
    '<svg id="sideChart" viewBox="-4 -2 49 47" role="img" aria-label="Map across outlet direction. X to right, up toward top."><g></g>' +
    '<path d="M20.5 0v41 M0 20.5h41" stroke="white" stroke-width=".18" stroke-dasharray=".8 .45"/>' +
    '<circle r="1.04" fill="#102b38" stroke="white" stroke-width=".4"/>' +
    '<text x="-3" y="2">↑</text><text x="40" y="44">→</text><text x="10" y="44">0.005″ samples</text></svg>' +
    '<div class="sideInputs"><label>Across (in)<input type="number" step="any" min="-.1" max=".1" id="sideX"></label><label>Up (in)<input type="number" step="any" min="-.1" max=".1" id="sideY"></label></div>' +
    '<div class="jumps"><button id="sideKeep">Roll only</button><button id="sideCut">New cut</button><button id="sideMiss">Try a miss</button></div>';
  el.insertAdjacentHTML(
    "afterbegin",
    '<div class="sideInputs"><label>Depth (in) <input type="number" id="sideDepth" step="any" min="-3" max="4"></label><button id="depthHome">0″</button><button id="depthPlus">+¼″</button></div>',
  );
  const [depth, x, y] = Array.from(el.querySelectorAll("input"));
  const svg = el.querySelector("svg")!,
    dot = svg.querySelector("circle")!;
  let cache = "";
  function pick(offset: Offset) {
    x.value = String(offset[0]);
    y.value = String(offset[1]);
    change(offset, depth.valueAsNumber * 32);
  }
  svg.onclick = (ev) => {
    const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(
      svg.getScreenCTM()!.inverse(),
    );
    const coord = (i: number) =>
      Math.max(-20, Math.min(20, Math.round(i))) / 200;
    pick([coord(p.x - 20.5), coord(20.5 - p.y)]);
  };
  const move = () =>
    change([x.valueAsNumber, y.valueAsNumber], depth.valueAsNumber * 32);
  x.oninput = y.oninput = depth.oninput = move;
  for (const [name, value] of [
    ["depthHome", "0"],
    ["depthPlus", "0.25"],
  ]) {
    el.querySelector<HTMLButtonElement>("#" + name)!.onclick = () => {
      depth.value = value;
      move();
    };
  }
  el.querySelector<HTMLButtonElement>("#sideKeep")!.onclick = () =>
    pick([0.021, -0.011]);
  el.querySelector<HTMLButtonElement>("#sideCut")!.onclick = () =>
    pick([0.05, -0.09]);
  el.querySelector<HTMLButtonElement>("#sideMiss")!.onclick = () =>
    pick([0.1, 0.1]);
  return (s: Session, offset: Offset | undefined, ticks: number) => {
    el.hidden = !offset;
    if (!offset) {
      cache = "";
      return;
    }
    if (depth !== document.activeElement)
      depth.value = Number.isFinite(ticks) ? String(ticks / 32) : "";
    const valid = Number.isFinite(ticks) && ticks >= -96 && ticks <= 128;
    svg.style.display = valid ? "" : "none";
    el.querySelector(".sideLegend")!.toggleAttribute("hidden", !valid);
    el.querySelector("#sideKeep")!.textContent = ticks
      ? "Offset A"
      : "Roll only";
    el.querySelector("#sideCut")!.textContent = ticks ? "Offset B" : "New cut";
    el.querySelector("#sideMiss")!.textContent = ticks
      ? "Corner"
      : "Try a miss";
    const key = JSON.stringify([s, ticks]);
    if (valid && key !== cache) {
      const { rows } = sidewaysMap(s, ticks);
      const paths = { keep: "", tape: "", fine: "", continuous: "", miss: "" };
      rows.forEach((row, j) =>
        row.forEach((kind, i) => {
          paths[kind] += "M" + i + " " + j + "h1v1h-1z";
        }),
      );
      svg.querySelector("g")!.innerHTML = Object.entries(paths)
        .map(([k, d]) => '<path class="' + k + '" d="' + d + '"/>')
        .join("");
      cache = key;
    }
    dot.style.display = offset.every(
      (n) => Number.isFinite(n) && Math.abs(n) <= 0.1,
    )
      ? ""
      : "none";
    dot.setAttribute("cx", String(20.5 + (offset[0] || 0) * 200));
    dot.setAttribute("cy", String(20.5 - (offset[1] || 0) * 200));
    [x, y].forEach((field, i) => {
      if (field !== document.activeElement)
        field.value = Number.isFinite(offset[i]) ? String(offset[i]) : "";
    });
  };
}
