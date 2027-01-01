// Load/stock sweep on synthetic inputs. No archived layouts are read here.
import { sizeControl } from "../src/forecast/size-controls";
import { searchJunctions } from "../src/forecast/junctions";
for (const control of ["A", "C"] as const) {
  const small = control === "C";
  for (let p = 1; p <= (small ? 1 : 36); p++)
    for (let s = 1; s <= (small ? 1 : 9); s++)
      for (const limited of [false, true]) {
        const { ports, out, sizing } = sizeControl(control);
        sizing.loads = { P: p, S: s };
        if (small) sizing.integrated = !limited;
        else if (limited) sizing.largerOutlets = [];
        const { choices } = searchJunctions(ports, out, { sizing });
        console.log(
          JSON.stringify({ small, limited, p, s, choice: choices[0] ?? null }),
        );
      }
}
