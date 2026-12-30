import { proposeB, proposalPacket } from "../src/pass/coupled";
const base = {
  positions: { a: 111, b: 115 },
  loose: true,
  headroom: 0.8125,
  budget: 20,
};
const depths = [1.59375, 1.75, 2];
const seen = new Set<string>();
for (const extra of depths) {
  const first = { ...base, extra };
  const x = proposeB(first);
  if (x.status !== "menu") throw Error("Check example");
  for (const r of x.solutions) {
    const p = r.over.pipes[4];
    const top = { x: p.a.x, bottom: p.a.y, installed: false };
    const key = JSON.stringify(top);
    if (seen.has(key)) continue;
    seen.add(key);
    const seed = proposalPacket(first, r.id);
    for (const depth of depths) {
      const next = { ...base, top, extra: depth };
      const y = proposeB(next);
      const installed = proposeB({ ...next, top: { ...top, installed: true } });
      if (y.status !== "menu" || installed.status !== "menu")
        throw Error("Check refit");
      console.log(
        JSON.stringify({
          seed,
          depth,
          refits: y.solutions.map((s) => proposalPacket(next, s.id)),
          fixed: installed.rows.map((t) => ({
            pass: t.pass,
            shape: t.over.pass,
            limits: t.closure,
          })),
        }),
      );
    }
  }
}
