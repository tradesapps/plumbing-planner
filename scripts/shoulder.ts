import { shoulder } from "../src/triple/shoulder";
import inputsA from "../tests/triple/returns/A-inputs.json";
import inputsB from "../tests/triple/returns/B-inputs.json";
import type { Challenge } from "../src/triple/return-batch";
const controls = [...inputsA, ...inputsB] as Challenge[];
const original = controls[4];
const probes = [0, 0.325, 0.326, 0.375].map((extra) => {
  const s = {
    ...original.s,
    turns: [60, 22.5, 45] as [60, 22.5, 45],
    end: { ...original.s.end, y: original.s.end.y - extra },
  };
  const { p, status, proof } = shoulder({ ...original, s });
  return { extra, s, status, proof, build: p?.build };
});
const results = controls.map((q) => {
  const { p, status } = shoulder(q);
  return { id: q.id, status, build: p?.build };
});
console.log(JSON.stringify({ probes, results }));
