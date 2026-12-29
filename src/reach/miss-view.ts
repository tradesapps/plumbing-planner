import { build, DEPTH, type Pose } from "./model";
import type { minimumMiss } from "./minimum-miss";
type Minimum = ReturnType<typeof minimumMiss>;
type Choice = NonNullable<Minimum["best"]>;
export type Ghost = "kept" | "best" | null;
const fmt = (n: number) => Number(n.toFixed(6)) + "″";
export function ghostPose(a: Pose, option: Choice) {
  return { ...a, turn: option.turn, tail: option.cut - DEPTH };
}
export function showMiss(
  host: HTMLElement,
  minimum: Minimum | undefined,
  pose: Pose,
  goal: number[],
  limit: number,
  allow: boolean,
  selected: Ghost,
  pick: (x: Ghost) => void,
) {
  host.replaceChildren();
  host.hidden = !minimum;
  if (!minimum) return;
  const title = document.createElement("strong");
  title.textContent = "B · Smallest worst-case miss";
  const note = document.createElement("p");
  note.textContent = minimum.reason
    ? "A larger tip radius alone cannot help. " + minimum.reason
    : "Tip limit " +
      fmt(limit) +
      ". Compare the current outlet and a continuously chosen cut.";
  host.append(title, note);
  if (!minimum.best) return;
  for (const id of ["kept", "best"] as const) {
    const option = minimum[id],
      label = id === "kept" ? "Keep outlet" : "Best cut";
    if (!option) {
      const message = document.createElement("p");
      message.textContent = "Current outlet exceeds stock with errors.";
      host.append(message);
      continue;
    }
    const row = document.createElement(allow ? "button" : "div");
    row.className = "missRow";
    row.id = "compare-" + id;
    const p = build(ghostPose(pose, option));
    const nominal = Math.hypot(...p.point.toArray().map((v, i) => v - goal[i]));
    const diff = limit - option.radius;
    row.innerHTML =
      "<b>" +
      label +
      " · " +
      fmt(option.cut) +
      " · " +
      Number(option.turn.toFixed(5)) +
      "°</b><span>Nominal " +
      fmt(nominal) +
      " · Worst " +
      fmt(option.radius) +
      "</span><strong>" +
      (Math.abs(diff) < 1e-6
        ? "At limit"
        : fmt(Math.abs(diff)) + (diff > 0 ? " spare" : " over")) +
      "</strong>";
    if (allow) {
      row.setAttribute("aria-pressed", String(selected === id));
      row.onclick = () => {
        pick(selected === id ? null : id);
        document.getElementById(row.id)?.focus({ preventScroll: true });
      };
    }
    host.append(row);
  }
  if (allow) {
    const text = document.createElement("p");
    text.textContent = selected
      ? "Purple is the nominal comparison. A stays solid. Select again to hide."
      : "Select a row for a purple overlay. These settings cannot be accepted.";
    host.append(text);
    if (selected && minimum[selected])
      return ghostPose(pose, minimum[selected]!);
  }
}
