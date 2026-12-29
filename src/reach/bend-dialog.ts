import { returnFinish } from "./finish-return";
import { bendInput, bendOutput, returnBend } from "./bend-return";
import { attachFinish } from "./pending-finish";
import type { Session } from "./session";
import "./bend-dialog.css";

export function tryBend(
  current: () => Session,
  adopt: (s: Session, pending: string | null) => void,
  mode: "bend" | "finish" = "bend",
) {
  const fixed = mode === "finish",
    verify = fixed ? returnFinish : returnBend;
  const source = JSON.stringify(current());
  sessionStorage.removeItem(bendOutput);
  sessionStorage.setItem(bendInput, source);
  const modal = document.createElement("dialog");
  modal.id = "bendDialog";
  modal.setAttribute(
    "aria-label",
    fixed ? "Fit a pipe to a fixed elbow" : "Compare the current loose pipe",
  );
  modal.innerHTML = `<section><iframe title="Current assembly comparison" src="?demo=${fixed ? "finish" : "loose"}&case=current"></iframe><div><button id="discardBend" autofocus>Cancel</button><span role="status">${fixed ? "Accept a cut first." : "Pin in the preview first."} Cancel keeps the lab unchanged.</span><button id="useBend" disabled>Use in lab</button></div></section>`;
  const accept = modal.querySelector<HTMLButtonElement>("#useBend")!;
  const note = modal.querySelector("span")!;
  let verified: string | null = null;
  function update() {
    verified = null;
    accept.disabled = true;
    try {
      const raw = sessionStorage.getItem(bendOutput);
      const s = verify(current(), source, raw);
      const pin = s.pose.tail === null;
      if (fixed) {
        const { along, across, command } = JSON.parse(raw!);
        note.textContent =
          command.cut +
          "″ cut · Goal offset " +
          along +
          "″ along, " +
          across +
          "″ sideways. Remembered end stays unchanged.";
      } else
        note.textContent =
          (pin ? "Bend pinned, outlet empty." : "Bend pinned, outlet fitted.") +
          " Save separately in the lab.";
      accept.textContent = pin ? "Use bare pin" : "Use finish";
      verified = raw;
      accept.disabled = false;
    } catch (e) {
      note.textContent =
        e instanceof Error ? e.message : "Cannot read this comparison.";
    }
  }
  function storage(e: StorageEvent) {
    if (e.storageArea === sessionStorage && (!e.key || e.key === bendOutput))
      update();
  }
  accept.onclick = () => {
    try {
      if (!verified || verified !== sessionStorage.getItem(bendOutput))
        throw Error("Result changed. Restart this comparison.");
      const checked = verify(current(), source, verified);
      const pending =
        checked.pose.tail === null
          ? JSON.stringify(attachFinish(source, JSON.parse(verified).request))
          : null;
      modal.close();
      adopt(checked, pending);
    } catch (e) {
      accept.disabled = true;
      note.textContent =
        e instanceof Error ? e.message : "Cannot apply this result.";
    }
  };
  modal.querySelector<HTMLButtonElement>("#discardBend")!.onclick = () =>
    modal.close();
  modal.onclose = () => {
    window.removeEventListener("storage", storage);
    modal.remove();
    sessionStorage.removeItem(bendInput);
    sessionStorage.removeItem(bendOutput);
  };
  window.addEventListener("storage", storage);
  document.body.append(modal);
  modal.showModal();
}
