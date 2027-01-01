import {
  reference,
  sinkWindow,
  teeWindow,
  compareMoves,
  toleratesSettingError,
} from "../src/sink/window";

// The original 576 assumed sites. The editable entry spans 0–3 inches below datum.
for (const arm of [6, 12, 18, 24])
  for (const wall of [12, 24, 36])
    for (const old of [0.25, 0.5, 1, 2])
      for (const loss of [0, 1, 2, 3])
        for (const deficit of [0.25, 0.5, 0.75]) {
          const s = {
            ...reference,
            arm,
            wall,
            start: loss + deficit,
            tee: (old * wall) / 12,
          };
          const fixed = sinkWindow(s);
          const measured = sinkWindow({ ...s, error: 1 / 16 });
          console.log(
            JSON.stringify({
              arm,
              wall,
              old,
              loss,
              deficit,
              fixed,
              measured,
              travel: teeWindow(s, 3, "full"),
            }),
          );
        }

// Separate assumed openings. Shift each tee by up to three inches.
for (const wall of [12, 24, 36])
  for (const bore of [0.75, 1.25, 1.625, 2, 2.25, 2.875])
    for (const error of [0, 1 / 64, 1 / 32, 1 / 16])
      for (const hold of [null, 0.75, 1, 1.5, 2.25]) {
        const s = {
          ...reference,
          wall,
          bore,
          error,
          entry: hold === null ? reference.entry : { low: hold, high: hold },
        };
        function result(target: "full" | "physical") {
          const { travel, pairs } = compareMoves(s, target);
          const stable = pairs.filter((pair) =>
            toleratesSettingError(s, pair, target),
          );
          return { travel, pairs, stable };
        }
        const choices = { full: result("full"), physical: result("physical") };
        const trials = Array.from({ length: 49 }, (_, i) =>
          sinkWindow({ ...s, tee: s.tee + i / 16 }),
        );
        console.log(
          JSON.stringify({ wall, bore, error, hold, choices, trials }),
        );
      }
