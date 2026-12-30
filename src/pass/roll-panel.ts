import { angles, discoverRoll, type Reason } from "./roll-screen";
import { type checkReverse } from "./reverse";
type Trial = ReturnType<typeof checkReverse>;
const element = (id: string) => document.getElementById(id)!;
const button = (id: string) => element(id) as HTMLButtonElement;
const title: Record<Reason, string> = {
  direction: "Return side",
  rise: "Vent rise",
  stud: "Stud clearance",
  seat: "Stud seat",
  wall: "Wall face",
  edge: "Plate edge",
  bore: "Bore clearance",
  hub: "Tee to deck",
  lip: "First bend to deck",
  next: "Return to joist",
  bay: "Bay envelope",
  deck: "Pipe at deck",
};
const show = (n: number) => n.toFixed(3).replace("-", "−") + "°";
const pct = (n: number) => (100 * (n + 45)) / 90;
export function rollPanel(
  choose: (angle: number) => void,
  refresh: () => void,
) {
  let pin: Trial | null = null,
    active: Trial | null = null;
  let key = "",
    scan: ReturnType<typeof discoverRoll> | undefined;
  button("hold").onclick = () => {
    if (!active) return;
    if (!pin && active.fails.length) return;
    pin = pin ? null : active;
    refresh();
  };
  const clear = () => {
    pin = null;
    key = "";
  };
  const draw = (t: Trial) => {
    active = t;
    const { h } = t;
    const frozen = !!pin;
    const held = pin?.h;
    const drift = held
      ? Math.max(held.root.distanceTo(h.root), held.tip.distanceTo(h.tip))
      : 0;
    const valid = drift === 0;
    for (const el of Array.from(
      document.querySelectorAll<HTMLInputElement | HTMLButtonElement>(
        "#layout,#roll,#reference,#hand,[data-roll]",
      ),
    ))
      el.disabled = frozen;
    button("hold").disabled = !pin && !!t.fails.length;
    button("hold").setAttribute("aria-pressed", String(frozen));
    button("hold").textContent = frozen ? "Release" : "Hold vent";
    element("pinState").textContent = !pin
      ? ""
      : valid
        ? "Vent held at both ends · move the wye below"
        : "Held vent moved · trial unavailable";
    const id = JSON.stringify([
      h.r,
      h.low,
      h.settings,
      h.choice.span,
      h.choice.tail,
      t.entry,
      t.behind,
    ]);
    if (!scan || id !== key) {
      key = id;
      scan = discoverRoll(h, t.entry, t.behind);
    }
    const { options, bands, coarse, witnesses, excluded, visits, stopped } =
      scan;
    const unknown = bands.filter((b) => b.state === "unknown");
    const label = excluded
      ? "Every roll fails a check for this offset."
      : witnesses.length
        ? `${coarse.length}/19 at 5° steps · ${witnesses.length} verified center${witnesses.length === 1 ? "" : "s"}`
        : "No center passed all checks. Other angles unresolved.";
    element("count").textContent = label;
    const bar = element("rollBar"),
      choices = element("choices");
    bar.replaceChildren();
    choices.replaceChildren();
    const notes = new Set<string>();
    for (const seg of bands) {
      const [l, r] = angles(seg);
      const span = document.createElement("i");
      span.dataset.type = seg.state;
      span.title =
        show(l) +
        " to " +
        show(r) +
        " · " +
        (seg.reason ? title[seg.reason] : seg.state);
      span.style.left = pct(l) + "%";
      span.style.width = pct(r) - pct(l) + "%";
      bar.append(span);
      if (seg.reason) notes.add(title[seg.reason]);
    }
    const marker = document.createElement("b");
    marker.style.left = `calc(${pct(h.choice.roll)}% - 1px)`;
    bar.append(marker);
    for (const o of options) {
      const b = document.createElement("button");
      b.disabled = frozen;
      b.setAttribute(
        "aria-pressed",
        String(Math.abs(h.choice.roll - o.center) < 1e-8),
      );
      b.innerHTML =
        "<span>" +
        show(o.lo) +
        " to " +
        show(o.hi) +
        "</span><b>" +
        (o.result.fails.length
          ? "Inspect"
          : o.result.status === "allowance"
            ? "Short"
            : "Try") +
        " " +
        show(o.center) +
        "</b>";
      b.onclick = () => choose(o.center);
      choices.append(b);
    }
    const summary = stopped ? "Budget reached. " : "";
    element("coverage").textContent =
      summary +
      visits +
      " intervals checked. " +
      unknown.length +
      " unresolved strips. " +
      (notes.size
        ? "Blocked intervals include " + Array.from(notes).join(", ") + ". "
        : "") +
      "Rounded labels. Use the buttons for full precision.";
    element("gaps").innerHTML = unknown
      .map((seg) => {
        const [a, b] = angles(seg);
        return (
          "<div><span>Unresolved</span><span>" +
          show(a) +
          " to " +
          show(b) +
          "</span></div>"
        );
      })
      .join("");
    return valid;
  };
  return { clear, draw, held: () => !!pin, anchor: () => pin?.h };
}
