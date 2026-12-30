import {
  evaluateWindow,
  straightOnly,
  trace,
  wallCase as trial,
  type Window,
} from "../src/triple/overshoot";
const cases: Window[] = [
  { ...trial, room: 0 },
  { ...trial, room: 0.074 },
  { ...trial, room: 0.105 },
  trial,
  { ...trial, offset: 0.375, room: 0 },
  { ...trial, offset: 0.375, room: 1.4448, set: "single" },
  { ...trial, offset: 0.375, room: 1.45, set: "single" },
];
const batches = cases.map((w) => {
  const step = w.room === 0.105 ? 0.01 : w.set === "single" ? 0.05 : 0.25;
  const { plans, excluded, open, budget } = evaluateWindow(w, 5000, step);
  return {
    w,
    step,
    excluded,
    open,
    budget,
    plans: plans.map((p) => ({ s: p.s, build: p.build, trace: trace(p) })),
  };
});
if (process.argv.includes("--json")) console.log(JSON.stringify(batches));
else {
  for (const { w, excluded, open, budget, plans } of batches)
    console.log(
      w.offset,
      w.room,
      w.set,
      { excluded, open, budget },
      plans.map((p) => [p.s.turns, p.trace.outside]),
    );
  console.log(
    "No reversal, offset 0 through .2299, excluded orders",
    straightOnly(0.2299, 8.75, "all").filter((r) => r.status === "excluded")
      .length,
  );
}
