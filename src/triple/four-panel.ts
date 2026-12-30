import { lateralFloor } from "./depth-floor";
import { fourth, onGrade } from "./four-return";
import type { Challenge } from "./return-batch";
import type { PlacedElbows } from "../landing/view";

export function fourthPanel(
  q: Challenge,
  gap: number,
  display: (p: PlacedElbows | null) => void,
) {
  const panel = document.querySelector<HTMLElement>("#fourth")!;
  const smaller = document.querySelector<HTMLElement>("#gapLimit")!;
  panel.hidden = ![0.125, 0.25].includes(gap) || q.s.source !== "family";
  panel.replaceChildren();
  if (panel.hidden) return;
  const trigger = document.createElement("button");
  trigger.id = "addBend";
  trigger.textContent = "Try a fourth elbow";
  const answer = document.createElement("div");
  answer.setAttribute("aria-live", "polite");
  panel.append(trigger, answer);
  trigger.onclick = () => {
    const exact =
      gap === 0.125 && q.s.end.grade === 0.25 ? onGrade(q, gap) : null;
    const { status, p, bound } = exact
      ? { p: exact, status: "witness", bound: null }
      : fourth(q, gap);
    if (status === "depth" && bound) {
      answer.textContent =
        "At least " +
        Math.floor(bound.least.minimum * 1e5) / 1e5 +
        "″ of depth is needed. Short by at least " +
        Math.floor(bound.least.short * 1e5) / 1e5 +
        "″ even with more elbows. This assumes only the three Revit hub types, " +
        gap +
        "″ between hubs, full seating, ¼″/ft minimum fall and every fitting below the deck. Other parts are open." +
        (gap === 0.25
          ? " Try ⅛″ between hubs and test the fourth elbow again."
          : "") +
        "";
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
    if (exact && lateralFloor(q.s, 0.146).excluded) {
      answer.insertAdjacentHTML(
        "afterbegin",
        "<p><b>Check the actual parts</b><br>Deck reserve is below 0.001″. The final three legs run at minimum grade. The best common gap is at least 0.1251″ and below 0.146″ with these hub types, even allowing more turns. The exact limit is open.</p>",
      );
    }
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
                  "Synthetic four-elbow Revit trial. Hold any specified second-center window.",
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
