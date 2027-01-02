import type { Vec3, Box } from "../types";
import type {
  Assembly,
  Junction,
  Link,
  Port,
  Size,
} from "../forecast/junction-sizes";
import type { Angle, Travel } from "./geometry";
export type Endpoint = Travel & {
  dfu?: number;
  fixture?: "closet" | "lavatory" | "stack" | "drain" | "vent";
};
export type Wood = Box & {
  kind: "joist" | "stud" | "plate" | "blocking";
  id: string;
};
export type Site = {
  sources: Endpoint[];
  out: Port;
  wood: Wood[];
  floor?: {
    top: number;
    bottom: number;
    width: number;
    depth: number;
    wall: number;
    allowBores: boolean;
  };
  nominalPitch?: boolean;
  rim?: number;
  ventOut?: Port;
  studBores?: boolean;
  extraGap?: number;
  allowEighth?: boolean;
  extraOutlets?: Size[];
};
export type Corner = {
  id: string;
  run: string;
  at: Vec3;
  angle: Angle;
  trap?: boolean;
};
export type Tree = { links: Link[]; joints: Junction[]; corners: Corner[] };
export type Shell = {
  a: Vec3;
  b: Vec3;
  radius: number;
  node: string;
  role: "hub" | "barrel" | "body";
};
export type Bore = {
  wood: string;
  at: Vec3;
  axis: Vec3;
  diameter: number;
  reserve: number;
};
export type Result = Assembly & {
  bends: (Corner & { part: string; size: Size })[];
  warnings: string[];
  conflicts: string[];
  bores: Bore[];
  shells: Shell[];
  strokes: {
    node: string;
    travel: number;
    direction: Vec3;
    blocked: string[];
  }[];
  cutLength: number;
  length: number;
  pieces: number;
  space: number;
  order: string;
  legs: (Assembly["edges"][number] & {
    grade: number | null;
    feeds: string[];
    exposed: number;
    vent: boolean;
  })[];
};
export type Options = {
  step?: number;
  beam?: number;
  work?: number;
  maxBends?: number;
};
export type Report = {
  solutions: Result[];
  rejected: Result[];
  partial?: Result;
  stats: {
    paths: number;
    connections: number;
    assemblies: number;
    cuts: number;
    budget: boolean;
    orders: number;
    pruned: number;
  };
  blocked: string[];
  notes: string[];
};
