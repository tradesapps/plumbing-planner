import type { dropChoice } from "./drop-choice";
import type { Reference, Delta } from "./outlet-box";
type Result = ReturnType<typeof dropChoice>;

export function dropPanel(
  answer: Result,
  fixed: number | undefined,
  apply: () => void,
  inspect: (d: Delta, source: Reference) => void,
) {
  const report = document.getElementById("commonDrop")!;
  report.replaceChildren();
  const add = (text: string) => {
    const line = document.createElement("p");
    line.textContent = text;
    report.append(line);
  };
  const { outer, choice } = answer;
  if (choice) {
    const v = choice.length;
    if (fixed === v) {
      add(
        "The proposed drop is pinned. Both ends remain fixed throughout the measurement range.",
      );
      return;
    }
    add(
      "A " +
        v.toFixed(5) +
        "″ drop covers all eight corners and the readings between them with either reference. Other cuts change. The display rounds the length, so verify the measured parts.",
    );
    if (fixed !== undefined) {
      add("Release the existing pin first if that pipe is still loose.");
      return;
    }
    const use = document.createElement("button");
    use.id = "useDrop";
    use.textContent = "Preview and pin this cut";
    use.onclick = apply;
    report.append(use);
    return;
  }
  if (!outer?.empty || !outer.low || !outer.high) {
    add("No common drop verified. Other cuts and rolls are open.");
    return;
  }
  add(
    answer.status === "profile"
      ? "Conflict under the assumed 1½″ corner radius. Check the actual first elbow."
      : outer.one
        ? "One corner fails even with the drop free. These elbow angles and rolls cannot cover the range."
        : "The readings need different drop lengths at these rolls. One fixed cut cannot serve them all.",
  );
  const row = document.createElement("div");
  row.className = "boxActions";
  for (const [index, limit] of [outer.low, outer.high].entries()) {
    const low = index === 0;
    const length =
      (low ? Math.floor(limit.value * 1e5) : Math.ceil(limit.value * 1e5)) /
      1e5;
    add(
      (limit.source === "family" ? "Revit" : "Catalog") +
        " · " +
        limit.reason +
        " needs " +
        (low ? "at least " : "at most ") +
        length +
        "″. XYZ offsets " +
        limit.d.map((v) => (v > 0 ? "+1/16" : "−1/16")).join(", ") +
        ".",
    );
    const b = document.createElement("button");
    b.id = low ? "minimumDrop" : "maximumDrop";
    b.textContent = low ? "Check minimum" : "Check maximum";
    b.onclick = () => inspect(limit.d, limit.source);
    row.append(b);
  }
  add(
    "Short by at least " +
      Math.floor((outer.low.value - outer.high.value) * 1e5) / 1e5 +
      "″. Changing the arrangement could change the result.",
  );
  report.append(row);
}
