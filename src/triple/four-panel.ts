import { fourth } from "./four-return";
import type { Challenge } from "./return-batch";
import type { PlacedElbows } from "../landing/view";

export function fourthPanel(
  q: Challenge,
  gap: number,
  display: (p: PlacedElbows | null) => void,
) {
  const panel = document.querySelector<HTMLElement>("#fourth")!;
  const smaller = document.querySelector<HTMLElement>("#gapLimit")!;
  panel.hidden = gap !== 0.25 || q.s.source !== "family";
  panel.replaceChildren();
  if (panel.hidden) return;
  const trigger = document.createElement("button");
  trigger.id = "addBend";
  trigger.textContent = "Try a fourth elbow";
  const answer = document.createElement("div");
  answer.setAttribute("aria-live", "polite");
  panel.append(trigger, answer);
  trigger.onclick = () => {
    const { status, p, bound } = fourth(q, gap);
    if (status === "depth") {
      answer.textContent =
        "At least " +
        Math.floor(bound.least.minimum * 1e5) / 1e5 +
        "″ of depth is needed. Short by at least " +
        Math.floor(bound.least.short * 1e5) / 1e5 +
        "″ even with more elbows. This assumes only the three Revit hub types, ¼″ between hubs, full seating, ¼″/ft minimum fall and every fitting below the deck. Other parts are open.";
      trigger.hidden = true;
      return;
    }
    if (!p) {
      answer.textContent =
        "No four-elbow route in this sample. Other placements remain open.";
      return;
    }
    const format = (x: number) => +x.toFixed(5);
    const target = q.s.end;
    const restore = () => {
      display(null);
      smaller.hidden = false;
      trigger.textContent = "Try a fourth elbow";
      answer.replaceChildren();
    };
    // Three-order exclusions stay on the original trial. Only this explicit
    // action offers the larger assembly and its own export.
    smaller.hidden = true;
    trigger.textContent = "Return to three elbows";
    display(p);
    const gaps = p.build.cuts.slice(1, 4).map((v) => v - 1.5);
    answer.innerHTML =
      "<p><b>Four elbows fit · same ends</b><br>Second center X " +
      format(p.check.centers[1].x) +
      "″. All three gaps reach " +
      format(Math.min(...gaps)) +
      "″. Frame clearance " +
      format(p.check.bay) +
      "″. Same outlet " +
      target.grade +
      '″/ft. Verify real bodies and access.</p><div class="row"><b>Cut length</b><b>Next roll</b></div>' +
      p.build.cuts
        .map(
          (c, i) =>
            '<div class="row"><span>' +
            format(c) +
            "″</span><b>" +
            (i === 4 ? "Outlet" : format(p.build.rolls[i]) + "°") +
            "</b></div>",
        )
        .join("");
    const save = document.createElement("button");
    save.id = "saveFour";
    save.textContent = "Download four-elbow plan";
    save.onclick = () => {
      const a = document.createElement("a");
      a.download = "four-" + q.id + ".json";
      a.href = URL.createObjectURL(
        new Blob(
          [
            JSON.stringify(
              {
                ...q,
                s: p.s,
                build: p.build,
                minimumExposed: gap,
                scope:
                  "Synthetic four-elbow Revit trial. Second center X constrained by gate.",
              },
              null,
              2,
            ),
          ],
          { type: "application/json" },
        ),
      );
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    answer.append(save);
    trigger.onclick = () => {
      restore();
      fourthPanel(q, gap, display);
    };
  };
}
