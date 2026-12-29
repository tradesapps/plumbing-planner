import { placementDiff } from "./placement-diff";
import { partLabel } from "./outlet-handoff";
import type { Session } from "./session";
import type { Pose } from "./model";

const inches = (v: number) =>
  Math.abs(v) > 1e-7 && Math.abs(v) < 0.00005
    ? "<0.00005″"
    : Number(v.toFixed(4)) + "″";
export function changesPanel(root: HTMLElement) {
  root.innerHTML =
    "<details><summary>What changes? <span></span></summary><small>Movement at the two cut ends or fitting faces, in flow order. Cut change is proposed minus accepted.</small><div></div><small>Nominal dimensions only. Equal lengths do not guarantee that a piece can be reused.</small></details>";
  const list = root.querySelector("div")!;
  const count = root.querySelector("span")!;
  return (s: Session, pose?: Pose) => {
    root.hidden = !pose;
    if (!pose) {
      list.replaceChildren();
      return;
    }
    const rows = placementDiff(s, pose);
    const held = rows.filter((x) => x.action === "held").length;
    const changed = rows.filter(
      (x) => x.action !== "unchanged" && x.action !== "held",
    ).length;
    count.textContent = changed + " changed · " + held + " held";
    list.innerHTML = rows
      .map((r) => {
        const fields = [
          r.holds
            .map(
              (h) =>
                partLabel[h.part] +
                " " +
                (h.state === "pin" ? "pinned" : "installed"),
            )
            .join(" · "),
        ];
        if (r.oldAngle) fields.push(r.oldAngle + "° → " + r.newAngle + "°");
        if (r.difference !== null)
          fields.push(
            "Cut " +
              inches(r.oldCut!) +
              " → " +
              inches(r.newCut!) +
              " (" +
              (r.difference > 1e-7 ? "+" : "") +
              inches(r.difference) +
              ")",
          );
        fields.push(
          "Movement " +
            inches(r.start) +
            " / " +
            inches(r.end) +
            " · axis " +
            Number(r.degrees.toFixed(4)) +
            "°",
        );
        return (
          '<section><div class="row"><strong>' +
          partLabel[r.part] +
          "</strong><b>" +
          r.action +
          "</b></div>" +
          fields
            .filter(Boolean)
            .map((x) => "<small>" + x + "</small>")
            .join("") +
          "</section>"
        );
      })
      .join("");
  };
}
