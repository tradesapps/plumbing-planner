import type { Project } from "./types";

const KEY = "dwv-framing-planner.project";

export function saveLocal(project: Project): void {
  localStorage.setItem(KEY, JSON.stringify(project));
}

export function loadLocal(): Project | null {
  const raw = localStorage.getItem(KEY);
  if (!raw) return null;
  return JSON.parse(raw) as Project;
}

export function exportJson(project: Project): string {
  return JSON.stringify(project, null, 2);
}

export function importJson(raw: string): Project {
  const parsed = JSON.parse(raw) as Project;
  if (!parsed || !parsed.floor || !parsed.wall || !Array.isArray(parsed.runs)) {
    throw new Error("That file is not a DWV planner project.");
  }
  return parsed;
}

/**
 * Optional server. The app never requires it.
 * Set VITE_SAVE_API to the stub's origin, for example http://127.0.0.1:8787.
 */
export async function saveRemote(project: Project): Promise<{ ok: boolean; id?: string; reason?: string }> {
  const base = import.meta.env.VITE_SAVE_API as string | undefined;
  if (!base) return { ok: false, reason: "No save server configured." };
  try {
    const response = await fetch(`${base.replace(/\/$/, "")}/api/projects`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(project),
    });
    if (!response.ok) return { ok: false, reason: `Server answered ${response.status}.` };
    const body = (await response.json()) as { id?: string };
    return { ok: true, id: body.id };
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : "Network error." };
  }
}
