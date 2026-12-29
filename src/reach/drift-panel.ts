import { assemblyCheck } from "./assembly-check";
import type { LabRequest, Mode } from "./lab-connector";
import { fixedBy, type Pose } from "./model";
import type { Session } from "./session";
export const driftPanel = `<div id="yawPanel" hidden>
 <label id="yawSwitch"><input type="checkbox" id="yawOn"> Check trap rotation too</label>
 <div id="yawInput" class="row" hidden><label for="yawError">Trap ± (°)</label><input id="yawError" type="number" min="0" max="180" step="any" required value="0.05"></div>
 <div id="yawStatus" role="status"></div>
</div>`;
const fmt = (x: number) => Number(x.toFixed(7));
export function describeDrift(result: ReturnType<typeof assemblyCheck>) {
  const { failure, status, checks, heading, trap } = result;
  if (failure) {
    const { cut, failure: f } = failure;
    if (!("distance" in f)) return "Minimum fall missed at the " + f.part + ".";
    return (
      "Miss at heading " +
      fmt(f.trap ?? heading) +
      "° · cut " +
      fmt(cut) +
      "″\nRolls " +
      fmt(f.roll) +
      "° / " +
      fmt(f.turn) +
      "°\nEnd miss " +
      fmt(f.distance) +
      "″ · axis " +
      fmt(f.degrees) +
      "°"
    );
  }
  if (status !== "covered")
    return "Trap check unresolved. Reduce the allowance or change the trial.";
  const upper = (key: "distance" | "degrees") =>
    Math.ceil(Math.max(...checks.map((x) => x.upper![key])) * 1e7) / 1e7;
  return (
    "Trap ±" +
    fmt(trap) +
    "° checked · ≤" +
    upper("distance") +
    "″ / ≤" +
    upper("degrees") +
    "°"
  );
}
export function connectDrift(change: () => void) {
  const el = (id: string) => document.getElementById("yaw" + id)!;
  const on = el("On") as HTMLInputElement,
    field = el("Error") as HTMLInputElement,
    note = el("Status");
  on.onchange = field.oninput = change;
  function reset(s: Session) {
    const held = !!fixedBy(s.locks, "trap");
    el("Panel").hidden = s.pose.trap === null;
    el("Switch").hidden = held;
    el("Input").hidden = held || !on.checked;
    note.dataset.state = "idle";
    note.textContent = held
      ? "Trap held · 0° heading error."
      : on.checked
        ? "Needs a valid fixed-heading trial."
        : "All searches assume a fixed trap heading.";
  }
  function check(s: Session, pose: Pose, r: LabRequest, mode: Mode) {
    if (pose.trap === null || !on.checked || fixedBy(s.locks, "trap")) return;
    try {
      const result = assemblyCheck(
        { ...s, pose },
        r,
        mode,
        field.valueAsNumber,
      );
      note.textContent = describeDrift(result);
      note.dataset.state = result.status;
      if (result.status !== "covered") throw Error(note.textContent);
      return note.textContent;
    } catch (e) {
      note.textContent = (e as Error).message;
      note.dataset.state = "fail";
      throw e;
    }
  }
  return { reset, check };
}
