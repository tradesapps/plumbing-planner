// Each example gets its own document so changing scenarios leaves the
// active plan and any exported or unsaved pins intact, including offline.
const trials = [
  [
    "scope",
    "Can three layouts fail and a fourth fit?",
    "Keep the link, holes and vent axes. Try bends on both sides.",
  ],
  [
    "glued",
    "Does the pipe hit wood?",
    "Keep a glued drop. Compare three bore centers and measurement error.",
  ],
  [
    "trade",
    "Where is there more room?",
    "Compare two routes at the same openings.",
  ],
  [
    "tape",
    "How precise is the tape?",
    "Compare an exact reading with a range of possible slopes.",
  ],
  [
    "link",
    "What if the main is already in?",
    "Use both fixed wyes to recover a slope between presets.",
  ],
  [
    "held",
    "Can I keep this cut?",
    "Pin a connector and inspect the alternatives around it.",
  ],
  [
    "outlet",
    "What rules out a layout?",
    "Check how much pipe is left after the downstream wye.",
  ],
] as const;

export function installGuide(button: HTMLElement) {
  const panel = document.createElement("dialog");
  panel.className = "guide";
  panel.setAttribute("aria-labelledby", "guideTitle");
  panel.innerHTML = `<form method="dialog"><h2 id="guideTitle">Two lavatories, one drain</h2><button aria-label="Close examples">×</button></form>
  <p>Each synthetic example opens in a new tab. Your current pins stay here.</p>
  ${trials.map(([id, title, note]) => `<a href="?case=${id}" target="_blank" rel="noopener"><strong>${title}</strong><span>${note}</span></a>`).join("")}`;
  document.body.append(panel);
  button.onclick = () => panel.showModal();
  panel.onclick = (e) => {
    if ((e.target as Element).closest("a")) panel.close();
  };
}
