import { gridAllowance } from "./grid-allowance";
import { compareAllowance } from "./roll-allowance";
import { fallPairs } from "./fall-pairs";
import { fallTicks } from "./fall-ticks";
import { fraction } from "./wrap-panel";
import { pipeWrap } from "./wrap-mark";
import type { Session } from "./session";
import type { Limits } from "./fall-aim";
export const tickPanel = `<details id="driftTape" hidden><summary>Try connector marks</summary>
<div class="row"><label for="driftWrap">Connector wrap (in)</label><input id="driftWrap" type="number" step="any" min="1" max="100" placeholder="${pipeWrap.toFixed(4)}"></div>
<div class="row"><label for="driftDivision">Tape marks</label><select id="driftDivision"><option value="16">1/16″</option><option value="32">1/32″</option></select></div>
<small>Blank uses 2⅜″ OD. Look downstream. Zero follows the first inlet axis projected onto the connector cross-section.</small>
<button type="button" id="findDriftTicks">Check marks for fall and end</button>
<small id="driftTotal" role="status"></small>
<select id="tickPreview" aria-label="Preview connector mark" hidden></select>
<div class="row"><label for="driftLead">Lead wrap (in)</label><input id="driftLead" type="number" step="any" min="1" max="100" placeholder="${pipeWrap.toFixed(4)}"></div>
<button type="button" id="findDriftPairs">Try both marks together</button>
<small id="pairTotal" role="status"></small>
<select id="pairPreview" aria-label="Preview lead and connector marks" hidden></select>
<div id="compareRoom" hidden>
<button id="findAllowance" type="button">Compare listed allowances</button>
<button id="compareGrid" type="button">Search full tape grid</button>
<div id="allowanceReport"></div>
</div></details>`;

export function drawTicks(
  s: Session,
  minimum: number,
  first: number,
  second: number,
  limits: Limits,
  preview: (turn: number, roll?: number) => void,
) {
  const el = (id: string) => document.getElementById(id)!;
  const wrap = el("driftWrap") as HTMLInputElement;
  const list = el("tickPreview") as HTMLSelectElement;
  const lead = el("driftLead") as HTMLInputElement;
  const pairList = el("pairPreview") as HTMLSelectElement;
  const total = el("pairTotal");
  const report = el("allowanceReport");
  el("compareRoom").hidden = true;
  report.replaceChildren();
  total.textContent = "";
  pairList.hidden = true;
  pairList.replaceChildren();
  pairList.oninput = (e) => e.stopPropagation();
  const read = (x: HTMLInputElement) =>
    x.value === "" && !x.validity.badInput ? undefined : x.valueAsNumber;
  el("findDriftPairs").onclick = () => {
    try {
      const division = Number((el("driftDivision") as HTMLSelectElement).value);
      const pairs = fallPairs(
        s,
        minimum,
        first,
        second,
        limits,
        read(lead),
        read(wrap),
        division,
      );
      const mark = (d: number | null) =>
        d === null
          ? "Held"
          : d === 0
            ? "Zero"
            : fraction(Math.abs(d), division) + "″ " + (d > 0 ? "CW" : "CCW");
      total.textContent =
        pairs.verified +
        " of " +
        pairs.tested +
        " verified · " +
        pairs.rejected +
        " rejected · " +
        pairs.unresolved +
        " unresolved. " +
        (pairs.firstHeld
          ? "First fixed (" + pairs.firstHeld + "). "
          : "Lead zero · " + pairs.lead.reference + ". ") +
        (pairs.lead.exposed === 0 || s.pose.gap === 0
          ? "Hidden marks on loose pipe only. "
          : "") +
        "Up to six by smallest nominal end miss.";
      if (!pairs.choices.length) return;
      pairList.replaceChildren(
        new Option("Preview lead / connector…", ""),
        ...pairs.choices.map(
          (c, i) =>
            new Option(
              mark(c.lead) +
                " / " +
                mark(c.inches) +
                " · " +
                Number(c.distance.toFixed(4)) +
                "″",
              String(i),
            ),
        ),
      );
      pairList.hidden = false;
      el("compareRoom").hidden = false;
      el("compareGrid").onclick = () => {
        report.replaceChildren();
        try {
          const g = gridAllowance(s, {
            minimum,
            first,
            second,
            limits,
            lead: read(lead),
            connector: read(wrap),
            division,
          });
          const note = document.createElement("small");
          note.id = "gridResult";
          note.textContent =
            g.compared +
            " of " +
            g.verified +
            " verified pairs compared · " +
            g.pending +
            " untested · " +
            g.unresolved +
            " eligibility unresolved · " +
            g.unranked +
            " awaiting comparison. " +
            g.capped +
            " at 10° cap · " +
            g.unfinished +
            " stalled. " +
            (g.leaderNominalRank
              ? "Widest allowance · pair " +
                g.leaderNominalRank +
                " by nominal distance."
              : "No unique leader established.");
          report.append(note);
          const select = document.createElement("select");
          select.id = "allowancePick";
          select.setAttribute(
            "aria-label",
            "Select pair by verified allowance",
          );
          const row = document.createElement("small");
          row.id = "gridChoice";
          const button = document.createElement("button");
          button.type = "button";
          button.id = "previewGrid";
          button.textContent = "Preview selected pair";
          const width = (x: number) => Math.floor(x * 1e5) / 1e5;
          for (const { choice, lower, rank } of g.rows) {
            const label =
              rank +
              " · " +
              mark(choice.lead) +
              " / " +
              mark(choice.inches) +
              " · " +
              (lower ? "±" + width(lower.width) + "°" : "unresolved");
            select.add(new Option(label, String(rank)));
          }
          const show = () => {
            const { choice, nominalRank, lower, failure } =
              g.rows[select.selectedIndex];
            row.textContent =
              "Nominal #" +
              nominalRank +
              " · " +
              Number(choice.distance.toFixed(5)) +
              "″ miss. " +
              (failure
                ? failure.reason +
                  " fails by ±" +
                  Math.ceil(failure.width * 1e5) / 1e5 +
                  "°."
                : "No failing width established.");
            button.disabled = !lower;
            button.onclick = () => preview(choice.turn, choice.roll);
          };
          select.oninput = (e) => e.stopPropagation();
          select.onchange = show;
          if (g.rows.length) {
            report.append(select, row, button);
            show();
          }
        } catch (e) {
          report.textContent = (e as Error).message;
        }
      };
      el("findAllowance").onclick = () => {
        const r = compareAllowance(s, minimum, limits, pairs, first, second);
        const note = document.createElement("small");
        note.textContent =
          (r.leader
            ? "Pair " + r.leader + " has the most room among the listed pairs. "
            : r.listed === 1
              ? "One listed pair. "
              : "No clear leader among the listed pairs. ") +
          "Equal ±° at each free joint, tested to 10°. Choose a row to preview.";
        report.replaceChildren(note);
        for (const { rank, choice, lower, failure, status } of r.rows) {
          const button = document.createElement("button");
          button.type = "button";
          button.dataset.leader = String(rank === r.leader);
          button.disabled = !lower;
          const safe = lower ? Math.floor(lower.width * 1e5) / 1e5 : null;
          const fail = failure ? Math.ceil(failure.width * 1e5) / 1e5 : null;
          button.textContent =
            rank +
            " · " +
            mark(choice.lead) +
            " / " +
            mark(choice.inches) +
            "\n" +
            (safe === null ? "No verified width" : "±" + safe + "° verified") +
            (failure
              ? " · " + failure.reason + " fails by ±" + fail + "°"
              : status === "cap"
                ? " · cap reached"
                : " · unresolved");
          button.onclick = () => preview(choice.turn, choice.roll);
          report.append(button);
        }
      };
      pairList.onchange = () => {
        if (pairList.value === "") return;
        const c = pairs.choices[Number(pairList.value)];
        preview(c.turn, c.roll);
      };
    } catch (e) {
      total.textContent = (e as Error).message;
    }
  };
  const out = el("driftTotal");
  el("driftTape").hidden = false;
  list.hidden = true;
  list.replaceChildren();
  out.textContent = "";
  el("findDriftTicks").onclick = () => {
    try {
      const division = Number((el("driftDivision") as HTMLSelectElement).value);
      const t = fallTicks(
        s,
        minimum,
        first,
        second,
        limits,
        wrap.value === "" && !wrap.validity.badInput
          ? undefined
          : wrap.valueAsNumber,
        division,
      );
      out.textContent =
        t.choices.length +
        " of " +
        t.tested +
        " verified · " +
        t.rejected +
        " rejected · " +
        t.unresolved.length +
        " unresolved. " +
        t.note;
      if (!t.choices.length) return;
      list.replaceChildren(
        new Option("Preview a connector mark…", ""),
        ...t.choices.map(({ inches, turn, exit }) => {
          const distance =
            inches === 0
              ? "Zero"
              : fraction(Math.abs(inches!), division) +
                "″ " +
                (inches! > 0 ? "CW" : "CCW");
          return new Option(
            distance +
              " · " +
              Number(turn.toFixed(4)) +
              "° · " +
              (exit === null ? "vertical" : Number(exit.toFixed(4)) + " in/ft"),
            String(turn),
          );
        }),
      );
      list.hidden = false;
      list.onchange = () => {
        if (list.value !== "") preview(Number(list.value));
      };
    } catch (e) {
      out.textContent = (e as Error).message;
    }
  };
  // Stop a selection event bubbling to the parent before change runs.
  list.oninput = (event) => event.stopPropagation();
}
