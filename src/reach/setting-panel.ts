import { fixedBy, type Target } from "./model";
import { setting } from "./setting";
import type { Session } from "./session";

export function drawError(
  s: Session,
  t: Target,
  position: number,
  direction: number,
) {
  const block = document.querySelector<HTMLDetailsElement>("#jointError")!;
  block.hidden = false;
  if (!block.open) return;
  const facts = document.getElementById("errorFacts")!;
  const first = document.querySelector<HTMLInputElement>("#firstError")!,
    second = document.querySelector<HTMLInputElement>("#secondError")!;
  first.disabled = !!fixedBy(s.locks, "first");
  second.disabled = !!fixedBy(s.locks, "last");
  for (const field of [first, second]) {
    field.closest<HTMLElement>(".row")!.hidden = field.disabled;
  }
  const fmt = (x: number) => Number(x.toFixed(6));
  const up = (x: number) => Math.ceil(x * 1e6) / 1e6;
  try {
    const r = setting(
      s,
      t,
      position,
      direction,
      first.disabled ? 0 : first.valueAsNumber,
      second.disabled ? 0 : second.valueAsNumber,
    );
    facts.dataset.state = r.status;
    facts.textContent =
      (r.firstHeld ? "First held. " : "") +
      (r.upper
        ? "Within limits throughout. At most " +
          up(r.upper.distance) +
          "″ and " +
          up(r.upper.degrees) +
          "°."
        : r.failure
          ? "Outside limits at " +
            fmt(r.failure.roll) +
            "° / " +
            fmt(r.failure.turn) +
            "°. Miss " +
            fmt(r.failure.distance) +
            "″ and " +
            fmt(r.failure.degrees) +
            "°."
          : "Unresolved after " +
            r.tested +
            " checks. Reduce the error range or allow more room.");
  } catch (e) {
    facts.dataset.state = "invalid";
    facts.textContent = (e as Error).message;
  }
}
