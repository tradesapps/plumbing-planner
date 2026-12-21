import { importJson, type PlannerSave } from "./storage";

/** Safari is more reliable when the picker lists both the extension and the JSON MIME types. */
export const IMPORT_FILE_ACCEPT = ".json,application/json,text/json";

export function importFailureMessage(error: unknown): string {
  if (error instanceof SyntaxError) return "That file is not valid JSON.";
  if (error instanceof Error && error.message.trim()) return error.message;
  return "The project file could not be imported.";
}

export async function readImportedProject(file: Blob): Promise<PlannerSave> {
  const raw = await file.text();
  if (!raw.trim()) throw new Error("That file is empty.");
  try {
    return importJson(raw);
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error("That file is not valid JSON.");
    throw error;
  }
}

/**
 * Safari can drop a chosen file when the input is not in the document, including
 * after the picker closes with no console error. Keep one input mounted.
 */
export function ensureImportInput(doc: Document = document): HTMLInputElement {
  const existing = doc.querySelector<HTMLInputElement>("#import-file");
  if (existing) {
    existing.accept = IMPORT_FILE_ACCEPT;
    return existing;
  }
  const input = doc.createElement("input");
  input.id = "import-file";
  input.className = "import-file";
  input.type = "file";
  input.accept = IMPORT_FILE_ACCEPT;
  input.tabIndex = -1;
  input.setAttribute("aria-hidden", "true");
  doc.body.append(input);
  return input;
}
