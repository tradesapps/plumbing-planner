import { orderBlock } from "./order-block";
import type { BranchStudy } from "./fixed-b";
const down = (v: number) => inch(Math.floor(v * 100000) / 100000);
const up = (v: number) => inch(Math.ceil(v * 100000) / 100000);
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
 <li>One more bend · at most ${Math.ceil(angle * 1000) / 1000}° available, below the smallest 22.5° bend.</li>
 <li>Two or more · the first two legs need ${down(result.required)} along the wall. Only ${up(result.space)} remains.</li></ul>`;
}

export function profilePanel(study: BranchStudy, rotated: boolean) {
  const select = document.getElementById("profileSize") as HTMLSelectElement;
  const output = document.getElementById("profileReport")!;
  function update() {
    const q = orderBlock(study, rotated, +select.value, true);
    const blocked = q.status === "excluded";
    const positive = q.status === "found";
    output.dataset.state = q.status;
    const title = positive
      ? "A route survives at the rotated pin"
      : blocked
        ? "Excluded for these parts at every permitted pitch"
        : "The calculation leaves a gap";
    const straight = positive
      ? "The full route still clears B at 0.257″/ft."
      : q.tail === "excluded"
        ? "The bore or B blocks both headings."
        : "A turn beside B remains unresolved. No route verified.";
    const chord = q.chordX - q.space;
    const longer =
      chord > 0
        ? `Two or more turns need at least ${down(q.chordX)} along the wall, exceeding the available ${up(q.space)}.`
        : `A longer chain also remains open. A lower bound of ${down(q.chordX)} fits within ${up(q.space)}.`;
    output.innerHTML = `<strong>${title}</strong><p>${straight}</p><p>Between the 323 and the stud, a single extra bend needs more angle than available. ${longer}</p>`;
  }
  select.onchange = update;
  update();
}
