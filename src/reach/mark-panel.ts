import { markSteps, type markSearch } from "./mark-search";
import type { Session } from "./session";
import type { LabRequest } from "./lab-connector";
import { fraction } from "./wrap-panel";
import { DEPTH } from "./model";
export const markPanel = `<section id="cutMarks">
<button id="marksFind">Find 1/16″ cuts and rolls</button>
<div id="marksBox" hidden>
 <div id="marksInfo" role="status"></div>
 <div id="marksGood"></div>
 <details id="marksMore" hidden><summary>Other marks</summary><div></div></details>
 <button id="marksNext" hidden>Check next marks</button>
 <div id="marksMessage" role="status"></div>
</div>
</section>`;
type Row = ReturnType<typeof markSearch>["rows"][number];
const inch = (v: number) => fraction(v, 16) + "″";
const fmt = (v: number) => Number(v.toFixed(7));
export function markReport(rows: Row[], total: number) {
  const n = rows.filter((x) => x.best).length,
    open = rows.filter((x) => x.status === "unresolved").length;
  return [
    n +
      (n === 1 ? " fit · " : " fits · ") +
      (rows.length - n - open) +
      " excluded · " +
      open +
      " unresolved · " +
      (total - rows.length) +
      " untried",
    !total
      ? "No sixteenth inside the stock and outlet bounds."
      : !n && !open && total === rows.length
        ? "No matching sixteenth. In-between lengths are separate."
        : "New pipe only · one placement per matching mark.",
  ].join("\n");
}
export function connectMarkPanel(
  get: () => { s: Session; r: LabRequest },
  preview: (roll: number, turn: number, cut: number) => void,
) {
  const el = (id: string) => document.getElementById("marks" + id)!;
  const start = el("Find"),
    box = el("Box"),
    note = el("Info"),
    choices = el("Good"),
    info = el("Message"),
    more = el("More") as HTMLDetailsElement,
    next = el("Next");
  const idle = start.textContent!;
  let frame = 0;
  function clear() {
    cancelAnimationFrame(frame);
    frame = 0;
    start.textContent = idle;
    box.hidden = next.hidden = more.hidden = true;
    more.open = false;
    choices.replaceChildren();
    info.textContent = note.textContent = "";
    next.onclick = null;
  }
  function fail(e: unknown) {
    clear();
    box.hidden = false;
    note.textContent = (e as Error).message;
  }
  start.onclick = () => {
    if (frame) {
      clear();
      return;
    }
    clear();
    box.hidden = false;
    try {
      const { s, r } = get();
      const check = () => {
        const now = get();
        if (now.s !== s || JSON.stringify(now.r) !== JSON.stringify(r))
          throw Error("Recheck marks for the current assembly.");
      };
      const iter = markSteps(s, r, 193);
      const rows: Row[] = [];
      let limit = 0;
      function list(cuts: number[]) {
        const total = cuts.length;
        start.textContent = idle;
        next.hidden = rows.length >= total;
        next.textContent =
          "Check " + Math.min(12, total - rows.length) + " more marks";
        note.textContent = markReport(rows, total);
        more.hidden = rows.every((x) => x.best) && next.hidden;
        more.querySelector("div")!.textContent = [
          ...rows
            .filter((x) => !x.best)
            .map((x) => inch(x.cut) + " · " + x.status),
          ...cuts.slice(rows.length).map((x) => inch(x) + " · untried"),
        ].join("\n");
        choices.replaceChildren();
        for (const { best } of rows) {
          if (!best) continue;
          const { roll, turn, cut } = best;
          const button = document.createElement("button");
          button.textContent =
            "Preview " +
            inch(cut) +
            " · " +
            inch(cut - 2 * DEPTH) +
            " exposed\n" +
            fmt(roll) +
            "° / " +
            fmt(turn) +
            "°\nSaw " +
            fmt(cut - r.saw) +
            "–" +
            fmt(cut + r.saw) +
            "″";
          button.onclick = () => {
            try {
              check();
              preview(roll, turn, cut);
              info.textContent =
                "Previewing " + inch(cut) + ". Apply or pin below.";
            } catch (e) {
              info.textContent = (e as Error).message;
            }
          };
          choices.append(button);
        }
      }
      function step() {
        frame = 0;
        try {
          check();
          const end = performance.now() + 12;
          do {
            const x = iter.next();
            if (x.done) {
              list(x.value.bounds.candidates);
              return;
            }
            const y = x.value;
            if (y.row) rows.push(y.row);
            if (rows.length === limit) {
              list(y.candidates);
              return;
            }
            note.textContent =
              "Trying " +
              inch(y.cut) +
              " · " +
              y.done +
              " of " +
              y.total +
              " marks checked";
          } while (performance.now() < end);
          frame = requestAnimationFrame(step);
        } catch (e) {
          fail(e);
        }
      }
      function run() {
        limit += 12;
        start.textContent = "Cancel mark search";
        info.textContent = "";
        next.hidden = true;
        frame = requestAnimationFrame(step);
      }
      next.onclick = run;
      run();
    } catch (e) {
      fail(e);
    }
  };
  return clear;
}
