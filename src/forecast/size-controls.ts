import { v } from "../geom";
import { searchJunctions, type Port, type Sizing } from "./junctions";
export type Control = "A" | "B" | "C";
export function sizeControl(control: Control) {
  const small = control === "C";
  const run = small ? 78 : 144;
  const fall = run / 48;
  const axis = v(run, -fall, 0);
  const ports: Port[] = [
    { id: "P", point: v(0, fall, 0), axis, size: small ? 1.5 : 3 },
    {
      id: "S",
      point: small ? v(24, 2, -18) : v(48, 3.5, 30),
      size: small ? 1.5 : 2,
    },
  ];
  const out: Port = { id: "D", point: v(run, 0, 0), axis, size: small ? 2 : 3 };
  const sizing: Sizing = {
    loads: small ? { P: 1, S: 1 } : { P: control === "A" ? 32 : 31, S: 4 },
    largerOutlets: small ? [] : [4],
  };
  return { ports, out, sizing };
}
export function tryControl(control: Control, integrated = true) {
  const { ports, out, sizing } = sizeControl(control);
  return searchJunctions(ports, out, { sizing: { ...sizing, integrated } });
}
