// Keep the matrix reproducible. Send one line per request to propose_check.py.
import { proposeB, proposalPacket, type RequestB } from "../src/pass/coupled";
function trial(request: RequestB) {
  const x = proposeB(request);
  if (x.status !== "menu")
    return { request, status: x.status, state: x.main.state };
  return {
    request,
    status: x.status,
    complete: x.complete,
    total: x.total,
    checked: x.checked,
    decisions: x.rows.map((r) => r.pass),
    ids: x.solutions.map((r) => r.id),
    packets: x.solutions.map((r) => proposalPacket(request, r.id)),
  };
}
for (const b of [100, 115, 126, 132, 134])
  for (const loose of [true, false])
    for (const extra of [0, 1.5, 1.59375, 1.75, 2])
      for (const headroom of [11 / 16, 0.75, 13 / 16, 7 / 8])
        console.log(
          JSON.stringify(
            trial({
              positions: { a: 111, b },
              loose,
              extra,
              headroom,
              budget: 20,
            }),
          ),
        );
for (const budget of [0, 1, 4, 8])
  console.log(
    JSON.stringify(
      trial({
        positions: { a: 111, b: 115 },
        loose: true,
        extra: 1.59375,
        headroom: 13 / 16,
        budget,
      }),
    ),
  );
