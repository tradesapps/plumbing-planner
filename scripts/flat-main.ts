import { proposeB, proposalPacket } from "../src/pass/coupled";
import { solveTandem } from "../src/pass/tandem";
for (let i = 0; i <= 96; i++) {
  const positions = { a: 111, b: 131 + i / 32 };
  const old = solveTandem(positions, "b").state;
  const r = {
    positions,
    loose: true,
    headroom: 0.8125,
    budget: 20,
    flat: true,
    extra: 1.59375,
  };
  const y = proposeB(r);
  const packets =
    y.status === "menu" ? y.solutions.map((s) => proposalPacket(r, s.id)) : [];
  console.log(
    JSON.stringify({ old, b: positions.b, state: y.main.state, packets }),
  );
}
