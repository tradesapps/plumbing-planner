import { examples } from "./examples";
import misses from "../../misses.html?raw";
import locked from "../../locked.html?raw";
import "./style.css";

const steps = [
  {
    key: "search",
    label: "Find a route",
    title: "What did the search miss?",
    text: "A05 has a route. Try <b>1° steps</b>, then <b>Guided</b>. Then request <b>¼″</b> between hubs. Compare the <b>Revit tables</b>. Switch to <b>B05</b> to inspect a smaller gap.",
    evidence:
      "Guided search found all 72 in the original fitting orders. Fixed 1° steps found 67. These are generated challenges with known solutions.",
  },
  {
    key: "limit",
    label: "Check the limit",
    title: "What can we rule out?",
    text: "On A05, this order reached the 4,096-interval limit. Under <b>Receiving end</b>, try <b>Same point · body check</b>, then 0.326″ lower.",
    evidence:
      "The extra body check excludes this order at the original end under the assumed elbow shapes. Lowering that end changes the job. The original fitting order still works.",
  },
  {
    key: "pin",
    label: "Pin the pipes",
    title: "Keep the drain in place",
    text: "Pin <b>vent A</b> and <b>drop B</b>. Change the depth to <b>1.571″</b>. Release only A and compare the two vent cut methods.",
    evidence:
      "The drop stays fixed at both ends. A layout that clears wood can still miss the extra ⅛″ diameter allowance. Only a clear option can be downloaded and reopened.",
  },
  {
    key: "wall",
    label: "Test the wall",
    title: "How much margin is left?",
    text: "On P02-2, select <b>Hold stack height</b>, then <b>Test measurement error</b>. Try a loose wye to see the smallest move on 1/64″ marks.",
    evidence:
      "These 125 variations share one synthetic wall. At +1/16″ depth with two reading errors, 45 kept their original stack height. The other 80 needed movement on the tested grid. Verify the actual fittings, framing and access.",
  },
] as const;

const params = new URLSearchParams(location.search);
const i = Math.max(
  0,
  steps.findIndex((x) => x.key === params.get("step")),
);
const step = steps[i];
const href = (j: number) => "?step=" + steps[j].key;
const el = <T extends HTMLElement = HTMLElement>(s: string) =>
  document.querySelector<T>(s)!;

async function start() {
  const template = new DOMParser().parseFromString(
    i < 2 ? misses : locked,
    "text/html",
  );
  document.body.prepend(
    template.querySelector("header")!,
    template.querySelector("main")!,
  );
  document.title = "Reach · " + step.label;
  document.body.classList.add("guided");
  const bar = el("header");
  bar.querySelectorAll("span,small").forEach((v) => v.remove());
  bar.insertAdjacentHTML(
    "beforeend",
    `<div class="chapters" role="navigation" aria-label="Walkthrough">${steps.map((s, j) => `<a href="${href(j)}" aria-label="${j + 1}. ${s.label}" ${j === i ? 'aria-current="step"' : ""}><b>${j + 1}</b><span>${s.label}</span></a>`).join("")}</div><a id="onward" href="${href((i + 1) % steps.length)}">${i === 3 ? "Restart" : "Next"} <b>→</b></a>`,
  );
  el(".intro").innerHTML =
    `<div class="stepTitle">Synthetic trial &nbsp; / &nbsp; ${i + 1} of 4</div><h1>${step.title}</h1><p>${step.text}</p><details class="scope"><summary>What this tests</summary><p>${step.evidence}</p><p>Nominal geometry only. These examples cannot establish field fit or rule out other routes.</p></details>`;
  el("aside").insertAdjacentHTML(
    "beforeend",
    `<a class="continue" href="${href((i + 1) % steps.length)}">${i === 3 ? "Restart walkthrough" : steps[i + 1].label} →</a>`,
  );
  if (i < 2) {
    await import("../triple/misses-page");
    if (i === 0) examples(params.get("example"));
    if (i === 1) {
      el<HTMLButtonElement>("#cases button").click();
      el<HTMLButtonElement>("#orders .budget").click();
    }
  } else {
    await import("../pass/locked-page");
    const selector = el<HTMLSelectElement>("#challenge");
    selector.value = i === 3 ? "P02-2" : "";
    selector.dispatchEvent(new Event("change"));
  }
  el("#starting").remove();
  document.body.dataset.step = step.key;
}
start().catch((err) => {
  el("#starting").textContent =
    "Could not load the viewer. Open this page in a browser with WebGL enabled.";
  console.error(err);
});
