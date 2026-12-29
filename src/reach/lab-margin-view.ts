import type { labMargin } from "./lab-margin";
const fmt = (n: number) => String(Number(n.toFixed(6)));
const vec = (v: number[]) => v.map(fmt).join(", ");
const signed = (v: number) => (v > 0.0000005 ? "+" + fmt(v) : fmt(v));
const slack = (v: number) => (v < 1e-6 ? "near limit" : fmt(v));
export function showMargin(
  host: HTMLElement,
  m: ReturnType<typeof labMargin> | undefined,
  focus: number,
) {
  host.hidden = !m;
  if (!m) {
    host.replaceChildren();
    return;
  }
  const { nominal: n, position: p, direction: d, fall, margins, tight } = m;
  const line = (a: string, b: string) =>
    "<div><span>" + a + "</span><b>" + b + "</b></div>";
  const grade = fall
    ? [fall.connector, fall.exit]
        .map((g, i) =>
          line(
            i ? "Outlet fall" : "Connector fall",
            g.rate === null
              ? "Vertical"
              : fmt(g.rate) + "″/ft · " + slack(g.margin!) + " spare",
          ),
        )
        .join("")
    : line("Grade", "Unchecked");
  const ranking = tight.length
    ? "Most allowance used by " + tight.join(" and ") + "."
    : "No positive allowance to rank.";
  const bars = margins
    .map((x, i) => {
      const suffix = i === 1 ? "°" : "″";
      const v =
        x.fraction === null
          ? "Exact limit"
          : (100 * x.fraction).toFixed(1) + "%";
      return (
        line(
          x.name + " · " + v,
          x.remaining < 1e-6
            ? "Near limit"
            : fmt(x.remaining) + suffix + " left",
        ) +
        '<meter min="0" max="1" aria-label="' +
        x.name +
        ' allowance used" value="' +
        (x.fraction ?? 1) +
        '"></meter>'
      );
    })
    .join("");
  const expanded = !!host.querySelector("details[open]");
  host.innerHTML =
    "<strong>" +
    (focus ? "B" : "A") +
    " · " +
    ranking +
    "</strong>" +
    line("Tip miss", fmt(n.miss) + "″ → " + fmt(p.miss) + "″") +
    line("Axis error", fmt(n.degrees) + "° → " + fmt(d.degrees) + "°") +
    "<small>Nominal → worst with the entered errors</small>" +
    "<details><summary>Measurements and margins</summary>" +
    "<p>Tip XYZ (in) " +
    vec(n.point) +
    "<br>Tip − goal (in) " +
    n.delta.map(signed).join(", ") +
    "</p>" +
    bars +
    "<p>Stock allowance is the distance to the nearer cut limit. Fall is checked separately.</p>" +
    grade +
    "<p>Worst tip at " +
    fmt(p.turn) +
    "°, connector " +
    fmt(p.connector) +
    "″, outlet " +
    fmt(p.outlet) +
    "″. Worst axis at " +
    fmt(d.turn) +
    "°. These settings can differ.</p></details>";
  if (expanded) host.querySelector("details")!.open = true;
}
