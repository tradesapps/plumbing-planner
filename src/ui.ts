import { FITTINGS, PIPE_OD_SOURCE } from "./data/fittings";
import { buildTree, type DwvGraph, type DwvTree, type GraphHit } from "./dwv/graph";
import { worstStatus } from "./dwv/rules";
import { formatFtIn, formatIn, formatSlope } from "./geom";
import { activeObstacles, lowestOutsideY, obstaclePassages } from "./obstacles";
import { pipeBodyRadius } from "./route";
import type { Analysis, Project, RunSpec } from "./types";

export interface PanelActions {
  onFreeze?: (runId: string, done: boolean) => void;
  onCleanout?: (runId: string, mode: "auto" | "none" | "user") => void;
  onHighlight?: (runIds: string[]) => void;
}

export interface DwvPanel {
  graph: DwvGraph;
  hits: GraphHit[];
}

export interface Panel {
  element: HTMLElement;
  setTab: (name: string) => void;
}

export function renderPanel(host: HTMLElement, analysis: Analysis, actions: PanelActions = {}, dwv?: DwvPanel): Panel {
  host.replaceChildren();
  const tabs = ["Overview", "Tree", "Runs", "Holes", "Rules", "Parts", "Fittings"];
  const tabRow = el("div", "tabs");
  const body = el("div");
  let current = "Overview";
  const buttons = tabs.map((name) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    button.addEventListener("click", () => show(name));
    tabRow.append(button);
    return button;
  });
  host.append(tabRow, body);

  function show(name: string): void {
    current = name;
    buttons.forEach((button) => button.setAttribute("aria-pressed", String(button.textContent === name)));
    body.replaceChildren(section(name, analysis, actions, dwv));
  }
  show(current);
  return { element: host, setTab: show };
}

function section(name: string, analysis: Analysis, actions: PanelActions, dwv?: DwvPanel): HTMLElement {
  if (name === "Tree") return treeSection(analysis, actions, dwv);
  if (name === "Runs") return runsSection(analysis, actions);
  if (name === "Holes") return holesSection(analysis);
  if (name === "Rules") return rulesSection(analysis);
  if (name === "Parts") return partsSection(analysis);
  if (name === "Fittings") return fittingsSection();
  return overview(analysis);
}

function treeSection(analysis: Analysis, actions: PanelActions, dwv?: DwvPanel): HTMLElement {
  const wrap = el("div", "dwv-tree");
  if (!dwv) {
    wrap.append(note("The graph is built after a route."));
    return wrap;
  }
  const select = document.createElement("select");
  select.ariaLabel = "Tree root";
  const roots = [
    { id: "stack", label: "Stack" },
    { id: "main", label: "Main drain" },
    ...analysis.project.fixtures.map((fixture) => ({ id: `fix:${fixture.id}`, label: fixture.name })),
  ];
  for (const root of roots) {
    const option = document.createElement("option");
    option.value = root.id;
    option.textContent = root.label;
    select.append(option);
  }
  const host = el("div");
  const draw = () => {
    host.replaceChildren();
    const tree = buildTree(dwv.graph, (id) => worstStatus(dwv.hits, id), select.value);
    host.append(tree ? renderBranch(tree, actions, dwv.graph, 0) : note("That root is not in this route."));
  };
  select.addEventListener("change", draw);
  wrap.append(select, host);
  draw();
  return wrap;
}

function renderBranch(node: DwvTree, actions: PanelActions, graph: DwvGraph, depth: number): HTMLElement {
  const wrap = el("div", "tree-node");
  const row = el("div", "tree-row");
  row.style.paddingLeft = `${depth * 0.85}rem`;
  const caret = document.createElement("button");
  caret.type = "button";
  caret.className = "tree-caret";
  const kids = el("div", "tree-kids");
  let open = depth < 5 && node.children.length > 0;
  const paint = () => {
    const expandable = node.children.length > 0;
    caret.textContent = expandable ? (open ? "▾" : "▸") : "";
    caret.disabled = !expandable;
    caret.setAttribute("aria-expanded", String(open));
    caret.setAttribute("aria-label", open ? `Collapse ${node.name}` : `Expand ${node.name}`);
    kids.hidden = !open;
  };
  caret.addEventListener("click", () => {
    if (!node.children.length) return;
    open = !open;
    paint();
  });
  const mark = document.createElement("span");
  mark.className = `mark ${node.status}`;
  mark.textContent = node.status === "pass" ? "○" : "●";
  const label = document.createElement("button");
  label.type = "button";
  label.className = "tree-label";
  label.textContent = node.name;
  label.addEventListener("click", () => actions.onHighlight?.(runIdsFor(node, graph)));
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "ArrowRight" && node.children.length && !open) {
      open = true;
      paint();
      event.preventDefault();
    } else if (event.key === "ArrowLeft" && open) {
      open = false;
      paint();
      event.preventDefault();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      moveTreeFocus(label, event.key === "ArrowDown" ? 1 : -1);
      event.preventDefault();
    }
  };
  caret.addEventListener("keydown", onKey);
  label.addEventListener("keydown", onKey);
  row.append(caret, mark, label);
  wrap.append(row);
  for (const child of node.children) kids.append(renderBranch(child, actions, graph, depth + 1));
  wrap.append(kids);
  paint();
  return wrap;
}

function moveTreeFocus(from: HTMLButtonElement, step: number): void {
  const root = from.closest(".dwv-tree");
  if (!root) return;
  const labels = Array.from(root.querySelectorAll<HTMLButtonElement>(".tree-label")).filter((button) => button.offsetParent !== null);
  const index = labels.indexOf(from);
  const next = labels[index + step];
  next?.focus();
}

function runIdsFor(node: DwvTree, graph: DwvGraph): string[] {
  if (node.kind === "group" || node.id.startsWith("tee:")) {
    const ids = new Set<string>();
    const walk = (item: DwvTree) => {
      if (item.kind === "main") ids.add("main-drain");
      else if (item.kind === "stack" || item.kind === "terminal") ids.add("air-stack");
      else if (item.runId) ids.add(item.runId);
      for (const child of item.children) walk(child);
    };
    walk(node);
    return [...ids];
  }
  if (node.kind === "main") return ["main-drain"];
  if (node.kind === "stack" || node.kind === "terminal") return ["air-stack"];
  if (node.kind === "fixture") {
    const ids = new Set<string>();
    if (node.runId) ids.add(node.runId);
    for (const edge of graph.edges) {
      if (edge.from !== node.id) continue;
      const next = graph.nodes.find((item) => item.id === edge.to);
      if (next?.runId) ids.add(next.runId);
    }
    return [...ids];
  }
  return node.runId ? [node.runId] : [];
}

function runsSection(analysis: Analysis, actions: PanelActions): HTMLElement {
  const wrap = el("div", "run-tree");
  const project = analysis.project;
  const note = el("p", "note");
  note.textContent = "Done freezes that run. It is saved with the job, drawn as existing, and the router leaves it while it plans the rest. Uncheck it to route it again.";
  wrap.append(note);
  const main = project.runs.find((run) => run.id === "main-drain");
  const stack = project.runs.find((run) => run.id === "air-stack");
  const drains = project.runs.filter((run) => run.service === "drain" && run.id !== "main-drain" && !run.id.includes("cleanout"));
  const vents = project.runs.filter((run) => run.service === "vent" && run.id !== "air-stack");
  wrap.append(branch("From the drain", main, drains.filter((run) => endsNear(run, main)), actions, project));
  wrap.append(branch("From the stack", stack, vents.filter((run) => endsNear(run, stack)), actions, project));
  const used = new Set<string>();
  for (const fixture of project.fixtures) {
    const mine = project.runs.filter((run) => run.id === fixture.drainRunId || run.id === fixture.ventRunId || run.id.startsWith(`${fixture.id}-`));
    for (const run of mine) used.add(run.id);
    wrap.append(branch(fixture.name, undefined, mine, actions, project));
  }
  const rest = project.runs.filter((run) => run.id !== "main-drain" && run.id !== "air-stack" && !used.has(run.id) && !run.id.includes("cleanout"));
  if (rest.length) wrap.append(branch("Other runs", undefined, rest, actions, project));
  const cleanouts = project.routeChoices?.cleanouts ?? [];
  if (cleanouts.length) {
    const card = el("div", "card");
    card.append(heading("Cleanouts"));
    for (const item of cleanouts) {
      const line = el("p", "note");
      line.textContent = `${item.riser ? "Riser" : "Plug"} on ${item.runId}: ${item.why}`;
      card.append(line);
    }
    wrap.append(card);
  }
  return wrap;
}

function branch(title: string, root: RunSpec | undefined, runs: RunSpec[], actions: PanelActions, project: Project): HTMLElement {
  const details = document.createElement("details");
  details.open = true;
  const summary = document.createElement("summary");
  summary.textContent = root ? `${title}: ${root.name}` : title;
  details.append(summary);
  if (root) details.append(runRow(root, actions, project, true));
  for (const run of runs) details.append(runRow(run, actions, project, false));
  if (!root && !runs.length) {
    const empty = el("p", "note");
    empty.textContent = "Nothing ties in here.";
    details.append(empty);
  }
  return details;
}

function runRow(run: RunSpec, actions: PanelActions, project: Project, locked: boolean): HTMLElement {
  const row = el("div", "run-row");
  const label = document.createElement("label");
  const box = document.createElement("input");
  box.type = "checkbox";
  box.checked = run.existing === true;
  box.disabled = locked || !actions.onFreeze;
  box.addEventListener("change", () => actions.onFreeze?.(run.id, box.checked));
  label.append(box, document.createTextNode(locked ? " Existing" : " Done"));
  const name = document.createElement("span");
  name.textContent = run.name;
  row.append(label, name);
  if (!locked && run.service === "drain" && actions.onCleanout) {
    const select = document.createElement("select");
    select.ariaLabel = `Cleanout for ${run.name}`;
    for (const [value, text] of [
      ["auto", "Auto"],
      ["none", "None"],
      ["user", "Placed"],
    ] as const) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = text;
      select.append(option);
    }
    select.value = run.cleanout ?? project.routeChoices?.cleanout ?? "auto";
    if (select.value !== "auto" && select.value !== "none" && select.value !== "user") select.value = "auto";
    select.addEventListener("change", () => {
      const mode = select.value === "none" || select.value === "user" ? select.value : "auto";
      actions.onCleanout?.(run.id, mode);
    });
    row.append(select);
  }
  return row;
}

function endsNear(run: RunSpec, root: RunSpec | undefined): boolean {
  if (!root || run.id === root.id) return false;
  const end = run.points[run.points.length - 1];
  if (!end) return false;
  return root.points.some((point) => Math.hypot(point.x - end.x, point.y - end.y, point.z - end.z) < 3);
}

function overview(analysis: Analysis): HTMLElement {
  const wrap = el("div");
  const align = analysis.misalignment;
  wrap.append(
    callout(
      `Stud bay center ${formatIn(align.studBayCenterIn)}, joist bay center ${formatIn(align.joistBayCenterIn)}. The stack is ${formatIn(Math.abs(align.offsetIn))} off the joist grid.`,
    ),
  );
  const tight = analysis.budgets.find((budget) => budget.runId === "washer-drain");
  if (tight) {
    wrap.append(
      callout(
        `${tight.name}: ${tight.marginIn.toFixed(2)} in to spare after ${formatIn(tight.requiredFallIn)} of fall over ${formatFtIn(tight.lengthIn)}. ${tight.limitedBy}`,
      ),
    );
  }
  const scores = el("div", "card");
  scores.append(heading("Route scores"));
  scores.append(note("Holes count first, then fittings, then pipe. A route with a hard failure is ranked behind one that passes, even if it drills less."));
  for (const comparison of analysis.comparisons) {
    scores.append(el("h3", "", comparison.name));
    const table = document.createElement("table");
    table.innerHTML = "<thead><tr><th>Route</th><th>Holes</th><th>Fittings</th><th>Fails</th><th></th></tr></thead>";
    const body = document.createElement("tbody");
    for (const option of comparison.options) {
      const row = document.createElement("tr");
      const mark = option.recommended ? "recommended" : option.manual ? "manual" : "";
      row.innerHTML = `<td>${option.label}</td><td>${option.score.holes}</td><td>${option.score.fittings}</td><td class="${option.score.hardFails ? "fail" : "pass"}">${option.score.hardFails}</td><td>${mark}</td>`;
      body.append(row);
    }
    table.append(body);
    scores.append(table);
  }
  wrap.append(scores);

  const slope = el("div", "card");
  slope.append(heading("Slope budget"));
  slope.append(note(`Asked slope is ${formatSlope(analysis.project.slopeInPerFt)}. Each horizontal drain is checked, including the main.`));
  const slopeTable = document.createElement("table");
  slopeTable.innerHTML = "<thead><tr><th>Run</th><th>Slope</th><th>Fall</th><th>Need</th><th>Spare</th></tr></thead>";
  const slopeBody = document.createElement("tbody");
  for (const budget of analysis.budgets) {
    const row = document.createElement("tr");
    const shown = budget.drainageSlopeInPerFt ?? budget.slopeInPerFt;
    const worst = budget.worstSegment
      ? ` <small>worst ${formatSlope(budget.worstSegment.slopeInPerFt)} over ${budget.worstSegment.planIn.toFixed(1)}"</small>`
      : "";
    row.innerHTML = `<td>${budget.name}</td><td>${formatSlope(shown)}${worst}</td><td>${formatIn(budget.actualFallIn)}</td><td>${formatIn(budget.requiredFallIn)}</td><td class="${budget.status}">${budget.marginIn.toFixed(2)} in</td>`;
    slopeBody.append(row);
  }
  slopeTable.append(slopeBody);
  slope.append(slopeTable);
  wrap.append(slope);
  const stack = analysis.wcStack;
  if (stack) {
    const card = el("div", "card");
    card.append(heading("Water closet stack"));
    card.append(note(stack.note));
    const table = document.createElement("table");
    table.innerHTML = "<thead><tr><th>Line</th><th>Elevation</th><th></th></tr></thead>";
    const body = document.createElement("tbody");
    for (const line of stack.lines) {
      const row = document.createElement("tr");
      row.innerHTML = `<td>${line.label}</td><td>${line.y.toFixed(3)}"</td><td>${line.detail}</td>`;
      body.append(row);
    }
    const tie = document.createElement("tr");
    const tone = stack.marginIn < -0.05 ? "fail" : stack.marginIn < 0.5 ? "deviation" : "pass";
    tie.innerHTML = `<td>Tie-in at 2%</td><td class="${tone}">${stack.marginIn.toFixed(2)}" margin</td><td>Required centerline ${stack.requiredCenterY.toFixed(3)}" over ${stack.planIn.toFixed(1)}". Main centerline ${stack.mainCenterY.toFixed(3)}". Shortfall ${stack.shortfallIn.toFixed(2)}".</td>`;
    body.append(tie);
    const wood = document.createElement("tr");
    wood.innerHTML = `<td>Outlet vs joists</td><td>${stack.outletClearanceIn.toFixed(2)}"</td><td>Outside bottom of the 3" above the joist bottom. Joist top ${stack.joistTopY.toFixed(3)}", joist bottom ${stack.joistBottomY.toFixed(3)}".</td>`;
    body.append(wood);
    table.append(body);
    card.append(table);
    wrap.append(card);
  }

  const obstacles = activeObstacles(analysis.project);
  const removedBlocking = (analysis.project.obstacles ?? []).filter((item) => item.removed);
  if (obstacles.length || removedBlocking.length) {
    const card = el("div", "card");
    card.append(heading("Joist blocking"));
    if (obstacles.length) {
      const sample = obstacles[0];
      const outside = lowestOutsideY(analysis.project, sample);
      card.append(
        note(
          `Outside bottom stays at or above ${outside.toFixed(2)}" (the piece is ${sample.heightFromBottomIn.toFixed(2)}" off the joist bottom, plus ${analysis.project.pipeClearanceIn}" clearance). A blank bay list spans every bay.`,
        ),
      );
      const passages = obstaclePassages(analysis.project, analysis.built, (run, at) => pipeBodyRadius(analysis.project, run, at));
      for (const passage of passages) {
        const line = el("div", "stat");
        const tone = passage.marginIn < -0.05 ? "fail" : passage.marginIn < 0.5 ? "deviation" : "pass";
        line.innerHTML = `<span>${passage.runId}</span><b class="${tone}">${passage.marginIn.toFixed(2)}" at the piece</b>`;
        card.append(line);
      }
    }
    if (removedBlocking.length) {
      card.append(
        note(
          "Structural change: blocking removed or relocated. The pipe is not held above that piece. The run downstream still has to make its slope to the main.",
        ),
      );
    }
    wrap.append(card);
  }

  const cross = el("div", "card");
  cross.append(heading("Pipe crossings"));
  const flagged = analysis.crossings.filter((item) => item.status !== "pass");
  const clear = analysis.crossings.length - flagged.length;
  if (flagged.length === 0) cross.append(note("No tight or conflicting crossings."));
  for (const item of flagged) {
    const line = el("div", "stat");
    line.innerHTML = `<span>${item.aRunId} / ${item.bRunId}</span><b class="${item.status}">${item.surfaceClearanceIn.toFixed(2)}"</b>`;
    cross.append(line, note(item.note));
  }
  if (clear > 0) cross.append(note(`${clear} other near pass${clear === 1 ? "" : "es"} clear the layout allowance.`));
  wrap.append(cross);
  return wrap;
}

function holesSection(analysis: Analysis): HTMLElement {
  const wrap = el("div", "card");
  wrap.append(heading("Hole schedule"));
  const choices = analysis.project.routeChoices;
  for (const shift of choices?.shifts ?? []) {
    const way = shift.inches > 0 ? "toward +X" : "toward -X";
    wrap.append(note(`${shift.name} shifted ${Math.abs(shift.inches).toFixed(1)}" ${way} of the marked center (±${shift.flexIn.toFixed(0)}" allowed) so the arm enters between studs.`));
  }
  if (choices?.trapAim) wrap.append(note(choices.trapAim));
  wrap.append(
    note(
      "Diameter is the pipe OD plus 1/8 inch. Joist rows show the offset from mid-depth and the wood left at the top and bottom. Stud and plate rows show the offset across the member and the wood left at each face.",
    ),
  );
  const table = document.createElement("table");
  table.innerHTML = "<thead><tr><th>Member</th><th>Run</th><th>Dia</th><th>Offset</th><th>Edge</th><th>Edge</th><th></th></tr></thead>";
  const body = document.createElement("tbody");
  const holes = analysis.holes.filter((hole) => hole.memberKind !== "subfloor");
  for (const hole of holes) {
    const joist = hole.memberKind === "joist";
    const edgeA = joist ? hole.edgeTopIn : hole.edgeNearIn;
    const edgeB = joist ? hole.edgeBottomIn : hole.edgeFarIn;
    const row = document.createElement("tr");
    row.innerHTML = `<td>${hole.memberLabel}</td><td>${hole.runId}</td><td>${hole.diameterIn.toFixed(2)}</td><td>${hole.offsetFromMidDepthIn.toFixed(2)}</td><td>${edgeA.toFixed(2)}</td><td>${edgeB.toFixed(2)}</td><td class="${hole.status}">${hole.status}</td>`;
    body.append(row);
  }
  table.append(body);
  wrap.append(table);
  const margins = analysis.project.trapMargins ?? [];
  if (margins.length) {
    wrap.append(heading("Below-floor traps"));
    wrap.append(note("The trap bottom is the outside of the fitting hub. Clearance is measured up from the joist bottom, the ceiling-drywall plane when the setting is 0. The bore edge is the wood left at the nearer face."));
    for (const margin of margins) {
      const bore =
        margin.boreEdgeIn === undefined
          ? "The arm does not bore a joist."
          : `Nearest bore is ${margin.boreEdgeIn.toFixed(2)}" from the ${margin.boreSide}, ${margin.boreOffsetIn?.toFixed(2)}" from mid-depth.`;
      const line = el("div", "stat");
      line.innerHTML = `<span>${margin.name}</span><b class="${margin.status}">${margin.bottomMarginIn.toFixed(2)}" above the joist bottom</b>`;
      wrap.append(line, note(bore));
    }
  }
  return wrap;
}

function rulesSection(analysis: Analysis): HTMLElement {
  const wrap = el("div");
  wrap.append(note("Plumbing checks follow the selected profile. Framing checks are residential structural guidance and are not a design. Nothing here quotes the code book."));
  for (const rule of analysis.rules) {
    const card = el("div", "card");
    const title = el("div", "stat");
    title.innerHTML = `<span>${rule.section} · ${rule.title}</span><b class="${rule.status}">${rule.status}</b>`;
    card.append(title);
    card.append(note(`${rule.subjectId}. ${rule.explanation}${rule.unverified ? " Threshold marked unverified." : ""}`));
    wrap.append(card);
  }
  return wrap;
}

function partsSection(analysis: Analysis): HTMLElement {
  const wrap = el("div", "card");
  wrap.append(heading("Cut and parts list"));
  wrap.append(note(analysis.parts.note));
  const table = document.createElement("table");
  table.innerHTML = "<thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Ext</th></tr></thead>";
  const body = document.createElement("tbody");
  for (const line of analysis.parts.lines) {
    const row = document.createElement("tr");
    const price = line.unitPrice === null ? "—" : `$${line.unitPrice.toFixed(2)}`;
    const ext = line.extended === null ? "—" : `$${line.extended.toFixed(2)}`;
    row.innerHTML = `<td>${line.label}<div class="note">${line.priceNote}</div></td><td>${line.qty} ${line.unit}</td><td>${price}</td><td>${ext}</td>`;
    body.append(row);
  }
  table.append(body);
  wrap.append(table);
  const total = el("div", "stat");
  total.innerHTML = `<span>PVC reference subtotal (unverified)</span><b>$${analysis.parts.referenceSubtotal.toFixed(2)}</b>`;
  wrap.append(total);
  wrap.append(note(`${analysis.parts.pipeFeet.toFixed(1)} ft of pipe is listed without a price. ${analysis.parts.unpricedLines} lines have no confirmed price and are not in the subtotal.`));
  return wrap;
}

function fittingsSection(): HTMLElement {
  const wrap = el("div", "card");
  wrap.append(heading("Fitting library"));
  wrap.append(
    note(
      `${PIPE_OD_SOURCE.maker} ${PIPE_OD_SOURCE.document}, updated ${PIPE_OD_SOURCE.updated}. Center-to-end figures are the catalog letters described in the data file. NIBCO and Mueller sheets were not retrieved.`,
    ),
  );
  const table = document.createElement("table");
  table.innerHTML = "<thead><tr><th>Fitting</th><th>Ends</th><th>Sizes on file</th></tr></thead>";
  const body = document.createElement("tbody");
  for (const family of FITTINGS) {
    const row = document.createElement("tr");
    row.innerHTML = `<td>${family.name}<div class="note">part pattern ${family.pattern}</div></td><td>${family.ends}</td><td>${Object.keys(family.rows).join(", ")}</td>`;
    body.append(row);
  }
  table.append(body);
  wrap.append(table);
  return wrap;
}

export function readControls(root: HTMLElement, project: Project): void {
  project.floor.joistKind = value(root, "joist") as Project["floor"]["joistKind"];
  project.floor.spacingIn = Number(value(root, "joist-space"));
  project.floor.firstCenterIn = Number(value(root, "joist-offset"));
  project.wall.studKind = value(root, "stud") as Project["wall"]["studKind"];
  project.wall.spacingIn = Number(value(root, "stud-space"));
  project.wall.bearing = checked(root, "bearing");
  project.slopeInPerFt = Number(value(root, "slope"));
  project.profile = value(root, "profile") as Project["profile"];
  project.material = value(root, "material") as Project["material"];
}

export function fillControls(root: HTMLElement, project: Project): void {
  setValue(root, "joist", project.floor.joistKind);
  setValue(root, "joist-space", String(project.floor.spacingIn));
  setValue(root, "joist-offset", String(project.floor.firstCenterIn));
  setValue(root, "stud", project.wall.studKind);
  setValue(root, "stud-space", String(project.wall.spacingIn));
  const bearing = root.querySelector<HTMLInputElement>('[data-field="bearing"]');
  if (bearing) bearing.checked = project.wall.bearing;
  setValue(root, "slope", String(project.slopeInPerFt));
  setValue(root, "profile", project.profile);
  setValue(root, "material", project.material);
}

function value(root: HTMLElement, field: string): string {
  const node = root.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-field="${field}"]`);
  return node?.value ?? "";
}

function checked(root: HTMLElement, field: string): boolean {
  return root.querySelector<HTMLInputElement>(`[data-field="${field}"]`)?.checked ?? false;
}

function setValue(root: HTMLElement, field: string, next: string): void {
  const node = root.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-field="${field}"]`);
  if (node) node.value = next;
}

function el(tag: string, className = "", text = ""): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function heading(text: string): HTMLElement {
  return el("h2", "", text);
}

function note(text: string): HTMLElement {
  return el("p", "note", text);
}

function callout(text: string): HTMLElement {
  return el("div", "callout", text);
}
