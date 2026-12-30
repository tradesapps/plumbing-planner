import { orderBlock } from "./order-block";
import type { BranchStudy } from "./fixed-b";
const inch = (v: number) => +v.toFixed(5) + "″";
export function orderPanel(s: BranchStudy, rotated: boolean) {
  const result = orderBlock(s, rotated);
  const e = (id: string) => document.getElementById(id)!;
  const names = {
    excluded: "No arrangement with these four parts",
    found: "The direct 323 works after rotation",
    unfinished: "Some arrangements remain open",
  };
  e("orderStatus").textContent = names[result.status];
  e("orderRoom").textContent =
    "Available rise to the wye socket · " +
    inch(result.available) +
    ". Starting at the 601, these are the minimum rises before a run can head through the stud.";
  e("firstPart").innerHTML = result.choices
    .map(
      (p, i) =>
        `<button aria-pressed="false" data-part="${i}"><span>${p.name}</span><span class="track"><span style="width:${(100 * p.minRise) / 2.1}%;background:${p.blocked ? "#b75130" : "#147969"}"></span><i style="left:${(100 * result.available) / 2.1}%"></i></span><b>${inch(p.minRise)}</b></button>`,
    )
    .join("");
  const buttons = Array.from(e("firstPart").querySelectorAll("button"));
  function choose(i: number) {
    buttons.forEach((b, j) => b.setAttribute("aria-pressed", String(i === j)));
    const part = result.choices[i];
    e("partWhy").textContent = part.blocked
      ? `This ${part.angle}° part needs at least ${inch(part.setback)} from the seat to its center. ${part.angle === 22.5 ? "A second turn is essential, consuming more height. " : ""}Short by at least ${inch(Math.floor(part.shortfall * 100000) / 100000)}.`
      : "The 323 seats directly. Check how much room remains before the last stud.";
  }
  buttons.forEach((b, i) => (b.onclick = () => choose(i)));
  choose(4);
  const angle = (Math.acos(result.dot) * 180) / Math.PI;
  e("moreTurns").innerHTML = `<strong>After the 323</strong><ul>
 <li>Straight to the stud · ${result.tail === "excluded" ? "blocked at the bore or B" : result.status === "found" ? "verified at 0.257″ per foot" : "open"}.</li>
 <li>One more bend · at most ${angle.toFixed(3)}° available, below the smallest 22.5° bend.</li>
 <li>Two or more · the first two legs need ${inch(result.required)} along the wall. Only ${inch(result.space)} remains.</li></ul>`;
}
