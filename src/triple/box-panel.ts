import { compareGap } from "./near-gap";
import { headingBound } from "./heading-bound";
import { surveyBands } from "./survey-band";
import { heldDepth } from "./held-depth";
import { flexFour } from "./flex-four";
import { anchoredFour } from "./anchored-four";
import { windowBound } from "./window-bound";
import { reorient } from "./reorient";
import { dropChoice } from "./drop-choice";
import { dropPanel } from "./drop-panel";
import { outletBox, type Delta } from "./outlet-box";
import type { Challenge } from "./return-batch";
import type { HeightPlan } from "./height-range";
import { baseline, trial } from "../landing/join";
import type { PlacedElbows } from "../landing/view";

const el = (id: string) => document.getElementById(id)!;
const btn = (id: string) => el(id) as HTMLButtonElement;
const f = (x: number) => +x.toFixed(5);
const signed = (x: number) => (x > 0 ? "+" + f(x) : String(f(x)));
type Draw = (
  site: ReturnType<typeof baseline>,
  frame: ReturnType<typeof trial>,
  placed: PlacedElbows | null,
) => void;
export function boxPanel(
  q: Challenge,
  original: HeightPlan,
  body: HTMLElement,
  display: Draw,
) {
  let p = original;
  body.innerHTML =
    "<p><b>Move the receiving end</b><br>Try up to 1/16″ in each direction. Keep the outlet slope and all elbow rolls. Each reading requires its own cuts.</p>" +
    ["Sideways · X", "Height · Y", "Forward · Z"]
      .map(
        (label, i) =>
          '<label class="reading" for="offset' +
          i +
          '">' +
          label +
          '<output id="amount' +
          i +
          '"></output></label><input id="offset' +
          i +
          '" type="range" min="-16" max="16" step="1" value="0">',
      )
      .join("") +
    '<div class="boxActions"><button id="holdTop">Pin drop</button><button id="origin">Zero offsets</button></div><p id="boxStatus" aria-live="polite"></p><button id="tryBands">Choose elbows after measuring</button><div id="surveyBands"></div><button id="tryNear">Preview 11/64″ between hubs</button><div id="nearStatus" role="status"></div><div id="wholeSurvey"><button id="showFailed">Show unverified corner</button><button id="planDrop">Find one drop cut for all readings</button><div id="commonDrop" aria-live="polite"></div><button id="retryRoll">Try other elbow arrangements</button><div id="retrySummary" aria-live="polite"></div><div id="windowTest"></div><button id="lockMiddle">Try four elbows with center on mark</button><p id="pinDepth"></p><button id="flexMiddle">Allow center travel inside window</button></div><div id="headingLimit" hidden></div><div id="boxCuts"></div><button id="saveBox">Download this reading</button>';
  const window = windowBound(q);
  if (window) {
    const { deck, profile, width } = window;
    const lower = (x: number) => Math.floor(x * 1e6) / 1e6;
    const decisive = deck.excluded ? deck : profile;
    const subject = deck.excluded
      ? "Even with only the deck limit"
      : "With a 1½″ first corner radius";
    el("windowTest").innerHTML =
      "<p><b>Can any three elbows cover all readings?</b><br>The second bend center can move " +
      width +
      "″ sideways. This limits its position, not the pipe diameter.</p>" +
      (decisive.excluded
        ? "<p>" +
          subject +
          ", it needs at least " +
          lower(decisive.needed) +
          "″ of travel. No single drop length and set of three rolls covers the entire range. A single reading or a fourth elbow can still work.</p>"
        : "<p>The width test leaves three elbows open. A search miss here says nothing conclusive about other angles.</p>") +
      "<details><summary>Why does the width matter?</summary><p>Keep the drop and rolls fixed. Changing the outlet shifts the middle center. Compare two readings on opposite sides of the nominal position. Even the most favorable first center below the deck needs at least " +
      lower(deck.needed) +
      "″ of freedom. Including the trial corner radius raises that lower bound to " +
      lower(profile.needed) +
      "″.</p></details>";
  }
  const source = el("reference") as HTMLSelectElement;
  const sliders = [0, 1, 2].map((i) => el("offset" + i) as HTMLInputElement);
  const set = (d: Delta) =>
    sliders.forEach((s, i) => (s.value = String(d[i] * 256)));
  let fixed: number | undefined;
  let range = outletBox(q, p, false);
  let proposal: ReturnType<typeof dropChoice> | null = null;
  btn("planDrop").onclick = () => {
    proposal = proposal ? null : dropChoice(q, p);
    btn("planDrop").textContent = proposal
      ? "Hide cut comparison"
      : "Find one drop cut for all readings";
    show();
  };
  const summary = el("retrySummary");
  function resetOrder(next: HeightPlan) {
    clearNear();
    p = next;
    proposal = null;
    btn("planDrop").textContent = "Find one drop cut for all readings";
    summary.replaceChildren();
  }
  btn("retryRoll").onclick = () => findOrder(false);
  btn("lockMiddle").onclick = () => findOrder(true);
  btn("flexMiddle").onclick = () => findOrder(true, true);
  function findOrder(four: boolean, flexible = false) {
    if (p !== original) {
      resetOrder(original);
      range = outletBox(q, p, fixed !== undefined, fixed);
      show();
      return;
    }
    const result = flexible
      ? flexFour(q, fixed!)
      : four
        ? anchoredFour(q, fixed)
        : reorient(q, fixed);
    const { p: next, box } = result;
    const mode =
      fixed === undefined ? "Choose a new cut" : "Keep both ends pinned";
    summary.textContent =
      "tried" in result
        ? mode +
          " · Four turns. Checked " +
          result.tried +
          " sampled directions and tested " +
          result.checked +
          (flexible
            ? " candidates in full. Center may move within the window. "
            : " candidates in full. Second center on the same sideways mark for every reading. ")
        : mode +
          " · 27 three-elbow orders, first roll every ¼°, both hands where defined. " +
          result.checked +
          " of " +
          result.screened +
          " shortlisted placements checked in full (up to 32). ";
    if (!box || !next) {
      summary.append(
        "No verified alternative in this search. Angles between marks and other fittings are open.",
      );
      return;
    }
    summary.append(
      next.s.turns.join("° / ") +
        "° covers all readings with a " +
        f(box.fixed) +
        "″ drop. ",
    );
    const apply = document.createElement("button");
    apply.id = "useOrder";
    apply.textContent =
      fixed === undefined
        ? "Preview and pin new cut"
        : "Preview with current pin";
    apply.onclick = () => {
      resetOrder(next);
      fixed = box.fixed;
      range = box;
      show();
    };
    summary.append(apply);
  }
  let bands: ReturnType<typeof surveyBands> | undefined;
  let selected = 0;
  let near: ReturnType<typeof compareGap> = null;
  const nearText = el("nearStatus");
  function clearNear() {
    near = null;
    nearText.replaceChildren();
  }
  btn("tryNear").onclick = () => {
    if (near) {
      clearNear();
      show();
      return;
    }
    if (fixed === undefined) return;
    near = compareGap(q, fixed, 11);
    if (near) {
      source.value = near.worst.source;
      set(near.worst.d);
    } else
      nearText.textContent =
        "No setup found at 11/64″ in this sample. Other arrangements remain open.";
    show();
  };
  const bandPanel = el("surveyBands");
  function closeBands() {
    bands = undefined;
    sliders[1].min = "-16";
    sliders[1].max = "16";
    bandPanel.replaceChildren();
  }
  function selectBand(index: number) {
    if (!bands) return;
    selected = index;
    const band = bands[selected].band;
    sliders[1].min = String(band.low * 256);
    sliders[1].max = String(band.high * 256);
    sliders[1].value = String((band.low + band.high) * 128);
    for (const [i, b] of Array.from(
      bandPanel.querySelectorAll("button"),
    ).entries())
      b.setAttribute("aria-pressed", String(i === index));
    show();
  }
  btn("tryBands").onclick = () => {
    clearNear();
    if (bands) {
      closeBands();
      show();
      return;
    }
    if (fixed === undefined) return;
    const ref = source.value === "family" ? "family" : "print";
    bands = surveyBands(q, fixed, ref);
    const count = bands.filter((t) => t.box).length;
    bandPanel.innerHTML =
      "<b>" +
      (ref === "family" ? "Revit" : "Catalog") +
      " · " +
      count +
      " of 4 height ranges verified</b><p>Choose an outlet height range. Each can use different elbows. Move Y within it or try the full sideways and forward ranges. Open means the search found no setup covering that range.</p>";
    bands.forEach(({ band, box }, i) => {
      const b = document.createElement("button");
      b.textContent =
        signed(band.low) +
        "″ to " +
        signed(band.high) +
        "″ · " +
        (box ? "Verified" : "Open");
      b.onclick = () => selectBand(i);
      bandPanel.append(b);
    });
    const current = Number(sliders[1].value) / 256;
    selectBand(
      bands.findIndex(
        ({ band }) => current >= band.low && current <= band.high,
      ),
    );
  };
  function show() {
    btn("lockMiddle").hidden = !q.gate || p !== original;
    btn("retryRoll").textContent =
      p === original
        ? "Try other elbow arrangements"
        : "Restore original elbows";
    if (p !== original)
      summary.textContent =
        "Changed from " +
        original.s.turns.join("° / ") +
        "°. New rolls " +
        p.build.rolls.map(f).join("° / ") +
        "°. Restoring the elbows keeps any current pin.";
    if (proposal) {
      const choice = proposal.choice;
      dropPanel(
        proposal,
        fixed,
        () => {
          if (!choice || fixed !== undefined) return;
          summary.replaceChildren();
          fixed = choice.length;
          range = choice.box;
          show();
        },
        (d, ref) => {
          set(d);
          source.value = ref;
          show();
        },
      );
    } else el("commonDrop").replaceChildren();
    const d = sliders.map((s) => Number(s.value) / 256) as Delta;
    d.forEach((v, i) => (el("amount" + i).textContent = signed(v) + "″"));
    const ref = source.value === "family" ? "family" : "print";
    const pick = bands?.[selected];
    const plan = near
      ? near.box.at(d, ref)
      : pick
        ? (pick.box?.at(d, ref) ?? null)
        : range.reading(d, ref);
    btn("tryBands").hidden = !(
      q.gate &&
      fixed !== undefined &&
      range.failure.length &&
      p === original
    );
    btn("tryBands").textContent = pick
      ? "Return to one setup"
      : "Choose elbows after measuring";
    btn("tryNear").hidden =
      !!pick ||
      btn("tryBands").hidden ||
      !q.gate ||
      (q.gate.left <= 36 && q.gate.right >= 36);
    btn("tryNear").textContent = near
      ? "Restore ¼″ preference"
      : "Preview 11/64″ between hubs";
    if (near && plan) {
      btn("tryBands").hidden = true;
      nearText.textContent =
        "Range minimum " +
        f(near.worst.visible) +
        "″ visible. Up to " +
        f(near.shortfall) +
        "″ short of ¼″. At this reading " +
        f(plan.exposed) +
        "″ is visible. Both ends stay pinned. Full seating, fall and trial clearance checks still apply. Preview only.";
    }
    el("wholeSurvey").hidden = !!pick || !!near;
    btn("origin").disabled = !!pick;
    const t = q.s.end;
    const end = { ...t, x: t.x + d[0], y: t.y + d[1], z: t.z + d[2] };
    const site = { ...baseline(end), deck: { x: 36, diameter: 2.625 } };
    const placed = plan ? { ...plan, held: fixed !== undefined } : null;
    display(site, trial(site, 36), placed);
    const blocked = range.failure[0];
    const depth =
      !near && blocked && fixed !== undefined ? heldDepth(q, fixed) : null;
    const text = el("pinDepth");
    text.hidden = !depth;
    if (depth?.excess?.excluded) {
      const e = depth.excess;
      text.textContent =
        "This pin cannot cover the entire range with fixed rolls. Only a 60° pair can start at the high reading. At the low reading the later legs need at least " +
        Math.floor(e.needed * 1e5) / 1e5 +
        "″ more fall beyond grade. They can add at most " +
        Math.ceil(e.available * 1e5) / 1e5 +
        "″. Applies to any number of these three Revit hub elbows with ¼″ gaps. Individual readings remain separate.";
    } else if (depth)
      text.textContent =
        depth.status === "high"
          ? "Even the high reading needs more depth at this pin with these Revit hub elbows and ¼″ gaps."
          : "The depth check leaves this pin open. Other rolls or additional elbows could help.";
    btn("flexMiddle").hidden =
      !q.gate ||
      (q.gate.left <= 36 && q.gate.right >= 36) ||
      p !== original ||
      depth?.status !== "open";
    const proof =
      depth?.excess && fixed !== undefined && ref === "family"
        ? headingBound(q, fixed)
        : null;
    const high =
      !!proof?.excluded && d[1] === 1 / 16 && d[2] === 1 / 16 && !plan;
    const reason = el("headingLimit");
    reason.hidden = !proof?.excluded || (!!pick && !high);
    reason.replaceChildren();
    if (!reason.hidden && proof) {
      const gap =
        Math.floor(((2 * Math.asin(proof.gap / 2) * 180) / Math.PI) * 100) /
        100;
      const drift =
        Math.ceil(((2 * Math.asin(proof.reach / 2) * 180) / Math.PI) * 100) /
        100;
      reason.innerHTML =
        "<b>One reading fails even with new rolls</b><p>At +1/16″ in Y and Z the first two bends leave a heading at least " +
        gap +
        "° away from the nearest multiple of 7.5°. The remaining depth permits at most " +
        proof.cap +
        " more turns. Tilting them can correct at most " +
        drift +
        "° in total.</p><p>Applies only to this pinned drop, center window, ¼″ gap and Revit 319, 321 and 324 hubs.</p>";
      if (!high) {
        const inspect = document.createElement("button");
        inspect.id = "highFar";
        inspect.textContent = "Inspect high and far outlet";
        inspect.onclick = () => {
          set([0, 1 / 16, 1 / 16]);
          show();
        };
        reason.append(inspect);
      }
    }
    const title = near
      ? "Gap comparison"
      : high
        ? "Reading excluded"
        : pick
          ? plan
            ? "Height range verified"
            : "Height range open"
          : blocked
            ? plan
              ? "This reading fits"
              : "Reading unresolved"
            : "Full range covered";
    el("result").dataset.state = high
      ? "excluded"
      : (pick ? !!plan : !blocked)
        ? "witness"
        : "budget";
    el("result").innerHTML =
      "<strong>" +
      title +
      "</strong>" +
      (near
        ? "11/64″ trial. The original ¼″ preference is missed in part of the range."
        : high
          ? "Fixed drop · ¼″ gaps · Revit 319, 321 and 324 only. See the heading limit below."
          : pick
            ? (ref === "family" ? "Revit" : "Catalog") +
              " only · Y " +
              signed(pick.band.low) +
              "″ to " +
              signed(pick.band.high) +
              "″. " +
              (plan
                ? "Recut for each reading."
                : "Other arrangements may work.")
            : blocked
              ? "The current rolls leave some readings open. Other arrangements may work."
              : "Both references work throughout ±1/16″ in X, Y and Z with recuts.");
    el("readout").textContent = q.id + " · " + title;
    el("target").innerHTML =
      "<b>" +
      (pick && !plan
        ? "No verified order"
        : (plan?.s.turns ?? p.s.turns).join("° · ") + "°") +
      "</b>Outlet (" +
      [end.x, end.y, end.z].map(f).join(", ") +
      ") · " +
      t.grade +
      "″/ft";
    btn("holdTop").disabled = !plan && fixed === undefined;
    btn("holdTop").textContent =
      fixed === undefined ? "Pin drop" : "Release drop";
    btn("holdTop").setAttribute("aria-pressed", String(fixed !== undefined));
    btn("holdTop").onclick = () => {
      summary.replaceChildren();
      clearNear();
      closeBands();
      fixed = fixed === undefined ? plan?.build.cuts[0] : undefined;
      range = outletBox(q, p, fixed !== undefined, fixed);
      show();
    };
    const pin =
      fixed === undefined
        ? "Drop can be recut. "
        : "Both ends of the " + f(fixed) + "″ drop stay fixed. ";
    el("boxStatus").textContent =
      pin +
      (near
        ? "The remaining cuts change with the reading."
        : pick
          ? plan
            ? "This setup covers only the selected reference and height range."
            : "This search left the selected height range unresolved."
          : blocked
            ? range.failure.length +
              " of 16 corner checks unresolved. First check stopped at " +
              blocked.reason +
              " (" +
              (blocked.source === "print" ? "catalog" : "Revit") +
              ")."
            : range.link
              ? "Adjust inner cut " +
                (range.link + 1) +
                " for sideways movement and recut the ends."
              : "Use coordinated cuts. The rolls stay fixed.");
    btn("showFailed").hidden = !blocked;
    btn("showFailed").onclick = () => {
      if (blocked) {
        set(blocked.d);
        source.value = blocked.source;
        show();
      }
    };
    el("boxCuts").innerHTML = plan
      ? '<div class="row"><b>Pipe</b><b>Cut length</b></div>' +
        plan.build.cuts
          .map(
            (v, i) =>
              '<div class="row"><span>' +
              (i === 0
                ? fixed === undefined
                  ? "Drop"
                  : "Pinned drop"
                : i === plan.build.cuts.length - 1
                  ? "Outlet"
                  : "Inner cut " + (i + 1)) +
              "</span><b>" +
              f(v) +
              "″</b></div>",
          )
          .join("") +
        "<p>Least visible " +
        f(plan.exposed) +
        "″ · Frame reserve " +
        f(plan.check.bay) +
        "″." +
        (q.gate
          ? " Second center X " + f(plan.check.centers[1].x) + "″."
          : "") +
        " Confirm the measured parts and access.</p>"
      : high
        ? "<p>Release the drop only if it can be recut. Try four elbows with the second center on its mark.</p>"
        : "<p>No verified placement at this reading. Try releasing the drop or changing the offsets.</p>";
    const save = btn("saveBox");
    save.disabled = !plan || !!near;
    save.textContent = near
      ? "Preview only · export disabled"
      : "Download this reading";
    save.onclick = () => {
      if (!plan || near) return;
      const a = document.createElement("a");
      a.download = "outlet-" + q.id + "-" + ref + ".json";
      a.href = URL.createObjectURL(
        new Blob(
          [
            JSON.stringify(
              {
                ...q,
                s: plan.s,
                build: plan.build,
                minimumExposed: 0.25,
                offsets: d,
                surveyBand: pick?.band,
                pinned:
                  fixed === undefined
                    ? null
                    : {
                        start: plan.check.starts[0].toArray(),
                        end: plan.check.ends[0].toArray(),
                      },
                scope:
                  "Synthetic measured outlet only. Recut for other readings.",
              },
              null,
              2,
            ),
          ],
          { type: "application/json" },
        ),
      );
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
  }
  source.onchange = () => {
    closeBands();
    show();
  };
  sliders.forEach((s) => (s.oninput = show));
  btn("origin").onclick = () => {
    set([0, 0, 0]);
    show();
  };
  show();
}
