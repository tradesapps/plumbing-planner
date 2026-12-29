import { readPending, pendingOptions, stillPinned } from "./pending-finish";
import type { Session } from "./session";
import { downloadJSON } from "./outlet-handoff";
import { targetFrom } from "./solve";
import { tapeLabel } from "./tape-label";
import "./pending-panel.css";

export function pendingPanel(
  current: () => Session,
  paint: () => void,
  begin: () => void,
  adopt: (job: Session) => void,
) {
  const host = document.getElementById("pendingOutlet")!;
  host.innerHTML =
    '<div class="row"><h2>Finish this socket</h2><small id="heldBend"></small></div><p>Preview either pipe. The socket stays empty until you accept.</p><div class="endList"><button id="pendingA"></button><button id="pendingB"></button></div><div id="pendingActions" hidden><button id="useOutlet">Accept pipe</button><button id="outletSteps">Replay file</button><button id="clearOutlet">Cancel</button></div>';
  const id = (k: string) => host.querySelector<HTMLButtonElement>("#" + k)!;
  let record: ReturnType<typeof readPending> = null;
  let focus: number | null = null;
  let last: Session | null = null;
  function load(raw: string | null) {
    record = raw ? readPending(raw) : null;
    last = null;
    focus = null;
  }
  function check() {
    const job = current();
    if (record && job !== last) {
      if (!stillPinned(job, record.bare)) record = null;
      else record = pendingOptions(job, record.pending);
      last = job;
      focus = null;
    }
    return record;
  }
  const format = (x: number) =>
    Number.isInteger(x * 128) ? tapeLabel(x) : Number(x.toFixed(7)) + "″";
  function draw(blocked: boolean) {
    const r = check();
    host.hidden = !r || blocked;
    if (!r || blocked) {
      focus = null;
      return;
    }
    id("heldBend").textContent =
      current().locks.last === "installed" ? "Installed" : "Pinned";
    for (const [i, k] of ["pendingA", "pendingB"].entries()) {
      const p = r.plans[i];
      const el = id(k);
      el.innerHTML =
        "<b>" +
        (i ? "B · Remembered" : "A · Original") +
        "</b><strong>" +
        format(p.cut) +
        "</strong><small>Worst miss " +
        format(p.worst.miss) +
        "</small>";
      el.setAttribute("aria-pressed", String(i === focus));
      el.onclick = () => {
        begin();
        focus = i;
        paint();
      };
    }
    id("pendingActions").hidden = focus === null;
    if (focus === null) return;
    id("useOutlet").textContent = "Accept " + (focus ? "B" : "A");
    const end = r.ends[focus];
    return {
      pose: r.plans[focus].next.pose,
      target: targetFrom([...end.point, ...end.axis]),
    };
  }
  id("useOutlet").onclick = () => {
    const r = check();
    if (!r || focus === null || host.hidden) return;
    const next = pendingOptions(current(), r.pending).plans[focus].next;
    load(null);
    adopt(next);
  };
  id("outletSteps").onclick = () => {
    const r = check();
    if (!r || focus === null || host.hidden) return;
    downloadJSON(
      r.plans[focus].replay,
      "finish-" + (focus ? "B" : "A") + ".json",
    );
  };
  id("clearOutlet").onclick = () => {
    focus = null;
    paint();
  };
  return {
    draw,
    load,
    cancel() {
      focus = null;
    },
    file() {
      const r = check();
      return r ? { ...current(), pendingFinish: r.pending } : current();
    },
  };
}
