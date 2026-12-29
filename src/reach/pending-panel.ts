import { looseMeasure, format } from "./loose-measure";
import { readPending, pendingOptions, stillPinned } from "./pending-finish";
import type { Session } from "./session";
import { downloadJSON } from "./outlet-handoff";
import { targetFrom } from "./solve";

import "./pending-panel.css";

export function pendingPanel(
  current: () => Session,
  paint: () => void,
  begin: () => void,
  adopt: (job: Session) => void,
) {
  const host = document.getElementById("pendingOutlet")!;
  host.innerHTML =
    '<div class="row"><h2>Finish this socket</h2><small id="heldBend"></small></div><p>Preview either pipe. The socket stays empty until you accept.</p><div class="endList"><button id="pendingA"></button><button id="pendingB"></button></div><div id="pendingActions" hidden><button id="useOutlet">Accept pipe</button><button id="outletSteps">Replay file</button><button id="endDetail">Side view</button><button id="clearOutlet">Cancel</button></div>';
  const id = (k: string) => host.querySelector<HTMLButtonElement>("#" + k)!;
  let record: ReturnType<typeof readPending> = null;
  let focus: number | null = null;
  let last: Session | null = null;
  let close = false;
  const measuring = looseMeasure(host, () => {
    focus = null;
    close = false;
    paint();
  });
  function load(raw: string | null) {
    measuring.reset();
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
  function selected() {
    const r = check();
    if (!r || focus === null || host.hidden) return null;
    const m = measuring.compare(current(), r);
    return m === null ? r.plans[focus] : m?.options[focus].plan;
  }
  function draw(blocked: boolean) {
    const r = check();
    host.hidden = !r || blocked;
    if (!r || blocked) {
      focus = null;
      return;
    }
    id("heldBend").textContent =
      current().locks.last === "installed" ? "Installed" : "Pinned";
    const m = measuring.compare(current(), r);
    for (const [i, k] of ["pendingA", "pendingB"].entries()) {
      const row = m?.options[i];
      const p = m === null ? r.plans[i] : row?.plan;
      const el = id(k);
      el.disabled = !p;
      const message = !row
        ? "Enter length"
        : row.state === "inside hub"
          ? "Inside hub"
          : format(Math.abs(row.difference)) +
            (row.difference < 0 ? " short" : " excess");
      el.innerHTML =
        "<b>" +
        (i ? "B · Remembered" : "A · Original") +
        "</b><strong>" +
        (p ? format(p.cut) : "No fit") +
        "</strong><small>" +
        (p ? "Worst miss " + format(p.worst.miss) : message) +
        "</small>";
      el.setAttribute("aria-pressed", String(i === focus));
      el.onclick = () => {
        if (!p) return;
        begin();
        focus = i;
        paint();
      };
    }
    const choice = selected();
    id("pendingActions").hidden = !choice;
    if (!choice || focus === null) {
      close = false;
      return;
    }
    id("endDetail").textContent = close ? "3D" : "Side view";

    id("useOutlet").textContent = "Accept " + (focus ? "B" : "A");
    const end = r.ends[focus];
    return {
      pose: choice.next.pose,
      close,
      target: targetFrom([...end.point, ...end.axis]),
    };
  }
  id("endDetail").onclick = () => {
    close = !close;
    paint();
  };
  id("useOutlet").onclick = () => {
    const p = selected();
    if (!p) return;
    load(null);
    adopt(p.next);
  };
  id("outletSteps").onclick = () => {
    const p = selected();
    if (p) downloadJSON(p.replay, "finish-" + (focus ? "B" : "A") + ".json");
  };
  id("clearOutlet").onclick = () => {
    focus = null;
    paint();
  };
  return {
    draw,
    hasChoices: () => !!check(),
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
