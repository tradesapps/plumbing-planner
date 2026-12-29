import { walkTravel } from "./pin-walk";
import type { Session } from "./session";
import { fraction } from "./two-mark-panel";

const show = (n: number) => (n > 0 ? "+" : "") + Number(n.toFixed(6)) + "″";
export function travelPanel(host: HTMLElement, choose: (n: number) => void) {
  let previous: Session | undefined, map: ReturnType<typeof walkTravel>;
  host.innerHTML = `<div class="read"><b>1/16″ marks · travel</b><span id="summary"></span></div>
 <svg viewBox="0 0 400 24" aria-hidden="true"></svg>
 <div class="read"><span id="left"></span><span>Current target</span><span id="right"></span></div>
 <div id="limits"></div><button id="nearby"></button>`;
  const get = (id: string) => host.querySelector<HTMLElement>("#" + id)!;
  const jump = host.querySelector<HTMLButtonElement>("button")!;
  return (s: Session | null, x: number) => {
    host.hidden = !s;
    if (!s) return;
    if (previous !== s) {
      map = walkTravel(s);
      previous = s;
    }
    get("summary").textContent = map.covered.toFixed(3) + "″ of 7″";
    // Magnify a quarter inch so individual gaps stay legible on a phone.
    const place = (z: number) => 200 + 1600 * (z - x);
    const bands = map.union
      .filter(([a, b]) => a <= x + 0.125 && b >= x - 0.125)
      .map(
        ([a, b]) =>
          '<rect x="' +
          place(a) +
          '" width="' +
          1600 * (b - a) +
          '" y="5" height="14" fill="#00867a" rx="2"/>',
      );
    host.querySelector("svg")!.innerHTML =
      '<rect y="5" width="400" height="14" rx="2" fill="#dce7eb"/>' +
      bands.join("") +
      '<path d="M200 0V24" stroke="#152b43" stroke-width="3"/>';
    get("left").textContent = show(x - 0.125);
    get("right").textContent = show(x + 0.125);
    const best = map.rows
      .map(({ span: [a, b], cut }) => ({
        a,
        b,
        cut,
        z: Math.max(a, Math.min(b, x)),
      }))
      .sort((a, b) => Math.abs(a.z - x) - Math.abs(b.z - x))[0];
    jump.hidden = !best || best.z === x;
    get("limits").textContent = best
      ? (best.z === x ? "Current" : "Nearest") +
        " band " +
        show(best.a) +
        " to " +
        show(best.b) +
        " · " +
        fraction(best.cut) +
        " outlet."
      : "No covered target on this line.";
    if (!jump.hidden) {
      jump.textContent =
        "Move target to " + show(best.z) + " (" + show(best.z - x) + ")";
      jump.onclick = () => choose(best.z);
    }
  };
}
