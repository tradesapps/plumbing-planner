import { formatFtIn } from "./geom";
import { FLOOD_RIM_IN, type JobInput } from "./job";
import type { FixtureKind, Nominal } from "./types";
import { parseFeet } from "./units";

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
  "fixtureX",
  "fixtureY",
  "fixtureZ",
] as const;

export function jobFormHtml(): string {
  return `
    <div class="banner hidden" data-role="banner"></div>
    <p class="note">X, Y, and Z are feet. Z is up. The origin is the top of the subfloor at the start of the wall (x = 0, y = 0). Decimal feet or feet-inches both work: 12, 3.5, 3'6", 3' 6".</p>
    <div class="card">
      <h2>Job</h2>
      <label><span>Name</span><input data-field="name" type="text" /></label>
    </div>
    <div class="card">
      <h2>Wall</h2>
      <p class="note">The wall always runs along +X from x = 0 to the length you enter, on y = 0.</p>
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
      <label class="check"><span><input data-field="bearing" type="checkbox" /> Bearing wall</span></label>
    </div>
    <div class="card">
      <h2>Floor joists</h2>
      <label><span>Direction</span>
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
    </div>
    <div class="card">
      <h2>Main drain</h2>
      <label><span>Size</span>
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
        <label data-drain="horizontal"><span>Z</span><input data-field="drainZ" type="text" /><small data-hint="drainZ"></small></label>
      </div>
      <div data-drain="vertical" class="trio">
        <label><span>Bottom Z</span><input data-field="drainBottomZ" type="text" /><small data-hint="drainBottomZ"></small></label>
        <label><span>Top Z</span><input data-field="drainTopZ" type="text" /><small data-hint="drainTopZ"></small></label>
      </div>
      <div data-drain="horizontal">
        <label><span>Flow direction</span>
          <select data-field="drainDir"><option>+X</option><option>-X</option><option>+Y</option><option>-Y</option></select>
        </label>
        <p class="note">Flow runs away from the start point. That start is the high end, and the drain falls along this direction at the job slope.</p>
        <label><span>Length</span><input data-field="drainLength" type="text" /><small data-hint="drainLength"></small></label>
      </div>
      <p class="note">Y = 0 is the face of the wall. A 2x4 centerline is 1.75".</p>
    </div>
    <div class="card">
      <h2>Air stack</h2>
      <p class="note">Rises from 1.5 ft below the subfloor to the top of the wall. Enter the plan location.</p>
      <label><span>Size</span>
        <select data-field="ventSize"><option>1.5</option><option value="2" selected>2</option><option>3</option><option>4</option></select>
      </label>
      <div class="trio">
        <label><span>X</span><input data-field="ventX" type="text" /><small data-hint="ventX"></small></label>
        <label><span>Y</span><input data-field="ventY" type="text" /><small data-hint="ventY"></small></label>
      </div>
    </div>
    <div class="card">
      <h2>Fixture</h2>
      <label><span>Type</span>
        <select data-field="fixtureKind">
          <option value="lavatory">Lavatory</option>
          <option value="water-closet">Water closet</option>
          <option value="clothes-washer">Clothes washer</option>
          <option value="bathtub">Bathtub</option>
          <option value="kitchen-sink">Kitchen sink</option>
        </select>
      </label>
      <div class="trio">
        <label><span>X</span><input data-field="fixtureX" type="text" /><small data-hint="fixtureX"></small></label>
        <label><span>Y</span><input data-field="fixtureY" type="text" /><small data-hint="fixtureY"></small></label>
        <label><span>Z</span><input data-field="fixtureZ" type="text" /><small data-hint="fixtureZ"></small></label>
      </div>
      <p class="note" data-role="rim"></p>
      <p class="note">Z starts at that type's flood rim. The drain and the vent are routed for you.</p>
    </div>
    <div class="card">
      <h2>Code profile</h2>
      <label><span>Plumbing</span>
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
      <p class="note">Routing needs at least 1/4 in/ft per straight. A 1/8 in/ft main can still be modeled for comparison.</p>
      <label><span>Material</span>
        <select data-field="material"><option>ABS</option><option>PVC</option></select>
      </label>
    </div>
    <div class="card">
      <h2>Autosave</h2>
      <label><span>Local interval</span>
        <select data-field="autosaveSeconds">
          <option value="off">Off</option>
          <option value="15">15 seconds</option>
          <option value="30">30 seconds</option>
          <option value="60">60 seconds</option>
        </select>
      </label>
      <p class="note">Autosave writes this browser only. Export JSON if you want a file.</p>
    </div>
  `;
}

export function fillJobForm(root: HTMLElement, job: JobInput): void {
  setText(root, "name", job.name);
  for (const field of FEET_FIELDS) setText(root, field, job[field]);
  setText(root, "studKind", job.studKind);
  setText(root, "studSpacingIn", String(job.studSpacingIn));
  setText(root, "joistRun", job.joistRun);
  setText(root, "joistKind", job.joistKind);
  setText(root, "joistSpacingIn", String(job.joistSpacingIn));
  setText(root, "drainSize", String(job.drainSize));
  setText(root, "drainOrientation", job.drainOrientation);
  setText(root, "drainDir", job.drainDir);
  setText(root, "ventSize", String(job.ventSize));
  setText(root, "fixtureKind", job.fixtureKind);
  setText(root, "profile", job.profile);
  setText(root, "slopeInPerFt", String(job.slopeInPerFt));
  setText(root, "material", job.material);
  setText(root, "autosaveSeconds", job.autosaveSeconds === null ? "off" : String(job.autosaveSeconds));
  const bearing = root.querySelector<HTMLInputElement>('[data-field="bearing"]');
  if (bearing) bearing.checked = job.bearing;
  syncDrainFields(root);
  refreshFeetHints(root);
  refreshRimNote(root);
}

export function readJobForm(root: HTMLElement): JobInput {
  const text = (field: string): string => root.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-field="${field}"]`)?.value ?? "";
  const autosave = text("autosaveSeconds");
  return {
    name: text("name"),
    wallLength: text("wallLength"),
    studOffset: text("studOffset"),
    joistOffset: text("joistOffset"),
    studKind: text("studKind") as JobInput["studKind"],
    studSpacingIn: Number(text("studSpacingIn")),
    bearing: root.querySelector<HTMLInputElement>('[data-field="bearing"]')?.checked ?? false,
    wallHeight: text("wallHeight"),
    joistRun: text("joistRun") as JobInput["joistRun"],
    joistKind: text("joistKind") as JobInput["joistKind"],
    joistSpacingIn: Number(text("joistSpacingIn")),
    joistExtent: text("joistExtent"),
    drainSize: Number(text("drainSize")) as Nominal,
    drainOrientation: text("drainOrientation") as JobInput["drainOrientation"],
    drainX: text("drainX"),
    drainY: text("drainY"),
    drainTopZ: text("drainTopZ"),
    drainBottomZ: text("drainBottomZ"),
    drainZ: text("drainZ"),
    drainDir: text("drainDir") as JobInput["drainDir"],
    drainLength: text("drainLength"),
    ventX: text("ventX"),
    ventY: text("ventY"),
    ventSize: Number(text("ventSize")) as Nominal,
    fixtureKind: text("fixtureKind") as FixtureKind,
    fixtureX: text("fixtureX"),
    fixtureY: text("fixtureY"),
    fixtureZ: text("fixtureZ"),
    material: text("material") as JobInput["material"],
    profile: text("profile") as JobInput["profile"],
    slopeInPerFt: Number(text("slopeInPerFt")),
    autosaveSeconds: autosave === "off" ? null : Number(autosave),
  };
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
    const hint = root.querySelector<HTMLElement>(`[data-hint="${field}"]`);
    const input = root.querySelector<HTMLInputElement>(`[data-field="${field}"]`);
    if (!hint || !input) continue;
    const parsed = parseFeet(input.value);
    hint.classList.toggle("bad", parsed === null && input.value.trim() !== "");
    hint.textContent = parsed === null ? (input.value.trim() ? "Not feet." : "") : formatFtIn(parsed * 12);
  }
}

export function refreshRimNote(root: HTMLElement): void {
  const note = root.querySelector<HTMLElement>('[data-role="rim"]');
  const kind = root.querySelector<HTMLSelectElement>('[data-field="fixtureKind"]')?.value as FixtureKind | undefined;
  if (!note || !kind || !(kind in FLOOD_RIM_IN)) return;
  note.textContent = `Flood rim for this type is ${formatFtIn(FLOOD_RIM_IN[kind])} above the subfloor.`;
}

/** When the fixture type changes, move Z back to that type's flood rim if Z was still the previous default. */
export function maybeResetFixtureZ(root: HTMLElement, previousKind: FixtureKind): void {
  const input = root.querySelector<HTMLInputElement>('[data-field="fixtureZ"]');
  const kind = root.querySelector<HTMLSelectElement>('[data-field="fixtureKind"]')?.value as FixtureKind | undefined;
  if (!input || !kind || !(kind in FLOOD_RIM_IN)) return;
  const previous = formatFtIn(FLOOD_RIM_IN[previousKind]);
  const typed = input.value.trim();
  const parsed = parseFeet(typed);
  const stillDefault =
    typed === "" ||
    typed === inchesAsFeetText(previousKind) ||
    (parsed !== null && Math.abs(parsed * 12 - FLOOD_RIM_IN[previousKind]) < 0.05) ||
    typed.replace(/\s/g, "") === previous.replace(/\s/g, "");
  if (stillDefault) input.value = inchesAsFeetText(kind);
}

function inchesAsFeetText(kind: FixtureKind): string {
  return formatFtIn(FLOOD_RIM_IN[kind]);
}

function setText(root: HTMLElement, field: string, value: string): void {
  const node = root.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-field="${field}"]`);
  if (node) node.value = value;
}
