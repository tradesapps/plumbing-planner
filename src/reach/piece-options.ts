import { nearestPiece } from "./nearest-piece";
import type { Straight } from "./pipe-datums";
import type { Session } from "./session";
const label = (v: number) => Number(v.toFixed(7)) + "″";
export function pieceOptions(
  host: HTMLDetailsElement,
  select: (part: Straight, value: number) => void,
) {
  host.innerHTML = `<summary>Closest single change</summary>
 <label>Cut spacing<select id="pieceDivision"><option value="0">Continuous</option>
 ${[16, 32, 64, 128].map((d) => '<option value="' + d + '">1/' + d + "″</option>").join("")}</select></label>
 <p id="keepPiece"></p><div id="nearPieces"></div><small id="pieceRank"></small>`;
  const spacing = host.querySelector("select")!;
  const baseline = host.querySelector("p")!;
  const rank = host.querySelector("small")!;
  const items = host.querySelector("div")!;
  return (s: Session, expand: boolean) => {
    host.hidden = !s.outlet;
    host.open = !!s.outlet && expand;
    if (!s.outlet) return;
    function draw() {
      items.replaceChildren();
      rank.textContent = "";
      try {
        const d = Number(spacing.value),
          report = nearestPiece(s, d || 16);
        const best = d ? report.tape : report.continuous;
        baseline.textContent =
          "Keep all · " +
          label(report.keep.miss) +
          " away. Axis error stays " +
          Number(report.keep.degrees.toFixed(6)) +
          "°.";
        rank.textContent = best.unchanged
          ? "Keeping the current job is as close or closer."
          : best.attained
            ? "Choose a cut to preview. Rolls stay fixed."
            : "Closest limit needs zero exposure. No such cut.";
        for (const row of report.rows) {
          const name =
            row.part === "lead"
              ? s.pose.trap === null
                ? "Inlet"
                : "Trap link"
              : row.part === "pipe"
                ? "Connector"
                : "Outlet";
          const choices = d
            ? row.marks
            : row.continuous
              ? [row.continuous]
              : [];
          if (!choices.length) {
            const note = document.createElement("small");
            note.textContent =
              name +
              (row.heldBy
                ? " · held"
                : " · open limit " + label(row.limit!.cut) + " excluded");
            items.append(note);
          }
          for (const c of choices) {
            const button = document.createElement("button");
            button.dataset.part = c.part;
            const top = best.parts.includes(c.part);
            const delta =
              c.change === null
                ? "new"
                : (c.change > 0 ? "+" : "") + label(c.change);
            button.classList.toggle("topPiece", top);
            button.innerHTML =
              "<b>" +
              name +
              " · " +
              label(c.cut) +
              "</b><span>" +
              (top ? "Closest · " : "") +
              label(c.miss) +
              " away</span>";
            button.title = "Cut change · " + delta;
            button.onclick = () => select(c.part, c.cut);
            items.append(button);
          }
        }
      } catch (e) {
        baseline.textContent = e instanceof Error ? e.message : "Check target.";
      }
    }
    spacing.value = "0";
    spacing.onchange = draw;
    draw();
  };
}
