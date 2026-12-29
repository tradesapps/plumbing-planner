import { clocking } from "./clocking";
import { build, RAD } from "./model";
import type { Session } from "./session";
export function rollChange(a: Session, b: Session) {
  const start = clocking(a, "last"),
    end = clocking(b, "last");
  if (start.holder || end.holder)
    throw Error("Only compare a free last elbow.");
  const m = build(a.pose),
    n = build(b.pose);
  if (
    m.tailCut === null ||
    n.tailCut === null ||
    a.pose.angle !== b.pose.angle ||
    m.cut !== n.cut ||
    m.last.distanceTo(n.last) > 1e-10 ||
    start.zero.distanceTo(end.zero) > 1e-10 ||
    start.inlet.distanceTo(end.inlet) > 1e-10
  )
    throw Error("Use the same connector and elbow with outlet pieces.");
  const clockwise =
    Math.atan2(
      start.inlet.dot(start.toward.clone().cross(end.toward)),
      start.toward.dot(end.toward),
    ) / RAD;
  return {
    from: start.clockwise,
    to: end.clockwise,
    clockwise:
      Math.abs(clockwise) < 1e-10
        ? 0
        : Math.abs(clockwise) > 180 - 1e-10
          ? 180
          : clockwise,
    change: n.tailCut - m.tailCut,
  };
}
const point = (degrees: number, r: number) => [
  90 + r * Math.sin(degrees * RAD),
  90 - r * Math.cos(degrees * RAD),
];
const ticks = Array.from(
  { length: 36 },
  (_, i) =>
    '<path stroke="#9aafb6" d="M' +
    point(i * 10, i % 3 ? 70 : 64) +
    " L" +
    point(i * 10, 74) +
    '"/>',
).join("");
export function showRoll(
  host: HTMLElement,
  a: Session,
  b: Session | null,
  focus: number,
  set: (index: number) => void,
) {
  host.hidden = !b;
  if (!b) {
    host.replaceChildren();
    return;
  }
  const { from, to, clockwise, change } = rollChange(a, b);
  const rays = [from, to]
    .map((angle, i) => {
      const name = i ? "B" : "A";
      const color = i === focus ? "#006f69" : "#7048b1";
      const [x, y] = point(angle, i ? 49 : 74);
      return (
        '<g role="button" id="ray' +
        name +
        '" tabindex="0" aria-label="Preview ' +
        name +
        '" aria-pressed="' +
        (i === focus) +
        '"><path stroke="' +
        color +
        '" stroke-width="3" d="M90 90L' +
        [x, y] +
        '"/><circle fill="' +
        color +
        '" stroke="white" stroke-width="2" cx="' +
        x +
        '" cy="' +
        y +
        '" r="12"/><text x="' +
        x +
        '" y="' +
        (y + 4) +
        '">' +
        name +
        "</text></g>"
      );
    })
    .join("");
  const turn =
    clockwise === 0
      ? "Same setting"
      : Number(Math.abs(clockwise).toFixed(6)) +
        "° " +
        (Math.abs(clockwise) === 180
          ? "either way"
          : clockwise > 0
            ? "clockwise"
            : "counterclockwise");
  const cut =
    change === 0
      ? "Keep both cuts."
      : "Keep connector. B outlet is " +
        Number(Math.abs(change).toFixed(7)) +
        "″ " +
        (change > 0 ? "longer." : "shorter.");
  host.innerHTML =
    '<svg viewBox="0 0 180 180" aria-label="Downstream clock face"><circle cx="90" cy="90" r="75" fill="white" stroke="#bfd2d6"/>' +
    ticks +
    '<path d="M90 16V90" stroke="#435762" stroke-dasharray="3 3"/><path d="M' +
    point(from, 35) +
    " A35 35 0 0 " +
    (clockwise > 0 ? 1 : 0) +
    " " +
    point(to, 35) +
    '" fill="none" stroke="#dc7822" stroke-width="5"/>' +
    rays +
    '<circle cx="90" cy="90" r="4" fill="#344554"/></svg><div><strong>A → B · ' +
    turn +
    "</strong><p>" +
    cut +
    "</p><p>Look downstream along the connector. Set the projected first inlet axis at 12. Turn only a loose joint.</p></div>";
  host.querySelectorAll<SVGGElement>("g").forEach((node, i) => {
    node.onclick = () => set(i);
    node.onkeydown = (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        set(i);
        host.querySelectorAll<SVGGElement>("g")[i]?.focus();
      }
    };
  });
}
