import type { LayoutChoice } from "./alternatives";
import type { JobInput } from "./job";
import type { PlannerSave } from "./storage";
import type { Project } from "./types";

export interface Lane3EditorSession {
  job: JobInput;
  mode: PlannerSave["mode"];
  project: Project;
  layouts: LayoutChoice[];
}

export interface Lane3EditorFieldValue {
  scope: "root" | "fixture" | "hole" | "obstacle";
  scopeId?: string;
  field: string;
  value: string;
  checked?: boolean;
}

export interface Lane3EditorUiState {
  fields: Lane3EditorFieldValue[];
  sections: Array<{ id: string; open: string }>;
  banner: string | null;
  fieldErrors: Array<{ hint: string; message: string }>;
  problemsHtml: string;
  problemsClass: string;
}

export interface Lane3EditorHold {
  session: Lane3EditorSession;
  ui: Lane3EditorUiState;
}

export function cloneEditorSession(session: Lane3EditorSession): Lane3EditorSession {
  return {
    job: structuredClone(session.job),
    mode: session.mode,
    project: structuredClone(session.project),
    layouts: structuredClone(session.layouts),
  };
}

/** Capture the live editor without reading or rewriting the job form. */
export function snapshotEditorSession(session: Lane3EditorSession): Lane3EditorSession {
  return cloneEditorSession(session);
}

/** Restore a previously captured editor session as-is. */
export function restoreEditorSession(snapshot: Lane3EditorSession): Lane3EditorSession {
  return cloneEditorSession(snapshot);
}

function fieldScope(node: Element): Pick<Lane3EditorFieldValue, "scope" | "scopeId"> {
  const fixture = node.closest<HTMLElement>("[data-fixture]");
  if (fixture?.dataset.fixture) return { scope: "fixture", scopeId: fixture.dataset.fixture };
  const hole = node.closest<HTMLElement>("[data-hole]");
  if (hole?.dataset.hole) return { scope: "hole", scopeId: hole.dataset.hole };
  const obstacle = node.closest<HTMLElement>("[data-obstacle]");
  if (obstacle?.dataset.obstacle) return { scope: "obstacle", scopeId: obstacle.dataset.obstacle };
  return { scope: "root" };
}

function fieldSelector(field: Lane3EditorFieldValue): string {
  if (field.scope === "fixture" && field.scopeId) return `[data-fixture="${field.scopeId}"] [data-field="${field.field}"]`;
  if (field.scope === "hole" && field.scopeId) return `[data-hole="${field.scopeId}"] [data-field="${field.field}"]`;
  if (field.scope === "obstacle" && field.scopeId) return `[data-obstacle="${field.scopeId}"] [data-field="${field.field}"]`;
  return `[data-field="${field.field}"]`;
}

/** Capture unfinished form text, validation hints, banner, and problems panel. */
export function captureEditorUi(root: HTMLElement): Lane3EditorUiState {
  const fields: Lane3EditorFieldValue[] = [];
  root.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("[data-field]").forEach((node) => {
    const field = node.dataset.field;
    if (!field) return;
    const value: Lane3EditorFieldValue = {
      ...fieldScope(node),
      field,
      value: node.value,
    };
    if (node instanceof HTMLInputElement && (node.type === "checkbox" || node.type === "radio")) value.checked = node.checked;
    fields.push(value);
  });
  const sections = Array.from(root.querySelectorAll<HTMLElement>("[data-section]")).map((node) => ({
    id: node.dataset.section ?? "",
    open: node.dataset.open ?? "true",
  }));
  const bannerNode = root.querySelector<HTMLElement>('[data-role="banner"]');
  const banner = bannerNode && !bannerNode.classList.contains("hidden") ? bannerNode.textContent : null;
  const fieldErrors = Array.from(root.querySelectorAll<HTMLElement>("[data-hint].bad")).map((hint) => ({
    hint: hint.dataset.hint ?? "",
    message: hint.textContent ?? "",
  }));
  const problems = root.querySelector<HTMLElement>('[data-role="problems"]');
  return {
    fields,
    sections,
    banner: banner?.trim() ? banner : null,
    fieldErrors,
    problemsHtml: problems?.innerHTML ?? "",
    problemsClass: problems?.className ?? "",
  };
}

export function snapshotEditorHold(session: Lane3EditorSession, root: HTMLElement): Lane3EditorHold {
  return {
    session: snapshotEditorSession(session),
    ui: captureEditorUi(root),
  };
}

export function restoreEditorHold(hold: Lane3EditorHold): Lane3EditorHold {
  return {
    session: restoreEditorSession(hold.session),
    ui: structuredClone(hold.ui),
  };
}

/** Put unfinished field text back after the form is rebuilt from the last job snapshot. */
export function restoreEditorFormValues(root: HTMLElement, ui: Lane3EditorUiState): void {
  for (const field of ui.fields) {
    const node = root.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(fieldSelector(field));
    if (!node) continue;
    node.value = field.value;
    if (field.checked !== undefined && node instanceof HTMLInputElement) node.checked = field.checked;
  }
  for (const section of ui.sections) {
    const node = root.querySelector<HTMLElement>(`[data-section="${section.id}"]`);
    if (!node) continue;
    node.dataset.open = section.open;
    node.querySelector<HTMLButtonElement>(".section-toggle")?.setAttribute("aria-expanded", section.open);
  }
}

/** Reapply validation chrome after the last valid model has been shown. */
export function restoreEditorValidationUi(root: HTMLElement, ui: Lane3EditorUiState): void {
  if (!ui.fieldErrors.length && !ui.banner) return;
  for (const error of ui.fieldErrors) {
    const hint = root.querySelector<HTMLElement>(`[data-hint="${error.hint}"]`);
    if (!hint) continue;
    hint.textContent = error.message;
    hint.classList.add("bad");
  }
  const banner = root.querySelector<HTMLElement>('[data-role="banner"]');
  if (banner) {
    banner.textContent = ui.banner ?? "";
    banner.classList.toggle("hidden", !ui.banner);
  }
  const problems = root.querySelector<HTMLElement>('[data-role="problems"]');
  if (problems && ui.problemsHtml) {
    problems.innerHTML = ui.problemsHtml;
    problems.className = ui.problemsClass;
  }
}
