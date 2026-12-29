import { combinedWindow } from "./combined-window";
import type { Plan } from "./lab-connector";
import type { Session } from "./session";
import type { Span } from "./segment";

type Report = ReturnType<typeof combinedWindow>;
function limits([a, b]: Span, inside: boolean) {
  // Never round a displayed safe endpoint outwards.
  const lower = (inside ? Math.ceil : Math.floor)(a * 1e7) / 1e7;
  const upper = (inside ? Math.floor : Math.ceil)(b * 1e7) / 1e7;
  if (lower > upper) return "narrower than display precision";
  return lower === upper ? lower + "″" : lower + "–" + upper + "″";
}
export function cutSummary(result: Report) {
  const { checked, possible, unresolved } = result;
  if (!possible) return "No common cut at the tested first rolls.";
  const lines = [
    checked
      ? "Checked with both rolls · " + limits(checked, true)
      : "No length verified yet.",
  ];
  if (unresolved.length)
    lines.push(
      "Outer bound · " +
        limits(possible, false) +
        "\nUnresolved lengths remain.",
    );
  return lines.join("\n");
}
export function checkedCuts(plan: Plan, source: Session) {
  if (!plan.request.firstError || plan.held) return;
  // A cut edit alone cannot change the checked range. Recreate this
  // closure for each new plan, including a change to the first roll.
  let last: Report | undefined;
  return (turn: number) => {
    if (!last || last.turn !== turn)
      last = combinedWindow(source, plan.request, plan.source.pose.roll, turn);
    return last;
  };
}
