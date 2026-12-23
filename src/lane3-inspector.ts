import type { Lane3Inspection } from "./lane3/route-inspect";
import type { LoadedLane3Route } from "./lane3/route-load";

export function renderLane3Inspector(host: HTMLElement, loaded: LoadedLane3Route, inspection: Lane3Inspection): void {
  host.replaceChildren();
  host.append(card("Lane 3 route viewer", [
    line("Route", loaded.title),
    line("Source", loaded.source),
    line("Mode", "Read-only. Classic and lane editing stay unchanged until you exit."),
  ]));

  if (loaded.coordinateNotes.length) {
    host.append(card("Coordinate notes", loaded.coordinateNotes.map((note) => noteEl(note))));
  }

  const status = inspection.check?.status ?? "unavailable";
  const selection = inspection.selection;
  host.append(card("Checker", [
    badge("Status", status, statusTone(status)),
    line("searchTier", selection?.searchTier ?? "—"),
    line("yellowAlternative", selection ? String(selection.yellowAlternative) : "—"),
    line("stationSweepScope", selection?.stationSweepScope ?? "—"),
    line("stationSweepStatus", selection?.stationSweepStatus ?? "—"),
    line("optimizationComplete", selection ? String(selection.optimizationComplete) : "—"),
    inspection.conversionError ? noteEl(inspection.conversionError, "fail") : null,
    inspection.inspectError ? noteEl(inspection.inspectError, "fail") : null,
    inspection.missingInputs.length ? noteEl(`Job inputs missing: ${inspection.missingInputs.join(", ")}`, "fail") : null,
  ]));

  host.append(findingsCard("Violations", inspection.check?.violations ?? [], "fail"));
  host.append(findingsCard("Needs review", inspection.check?.needsReview ?? [], "warn"));
  host.append(card("Unsupported rules", (inspection.check?.unsupportedRules ?? []).length
    ? (inspection.check?.unsupportedRules ?? []).map((rule) => noteEl(rule, "warn"))
    : [noteEl("None.")]));
  host.append(findingsCard("Warnings and modifications", inspection.check?.warnings ?? [], "warn"));

  const mods = inspection.modifications;
  host.append(card("Physical modifications", mods.length
    ? mods.map((change) => line(
      change.kind,
      `${change.id} · ${change.amountIn.toFixed(2)}" · cost ${change.cost}${change.replacesOpeningId ? ` · replaces ${change.replacesOpeningId}` : ""}`,
    ))
    : [noteEl("None declared.")]));

  const pieces = [...(inspection.fittingSpace?.pieces ?? [])]
    .filter((piece) => piece.gapIn !== null)
    .sort((a, b) => (a.gapIn ?? 0) - (b.gapIn ?? 0))
    .slice(0, 8);
  host.append(card("Tightest fitting-space gaps", pieces.length
    ? pieces.map((piece) => line(
      piece.pipeId,
      `${piece.gapIn!.toFixed(3)}" exposed · ${piece.difficulty}${piece.supplementalVent ? " · supplemental vent" : ""}`,
    ))
    : [noteEl(inspection.fittingSpace ? "No measured exposed-pipe gaps." : "Fitting-space audit did not run.")]));
  if (inspection.fittingSpace?.blockers.length) {
    host.append(card("Fitting-space blockers", inspection.fittingSpace.blockers.map((item) => noteEl(item, "fail"))));
  }

  const table = document.createElement("table");
  table.innerHTML = "<thead><tr><th>Opening</th><th>Kind</th><th>Member</th><th>Center</th><th>Dia</th><th>Spare</th></tr></thead>";
  const body = document.createElement("tbody");
  for (const row of inspection.openings) {
    const tr = document.createElement("tr");
    if (row.moved) tr.classList.add("moved-hole");
    if (row.zeroSpare) tr.classList.add("zero-spare");
    const flags = [
      row.status,
      row.moved ? "moved" : "",
      row.zeroSpare ? "zero spare" : "",
      row.replacesOpeningId ? `from ${row.replacesOpeningId}` : "",
    ].filter(Boolean).join(" · ");
    tr.append(
      cell(row.id),
      cell(flags),
      cell(`${row.memberKind} ${row.memberId}`),
      cell(`${row.center.x.toFixed(2)}, ${row.center.y.toFixed(2)}, ${row.center.z.toFixed(2)}`),
      cell(`${row.diameterIn.toFixed(2)}"`),
      cell(row.spareIn === null ? "—" : `${row.spareIn.toFixed(2)}"`),
    );
    body.append(tr);
  }
  table.append(body);
  const openings = card("Existing vs proposed openings", [
    noteEl("Existing job openings stay visible even when a move-hole change replaces them. Moved rows and zero-spare bores are highlighted."),
  ]);
  openings.append(table);
  host.append(openings);
}

function findingsCard(title: string, findings: Array<{ rule: string; objectId?: string; message: string; measured?: number; required?: number }>, tone: string): HTMLElement {
  return card(title, findings.length
    ? findings.map((finding) => noteEl(
      `${finding.rule}${finding.objectId ? ` · ${finding.objectId}` : ""}: ${finding.message}${
        finding.measured !== undefined ? ` (measured ${finding.measured.toFixed(3)}` : ""
      }${finding.required !== undefined ? `, required ${finding.required.toFixed(3)}` : ""}${
        finding.measured !== undefined ? ")" : ""
      }`,
      tone,
    ))
    : [noteEl("None.")]);
}

function card(title: string, children: Array<HTMLElement | null>): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "card";
  const heading = document.createElement("h2");
  heading.textContent = title;
  wrap.append(heading);
  for (const child of children) if (child) wrap.append(child);
  return wrap;
}

function line(label: string, value: string | number): HTMLElement {
  const row = document.createElement("div");
  row.className = "stat";
  const name = document.createElement("span");
  name.textContent = label;
  const amount = document.createElement("b");
  amount.textContent = String(value);
  row.append(name, amount);
  return row;
}

function badge(label: string, value: string, tone: string): HTMLElement {
  const row = line(label, value);
  row.querySelector("b")?.classList.add(tone);
  return row;
}

function noteEl(text: string, tone = ""): HTMLElement {
  const note = document.createElement("p");
  note.className = tone ? `note ${tone}` : "note";
  note.textContent = text;
  return note;
}

function cell(text: string): HTMLTableCellElement {
  const td = document.createElement("td");
  td.textContent = text;
  return td;
}

function statusTone(status: string): string {
  if (status === "screened") return "pass";
  if (status === "rejected") return "fail";
  if (status === "needs_review" || status === "unsupported") return "warn";
  return "";
}
