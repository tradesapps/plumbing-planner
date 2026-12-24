import type { Lane3Inspection } from "./lane3/route-inspect";
import type { LoadedLane3Route } from "./lane3/route-load";

export function formatInspectInches(value: number): string {
  const rounded = Math.round(value * 10000) / 10000;
  return `${rounded}"`;
}

export function formatOptionalFixed(value: unknown, digits: number, suffix = ""): string {
  return typeof value === "number" && Number.isFinite(value) ? `${value.toFixed(digits)}${suffix}` : "—";
}

export function renderLane3Inspector(host: HTMLElement, loaded: LoadedLane3Route, inspection: Lane3Inspection): void {
  host.replaceChildren();
  host.append(card("Lane 3 route viewer", [
    line("Route", loaded.title),
    line("Source", loaded.source),
    line("Mode", "Read-only. Classic and lane editing stay unchanged until you exit."),
    line("Fitting markers", "Schematic. Each marker uses the largest pipe joined through connections."),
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
      `${change.id} · ${formatOptionalFixed(change.amountIn, 2, '"')} · cost ${typeof change.cost === "number" && Number.isFinite(change.cost) ? change.cost : "—"}${change.replacesOpeningId ? ` · replaces ${change.replacesOpeningId}` : ""}`,
    ))
    : [noteEl("None declared.")]));

  const audit = inspection.fittingSpace;
  host.append(card("Fitting-space audit", [
    badge("Status", audit?.status ?? "unavailable", statusTone(audit?.status ?? "unavailable")),
    noteEl("This audit is independent of the port-network checker."),
    ...(audit?.review.length
      ? audit.review.map((item) => noteEl(item, "warn"))
      : [noteEl(audit ? "No fitting-selection review items." : "Fitting-space audit did not run.")]),
  ]));

  const pieces = [...(audit?.pieces ?? [])]
    .filter((piece) => piece.gapIn !== null)
    .sort((a, b) => (a.gapIn ?? 0) - (b.gapIn ?? 0))
    .slice(0, 8);
  host.append(card("Tightest fitting-space gaps", pieces.length
    ? pieces.map((piece) => line(
      piece.pipeId,
      `${formatOptionalFixed(piece.gapIn, 3, '"')} exposed · ${piece.difficulty}${piece.supplementalVent ? " · supplemental vent" : ""}`,
    ))
    : [noteEl(audit ? "No measured exposed-pipe gaps." : "Fitting-space audit did not run.")]));
  if (audit?.blockers.length) {
    host.append(card("Fitting-space blockers", audit.blockers.map((item) => noteEl(item, "fail"))));
  }

  const table = document.createElement("table");
  table.innerHTML = "<thead><tr><th>Opening</th><th>Kind</th><th>Member</th><th>Center</th><th>Dia</th><th>Edge margin</th><th>Pipe clearance</th></tr></thead>";
  const body = document.createElement("tbody");
  for (const row of inspection.openings) {
    const tr = document.createElement("tr");
    if (row.moved) tr.classList.add("moved-hole");
    if (row.zeroSpare) tr.classList.add("zero-spare");
    if (row.breakout) tr.classList.add("breakout");
    const flags = [
      row.status,
      row.moved ? "moved" : "",
      row.breakout ? "breakout" : "",
      row.zeroSpare && !row.breakout ? "zero spare" : "",
      row.replacesOpeningId ? `from ${row.replacesOpeningId}` : "",
    ].filter(Boolean).join(" · ");
    tr.append(
      cell(row.id),
      cell(flags),
      cell(`${row.memberKind} ${row.memberId}`),
      cell(`${formatOptionalFixed(row.center?.x, 2)}, ${formatOptionalFixed(row.center?.y, 2)}, ${formatOptionalFixed(row.center?.z, 2)}`),
      cell(formatOptionalFixed(row.diameterIn, 2, '"')),
      cell(row.edgeMarginIn === null ? "—" : formatInspectInches(row.edgeMarginIn)),
      cell(row.pipeClearanceIn === null ? "—" : formatInspectInches(row.pipeClearanceIn)),
    );
    body.append(tr);
  }
  table.append(body);
  const openings = card("Existing vs proposed openings", [
    noteEl("Edge margin is the signed distance from the opening edge to the member boundary. Pipe clearance is diametral: opening diameter minus pipe OD. A negative edge margin is flagged as breakout."),
  ]);
  openings.append(table);
  host.append(openings);
}

function findingsCard(title: string, findings: Array<{ rule: string; objectId?: string; message: string; measured?: number; required?: number }>, tone: string): HTMLElement {
  return card(title, findings.length
    ? findings.map((finding) => noteEl(
      `${finding.rule}${finding.objectId ? ` · ${finding.objectId}` : ""}: ${finding.message}${
        finding.measured !== undefined ? ` (measured ${formatOptionalFixed(finding.measured, 3)}` : ""
      }${finding.required !== undefined ? `, required ${formatOptionalFixed(finding.required, 3)}` : ""}${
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
  if (tone.trim()) row.querySelector("b")?.classList.add(tone);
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
  if (status === "rejected" || status === "blocked") return "fail";
  if (status === "needs_review" || status === "unsupported") return "warn";
  return "";
}
