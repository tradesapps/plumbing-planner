import { proposeB } from "../src/pass/coupled";
for (let i = 0; i < 8; i++) {
  const b = 133.375 + i / 32;
  for (let j = 0; j <= 16; j++) {
    const near = j / 64;
    const x = proposeB({
      positions: { a: 111, b },
      flat: true,
      loose: true,
      extra: 1.59375,
      headroom: 0.8125,
      budget: 20,
      near,
    });
    if (x.status === "bay" || !x.near) throw Error("Expected inspection");
    const { q, space, contact, deficit, planChange } = x.near;
    if (q.main || x.solutions?.length) throw Error("Exception must not pass");
    console.log(
      JSON.stringify({
        b,
        near,
        space,
        contact,
        deficit,
        planChange,
        aStation: q.a,
        a: { turn: q.A.turn, join: q.A.join },
        bLeg: { turn: q.B.turn, join: q.B.join },
        tail: q.A.pipes.downstream.length,
        rows: x.rows?.filter((r) => r.exception).length ?? 0,
      }),
    );
  }
}
