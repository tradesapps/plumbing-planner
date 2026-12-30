import { heldRange, recoverHeld } from "./held-turn";
import type { Reverse, checkReverse } from "./reverse";
const at = (name: string) => document.getElementById(name)!;
const input = (name: string) => at(name) as HTMLInputElement;
const mark = (n: number) => Number(n.toFixed(5)) + "″";
type Trial = ReturnType<typeof checkReverse>;
export function heldPanel(move: (span: number, room?: number) => void) {
  let anchor: Reverse | undefined,
    trial: Trial | undefined,
    proposal: Trial | null = null;
  function draw(base: Reverse | undefined, t: Trial) {
    anchor = base;
    trial = t;
    at("linkPanel").hidden = !base;
    if (!base) return;
    const { maxSpan, short, minSpan } = heldRange(base, t.behind);
    const { span, tail } = t.h.choice;
    input("jointCut").max = String(maxSpan - 6.5);
    input("jointCut").value = String(span - 6.5);
    input("jointCut").disabled = maxSpan <= 8;
    at("jointRead").textContent = mark(span - 6.5);
    at("otherCut").textContent = mark(tail);
    at("backRead").textContent =
      mark(t.behindNeed) + " needed · " + mark(t.behind) + " available";
    at("roomRange").textContent =
      short > 0
        ? "At the shortest seated tee cut, the turn still needs " +
          mark(short) +
          " more behind the wall."
        : "Rear space and socket lengths permit " +
          mark(minSpan - 6.5) +
          " to " +
          mark(maxSpan - 6.5) +
          " between sweeps. Check the other limits separately.";
    proposal = t.fails.length
      ? recoverHeld(
          base,
          span,
          t.behind,
          t.entry,
          t.h.settings.fraction,
          t.h.settings.header,
        )
      : null;
    at("linkState").textContent = !t.fails.length
      ? "Both vent ends unchanged. The downstream cuts and wye position may change."
      : proposal
        ? "Try a " +
          mark(proposal.lengths[3]) +
          " connector and a " +
          mark(proposal.lengths[2]) +
          " tee cut."
        : "No checked setting fits. The held vent stays put.";
    at("linkState").dataset.fail = String(!!t.fails.length);
    at("heal").hidden = !proposal;
    input("anchorCut").disabled = base.choice.span === span;
  }
  input("jointCut").oninput = () => {
    if (anchor)
      move(
        Math.min(
          heldRange(anchor, 0).maxSpan,
          6.5 + Number(input("jointCut").value),
        ),
      );
  };
  at("anchorCut").onclick = () => {
    if (anchor) move(anchor.choice.span);
  };
  at("heal").onclick = () => {
    if (anchor && proposal) move(proposal.h.choice.span);
  };
  for (const n of [5.75, 5.8125, 6])
    at("back" + n).onclick = () => {
      if (anchor && trial) move(trial.h.choice.span, n);
    };
  return draw;
}
