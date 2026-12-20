import type { PortNetworkCheck } from "./lane3/port-network-checker";
import type { Lane3Site } from "./lane3/site";
import type { PortNetwork } from "./lane3/port-network-checker";
import {
  blockerLines,
  findingsForDisplay,
  LANE3_FULL_MAX_BOXES,
  LANE3_MEDIUM_MAX_BOXES,
  LANE3_PREVIEW_MAX_BOXES,
  searchStatusExplanation,
  searchStatusLabel,
  type Lane3PreviewOutcome,
  type Lane3SavedCheck,
} from "./lane3-preview";
import { lane3ViewSvg } from "./lane3-views";

export interface Lane3PanelState {
  busy: boolean;
  stale: boolean;
  message?: string;
  outcome?: Lane3PreviewOutcome;
  saved?: Lane3SavedCheck;
  maxBoxes: number;
}

function el(tag: string, className = "", text = ""): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function lane3ControlsHtml(): string {
  return `
    <section class="card lane3-controls" data-role="lane3-controls">
      <h2>Lane 3 preview</h2>
      <p class="note">This is a research preview. Classic stays the default router. Lane 3 searches a framed-floor port network and then runs the independent checker. A capped search is unresolved, not infeasible.</p>
      <div class="lane3-actions">
        <button type="button" id="lane3-load-bath">Load measured bathroom</button>
        <button type="button" id="lane3-run" class="primary">Run Lane 3</button>
        <button type="button" id="lane3-asbuilt">Show estimated as-built</button>
      </div>
      <label><span>Search budget</span>
        <select id="lane3-budget">
          <option value="${LANE3_PREVIEW_MAX_BOXES}">Preview (${LANE3_PREVIEW_MAX_BOXES} box per stage, a few seconds)</option>
          <option value="${LANE3_MEDIUM_MAX_BOXES}">Broader preview (${LANE3_MEDIUM_MAX_BOXES} boxes per stage, about a minute)</option>
          <option value="${LANE3_FULL_MAX_BOXES}">Research budget (${LANE3_FULL_MAX_BOXES} boxes per stage)</option>
        </select>
      </label>
      <label><span>As-built framing</span>
        <select id="lane3-asbuilt-framing">
          <option value="estimated-sidecar">Estimated medicine-cabinet framing</option>
          <option value="current-job">Current job framing</option>
        </select>
      </label>
      <p class="note">Change fixture positions, existing holes, and framing on the left, then run Lane 3 again. The shower stays in the measured bathroom.</p>
      <p class="note" data-role="lane3-status">Lane 3 has not been run on this job yet.</p>
    </section>`;
}

export function renderLane3Panel(host: HTMLElement, state: Lane3PanelState): void {
  host.replaceChildren();
  host.append(el("h2", "", "Lane 3 findings"));
  if (state.busy) {
    host.append(el("p", "callout", state.message ?? "Lane 3 is searching. The rest of the planner stays usable."));
    return;
  }
  if (state.message) host.append(el("p", "note", state.message));
  if (state.stale) host.append(el("p", "callout", "The job changed after this result. Run Lane 3 again to refresh the route and findings."));

  if (state.saved) {
    renderSaved(host, state.saved);
    return;
  }
  if (!state.outcome) {
    host.append(el("p", "note", "Run Lane 3 to see a proposed route or the closest rejected candidate, with independent checker findings."));
    return;
  }
  if (state.outcome.kind === "missing_inputs") {
    host.append(el("p", "callout", `Lane 3 is missing inputs: ${state.outcome.missingInputs.join(", ")}.`));
    return;
  }

  const { search, displayed, site } = state.outcome;
  const banner = el("div", `lane3-status ${search.status === "feasible" && displayed?.accepted ? "ok" : "bad"}`);
  banner.append(el("strong", "", searchStatusLabel(search.status)));
  banner.append(el("p", "note", searchStatusExplanation(search.status)));
  host.append(banner);

  const stats = el("div", "lane3-stats");
  stats.append(stat("Search status", search.status));
  stats.append(stat("Boxes examined", String(search.stats.boxesExamined)));
  stats.append(stat("Candidates checked", String(search.checkerRejectionSummary?.candidatesChecked ?? search.stats.candidateRoutes)));
  stats.append(stat("Candidates rejected", String(search.checkerRejectionSummary?.candidatesRejected ?? search.stats.checkerRejected)));
  if (search.status === "budget_exhausted" || search.status === "unresolved") {
    stats.append(stat("Unresolved boxes (lower bound)", String(search.unresolvedBoxes)));
  }
  if (search.exploratory) stats.append(stat("Exploratory", "yes — not a minimum-change result"));
  host.append(stats);
  if (search.status === "budget_exhausted" || search.status === "unresolved") {
    host.append(el("p", "note", "Boxes examined counts the stages that actually ran. Unresolved boxes is a lower bound on remaining candidate boxes, not a second examined-box count. A large unresolved count means the search stopped early."));
  }
  if (!displayed) {
    host.append(el("p", "note", "No concrete candidate was materialized, so there is no route drawing. The search status above is still the result."));
  } else {
    const routeNote = displayed.accepted
      ? "Showing the checker-accepted Lane 3 route."
      : "Showing the closest rejected candidate. It is not an accepted route.";
    host.append(el("p", displayed.accepted ? "note" : "callout", routeNote));
    host.append(findingsBlock(displayed.check));
    host.append(views(displayed.network, site, displayed.check, displayed.accepted ? "Accepted Lane 3 route" : "Closest rejected candidate"));
  }

  const blockers = blockerLines(search.blockers);
  if (blockers.length) {
    const card = el("div", "card");
    card.append(el("h2", "", "Repeated blockers"));
    const list = el("ul", "lane3-findings");
    for (const line of blockers) list.append(el("li", "", line));
    card.append(list);
    host.append(card);
  }
}

function renderSaved(host: HTMLElement, saved: Lane3SavedCheck): void {
  const banner = el("div", `lane3-status ${saved.check.status === "screened" ? "ok" : "bad"}`);
  banner.append(el("strong", "", saved.title));
  banner.append(el("p", "note", `Independent checker status: ${saved.check.status}. This estimated network is a review trial, not a search result.`));
  banner.append(el("p", "note", saved.framing === "estimated-sidecar"
    ? "Checked against the estimated medicine-cabinet framing sidecar."
    : "Checked against the current job framing."));
  host.append(banner);
  host.append(el("p", "note", "High pipes in this estimate include schematic vent laterals. Those placeholders are part of the saved trial, not a measured header route."));
  host.append(findingsBlock(saved.check));
  host.append(views(saved.network, saved.site, saved.check, saved.title));
  if (saved.coordinateNotes.length) {
    const notes = el("div", "card");
    notes.append(el("h2", "", "Coordinate notes"));
    const list = el("ul", "lane3-findings");
    for (const note of saved.coordinateNotes) list.append(el("li", "", note));
    notes.append(list);
    host.append(notes);
  }
}

function views(network: PortNetwork, site: Lane3Site, check: PortNetworkCheck, title: string): HTMLElement {
  const wrap = el("div", "lane3-views");
  const findings = [...check.violations, ...check.needsReview, ...check.warnings];
  wrap.innerHTML = lane3ViewSvg(network, site, findings, "top", title) + lane3ViewSvg(network, site, findings, "side", title);
  return wrap;
}

function findingsBlock(check: PortNetworkCheck): HTMLElement {
  const card = el("div", "card");
  card.append(el("h2", "", "Independent checker findings"));
  card.append(el("p", "note", `Status ${check.status}. Violations ${check.violations.length}, warnings ${check.warnings.length}, needs review ${check.needsReview.length}, unsupported ${check.unsupportedRules.length}.`));
  const groups: Array<[string, ReturnType<typeof findingsForDisplay>]> = [
    ["Violations", findingsForDisplay(check).filter((item) => item.group === "violation")],
    ["Warnings", findingsForDisplay(check).filter((item) => item.group === "warning")],
    ["Needs review", findingsForDisplay(check).filter((item) => item.group === "needsReview")],
    ["Unsupported", findingsForDisplay(check).filter((item) => item.group === "unsupported")],
  ];
  for (const [label, items] of groups) {
    card.append(el("h3", "lane3-group", `${label} (${items.length})`));
    if (!items.length) {
      card.append(el("p", "note", "None."));
      continue;
    }
    const list = el("ul", "lane3-findings");
    for (const item of items) {
      const measured = item.measured !== undefined ? ` Measured ${item.measured.toFixed(3)}.` : "";
      const required = item.required !== undefined ? ` Required ${item.required}.` : "";
      const object = item.objectId ? ` @ ${item.objectId}` : "";
      list.append(el("li", item.group === "violation" ? "fail" : item.group === "warning" ? "warn" : "", `${item.rule}${object}: ${item.message}${measured}${required}`));
    }
    card.append(list);
  }
  return card;
}

function stat(label: string, value: string): HTMLElement {
  const row = el("div", "stat");
  row.append(el("span", "", label), el("b", "", value));
  return row;
}
