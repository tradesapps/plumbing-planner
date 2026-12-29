import { cutRegion, pairedTicks } from "./two-covered";
import type { Pose } from "./model";
import type { Span } from "./segment";

const fmt = (x: number) => Number(x.toFixed(9)) + "″";
const unit = (v: number) => Math.max(0, Math.min(1, v));
const mix = ([a, b]: Span, t: number) => (t === 1 ? b : a + t * (b - a));
const ratio = ([a, b]: Span, x: number) =>
  b - a < 1e-12 ? 0.5 : unit((x - a) / (b - a));
export function coveredChart(host: HTMLElement, select: (p: Pose) => void) {
  let key = "",
    first = 0.5,
    last = 0.5;
  return (...args: Parameters<typeof cutRegion>) => {
    const region = cutRegion(...args);
    if (!region.span) {
      host.textContent = "No continuous pair · " + region.failure;
      return;
    }
    const next = JSON.stringify(args);
    if (next !== key) {
      key = next;
      first = last = 0.5;
    }
    const { span, section, preview } = region;
    const samples = Array.from({ length: 81 }, (_, i) =>
      section(mix(span, i / 80)),
    );
    const heights: Span = [
      Math.min(...samples.map((s) => s[0])),
      Math.max(...samples.map((s) => s[1])),
    ];
    const x = (u: number) => 30 + u * 246;
    const y = (v: number) => 126 - v * 108;
    const path = (side: number) =>
      samples.map(
        (s, i) =>
          x(ratio(span, mix(span, i / 80))) + "," + y(ratio(heights, s[side])),
      );
    host.innerHTML =
      "<strong>Continuous cut pairs</strong><small>Tap the sampled band. Each choice snaps to checked limits.</small>" +
      '<svg id="cutMap" viewBox="0 0 300 154" role="img" aria-label="Connector across and outlet up, in inches">' +
      '<path d="M30 12V126H284" fill="none" stroke="#7e9f9c"/><text x="14" y="107" transform="rotate(-90 14 107)">Outlet ↑</text><text x="104" y="147">Connector →</text>' +
      '<polygon fill="#90dcd1" stroke="#08746d" stroke-width="1.5" points="' +
      [...path(0), ...path(1).reverse()].join(" ") +
      '"/>' +
      '<line stroke="#124b55" stroke-width="3"/><circle r="5" fill="#d45616" stroke="white" stroke-width="2"/></svg>' +
      '<label for="pickLink">Connector</label><input type="range" id="pickLink"><small></small>' +
      '<label for="pickExit">Outlet</label><input type="range" id="pickExit"><small></small>' +
      '<button id="showCuts">Preview pair in 3D</button>';
    const [link, exit] = Array.from(host.querySelectorAll("input"));
    const graph = host.querySelector("svg")!,
      dot = graph.querySelector("circle")!,
      bar = graph.querySelector("line")!;
    const show = host.querySelector("button")!;
    const { totals, choice } = pairedTicks(region);
    if (!choice || choice.denominator > 16) {
      const note = document.createElement("small");
      note.id = "fineCount";
      note.textContent = choice
        ? "Covered pairs · " +
          totals
            .slice(1)
            .map((t) => t.count + " at 1/" + t.denominator + "″")
            .join(" · ")
        : "No common marks through 1/128″. Check whether you can cut this precisely.";
      show.after(note);
      if (choice) {
        const button = document.createElement("button");
        button.id = "previewFine";
        button.textContent =
          "Preview " + choice.connector + " + " + choice.outlet;
        button.onclick = () => {
          const { fit } = choice.witness;
          first = ratio(span, fit.connector);
          last = ratio(section(mix(span, first)), fit.outlet);
          select(fit.pose);
        };
        note.after(button);
      }
    }
    function range(input: HTMLInputElement, s: Span, u: number, label: string) {
      input.max = "10000";
      input.value = String(10000 * u);
      input.disabled = s[1] - s[0] < 1e-12;
      const text = fmt(mix(s, u));
      input.previousElementSibling!.textContent = label + " · " + text;
      input.setAttribute("aria-valuetext", text);
      input.nextElementSibling!.textContent = input.disabled
        ? "Fixed by limits"
        : s.map(fmt).join(" – ");
    }
    function update() {
      const c = mix(span, first),
        limits = section(c),
        l = mix(limits, last);
      const cx = String(x(ratio(span, c)));
      dot.setAttribute("cx", cx);
      dot.setAttribute("cy", String(y(ratio(heights, l))));
      for (const i of [0, 1]) {
        bar.setAttribute("x" + (i + 1), cx);
        bar.setAttribute("y" + (i + 1), String(y(ratio(heights, limits[i]))));
      }
      range(link, span, first, "Connector");
      range(exit, limits, last, "Outlet");
      show.textContent = "Preview pair in 3D";
      show.onclick = () => {
        try {
          select(preview(c, l).fit.pose);
        } catch {
          show.textContent = "Could not verify. Choose another pair.";
        }
      };
    }
    link.oninput = () => {
      first = link.valueAsNumber / 10000;
      update();
    };
    exit.oninput = () => {
      last = exit.valueAsNumber / 10000;
      update();
    };
    graph.onclick = (ev) => {
      const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(
        graph.getScreenCTM()!.inverse(),
      );
      first = unit((p.x - 30) / 246);
      last = ratio(
        section(mix(span, first)),
        mix(heights, unit((126 - p.y) / 108)),
      );
      update();
    };
    update();
  };
}
