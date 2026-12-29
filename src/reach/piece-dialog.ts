import { pieceOptions } from "./piece-options";
import { View } from "./view";
import { pieceLimits, tryPiece, placePiece } from "./place-piece";
import { pipeDatums, type Straight } from "./pipe-datums";
import { recall, type Session } from "./session";
import { downloadJSON } from "./outlet-handoff";
import "./piece-dialog.css";

const fmt = (n: number) => Number(n.toFixed(7)) + "″";
const coords = (p: number[]) => p.map((x) => Number(x.toFixed(6))).join(", ");
const pieces = ["lead", "pipe", "tail"] as const;
const names = { lead: "Inlet", pipe: "Connector", tail: "Outlet" };
export function pieceDialog(
  current: () => Session,
  adopt: (s: Session, part: Straight) => void,
) {
  const modal = document.createElement("dialog");
  modal.id = "pieceDialog";
  modal.setAttribute("aria-labelledby", "pieceTitle");
  modal.innerHTML = `<div class="pieceGrid">
 <section class="pieceStage"><div id="pieceCanvas"></div>
 <div class="pieceBar"><span id="pieceState"></span><button id="pieceView">See insertion</button></div>
 <span id="pieceLegend"></span></section>
 <section class="pieceControls"><h2 id="pieceTitle">Place a pipe</h2>
 <div id="pieceOptions">${pieces.map((k) => '<button id="piece-' + k + '">' + names[k] + "</button>").join("")}</div>
 <label>Full cut · inches <input id="pieceInput" type="number" inputmode="decimal" step="any" min="0" autocomplete="off"></label>
 <small id="pieceNote"></small>
 <div id="pieceStats"><div>Buried<strong id="pieceBuried"></strong></div><div>Exposed<strong id="pieceShown"></strong></div></div>
 <div id="pieceInfo" role="status"></div>
 <details id="nearPanel"></details>
 <div id="pieceMore" hidden><details><summary>Cut ends and movement</summary><div id="pieceCoords"></div></details>
 <button id="pieceReplay">Download replay</button></div>
 <small>Full seating assumed · 2″ ABS. Check grade, clearance and actual parts separately.</small>
 <div class="pieceActions"><button id="pieceCancel">Cancel</button><button id="pieceUse">Place pipe</button></div>
 </section></div>`;
  document.body.append(modal);
  const id = (k: string) => modal.querySelector<HTMLButtonElement>("#" + k)!;
  const input = modal.querySelector<HTMLInputElement>("#pieceInput")!;
  const view = new View(
    id("pieceCanvas"),
    () => {},
    () => {},
  );
  let job: Session,
    part: Straight,
    close = false;
  let selectedCut: number | undefined;
  function preview() {
    if (current() !== job) throw Error("Assembly changed. Reopen placement.");
    return tryPiece(job, part, selectedCut ?? input.valueAsNumber);
  }
  function draw() {
    const l = pieceLimits(job, part);
    id("pieceNote").textContent =
      l.hubs +
      " × ¾″ insertion · " +
      (l.current === null ? "No pipe yet" : "Current cut " + fmt(l.current));
    if (selectedCut !== undefined && selectedCut !== input.valueAsNumber)
      id("pieceNote").textContent +=
        " · Shown rounded. Replay keeps full precision.";
    id("pieceBuried").textContent = fmt(l.buried);
    id("pieceShown").textContent = "—";
    const info = id("pieceInfo");
    id("pieceUse").disabled =
      id("pieceMore").hidden =
      id("pieceView").disabled =
        true;
    info.className = "pieceBad";
    id("pieceState").textContent = "Unchanged";
    id("pieceLegend").textContent = "Current assembly";
    try {
      const r = preview();
      id("pieceShown").textContent = fmt(r.shown);
      if (!r.plan)
        throw Error(
          r.reason +
            (r.shown < 0
              ? " Short by " + fmt(-r.shown)
              : r.cut > l.max
                ? " Maximum " + fmt(l.max)
                : ""),
        );
      const p = r.plan;
      id("pieceState").textContent = "Preview";
      id("pieceUse").disabled = r.cut === l.current;
      id("pieceView").disabled = id("pieceMore").hidden = false;
      info.className = "";
      info.textContent =
        (r.cut === l.current ? "Existing piece. " : "") +
        "End moves " +
        fmt(p.travel) +
        "." +
        (p.miss === null
          ? " No target remembered."
          : " Remembered end is " +
            fmt(p.miss) +
            " away · " +
            Number(p.degrees!.toFixed(6)) +
            "° apart.");
      id("pieceCoords").textContent =
        "Inches · X, Y, Z\nStart " +
        coords(p.start) +
        "\nEnd " +
        coords(p.end) +
        "\nOutlet " +
        coords(p.point) +
        "\nMovement " +
        coords(p.movement) +
        "\nAxis " +
        coords(p.axis);
      if (close) {
        const d = pipeDatums(p.next.pose, p.next.locks, part);
        view.showCut(p.next, d);
        view.focusCut(d);
        id("pieceLegend").textContent = "Amber in socket · teal exposed";
      } else {
        view.show(
          p.next,
          job.outlet ? recall(job) : undefined,
          p.travel > 1e-10 ? job.pose : undefined,
          false,
          "auto",
          undefined,
          part,
        );
        view.preset();
        id("pieceLegend").textContent =
          "Violet · " +
          names[part] +
          (p.travel > 1e-10 && part !== "tail" ? " · blue previous pose" : "");
      }
    } catch (e) {
      close = false;
      info.textContent = e instanceof Error ? e.message : "Check the cut.";
      view.show(job, undefined, undefined, false, "auto");
      view.preset();
    }
    id("pieceView").textContent = close ? "Assembly" : "See insertion";
  }
  function select(k: Straight, value?: number) {
    part = k;
    close = false;
    for (const p of pieces)
      id("piece-" + p).setAttribute("aria-pressed", String(p === part));
    selectedCut = value ?? pieceLimits(job, part).current ?? undefined;
    input.value =
      selectedCut === undefined
        ? ""
        : String(Number(selectedCut.toPrecision(12)));
    draw();
  }
  for (const k of pieces) id("piece-" + k).onclick = () => select(k);
  id("pieceView").onclick = () => {
    close = !close;
    draw();
  };
  input.oninput = () => {
    selectedCut = undefined;
    draw();
  };
  id("pieceCancel").onclick = () => modal.close();
  function accept(replay: boolean) {
    try {
      const plan = preview().plan;
      if (!plan) {
        draw();
        return;
      }
      const next = placePiece(current(), plan.replay.commands[0]);
      if (replay) {
        downloadJSON(plan.replay, "place-" + part + ".json");
        return;
      }
      modal.close();
      adopt(next, part);
    } catch {
      draw();
    }
  }
  id("pieceUse").onclick = () => accept(false);
  id("pieceReplay").onclick = () => accept(true);
  const choices = pieceOptions(
    modal.querySelector<HTMLDetailsElement>("#nearPanel")!,
    select,
  );
  return (preferred: Straight, cut?: number, expand = false) => {
    job = current();
    const allowed = pieces.filter((k) => !pieceLimits(job, k).heldBy);
    if (!allowed.length) throw Error("Every pipe is held.");
    for (const k of pieces) {
      const el = id("piece-" + k);
      el.disabled = !allowed.includes(k);
      el.textContent =
        (k === "lead" && job.pose.trap !== null ? "Trap link" : names[k]) +
        (el.disabled ? " · held" : "");
    }
    modal.querySelector<HTMLDetailsElement>("#pieceMore details")!.open = false;
    choices(job, expand);
    modal.showModal();
    modal.scrollTop = 0;
    select(
      allowed.includes(preferred) ? preferred : allowed[0],
      allowed.includes(preferred) ? cut : undefined,
    );
  };
}
