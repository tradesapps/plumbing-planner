import { clocking, type Elbow } from "./clocking";
import { cutPlan } from "./cuts";
import type { Session } from "./session";
import { wrapMark } from "./wrap-mark";

// 100 drawing units per inch. Keep seams and bend lines on the same
// coordinate system, independent of screen DPI and browser zoom.
export function wrapSheet(s: Session, lead?: number, connector?: number) {
  const plan = cutPlan(s);
  const ink = "#142f3c",
    teal = "#00675d";
  function text(
    x: number,
    y: number,
    label: string,
    size = 14,
    weight = 400,
    color = ink,
    anchor = "start",
  ) {
    return `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" fill="${color}">${label}</text>`;
  }
  const ruler = (x: number, y: number, width: number, color = ink) =>
    `<path d="M${x} ${y}h${width}m0 -7v14M${x} ${y - 7}v14" fill="none" stroke="${color}" stroke-width="1.25"/>`;
  function strip(part: Elbow, measurement: number | undefined, y: number) {
    const first = part === "first";
    const c = clocking(s, part);
    const r = wrapMark(s, part, measurement);
    const row = plan.rows.find((row) => row.part === (first ? "lead" : "pipe"));
    const name = first ? "01   First elbow" : "02   Second elbow";
    const hold = c.holder
      ? "Held by " + c.holder + " (" + c.state + ")"
      : "Free";
    const title =
      text(22, y, name + "   /   " + c.turn, 20, 700) +
      text(975, y, hold, 14, 600, ink, "end");
    if (!r.mark || !row)
      return (
        title +
        text(
          22,
          y + 32,
          "No inlet pipe in this model. No strip for this elbow.",
        )
      );
    if (r.circumference > 9.5)
      throw Error(
        "Maximum printable circumference is 9.5 inches. Check the wrap measurements.",
      );
    const width = r.circumference * 100;
    const x = 500 - width / 2,
      top = y + 60;
    const mark = x + r.mark.cw * 100;
    const seam = x + width;
    const info =
      row.label +
      " cut " +
      row.cut.toFixed(4) +
      "″   ·   Wrap " +
      r.circumference.toFixed(5) +
      "″ " +
      (measurement === undefined ? "from 2⅜″ OD" : "measured") +
      "   ·   Mark " +
      r.mark.cw.toFixed(5) +
      "″ CW from left seam";
    const note = first
      ? "Zero = " + c.reference + "."
      : "Zero = the bend direction that returns the exit parallel to the original inlet.";
    return (
      title +
      text(22, y + 23, info) +
      text(
        22,
        y + 44,
        note +
          (r.exposed === 0
            ? "   Hidden when seated. Transfer before assembly."
            : ""),
      ) +
      `<rect x="${x}" y="${top}" width="${width}" height="80" fill="none" stroke="${ink}" stroke-width="1"/>
    <path d="M${x} ${top - 3}v86M${seam} ${top - 3}v86" stroke="${ink}" stroke-width="1.3" stroke-dasharray="5 3"/>
    <path d="M${mark} ${top - 5}v90" stroke="#b33609" stroke-width="1.8"/>
    <path d="M${mark - 5} ${top - 7}h10l-5 7Z" fill="#b33609"/>` +
      text(
        mark < 500 ? (mark + seam) / 2 : (x + mark) / 2,
        top + 45,
        (first ? "1" : "2") + (width < 240 ? " ↑" : "  ·  FLOW ↑"),
        15,
        700,
        teal,
        "middle",
      ) +
      text(x, top + 98, "0", 12, 600, ink, "middle") +
      text(seam, top + 98, "0", 12, 600, ink, "middle") +
      text(
        500,
        top + 98,
        width < 340 ? "↑" : "↑  Flow toward top edge    ·    CW →",
        13,
        600,
        teal,
        "middle",
      )
    );
  }
  const cuts = plan.rows
    .map(
      (row) => row.label + " " + row.cut.toFixed(4) + "″ (" + row.state + ")",
    )
    .join("   /   ");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="10in" height="7in" viewBox="0 0 1000 700" font-family="Arial, sans-serif" role="img" aria-label="Elbow wraps for the accepted assembly">
 <title>Reach | Accepted elbow wraps</title>
 ${text(22, 35, "Reach   /   Elbow wraps", 27, 700, teal)}
 ${text(975, 32, "ACCEPTED    ·    2″ ABS    ·    2 × " + plan.elbow + "    ·    " + plan.angle + "°", 15, 700, ink, "end")}
 ${text(22, 64, "Print landscape at 100% on Letter paper. Disable fit to page. Measure this line before use.", 15, 600)}
 ${ruler(754, 59, 200)}
 ${text(854, 80, "2 inches", 13, 600, ink, "middle")}
 ${text(22, 94, "Text faces out. Align both zero edges on the reference line. Flow points up the sheet. The solid line points toward the bend.")}
 ${text(22, 115, "Look downstream for clockwise (CW) and counterclockwise. Use straight pipe only. Check seam closure without stretching.")}
 ${strip("first", lead, 159)}
 ${strip("last", connector, 364)}
 ${text(22, 562, "Pipe cuts   /   full socket insertion", 17, 700, teal)}
 ${text(22, 587, cuts)}
 ${text(22, 613, "Trap " + (plan.trap === null ? "absent" : "706 X at " + Number(plan.trap.toFixed(5)) + "°") + "   ·   Exposed connector " + s.pose.gap.toFixed(4) + "″   ·   Nominal insertion 0.7500″ per socket")}
 ${text(22, 652, "Layout reference only. Verify actual parts, diameters and scale. Installed parts are shown for reference. Do not move them.", 14, 600)}
 ${text(22, 675, "Charlotte DC-DWV, April 7, 2026   ·   Geometry only. No printer, field fit, grade or code assurance.", 13)}
 </svg>`;
}
