import { fixedBy, type Target } from "./model";
import { saw } from "./saw";
import type { Session } from "./session";

export function drawError(
  s: Session,
  t: Target,
  position: number,
  direction: number,
  holdConnector?: boolean,
) {
  const block = document.querySelector<HTMLDetailsElement>("#jointError")!;
  block.hidden = false;
  const withCuts = holdConnector !== undefined;
  block.querySelector("summary")!.textContent = withCuts
    ? "Saw and elbow setting error"
    : "Setting error on both elbows";
  if (!block.open) return;
  const sawInput = document.querySelector<HTMLInputElement>("#sawError")!;
  document.getElementById("sawRow")!.hidden = !withCuts;
  const pieces = document.getElementById("sawPieces")!;
  pieces.textContent = "";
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
    const r = saw(
      s,
      t,
      withCuts ? sawInput.valueAsNumber : 0,
      holdConnector ?? true,
      position,
      direction,
      first.disabled ? 0 : first.valueAsNumber,
      second.disabled ? 0 : second.valueAsNumber,
    );
    facts.dataset.state = r.status;
    if (withCuts)
      pieces.textContent = r.pieces.length
        ? "Free cuts · " + r.pieces.join(", ")
        : "All cuts held.";
    if (r.status === "length") {
      facts.textContent =
        r.boundary.piece +
        " at " +
        fmt(r.boundary.cut) +
        "″ is " +
        (r.boundary.short ? "too short" : "too long") +
        " (" +
        fmt(r.boundary.exposed) +
        "″ exposed).";
      return;
    }
    facts.textContent =
      (first.disabled ? "First held. " : "") +
      (r.status === "covered"
        ? "Within limits throughout. At most " +
          up(r.upper.distance) +
          "″ and " +
          up(r.upper.degrees) +
          "°."
        : r.status === "miss"
          ? "Outside limits at " +
            fmt(r.failure.roll) +
            "° / " +
            fmt(r.failure.turn) +
            "°. Miss " +
            fmt(r.failure.distance) +
            "″ and " +
            fmt(r.failure.degrees) +
            "°." +
            (r.error && r.failure.cuts.length
              ? " " +
                r.failure.cuts
                  .map((c) => c.piece + " " + fmt(c.cut) + "″")
                  .join(" · ")
              : "")
          : "Unresolved after " +
            r.tested +
            " checks. Reduce the error range or allow more room.");
  } catch (e) {
    facts.dataset.state = "invalid";
    facts.textContent = (e as Error).message;
  }
}
