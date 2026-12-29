import { parts } from "./model";
import { read, type Session } from "./session";
import { placeOutlet, type PlaceOutlet } from "./outlet-proposal";
function identity(s: Session) {
  const job = read(JSON.stringify(s));
  return JSON.stringify([job.pose, parts.map((k) => job.locks[k]), job.outlet]);
}
export function previewProposal(s: Session, raw: string) {
  const doc = JSON.parse(raw);
  if (
    !doc?.start ||
    Object.keys(doc).some((k) => k !== "start" && k !== "commands") ||
    !Array.isArray(doc.commands) ||
    doc.commands.length !== 1 ||
    doc.commands[0]?.type !== "placeOutlet"
  )
    throw Error(
      "Choose a proposal with one placeOutlet command and its starting job.",
    );
  if (identity(s) !== identity(doc.start))
    throw Error(
      "This proposal starts from a different job. The accepted placement is unchanged.",
    );
  const cmd: PlaceOutlet = doc.commands[0];
  if (cmd.degrees !== undefined || cmd.axis !== undefined)
    throw Error(
      "This example requires a free direction. Use the CLI to inspect an axis limit.",
    );
  const next = placeOutlet(s, cmd);
  return { cmd, next };
}
// Edits, acceptance and a newer file all supersede an outstanding read.
export function proposalReader() {
  let serial = 0;
  return {
    cancel() {
      serial++;
    },
    async open(s: Session, file: Pick<File, "text">) {
      const id = ++serial;
      try {
        const raw = await file.text();
        if (id !== serial) return;
        return previewProposal(s, raw);
      } catch (e) {
        if (id === serial) throw e;
      }
    },
  };
}
