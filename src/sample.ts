import { box, v } from "./geom";
import type { Project } from "./types";

/**
 * Hall-bath wet wall, shaped like the rough-in photos:
 * a 3" stack in a 2x4 wall, lavatories on both faces, a water closet in front,
 * a tub offset with 45s into the neighboring joist bay, and a washer whose
 * 2" line cannot bore the studs so it runs through the joists.
 * The washer vent rises off that drain inside the joist depth, crosses it with
 * about 0.30" of outside clearance, then rises in a stud bay and returns to the stack.
 * Nothing hangs below the joists or runs in open air except a short fixture stub.
 *
 * Joist centers start at 4" and step 16". The stack sits at x=120, the center
 * of the stud bay between 112 and 128. The joist bay around x=120 is centered
 * at 124. Those grids are 4" apart on purpose.
 *
 * The first joist is 1.6" past the elbow, inside the hub. That hole is 3.00"
 * (2" hub OD 2.875" plus 0.125" clearance), not the 2.50" barrel hole.
 * Washer bore window in a 2x10 for that 3.00" hole:
 *   high center = -0.75 - 2 - 1.50 = -4.25
 *   low center  = -10.00 + 2 + 1.50 = -6.50
 *   window = 2.25"
 * Run length 117.6" at 1/4 in/ft needs 2.45" of fall, so the hub window is 0.20" short.
 */
export const SAMPLE_PLAN_IN = 117.6;
export const SAMPLE_FALL_IN = (SAMPLE_PLAN_IN / 12) * 0.25;

export function createSampleProject(): Project {
  const stackX = 120;
  const zWall = 1.75;
  const yUp = -4;
  const yDn = yUp - SAMPLE_FALL_IN;
  const tieX = 2.4 + 36;
  const tieY = yUp - (36 / SAMPLE_PLAN_IN) * SAMPLE_FALL_IN;

  return {
    name: "Hall bath wet wall",
    material: "ABS",
    profile: "upc-wa",
    slopeInPerFt: 0.25,
    holeClearanceIn: 0.125,
    pipeClearanceIn: 0.25,
    subfloorIn: 0.75,
    floor: {
      joistKind: "2x10",
      iJoistDepthIn: 11.875,
      iJoistFlangeIn: 2.5,
      spacingIn: 16,
      runAxis: "z",
      firstCenterIn: 4,
      count: 10,
      runStartIn: -40,
      runEndIn: 80,
      topIn: -0.75,
    },
    wall: {
      studKind: "2x4",
      spacingIn: 16,
      along: "x",
      startIn: 0,
      lengthIn: 144,
      faceIn: 0,
      bearing: false,
      studHeightIn: 92.625,
    },
    stack: {
      size: 3,
      alongIn: stackX,
      bottomIn: -8.25,
      topIn: 95.375,
    },
    blocking: [
      {
        id: "block-1",
        label: "Blocking between studs 4 and 5",
        box: box(v(48.75, 30, 0), v(63.25, 33.5, 3.5)),
      },
    ],
    runs: [
      {
        id: "stack",
        name: "3\" stack",
        service: "drain",
        size: 3,
        points: [v(stackX, -8.25, zWall), v(stackX, 95.375, zWall)],
      },
      {
        id: "washer-drain",
        name: "Washer drain through joists",
        service: "drain",
        size: 2,
        points: [v(2.4, 18, zWall), v(2.4, yUp, zWall), v(stackX, yDn, zWall)],
        search: {
          mode: "drain-to-stack",
          from: v(2.4, 18, zWall),
          joinY: yDn,
        },
      },
      {
        id: "washer-vent",
        name: "Washer vent in the joist depth",
        service: "vent",
        size: 1.5,
        points: [
          v(tieX, tieY, zWall),
          v(tieX, tieY + 2.7, zWall),
          v(tieX, tieY + 2.7, 12),
          v(tieX, tieY + 2.7, zWall),
          v(tieX, 48, zWall),
          v(stackX, 48, zWall),
          v(stackX, 48.5, zWall),
        ],
        search: {
          mode: "vent-to-stack",
          from: v(tieX, tieY, zWall),
          joinY: 48,
          floodRimIn: 42,
        },
      },
      {
        id: "lav-a",
        name: "Lavatory, room side",
        service: "drain",
        size: 1.5,
        points: [v(101, 17.2, -1.25), v(101, 17.2, zWall), v(101, 15.2, zWall), v(stackX, 14.8, zWall)],
        search: {
          mode: "drain-to-stack",
          from: v(101, 17.2, -1.25),
          joinY: 16.778,
        },
      },
      {
        id: "lav-b",
        name: "Lavatory, other face",
        service: "drain",
        size: 1.5,
        points: [v(86, 26.2, 4.75), v(86, 26.2, zWall), v(86, 24.2, zWall), v(stackX, 23.49, zWall)],
        search: {
          mode: "drain-to-stack",
          from: v(86, 26.2, 4.75),
          joinY: 25.466,
        },
      },
      {
        id: "wc-drain",
        name: "Water closet",
        service: "drain",
        size: 3,
        points: [v(stackX, 0.5, -16), v(stackX, -3.4, -16), v(stackX, -3.4, zWall)],
        search: {
          mode: "drain-to-stack",
          from: v(stackX, 0.5, -16),
          joinY: -11.5,
        },
      },
      {
        id: "tub-drain",
        name: "Tub offset into the stack",
        service: "drain",
        size: 2,
        points: [
          v(140, 8, zWall),
          v(140, -3.4, zWall),
          v(140, -3.4, -8),
          v(132, -3.4, -16),
          v(stackX, -3.4, -16),
        ],
        search: {
          mode: "drain-to-stack",
          from: v(140, 8, zWall),
          joinY: -9.5,
        },
      },
    ],
    fixtures: [
      {
        id: "fx-washer",
        name: "Washer",
        kind: "clothes-washer",
        occupancy: "private",
        drainRunId: "washer-drain",
        ventRunId: "washer-vent",
        ventTie: v(tieX, tieY, zWall),
        floodRimIn: 42,
      },
      {
        id: "fx-lav-a",
        name: "Lavatory A",
        kind: "lavatory",
        occupancy: "private",
        drainRunId: "lav-a",
        ventTie: v(stackX, 16.778, zWall),
        floodRimIn: 31,
      },
      {
        id: "fx-lav-b",
        name: "Lavatory B",
        kind: "lavatory",
        occupancy: "private",
        drainRunId: "lav-b",
        ventTie: v(stackX, 25.466, zWall),
        floodRimIn: 31,
      },
      {
        id: "fx-wc",
        name: "Water closet",
        kind: "water-closet",
        occupancy: "private",
        drainRunId: "wc-drain",
        ventTie: v(stackX, -11.5, zWall),
        floodRimIn: 15,
      },
      {
        id: "fx-tub",
        name: "Tub",
        kind: "bathtub",
        occupancy: "private",
        drainRunId: "tub-drain",
        ventTie: v(stackX, -9.5, zWall),
        floodRimIn: 14,
      },
    ],
  };
}
