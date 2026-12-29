import { commonPair } from "./common-pair";
import type { LabRequest } from "./lab-connector";
import type { Session } from "./session";

export const commonPanel = `<div id="linkCommon" hidden>
  <button type="button" id="linkSolve">Find a new cut and turn</button>
  <div id="linkSolved" hidden>
    <div id="linkProof" role="status"></div>
    <button id="linkTryPair" type="button">Preview this pair</button>
  </div>
</div>`;
const fmt = (n: number) => Number(n.toFixed(7));
export function pairSummary(
  result: ReturnType<typeof commonPair>,
  r: LabRequest,
) {
  const { tested, roll, first, best, saw, possible, pending, excluded } =
    result;
  const lines = [
    "First " +
      fmt(roll) +
      "° ±" +
      fmt(first) +
      "° · " +
      tested +
      " of " +
      result.budget +
      " cells",
  ];
  if (best) {
    const worst = (key: "distance" | "degrees") =>
      Math.max(...best.checks.map((c) => c.upper![key]));
    const miss = worst("distance"),
      axis = worst("degrees");
    lines.push(
      "Cut ≈" + fmt(best.cut) + "″ · turn ≈" + fmt(best.turn) + "°",
      "With ±" +
        fmt(saw) +
        "″ saw · ≤" +
        Math.ceil(miss * 1e8) / 1e8 +
        "″ / ≤" +
        Math.ceil(axis * 1e7) / 1e7 +
        "°",
    );
    if (r.limits.position - miss < 0.001 || r.limits.direction - axis < 0.01)
      lines.push("Very little verified margin. Check actual part dimensions.");
    lines.push("First checked pair. Other settings may work.");
  } else if (pending.length) {
    lines.push(
      result.status === "budget_exhausted"
        ? "Check budget reached."
        : "Angular resolution reached.",
      pending.length +
        " intervals remain unresolved. Try another first setting or adjust the limits.",
    );
  } else {
    lines.push(
      !possible.length
        ? "No shared turn at the tested first positions."
        : "No shared cut and turn. Ruled out " +
            excluded.length +
            " intervals.",
    );
    lines.push(
      "Applies only to this first setting, new stock and these limits.",
    );
  }
  return lines.join("\n");
}
export function connectCommonPanel(
  get: () => { s: Session; r: LabRequest; roll: number },
  preview: (turn: number, cut: number) => void,
) {
  const el = (id: string) => document.getElementById(id)!;
  const output = el("linkSolved"),
    note = el("linkProof"),
    use = el("linkTryPair") as HTMLButtonElement;
  function clear() {
    output.hidden = use.hidden = true;
    use.onclick = null;
    note.textContent = "";
  }
  el("linkSolve").onclick = () => {
    clear();
    output.hidden = false;
    try {
      const { s, r, roll } = get();
      const result = commonPair(s, r, roll);
      note.textContent = pairSummary(result, r);
      const best = result.best;
      if (!best) return;
      use.hidden = false;
      use.onclick = () => {
        try {
          const current = get();
          if (current.s !== s || current.r !== r || current.roll !== roll)
            throw Error("Recalculate after changing the assembly.");
          preview(best.turn, best.cut);
        } catch (e) {
          clear();
          output.hidden = false;
          note.textContent = (e as Error).message;
        }
      };
    } catch (e) {
      note.textContent = (e as Error).message;
    }
  };
  return clear;
}
