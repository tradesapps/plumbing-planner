import { formatFtIn } from "./geom";
import { blankFixture, defaultConstraints, FLOOD_RIM_IN, subfloorThickness, type ExistingHoleInput, type FixtureInput, type JobInput, type SectionId } from "./job";
import { fromJoistIn, inchesField, type ObstacleInput } from "./obstacles";
import { fixtureSummary, fixtureTitle, headingText, holeSummary, sectionSummary, sectionTitle } from "./summaries";
import type { BuiltRun, FixtureKind, Nominal, PlannerProblem } from "./types";
import { defaultOutlet } from "./openings";
import type { BumpOut } from "./types";
import { parseFeet } from "./units";

const SECTION_IDS: SectionId[] = ["job", "wall", "joists", "drain", "vent", "constraints", "openings", "fixtures", "code", "autosave"];

const FEET_FIELDS = [
  "wallLength",
  "wallHeight",
  "joistExtent",
  "joistOffset",
  "studOffset",
  "drainX",
  "drainY",
  "drainTopZ",
  "drainBottomZ",
  "drainZ",
  "drainLength",
  "ventX",
  "ventY",
] as const;

function openAttr(job: JobInput, id: SectionId): string {
  return job.sections?.[id] === false ? "false" : "true";
}

function section(id: SectionId, job: JobInput, body: string): string {
  const open = openAttr(job, id);
  const label = headingText(open !== "false", sectionTitle(id), sectionSummary(id, job));
  return `<section class="card" data-section="${id}" data-open="${open}">
    <button type="button" class="section-toggle" data-toggle aria-expanded="${open}">${label}</button>
    <div class="section-body">${body}</div>
  </section>`;
}

export function jobFormHtml(job: JobInput): string {
  return `
    <div class="problems ok" data-role="problems">All routed, no problems</div>
    <div class="banner hidden" data-role="banner"></div>
    <p class="note">X, Y, and Z are feet. Z is up. The origin is the top of the subfloor at the start of the wall (x = 0, y = 0). Decimal feet or feet-inches both work: 12, 3.5, 3'6", 3' 6".</p>
    ${section(
      "job",
      job,
      `<label><span>Name</span><input data-field="name" type="text" /></label>
      <label><span>Router</span>
        <select data-field="router">
          <option value="classic">Classic</option>
          <option value="lane">Lane</option>
        </select>
      </label>
      <p class="note">Classic is the router this planner shipped with. Lane searches stud bays, the drop through the plate, and joist bays. It stays off until you pick it.</p>`,
    )}
    ${section(
      "wall",
      job,
      `<p class="note">The wall always runs along +X from x = 0 to the length you enter, on y = 0.</p>
      <label><span>Length</span><input data-field="wallLength" type="text" /><small data-hint="wallLength"></small></label>
      <label><span>Height to top plate</span><input data-field="wallHeight" type="text" /><small data-hint="wallHeight"></small></label>
      <label><span>Studs</span>
        <select data-field="studKind"><option>2x4</option><option>2x6</option></select>
      </label>
      <label><span>Spacing</span>
        <select data-field="studSpacingIn"><option value="12">12"</option><option value="16">16"</option><option value="24">24"</option></select>
      </label>
      <label><span>Stud offset</span><input data-field="studOffset" type="text" /><small data-hint="studOffset"></small></label>
      <p class="note">First stud center along X, measured from the origin. 0 puts a stud center on the origin.</p>
      <label class="check"><span><input data-field="bearing" type="checkbox" /> Bearing wall</span></label>`,
    )}
    ${section(
      "joists",
      job,
      `<label><span>Direction</span>
        <select data-field="joistRun">
          <option value="perpendicular">Perpendicular to the wall</option>
          <option value="parallel">Parallel to the wall</option>
        </select>
      </label>
      <label><span>Size</span>
        <select data-field="joistKind"><option>2x8</option><option>2x10</option><option>2x12</option><option>i-joist</option></select>
      </label>
      <label><span>Spacing</span>
        <select data-field="joistSpacingIn">
          <option value="12">12"</option><option value="16">16"</option><option value="19.2">19.2"</option><option value="24">24"</option>
        </select>
      </label>
      <label><span>Joist offset</span><input data-field="joistOffset" type="text" /><small data-hint="joistOffset"></small></label>
      <p class="note">First joist center from the origin, along X when the joists are perpendicular to the wall and along Y when they run parallel. 0 lines the joists up with the studs when the spacing matches. 4" is the sample's gap between the two grids.</p>
      <label><span>Extent in +Y</span><input data-field="joistExtent" type="text" /><small data-hint="joistExtent"></small></label>
      <label><span>Subfloor layers</span><input data-field="subfloorLayers" type="number" min="1" step="1" /></label>
      <label><span>Layer thickness</span><input data-field="subfloorLayerIn" type="number" min="0.25" step="0.25" /> <small>inches, 0.75 is one sheet</small></label>
      <p class="note">Outlets, flanges, and trap heights are measured from the finished floor. Adding a layer raises that floor. Joists stay put.</p>
      ${obstacleNote()}
      ${(job.obstacles ?? []).map((item) => obstacleCard(item)).join("")}`,
    )}
    ${section(
      "drain",
      job,
      `<label><span>Size</span>
        <select data-field="drainSize"><option>1.5</option><option>2</option><option value="3" selected>3</option><option>4</option></select>
      </label>
      <label><span>Orientation</span>
        <select data-field="drainOrientation">
          <option value="vertical">Vertical</option>
          <option value="horizontal">Horizontal</option>
        </select>
      </label>
      <div class="trio">
        <label><span>X</span><input data-field="drainX" type="text" /><small data-hint="drainX"></small></label>
        <label><span>Y</span><input data-field="drainY" type="text" /><small data-hint="drainY"></small></label>
        <label data-drain="horizontal"><span>From joist top</span><input data-field="drainFromJoist" type="text" /><small data-hint="drainFromJoist"></small></label>
      </div>
      <div data-drain="vertical" class="trio">
        <label><span>Bottom from joist top</span><input data-field="drainBottomFromJoist" type="text" /><small data-hint="drainBottomFromJoist"></small></label>
        <label><span>Top from joist top</span><input data-field="drainTopFromJoist" type="text" /><small data-hint="drainTopFromJoist"></small></label>
      </div>
      <div data-drain="horizontal">
        <label><span>Flow direction</span>
          <select data-field="drainDir"><option>+X</option><option>-X</option><option>+Y</option><option>-Y</option></select>
        </label>
        <p class="note">Flow runs away from the start point. That start is the high end, and the drain falls along this direction at the job slope.</p>
        <label><span>Length</span><input data-field="drainLength" type="text" /><small data-hint="drainLength"></small></label>
      </div>
      <p class="note">The existing main and stack are measured from the joist top. An older file that still has a finished-floor Z is read at this job's subfloor thickness. Y = 0 is the face of the wall.</p>`,
    )}
    ${section(
      "vent",
      job,
      `<p class="note">An existing stack. X and Y are the plan location. The base and the top are measured from the joist top, the same way as the main. Leave the top blank when the stack goes through the roof. A horizontal stack runs at the base elevation.</p>
      <label><span>Size</span>
        <select data-field="ventSize"><option>1.5</option><option value="2" selected>2</option><option>3</option><option>4</option></select>
      </label>
      <div class="trio">
        <label><span>X</span><input data-field="ventX" type="text" /><small data-hint="ventX"></small></label>
        <label><span>Y</span><input data-field="ventY" type="text" /><small data-hint="ventY"></small></label>
      </div>
      <div class="trio">
        <label><span>Base from joist top</span><input data-field="ventBaseFromJoist" type="text" /><small data-hint="ventBaseFromJoist"></small></label>
        <label><span>Top from joist top</span><input data-field="ventTopFromJoist" type="text" /><small data-hint="ventTopFromJoist"></small></label>
      </div>
      <label class="check"><span><input data-field="ventThroughRoof" type="checkbox" /> Through the roof</span></label>
      <label><span>Stack</span>
        <select data-field="ventOrientation"><option value="vertical">Vertical</option><option value="horizontal">Horizontal</option></select>
      </label>
      <div class="trio">
        <label><span>Horizontal length</span><input data-field="ventLength" type="text" /><small data-hint="ventLength"></small></label>
        <label><span>Direction</span>
          <select data-field="ventDir"><option>+X</option><option>-X</option><option>+Y</option><option>-Y</option></select>
        </label>
      </div>`,
    )}
    ${section(
      "constraints",
      job,
      `<p class="note">Routes stay legal unless you turn a constraint on. A fixture that can't be routed without breaking one is listed above and marked in the view.</p>
      <label class="check"><span><input data-field="allowJoistPenetrations" type="checkbox" /> Allow joist penetrations</span></label>
      <p class="note">Off: horizontal runs in the floor stay in one joist bay, parallel to the joists. They may cross a joist only where the main drain itself does.</p>
      <label class="check"><span><input data-field="allowStudPenetrations" type="checkbox" /> Allow stud and plate penetrations</span></label>
      <label class="check"><span><input data-field="allowSixteenthBends" type="checkbox" /> Allow 22.5° fittings (1/16 bends)</span></label>
      <p class="note">Off: direction changes use a 90° (1/4 bend, or a long sweep where the code asks for it) or a 45° (1/8 bend).</p>
      <label class="check"><span><input data-field="allowBumpOut" type="checkbox" /> Allow bump-out (furred wall)</span></label>
      <p class="note">Off: a pipe that does not fit the stud cavity stays a problem. On: add the thinnest furring that lets it fit, only as long and as tall as the pipe.</p>
      <label class="check"><span><input data-field="strictUpc" type="checkbox" /> Strict UPC</span></label>
      <p class="note">Off: a small code miss, such as a nail-plate stud hole or a joist hole a little inside 2", is a UPC deviation and the router may keep it. On: those are problems.</p>
      <label><span>Min hole clearance above bottom plate</span><input data-field="minHoleClearanceAbovePlateIn" type="number" min="1" step="0.25" /> <small>inches, not below 1</small></label>
      <label><span>Floor outlet, wall to pipe edge</span><input data-field="floorOutletEdgeIn" type="number" min="0.5" step="0.25" /> <small>inches, for a wall fixture set to drain through the floor</small></label>
      <label><span>Trap bottom above joist bottom</span><input data-field="trapBottomClearanceIn" type="number" min="0" step="0.25" /> <small>inches. 0 is the ceiling-drywall plane</small></label>
      <label><span>Cleanout access height</span><input data-field="cleanoutAccessIn" type="number" min="12" step="1" /> <small>inches above the subfloor, about 36 when the wall is clear</small></label>
      <div data-role="bump-outs"></div>`,
    )}
    ${section(
      "openings",
      job,
      `<p class="note">Holes already drilled. A route may use one when the diameter fits the pipe plus the layout clearance, even if new penetrations of that member are off. On a joist, Z is the center measured from the joist top, the same datum as the main. Y is the plan depth. A route through a hole that is too small is a problem, and it names the hole.</p>
      <div data-role="holes"></div>
      <button type="button" id="add-hole">Add +</button>`,
    )}
    ${section(
      "fixtures",
      job,
      `<div data-role="fixtures"></div>
      <button type="button" id="add-fixture">Add +</button>
      <p class="note">Each fixture gets its own drain to the main and its own vent to the air stack.</p>`,
    )}
    ${section(
      "code",
      job,
      `<label><span>Plumbing</span>
        <select data-field="profile">
          <option value="upc-wa">Washington UPC 2021</option>
          <option value="irc">IRC / IPC (secondary)</option>
        </select>
      </label>
      <label><span>Slope</span>
        <select data-field="slopeInPerFt">
          <option value="0.25">1/4 in/ft (2.08%)</option>
          <option value="0.125">1/8 in/ft (1.04%)</option>
        </select>
      </label>
      <p class="note">UPC minimum is 1/4 in/ft (2.08%) for 3-inch and smaller drains. The 4-inch and larger 1/8 in/ft exception requires prior approval.</p>
      <label><span>Material</span>
        <select data-field="material"><option>ABS</option><option>PVC</option></select>
      </label>
      <label class="check"><span><input data-field="catalogFittings" type="checkbox" /> Catalog fittings</span></label>
      <p class="note">Off by default. On: the tub and shower P-trap, the closet bend, and quarter bends use Charlotte Pipe ABS &amp; PVC DWV catalog DC-DWV (April 7, 2026). That is the P-trap drop from the inlet to the outside bottom, the center-to-hub length, and the minimum hub outside (socket-bottom diameter plus two minimum walls; the catalog does not list a hub OD). Other fittings stay on the generic sizes.</p>`,
    )}
    ${section(
      "autosave",
      job,
      `<label><span>Local interval</span>
        <select data-field="autosaveSeconds">
          <option value="off">Off</option>
          <option value="15">15 seconds</option>
          <option value="30">30 seconds</option>
          <option value="60">60 seconds</option>
        </select>
      </label>
      <p class="note">Autosave writes this browser only. Export JSON if you want a file.</p>`,
    )}
  `;
}

function fixtureCard(fixture: FixtureInput, fixtures: FixtureInput[]): string {
  const open = fixture.open === false ? "false" : "true";
  const label = headingText(open !== "false", fixtureTitle(fixture), fixtureSummary(fixture));
  return `<section class="card fixture-card" data-fixture="${fixture.id}" data-open="${open}">
    <div class="fixture-head">
      <button type="button" class="section-toggle" data-toggle aria-expanded="${open}">${label}</button>
      <button type="button" data-remove="${fixture.id}">Remove</button>
    </div>
    <div class="section-body">
      <label><span>Type</span>
        <select data-field="kind">
          <option value="lavatory">Lavatory</option>
          <option value="water-closet">Water closet</option>
          <option value="clothes-washer">Clothes washer</option>
          <option value="bathtub">Bathtub</option>
          <option value="kitchen-sink">Kitchen sink</option>
          <option value="shower">Shower</option>
          <option value="floor-drain">Floor drain</option>
        </select>
      </label>
      <label><span>Drain outlet</span>
        <select data-field="outlet">
          <option value="floor">Drain: through floor</option>
          <option value="wall">Drain: into wall</option>
        </select>
      </label>
      <label><span>Joist penetrations</span>
        <select data-field="joistPenetrations">
          <option value="default">Joist penetrations: use job default</option>
          <option value="allow">Joist penetrations: allow</option>
          <option value="deny">Joist penetrations: don't allow</option>
        </select>
      </label>
      <label><span>Share riser</span>
        <select data-field="shareRiser">
          <option value="auto">Share riser: auto, nearby wall fixtures</option>
          <option value="none">Share riser: none</option>
          ${fixtures
            .filter((other) => other.id !== fixture.id && (other.outlet ?? defaultOutlet(other.kind)) === "wall")
            .map((other) => `<option value="${other.id}">Share riser with ${fixtureTitle(other)}</option>`)
            .join("")}
        </select>
      </label>
      <label><span>Mount</span>
        <select data-field="mount">
          <option value="">Mount: by type</option>
          <option value="vanity">Vanity, can shift</option>
          <option value="wall">Wall-mount, fixed</option>
        </select>
      </label>
      <label><span>Position flexibility ±</span><input data-field="flexIn" type="number" min="0" step="0.5" placeholder="3 vanity lav, 0 wall-mount" /> <small>inches along the wall. Blank uses the default.</small></label>
      <div class="trio">
        <label><span>X</span><input data-field="x" type="text" /><small data-hint="fixture:${fixture.id}:x"></small></label>
        <label><span>Y</span><input data-field="y" type="text" /><small data-hint="fixture:${fixture.id}:y"></small></label>
        <label><span>Z</span><input data-field="z" type="text" /><small data-hint="fixture:${fixture.id}:z"></small></label>
      </div>
      <p class="note" data-role="rim"></p>
      <p class="fixture-problem" data-role="fixture-problem"></p>
      <p class="note" data-role="fittings"></p>
      <p class="note">Z starts at that type's flood rim. The drain and the vent are routed for you.</p>
    </div>
  </section>`;
}

export function fillJobForm(root: HTMLElement, job: JobInput): void {
  setText(root, "name", job.name);
  setText(root, "router", job.router === "lane" ? "lane" : "classic");
  for (const field of FEET_FIELDS) setText(root, field, job[field]);
  setText(root, "studKind", job.studKind);
  setText(root, "studSpacingIn", String(job.studSpacingIn));
  setText(root, "joistRun", job.joistRun);
  setText(root, "joistKind", job.joistKind);
  setText(root, "joistSpacingIn", String(job.joistSpacingIn));
  setText(root, "subfloorLayers", String(job.subfloorLayers ?? 1));
  setText(root, "subfloorLayerIn", String(job.subfloorLayerIn ?? 0.75));
  const thickness = subfloorThickness(job);
  setText(root, "drainFromJoist", job.drainFromJoist?.trim() ? job.drainFromJoist : inchesField(fromJoistIn(undefined, job.drainZ, thickness)));
  setText(root, "drainBottomFromJoist", job.drainBottomFromJoist?.trim() ? job.drainBottomFromJoist : inchesField(fromJoistIn(undefined, job.drainBottomZ, thickness)));
  setText(root, "drainTopFromJoist", job.drainTopFromJoist?.trim() ? job.drainTopFromJoist : inchesField(fromJoistIn(undefined, job.drainTopZ, thickness)));
  setText(root, "drainSize", String(job.drainSize));
  setText(root, "drainOrientation", job.drainOrientation);
  setText(root, "drainDir", job.drainDir);
  setText(root, "ventSize", String(job.ventSize));
  setText(root, "ventBaseFromJoist", job.ventBaseFromJoist ?? "");
  setText(root, "ventTopFromJoist", job.ventTopFromJoist ?? "");
  setText(root, "ventOrientation", job.ventOrientation ?? "vertical");
  setText(root, "ventLength", job.ventLength ?? "");
  setText(root, "ventDir", job.ventDir ?? "+X");
  const through = root.querySelector<HTMLInputElement>('[data-field="ventThroughRoof"]');
  if (through) through.checked = job.ventThroughRoof !== false;
  setText(root, "profile", job.profile);
  setText(root, "slopeInPerFt", String(job.slopeInPerFt));
  setText(root, "material", job.material);
  const catalog = root.querySelector<HTMLInputElement>('[data-field="catalogFittings"]');
  if (catalog) catalog.checked = job.catalogFittings === true;
  setText(root, "autosaveSeconds", job.autosaveSeconds === null ? "off" : String(job.autosaveSeconds));
  const bearing = root.querySelector<HTMLInputElement>('[data-field="bearing"]');
  if (bearing) bearing.checked = job.bearing;
  const constraints = job.constraints ?? defaultConstraints();
  const joist = root.querySelector<HTMLInputElement>('[data-field="allowJoistPenetrations"]');
  const stud = root.querySelector<HTMLInputElement>('[data-field="allowStudPenetrations"]');
  const bend = root.querySelector<HTMLInputElement>('[data-field="allowSixteenthBends"]');
  const bump = root.querySelector<HTMLInputElement>('[data-field="allowBumpOut"]');
  if (joist) joist.checked = constraints.allowJoistPenetrations;
  if (stud) stud.checked = constraints.allowStudPenetrations;
  if (bend) bend.checked = constraints.allowSixteenthBends;
  if (bump) bump.checked = constraints.allowBumpOut === true;
  const strict = root.querySelector<HTMLInputElement>('[data-field="strictUpc"]');
  if (strict) strict.checked = constraints.strictUpc === true;
  setText(root, "minHoleClearanceAbovePlateIn", String(constraints.minHoleClearanceAbovePlateIn ?? 2));
  setText(root, "trapBottomClearanceIn", String(constraints.trapBottomClearanceIn ?? 0));
  setText(root, "cleanoutAccessIn", String(constraints.cleanoutAccessIn ?? 36));
  setText(root, "floorOutletEdgeIn", String(constraints.floorOutletEdgeIn ?? 2));
  renderFixtures(root, job.fixtures);
  renderHoles(root, job.holes ?? []);
  for (const id of SECTION_IDS) setOpen(root, `[data-section="${id}"]`, job.sections?.[id] !== false);
  syncDrainFields(root);
  refreshFeetHints(root);
  refreshRimNote(root);
  refreshSummaries(root, job);
}

export function renderFixtures(root: HTMLElement, fixtures: FixtureInput[]): void {
  const host = root.querySelector<HTMLElement>('[data-role="fixtures"]');
  if (!host) return;
  host.innerHTML = fixtures.map((fixture) => fixtureCard(fixture, fixtures)).join("");
  for (const fixture of fixtures) {
    const card = host.querySelector<HTMLElement>(`[data-fixture="${fixture.id}"]`);
    if (!card) continue;
    setText(card, "kind", fixture.kind);
    setText(card, "outlet", fixture.outlet ?? defaultOutlet(fixture.kind));
    setText(card, "joistPenetrations", fixture.joistPenetrations ?? "default");
    setText(card, "shareRiser", fixture.shareRiser ?? "auto");
    setText(card, "mount", fixture.mount ?? "");
    setText(card, "flexIn", fixture.flexIn ?? "");
    setText(card, "x", fixture.x);
    setText(card, "y", fixture.y);
    setText(card, "z", fixture.z);
  }
}

export function readJobForm(root: HTMLElement): JobInput {
  const text = (field: string, scope: ParentNode = root): string =>
    scope.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-field="${field}"]`)?.value ?? "";
  const autosave = text("autosaveSeconds");
  const sections: JobInput["sections"] = {};
  for (const id of SECTION_IDS) {
    const node = root.querySelector<HTMLElement>(`[data-section="${id}"]`);
    if (node) sections[id] = node.dataset.open !== "false";
  }
  return {
    name: text("name"),
    router: text("router") === "lane" ? "lane" : "classic",
    wallLength: text("wallLength"),
    studKind: text("studKind") as JobInput["studKind"],
    studSpacingIn: Number(text("studSpacingIn")),
    studOffset: text("studOffset"),
    bearing: root.querySelector<HTMLInputElement>('[data-field="bearing"]')?.checked ?? false,
    wallHeight: text("wallHeight"),
    joistRun: text("joistRun") as JobInput["joistRun"],
    joistKind: text("joistKind") as JobInput["joistKind"],
    joistSpacingIn: Number(text("joistSpacingIn")),
    joistOffset: text("joistOffset"),
    joistExtent: text("joistExtent"),
    subfloorLayers: clampLayers(text("subfloorLayers")),
    subfloorLayerIn: clampLayer(text("subfloorLayerIn")),
    drainSize: Number(text("drainSize")) as Nominal,
    drainOrientation: text("drainOrientation") as JobInput["drainOrientation"],
    drainX: text("drainX"),
    drainY: text("drainY"),
    drainTopZ: text("drainTopZ"),
    drainBottomZ: text("drainBottomZ"),
    drainFromJoist: text("drainFromJoist"),
    drainBottomFromJoist: text("drainBottomFromJoist"),
    drainTopFromJoist: text("drainTopFromJoist"),
    drainZ: text("drainZ"),
    obstacles: readObstacles(root),
    drainDir: text("drainDir") as JobInput["drainDir"],
    drainLength: text("drainLength"),
    ventX: text("ventX"),
    ventY: text("ventY"),
    ventSize: Number(text("ventSize")) as Nominal,
    ventBaseFromJoist: text("ventBaseFromJoist"),
    ventTopFromJoist: text("ventTopFromJoist"),
    ventThroughRoof: root.querySelector<HTMLInputElement>('[data-field="ventThroughRoof"]')?.checked !== false,
    ventOrientation: text("ventOrientation") === "horizontal" ? "horizontal" : "vertical",
    ventLength: text("ventLength"),
    ventDir: (text("ventDir") || "+X") as JobInput["ventDir"],
    fixtures: readFixtures(root),
    sections,
    material: text("material") as JobInput["material"],
    catalogFittings: root.querySelector<HTMLInputElement>('[data-field="catalogFittings"]')?.checked === true,
    profile: text("profile") as JobInput["profile"],
    slopeInPerFt: Number(text("slopeInPerFt")),
    autosaveSeconds: autosave === "off" ? null : Number(autosave),
    constraints: {
      allowJoistPenetrations: root.querySelector<HTMLInputElement>('[data-field="allowJoistPenetrations"]')?.checked ?? false,
      allowStudPenetrations: root.querySelector<HTMLInputElement>('[data-field="allowStudPenetrations"]')?.checked ?? true,
      allowSixteenthBends: root.querySelector<HTMLInputElement>('[data-field="allowSixteenthBends"]')?.checked ?? false,
      allowBumpOut: root.querySelector<HTMLInputElement>('[data-field="allowBumpOut"]')?.checked ?? false,
      strictUpc: root.querySelector<HTMLInputElement>('[data-field="strictUpc"]')?.checked ?? false,
      minHoleClearanceAbovePlateIn: clampClearance(text("minHoleClearanceAbovePlateIn")),
      floorOutletEdgeIn: clampEdge(text("floorOutletEdgeIn")),
      trapBottomClearanceIn: Math.max(0, Number(text("trapBottomClearanceIn")) || 0),
      cleanoutAccessIn: Math.max(12, Number(text("cleanoutAccessIn")) || 36),
    },
    holes: readHoles(root),
  };
}

function obstacleNote(): string {
  return `<p class="note">Blocking and strongbacks sit on the joist bottom. Height is how tall the piece is, and thickness is how much of the joist length it covers. Leave bays blank to span every bay. List bay numbers, starting at 1, when you want to narrow it. Removable means the router may take the piece out, and that removal is a structural change.</p>`;
}

function obstacleCard(item: ObstacleInput): string {
  const bays = item.bays?.length ? item.bays.join(", ") : "";
  return `<div class="trio" data-obstacle="${item.id}">
    <label><span>Kind</span>
      <select data-field="kind"><option value="blocking" ${item.kind === "strongback" ? "" : "selected"}>Blocking</option><option value="strongback" ${item.kind === "strongback" ? "selected" : ""}>Strongback</option></select>
    </label>
    <label><span>Along the joist</span><input data-field="along" type="text" value="${item.along}" /></label>
    <label><span>Bays</span><input data-field="bays" type="text" value="${bays}" placeholder="blank = every bay" /></label>
    <label><span>Height from joist bottom</span><input data-field="heightFromBottomIn" type="number" min="0.5" step="0.125" value="${item.heightFromBottomIn}" /></label>
    <label><span>Thickness along the joist</span><input data-field="thicknessIn" type="number" min="0.5" step="0.125" value="${item.thicknessIn}" /></label>
    <label class="check"><span><input data-field="removable" type="checkbox" ${item.removable ? "checked" : ""} /> Removable</span></label>
  </div>`;
}

export function readObstacles(root: HTMLElement): ObstacleInput[] {
  const obstacles: ObstacleInput[] = [];
  root.querySelectorAll<HTMLElement>("[data-obstacle]").forEach((card) => {
    const text = (field: string) => card.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-field="${field}"]`)?.value ?? "";
    const bays = text("bays")
      .split(/[^0-9]+/)
      .map((part) => Number(part))
      .filter((part) => Number.isFinite(part) && part >= 1);
    const kind = text("kind") === "strongback" ? "strongback" : "blocking";
    obstacles.push({
      id: card.dataset.obstacle ?? "obstacle",
      kind,
      along: text("along"),
      bays: bays.length ? bays : undefined,
      heightFromBottomIn: Number(text("heightFromBottomIn")) || 1.5,
      thicknessIn: Number(text("thicknessIn")) || 1.5,
      removable: card.querySelector<HTMLInputElement>('[data-field="removable"]')?.checked === true,
    });
  });
  return obstacles;
}

function holeCard(hole: ExistingHoleInput): string {
  const open = hole.open === false ? "false" : "true";
  const label = headingText(open !== "false", "Existing hole", holeSummary(hole));
  return `<section class="card" data-hole="${hole.id}" data-open="${open}">
    <div class="fixture-head">
      <button type="button" class="section-toggle" data-toggle aria-expanded="${open}">${label}</button>
      <button type="button" data-remove-hole="${hole.id}">Remove</button>
    </div>
    <div class="section-body">
      <label><span>Member</span>
        <select data-field="member">
          <option value="joist">Joist</option>
          <option value="stud">Stud</option>
          <option value="bottom-plate">Bottom plate</option>
          <option value="top-plate">Top plate</option>
          <option value="subfloor">Subfloor</option>
        </select>
      </label>
      <label><span>Which member</span><input data-field="which" type="text" /><small>Number, or a position like 4'</small></label>
      <div class="trio">
        <label><span>X</span><input data-field="x" type="text" /></label>
        <label><span>Y</span><input data-field="y" type="text" /></label>
        <label><span>Z</span><input data-field="z" type="text" /></label>
      </div>
      <label><span>Diameter</span><input data-field="diameter" type="text" /><small>inches</small></label>
    </div>
  </section>`;
}

export function renderHoles(root: HTMLElement, holes: ExistingHoleInput[]): void {
  const host = root.querySelector<HTMLElement>('[data-role="holes"]');
  if (!host) return;
  host.innerHTML = holes.map((hole) => holeCard(hole)).join("");
  for (const hole of holes) {
    const card = host.querySelector<HTMLElement>(`[data-hole="${hole.id}"]`);
    if (!card) continue;
    setText(card, "member", hole.member);
    setText(card, "which", hole.which);
    setText(card, "x", hole.x);
    setText(card, "y", hole.y);
    setText(card, "z", hole.z);
    setText(card, "diameter", hole.diameter);
  }
}

export function readHoles(root: HTMLElement): ExistingHoleInput[] {
  const holes: ExistingHoleInput[] = [];
  root.querySelectorAll<HTMLElement>("[data-hole]").forEach((card) => {
    const text = (field: string) => card.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-field="${field}"]`)?.value ?? "";
    const member = text("member");
    holes.push({
      id: card.dataset.hole ?? "hole",
      member: member === "stud" || member === "bottom-plate" || member === "top-plate" || member === "subfloor" ? member : "joist",
      which: text("which"),
      x: text("x"),
      y: text("y"),
      z: text("z"),
      diameter: text("diameter"),
      open: card.dataset.open !== "false",
    });
  });
  return holes;
}

export function showBumpOuts(root: HTMLElement, bumps: BumpOut[] | undefined): void {
  const host = root.querySelector<HTMLElement>('[data-role="bump-outs"]');
  if (!host) return;
  if (!bumps?.length) {
    host.textContent = "";
    return;
  }
  host.innerHTML = bumps
    .map((bump) => `<p class="note">Bump-out: ${bump.depthIn.toFixed(2)}" deep, ${bump.lengthIn.toFixed(0)}" long, ${bump.heightIn.toFixed(0)}" high. ${bump.label}.</p>`)
    .join("");
}

function clampClearance(raw: string): number {
  const value = Number(raw);
  if (!Number.isFinite(value)) return 2;
  return Math.max(1, value);
}

function clampEdge(raw: string): number {
  const value = Number(raw);
  if (!Number.isFinite(value)) return 2;
  return Math.max(0.5, value);
}

function clampLayers(raw: string): number {
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 1) return 1;
  return Math.round(value);
}

function clampLayer(raw: string): number {
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return 0.75;
  return value;
}

export function readFixtures(root: HTMLElement): FixtureInput[] {
  const fixtures: FixtureInput[] = [];
  root.querySelectorAll("[data-fixture]").forEach((node) => {
    const card = node as HTMLElement;
    const kind = card.querySelector('[data-field="kind"]') as HTMLSelectElement | null;
    const x = card.querySelector('[data-field="x"]') as HTMLInputElement | null;
    const y = card.querySelector('[data-field="y"]') as HTMLInputElement | null;
    const z = card.querySelector('[data-field="z"]') as HTMLInputElement | null;
    const outlet = card.querySelector<HTMLSelectElement>('[data-field="outlet"]');
    const joist = card.querySelector<HTMLSelectElement>('[data-field="joistPenetrations"]');
    fixtures.push({
      id: card.dataset.fixture ?? "fixture",
      kind: (kind?.value ?? "lavatory") as FixtureKind,
      outlet: outlet?.value === "floor" ? "floor" : "wall",
      joistPenetrations: joist?.value === "allow" || joist?.value === "deny" ? joist.value : "default",
      shareRiser: card.querySelector<HTMLSelectElement>('[data-field="shareRiser"]')?.value || "auto",
      mount: card.querySelector<HTMLSelectElement>('[data-field="mount"]')?.value === "wall" ? "wall" : card.querySelector<HTMLSelectElement>('[data-field="mount"]')?.value === "vanity" ? "vanity" : undefined,
      flexIn: card.querySelector<HTMLInputElement>('[data-field="flexIn"]')?.value || undefined,
      x: x?.value ?? "",
      y: y?.value ?? "",
      z: z?.value ?? "",
      open: card.dataset.open !== "false",
    });
  });
  return fixtures;
}

export function refreshSummaries(root: HTMLElement, job: JobInput): void {
  for (const id of SECTION_IDS) {
    const card = root.querySelector<HTMLElement>(`[data-section="${id}"]`);
    const direct = card?.querySelector<HTMLButtonElement>(":scope > .section-toggle");
    if (direct) {
      const open = card?.dataset.open !== "false";
      direct.textContent = headingText(open, sectionTitle(id), sectionSummary(id, job));
    }
  }
  for (const hole of job.holes ?? []) {
    const card = root.querySelector<HTMLElement>(`[data-hole="${hole.id}"]`);
    const button = card?.querySelector<HTMLButtonElement>(".section-toggle");
    if (button) {
      const open = card?.dataset.open !== "false";
      button.textContent = headingText(open, "Existing hole", holeSummary(hole));
    }
  }
  for (const fixture of job.fixtures) {
    const card = root.querySelector<HTMLElement>(`[data-fixture="${fixture.id}"]`);
    const button = card?.querySelector<HTMLButtonElement>(".section-toggle");
    if (button) {
      const open = card?.dataset.open !== "false";
      button.textContent = headingText(open, fixtureTitle(fixture), fixtureSummary(fixture));
    }
  }
}

const FITTING_LABEL: Record<string, string> = {
  "quarter-bend": "1/4 bend",
  "long-sweep": "long-sweep 1/4 bend",
  "eighth-bend": "1/8 bend",
  "sixteenth-bend": "1/16 bend",
  "sanitary-tee": "sanitary tee",
  wye: "wye",
  combo: "combo",
  "closet-bend": "closet bend",
  "closet-flange": "closet flange",
  "p-trap": "P-trap",
  cleanout: "cleanout",
  reducer: "reducer",
  "existing-hole": "existing hole",
  "san-tee": "sanitary tee",
  "san-tee-reducing": "sanitary tee",
  "wye-reducing": "wye",
  bushing: "reducer",
};

/** Header text for the scored problems. Info notes are not problems and are not counted. */
export function problemHeader(problems: PlannerProblem[]): string {
  const fails = problems.filter((problem) => problem.severity === "fail").length;
  const deviations = problems.filter((problem) => problem.severity === "deviation").length;
  const parts = [fails ? `${fails} ${fails === 1 ? "problem" : "problems"}` : "", deviations ? `${deviations} UPC ${deviations === 1 ? "deviation" : "deviations"}` : ""].filter(Boolean);
  return parts.length ? parts.join(" · ") : "All routed, no problems";
}

export function renderProblems(root: HTMLElement, problems: PlannerProblem[], moves: { label: string; why: string }[] = []): void {
  const panel = root.querySelector<HTMLElement>('[data-role="problems"]');
  if (!panel) return;
  const fails = problems.filter((problem) => problem.severity === "fail").length;
  const header = problemHeader(problems);
  panel.classList.remove("ok", "bad", "warn");
  const moveLine = moves.length
    ? `<p class="moves">${moves.map((move) => `<b>${escapeHtml(move.label)}.</b> ${escapeHtml(move.why)}`).join(" ")}</p>`
    : "";
  const scored = problems.filter((problem) => problem.severity === "fail" || problem.severity === "deviation");
  const notes = problems.filter((problem) => problem.severity === "info" || problem.severity === "warn");
  if (!scored.length && !notes.length && !moves.length) {
    panel.classList.add("ok");
    panel.textContent = header;
    return;
  }
  panel.classList.add(fails ? "bad" : scored.length ? "warn" : "ok");
  const item = (problem: PlannerProblem) => {
    const target = problem.fixtureId ? `data-jump="${problem.fixtureId}" data-jump-kind="fixture"` : `data-jump="${problem.sectionId ?? "job"}" data-jump-kind="section"`;
    const tone = problem.severity === "deviation" ? "deviation" : problem.severity === "fail" ? "fail" : "info";
    return `<li class="${tone}"><button type="button" class="jump" ${target}>${escapeHtml(problem.message)}</button></li>`;
  };
  const scoredList = scored.length ? `<ul>${scored.map(item).join("")}</ul>` : "";
  const noteList = notes.length ? `<ul class="notes">${notes.map(item).join("")}</ul>` : "";
  panel.innerHTML = `<strong>${header}</strong>${scoredList}${noteList}${moveLine}`;
}

export function showFixtureNotes(root: HTMLElement, problems: PlannerProblem[], built: BuiltRun[]): void {
  root.querySelectorAll<HTMLElement>("[data-fixture]").forEach((card) => {
    const id = card.dataset.fixture ?? "";
    const mine = problems.filter((problem) => problem.fixtureId === id);
    const note = card.querySelector<HTMLElement>('[data-role="fixture-problem"]');
    if (note) note.textContent = mine.map((problem) => problem.message).join(" ");
    card.classList.toggle("has-problem", mine.some((problem) => problem.severity === "fail"));
    const fittings = card.querySelector<HTMLElement>('[data-role="fittings"]');
    if (!fittings) return;
    const names: string[] = [];
    for (const run of built) {
      if (!run.spec.id.startsWith(`${id}-`)) continue;
      for (const fitting of run.fittings) {
        const label = FITTING_LABEL[fitting.kind ?? ""] ?? FITTING_LABEL[fitting.catalogId] ?? fitting.catalogId;
        const roll = fitting.roll ? (fitting.roll.rollDeg < 0 ? ` rolled down ${Math.abs(fitting.roll.rollDeg)}°` : ` rolled ${fitting.roll.rollDeg}°`) : "";
        names.push(`${label}${roll}`);
      }
    }
    fittings.textContent = names.length ? `Fittings: ${names.join(", ")}` : "";
  });
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function setBanner(root: HTMLElement, message: string | null): void {
  const banner = root.querySelector<HTMLElement>('[data-role="banner"]');
  if (!banner) return;
  banner.textContent = message ?? "";
  banner.classList.toggle("hidden", !message);
}

export function showFieldErrors(root: HTMLElement, errors: { field: string; message: string }[]): void {
  refreshFeetHints(root);
  for (const error of errors) {
    const hint = root.querySelector<HTMLElement>(`[data-hint="${error.field}"]`);
    if (!hint) continue;
    hint.textContent = error.message;
    hint.classList.add("bad");
  }
}

export function syncDrainFields(root: HTMLElement): void {
  const orientation = root.querySelector<HTMLSelectElement>('[data-field="drainOrientation"]')?.value ?? "vertical";
  root.querySelectorAll<HTMLElement>("[data-drain]").forEach((node) => {
    node.classList.toggle("hidden", node.dataset.drain !== orientation);
  });
}

export function refreshFeetHints(root: HTMLElement): void {
  for (const field of FEET_FIELDS) {
    paintHint(root.querySelector<HTMLElement>(`[data-hint="${field}"]`), root.querySelector<HTMLInputElement>(`[data-field="${field}"]`)?.value ?? "");
  }
  root.querySelectorAll<HTMLElement>("[data-fixture]").forEach((card) => {
    for (const axis of ["x", "y", "z"] as const) {
      const id = card.dataset.fixture ?? "";
      paintHint(
        card.querySelector<HTMLElement>(`[data-hint="fixture:${id}:${axis}"]`),
        card.querySelector<HTMLInputElement>(`[data-field="${axis}"]`)?.value ?? "",
      );
    }
  });
}

export function refreshRimNote(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>("[data-fixture]").forEach((card) => {
    const note = card.querySelector<HTMLElement>('[data-role="rim"]');
    const kind = card.querySelector<HTMLSelectElement>('[data-field="kind"]')?.value as FixtureKind | undefined;
    if (!note || !kind || !(kind in FLOOD_RIM_IN)) return;
    note.textContent = `Flood rim for this type is ${formatFtIn(FLOOD_RIM_IN[kind])} above the subfloor.`;
  });
}

/** When the fixture type changes, move Z back to that type's flood rim if Z was still the previous default. */
export function maybeResetFixtureZ(select: HTMLSelectElement, previousKind: FixtureKind): void {
  const card = select.closest<HTMLElement>("[data-fixture]");
  const input = card?.querySelector<HTMLInputElement>('[data-field="z"]');
  const kind = select.value as FixtureKind;
  if (!input || !(kind in FLOOD_RIM_IN) || !(previousKind in FLOOD_RIM_IN)) return;
  const previous = formatFtIn(FLOOD_RIM_IN[previousKind]);
  const typed = input.value.trim();
  const parsed = parseFeet(typed);
  const stillDefault =
    typed === "" ||
    typed === formatFtIn(FLOOD_RIM_IN[previousKind]) ||
    (parsed !== null && Math.abs(parsed * 12 - FLOOD_RIM_IN[previousKind]) < 0.05) ||
    typed.replace(/\s/g, "") === previous.replace(/\s/g, "");
  if (stillDefault) input.value = formatFtIn(FLOOD_RIM_IN[kind]);
}

export function addFixtureCard(root: HTMLElement, job: JobInput): JobInput {
  const next = blankFixture(job.fixtures);
  const fixtures = [...job.fixtures, next];
  renderFixtures(root, fixtures);
  refreshFeetHints(root);
  refreshRimNote(root);
  return { ...job, fixtures };
}

function paintHint(hint: HTMLElement | null, raw: string): void {
  if (!hint) return;
  const parsed = parseFeet(raw);
  hint.classList.toggle("bad", parsed === null && raw.trim() !== "");
  hint.textContent = parsed === null ? (raw.trim() ? "Not feet." : "") : formatFtIn(parsed * 12);
}

function setOpen(root: HTMLElement, selector: string, open: boolean): void {
  const node = root.querySelector<HTMLElement>(selector);
  if (!node) return;
  node.dataset.open = String(open);
  node.querySelector<HTMLButtonElement>(".section-toggle")?.setAttribute("aria-expanded", String(open));
}

function setText(root: ParentNode, field: string, value: string): void {
  const node = root.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-field="${field}"]`);
  if (node) node.value = value;
}
