import { tailBlock, tailExample } from "./tail-block";
import type { BranchStudy } from "./fixed-b";

export function lastTurn(study: BranchStudy, rotated: boolean) {
  const test = tailBlock(study, rotated, 32);
  const e = (id: string) => document.getElementById(id)!;
  const input = e("turnPoint") as HTMLInputElement;
  const pitch = rotated ? 0.257 : 0.25;
  const placement = study.at(0, true, pitch);
  if (test.status === "excluded" && placement.status === "conditional")
    throw Error("Exclusion contradicts replay");
  e("turnOutcome").textContent =
    test.status === "excluded"
      ? "Extra bends cannot clear this last crossing."
      : placement.status === "conditional"
        ? "The rotated pin admits the straight run."
        : "Coverage unfinished.";
  e("turnWhy").textContent =
    test.status === "excluded"
      ? "One direction misses the bore. In the other, either the pipe crosses B or the first bend hits B. This covers 0.25–0.26″/ft through the same last stud."
      : "The passing layout uses a different socket position and a rise of 0.257″/ft. The full route is shown in 3D.";
  const fmt = (v: number) => +v.toFixed(6) + "″";
  function update() {
    const u = +input.value / 100;
    const row = tailExample(
      test,
      pitch,
      u === 1 ? test.maxX : 24.6 + u * (test.maxX - 24.6),
    );
    const X = (x: number) => (x - 23) * 46,
      Z = (z: number) => 174 - z * 46;
    const b = test.tube.a;
    const x = X(row.x),
      y = Z(row.z);
    e("turnPlan").innerHTML =
      `<rect x="0" y="0" width="320" height="244" rx="8" fill="#e9eff0"/>
  <path d="M${X(26.5)} 13h69v161h-69z" fill="#ddbe92"/>
  <rect x="${X(26.5)}" y="${Z(test.last.z + 1.0625)}" width="69" height="${46 * 2.125}" fill="#f9faf8" stroke="#856237" stroke-dasharray="4 3"/>
  <path d="M${x} ${y}L320 ${Z(row.at(23 + 320 / 46))}" stroke="#007f72" stroke-width="87.4"/>
  <path d="M0 ${Z(row.at(23))}L320 ${Z(row.at(23 + 320 / 46))}" stroke="white" stroke-dasharray="5 4"/>
  <circle cx="${X(b.x)}" cy="${Z(b.z)}" r="${46 * 1.1875}" fill="#de9f33"/>
  <circle cx="${x}" cy="${y}" r="57.5" fill="#c63b24" fill-opacity=".39" stroke="#a23523" stroke-width="2"/>
  <g text-anchor="middle" font-size="13" font-weight="600"><text x="${x}" y="${y + 5}" fill="white">Turn</text><text x="${X(b.x)}" y="${Z(b.z) + 5}">B</text><text x="275" y="${Z(row.at(29)) + 5}" fill="white">A</text><text x="${X(27.25)}" y="151">Stud</text></g>`;
    e("turnGap").textContent =
      "Bend center X " +
      fmt(row.x) +
      " · " +
      fmt(-row.gap) +
      " overlap with B. " +
      (row.wall > 0
        ? fmt(row.wall) + " past the stud face, allowing for the bore."
        : "Bend stays outside the stud.");
  }
  input.oninput = update;
  update();
}
