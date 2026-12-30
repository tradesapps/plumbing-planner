const choices = [
  {
    id: "A14",
    label: "Fourth elbow",
    title: "Hold the drop, add a turn",
    text: "Three fixed elbows cannot cover every reading. This four-elbow setup keeps both ends of the drop. Move the sliders, then restore the original elbows.",
    action: "Restore original elbows",
  },
  {
    id: "A17",
    label: "Hard limit",
    title: "Where does the route stop?",
    text: "The installed drop works at the reported height. Inspect the higher, farther outlet, then try a new drop cut. The limit applies to these three Revit hub types with ¼″ gaps.",
    action: "Inspect high and far outlet",
  },
  {
    id: "B26",
    label: "Measure first",
    title: "Choose after measuring",
    text: "Keep the original Revit drop. Compare which height ranges the catalog and Revit dimensions can cover. Each range gets its own fitting choice. Open ranges need more investigation.",
    action: "Switch to Revit",
  },
  {
    id: "B05",
    label: "Overshoot",
    title: "Go right to finish left",
    text: "With ⅛″ between hubs, the first bend travels right before the route returns left. Request ¼″ to see why extra turns alone cannot meet that preference.",
    action: "Request ¼″ between hubs",
  },
];
export function examples(requested: string | null) {
  const byId = (id: string) => document.getElementById(id)!;
  const click = (id: string) => {
    const element = byId(id) as HTMLButtonElement;
    if (!element || element.disabled || element.hidden)
      throw Error("Unavailable walkthrough control " + id);
    element.click();
  };
  function choose(id: string, value: string) {
    const control = byId(id) as HTMLSelectElement;
    control.value = value;
    control.dispatchEvent(new Event("change"));
  }
  const intro = document.querySelector<HTMLElement>(".intro")!;
  const item = choices.find((r) => r.id === requested);
  const nav = document.createElement("div");
  nav.setAttribute("role", "navigation");
  nav.className = "exampleNav";
  nav.setAttribute("aria-label", "Open an example");
  for (const trial of choices) {
    const a = document.createElement("a");
    a.href = "?example=" + trial.id;
    a.innerHTML = "<b>" + trial.id + "</b> " + trial.label;
    if (trial === item) a.setAttribute("aria-current", "page");
    nav.append(a);
  }
  if (!item) {
    intro.append(nav);
    return;
  }
  const { id } = item;
  document.body.dataset.example = id;
  document.title = "Reach · " + id + " · " + item.label;
  intro.innerHTML =
    '<div class="stepTitle">Synthetic layout · ' +
    id +
    "</div><h1>" +
    item.title +
    "</h1><p>" +
    item.text +
    '</p><div class="exampleActions"><button id="switchTrial">' +
    item.action +
    '</button><a href="?step=search">All controls</a></div>';
  intro.prepend(nav);
  const button = byId("switchTrial") as HTMLButtonElement;
  const reset = () => {
    button.textContent = "Restart " + id;
    button.onclick = () => location.reload();
  };
  choose("spaceCase", id);
  choose("gap", id === "B05" ? "0.125" : "0.25");
  choose("reference", "family");
  if (id === "B05") {
    click("addBend");
    button.onclick = () => {
      choose("gap", "0.25");
      click("addBend");
      reset();
    };
  } else {
    click("checkRise");
    click("checkBox");
    click("holdTop");
    if (id === "A14") {
      click("lockMiddle");
      click("useOrder");
      button.onclick = () => {
        click("retryRoll");
        reset();
      };
    } else if (id === "A17") {
      button.onclick = () => {
        click("highFar");
        button.textContent = "Try a shorter drop";
        button.onclick = () => {
          click("holdTop");
          click("lockMiddle");
          click("useOrder");
          reset();
        };
      };
    } else {
      choose("reference", "print");
      click("tryBands");
      button.onclick = () => {
        choose("reference", "family");
        click("tryBands");
        reset();
      };
    }
  }
  // Manual changes can replace a preset's controls. Do not replay an
  // obsolete shortcut against another case or a released pipe.
  const study = byId("hubStudy");
  study.addEventListener("click", (e) => {
    if (
      e.isTrusted &&
      (e.target as Element).closest("button:not(#saveBox):not(#saveFour)")
    )
      reset();
  });
  study.addEventListener("change", (e) => {
    if (e.isTrusted && (e.target as Element).matches("select")) reset();
  });
}
