import { build, parts, type Part } from "./model";
import { restore, type Session } from "./session";

export const partLabel: Record<Part, string> = {
  trap: "trap",
  lead: "inlet link",
  first: "first elbow",
  pipe: "connector",
  last: "second elbow",
  tail: "outlet pipe",
};

export function openLabCopy(current: Session, raw: string | null) {
  if (!raw) throw Error("Save a trap assembly in the lab first.");
  const s = restore(current, raw);
  if (s.pose.trap === null)
    throw Error(
      "The saved job needs a rigid trap. Add one in the lab and save.",
    );
  return { s, xyz: build(s.pose).point.toArray() };
}
export function fixedSummary(s: Session) {
  return parts
    .filter((k) => s.locks[k] !== "free")
    .map(
      (k) =>
        partLabel[k] + " " + (s.locks[k] === "pin" ? "pinned" : "installed"),
    )
    .join(" · ");
}
export function exportPlacement(s: Session) {
  downloadJSON(s, "reach-outlet.json");
}
export function downloadJSON(s: unknown, filename: string) {
  const a = document.createElement("a");
  const href = URL.createObjectURL(
    new Blob([JSON.stringify(s, null, 2)], { type: "application/json" }),
  );
  a.href = href;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 5000);
}
