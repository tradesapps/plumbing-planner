import "./examples.css";
export const examples = [
  [
    "Start here",
    [
      [
        "remainder",
        "openRemainder",
        "Pin and solve the rest",
        "Place a suggested connector, pin it, then solve only the last elbow to land on the remembered end.",
      ],
      [
        "bench",
        "openBench",
        "Measure a pair of elbows",
        "Compare the exposed gap and outlet position with nominal socket seating.",
      ],
      [
        "single",
        "openSingle",
        "Which cut gets closer?",
        "Hold all rolls and compare one change to the connector or the outlet. Try a tape grid.",
      ],
      [
        "place",
        "openPlace",
        "Place a pipe by cut length",
        "Try 7.502″ at an installed elbow. See what disappears into the socket and how far the free end moves.",
      ],
      [
        "choose",
        "openChoose",
        "Pin now, choose the last pipe later",
        "Start with an installed connector. Keep a bend and decide on a 7″ or 7½″ finish.",
      ],
      [
        "loose",
        "openLoose",
        "Keep my loose pipe",
        "Pin the last elbow and try an already cut pipe at two nearby outlets.",
      ],
      [
        "pin",
        "openPinWalk",
        "Pin a pipe and move the target",
        "Try two cut pairs, pin the connector and move the outlet by ¼″.",
      ],
      [
        "pair&case=miss",
        "openMiss",
        "Keep the pipe or cut a new one?",
        "Start with a pinned connector. Compare the smallest moves at different tape marks.",
      ],
      [
        "options&case=continuous",
        "openContinuousOptions",
        "When the tape misses",
        "Compare the full rotation range with a single piece at two nearby goals.",
      ],
      [
        "options&case=mark",
        "openMarkOptions",
        "Keep one pipe for two outlets",
        "See a single tape mark work by rolling the bend a little further.",
      ],
      [
        "options",
        "openOptions",
        "Keep two outlets possible",
        "Find a last bend setting that still lets you choose between two ends.",
      ],
      [
        "finish&case=pin",
        "openBend",
        "Choose the bend before pinning",
        "Compare rolls that reach the same goal. Pin only the bend and fit the last pipe.",
      ],
      [
        "finish",
        "openFinish",
        "Finish an installed bend",
        "Select the last pipe cut and inspect the buried end without turning the elbow.",
      ],
      [
        "shared",
        "openShared",
        "One cut, two targets",
        "Try both outlets before pinning. Compare a short cut with a shared one.",
      ],
      [
        "pair&case=job",
        "openLabPair",
        "Compare two ends of a saved job",
        "Remember an end, move the loose elbow and save. Compare both positions on a copy.",
      ],
      [
        "fall",
        "openFall",
        "Try pinning a falling pair",
        "Apply & pin the first elbow. Try −45° on the second and watch what stays fixed.",
      ],
      [
        "sweep&case=pairs",
        "openPairs",
        "Compare bends at one outlet",
        "Swap 45° and 22.5° bends at 30°. Compare the purple path and the three cuts.",
      ],
      [
        "sweep&case=job",
        "openJobCopy",
        "Solve a copy of the saved job",
        "Save a trap and outlet pipe in the lab first. Export your fit to bring it back.",
      ],
    ],
  ],
  [
    "Where can the end go?",
    [
      [
        "cone&case=marks",
        "openTwoMarks",
        "Pick a pair of tape marks",
        "Rounding two cuts misses. Try the two pairs that reach the goal.",
      ],
      [
        "cone&case=two",
        "openTwo",
        "Fit two cuts together",
        "Try a different connector, pin it and finish the outlet.",
      ],
      [
        "cone",
        "openCone",
        "Finish a pinned connector",
        "Swivel the last bend and vary one cut. Check the closest point before accepting.",
      ],
      [
        "cone&case=job",
        "openConeJob",
        "Finish a saved outlet",
        "Keep the prefix through the connector. Try the remembered point and direction.",
      ],
      [
        "volume",
        "openVolume",
        "Four paths to one point",
        "Pick a path, then pin one part to reduce the reachable region.",
      ],
      [
        "trap",
        "openDemo",
        "Try trap demo",
        "Hold the 5″ connector and change the trap heading.",
      ],
      [
        "axis",
        "openAxis",
        "Match a fixed outlet and direction",
        "Compare two solutions with the same exit axis.",
      ],
      [
        "swap",
        "openSwap",
        "Switch pairs at a fixed face",
        "Compare the inlet and connector spare on both families.",
      ],
      [
        "sweep",
        "openSweep",
        "Vary all three cuts",
        "Start at 23.456° and drag through the whole-degree fits.",
      ],
      [
        "sweep&case=parallel",
        "openParallel",
        "Slide two parallel pipes",
        "Shorten the inlet and watch the outlet grow.",
      ],
      [
        "sweep&case=tangent",
        "openTangent",
        "Use the full bend",
        "Slide the inlet with both elbows at maximum deflection.",
      ],
    ],
  ],
  [
    "What fits on site?",
    [
      [
        "sweep&case=stock",
        "openStock",
        "Use the pieces on hand",
        "Set the inlet to 9.5″ and check Exact to isolate one fit.",
      ],
      [
        "sweep&case=grade",
        "openGrade",
        "Check the fall",
        "Compare 30° and 32° at ¼ in/ft on the connector and outlet.",
      ],
      [
        "connector",
        "openConnector",
        "Try a shorter connector",
        "Check the cut window with saw and roll errors.",
      ],
      [
        "tape",
        "openTape",
        "Round two cuts together",
        "Compare the outlet miss with separate rounding.",
      ],
      [
        "marks",
        "openMarks",
        "Try cuts and rolls together",
        "Compare saw error alone with both setting errors.",
      ],
      [
        "grid",
        "openGrid",
        "Explore the tape grid",
        "Record a glued first elbow and solve the remaining turn.",
      ],
    ],
  ],
  [
    "What did sampling miss?",
    [
      [
        "sweep&case=narrow",
        "openNarrow",
        "Between whole degrees",
        "Explore a 0.339° range when no whole-degree heading works.",
      ],
      [
        "recover",
        "openRecover",
        "Recover a missed pair",
        "Try Exact end to see a fit missed by 182 sampled rolls.",
      ],
    ],
  ],
] as const;
export function exampleDialog(button: HTMLElement) {
  const dlg = document.createElement("dialog");
  dlg.id = "reachExamples";
  dlg.setAttribute("aria-labelledby", "chooserTitle");
  dlg.innerHTML = `<div class="pickerHead"><div><h2 id="chooserTitle">Explore Reach</h2><p>Opens a separate tab. Only saved-job options read your lab save.</p></div><button type="button" id="closeExamples" autofocus>Close</button></div>
 ${examples.map(([group, items]) => "<section><h3>" + group + "</h3><div>" + items.map(([demo, id, title, hint]) => '<a id="' + id + '" href="?demo=' + demo + '" target="_blank" rel="noopener"><strong>' + title + ' <svg width="12" height="12" aria-hidden="true" viewBox="0 0 12 12"><path d="M2 10 10 2M3 2h7v7" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></strong><span>' + hint + "</span></a>").join("") + "</div></section>").join("")}
 <footer>2″ ABS · nominal geometry. Verify field dimensions, fall and clearance separately.</footer>`;
  document.body.append(dlg);
  button.setAttribute("aria-haspopup", "dialog");
  button.onclick = () => {
    dlg.showModal();
    dlg.scrollTop = 0;
  };
  dlg.querySelector("button")!.onclick = () => dlg.close();
  dlg.onclose = () => button.focus({ preventScroll: true });
}
