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
