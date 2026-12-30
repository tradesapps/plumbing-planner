import { fitInsert, parking, infillMotion } from "../src/pass/infill";
import { proposeB, proposalPacket } from "../src/pass/coupled";
const r = {
  positions: { a: 111, b: 115 },
  budget: 20,
  loose: true,
  headroom: 0.8125,
  extra: 1.59375,
};
const seed = proposalPacket(r, 8);
const top = seed.crossingB.pipes[4].a;
for (const extra of [1.59375, 1.75, 2]) {
  const request = {
    ...r,
    extra,
    top: { installed: true, x: top.x, bottom: top.y },
  };
  const menu = proposeB(request);
  if (menu.status !== "menu") throw Error("menu");
  for (const f of menu.rows.filter((k) => k.closure)) {
    const packet = proposalPacket(
      { ...request, top: { ...request.top, installed: false } },
      f.id * 2,
    );
    const checks = [];
    for (const park of parking) {
      const p = fitInsert(f.over, park, 3);
      for (const piece of [
        1.75,
        1.8125,
        3,
        3.625,
        6,
        8,
        9,
        10,
        p.maxPiece,
        p.maxPiece + 1 / 1024,
      ]) {
        const v = fitInsert(f.over, park, piece);
        const n = v.pass ? infillMotion(v, 0).phases.length * 2 : 0;
        const poses = n
          ? Array.from({ length: n + 1 }, (_, i) => infillMotion(v, i / n))
          : undefined;
        checks.push({ v, poses });
      }
    }
    console.log(JSON.stringify({ packet, checks }));
  }
}
