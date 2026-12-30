import { nominalFaces, faceCheck } from "./face-height";
import type { Low } from "./low";
const get = (id: string) => document.getElementById(id)!;
const field = (id: string) => get(id) as HTMLInputElement;
const inch = (n: number) => n.toFixed(4) + "″";
export function facePanel() {
  const out = get("faceResult");
  let current: Low,
    margin = 0,
    manual = false;
  const draw = () => {
    const v = nominalFaces(current);
    const source = current.a.settings.source === "print" ? "Catalog" : "Revit";
    if (!manual) {
      field("trapSpan").value = String(+v.trap.toFixed(6));
      field("turnSpan").value = String(+v.turn.toFixed(6));
    }
    get("basis").textContent = manual
      ? "Custom readings stay fixed when you switch dimensions."
      : source + " envelope estimates. These are examples, not measured parts.";
    const t = field("trapSpan").valueAsNumber,
      h = field("turnSpan").valueAsNumber;
    const a = field("trapError").valueAsNumber,
      b = field("turnError").valueAsNumber;
    if (
      ![t, h, a, b].every(Number.isFinite) ||
      !(t > a && a >= 0 && h > b && b >= 0)
    ) {
      out.dataset.kind = "some";
      out.textContent =
        "Enter both positive heights and smaller, nonnegative errors.";
      return;
    }
    const result = faceCheck(
      current,
      {
        trap: manual ? t : v.trap,
        turn: manual ? h : v.turn,
        trapError: a,
        turnError: b,
      },
      margin,
    );
    const { nominal, worst, best, locked, adjustable } = result;
    const states = {
      all: "Every reading fits",
      some: "Depends on the reading",
      none: "No reading fits",
    };
    out.dataset.kind = adjustable;
    const text = [
      "<strong>At this pitch · " +
        states[locked] +
        "<br/>With pitch adjustment · " +
        states[adjustable] +
        "</strong>",
    ];
    if (nominal.trapLimit === null)
      text.push("The turn alone needs more depth than this family offers.");
    else
      text.push(
        "With B as entered, A can be at most " + inch(nominal.trapLimit) + ".",
      );
    if (b > 0 && worst.trapLimit !== null)
      text.push(
        "For the tallest turn, compare the largest A (" +
          inch(t + a) +
          ") with " +
          inch(worst.trapLimit) +
          ".",
      );
    const w = worst.window ?? best.window;
    if (w)
      text.push(
        (worst.window ? "Shared height band" : "Most favorable band") +
          " " +
          w.lo.toFixed(5) +
          "–" +
          w.hi.toFixed(5) +
          "″/ft.",
      );
    out.innerHTML = text.join(" ");
  };
  for (const id of ["trapSpan", "turnSpan", "trapError", "turnError"])
    field(id).oninput = () => {
      if (id.endsWith("Span")) manual = true;
      draw();
    };
  const uncertainty = (n: number) => {
    field("trapError").value = field("turnError").value = String(n);
  };
  const reset = () => {
    manual = false;
    uncertainty(0);
  };
  get("nominal").onclick = () => {
    reset();
    draw();
  };
  get("uncertain").onclick = () => {
    uncertainty(1 / 32);
    draw();
  };
  const elem = get("faces") as HTMLDetailsElement;
  elem.ontoggle = () => {
    if (elem.open) draw();
  };
  reset();
  return {
    reset,
    update: (b: Low, reserve: number) => {
      current = b;
      margin = reserve;
      if (elem.open) draw();
    },
  };
}
