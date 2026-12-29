// Independent witness and replay. No engine imports. Rotate around global
// joint axes with Rodrigues' formula, then walk the socket stops.
type Triple = [number, number, number];
type Assembly = {
  angle: number;
  roll: number;
  turn: number;
  gap: number;
  trap: number | null;
};
function advance(a: Triple, b: Triple, k: number): Triple {
  return [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
}
function cross(a: Triple, b: Triple): Triple {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
function rotate(point: Triple, axis: Triple, angle: number) {
  const rad = (angle * Math.PI) / 180;
  const normal = cross(axis, point);
  return advance(
    advance(point, normal, Math.sin(rad)),
    cross(axis, normal),
    1 - Math.cos(rad),
  );
}
export function replay(p: Assembly) {
  const up: Triple = [0, 0, 1],
    x: Triple = [1, 0, 0],
    down: Triple = [0, 0, -1];
  const a = p.angle === 45 ? 1.5 : 0.5;
  const i = p.trap === null ? down : rotate(x, up, p.trap);
  const zero = p.trap === null ? x : down;
  const sign = p.trap === null ? -1 : 1;
  const radial = rotate(zero, i, p.roll * sign);
  const v = rotate(i, cross(i, radial), p.angle);
  const out = rotate(i, v, -p.turn * sign);
  const start: Triple =
    p.trap === null ? [0, 0, 0] : advance([0, 0, 1.75], i, 8.34375);
  const c1 = advance(advance(start, i, 0.75), i, a);
  const stop1 = advance(c1, v, a);
  const stop2 = advance(stop1, v, p.gap + 1.5);
  const c2 = advance(stop2, v, a);
  const end = advance(advance(c2, out, a), out, 0.75);
  return [...end, ...out];
}
export const witnesses: Assembly[] = [
  { angle: 45, roll: 23, turn: 0, gap: 1.5, trap: null },
  { angle: 45, roll: -113.5, turn: 82, gap: 6.875, trap: null },
  { angle: 45, roll: 176, turn: -141.2, gap: 0.125, trap: null },
  { angle: 45, roll: 15, turn: 41, gap: 10.5, trap: null },
  { angle: 22.5, roll: -17.6, turn: 0, gap: 3.625, trap: null },
  { angle: 22.5, roll: 124, turn: -44, gap: 11.25, trap: null },
  { angle: 22.5, roll: -60, turn: 117, gap: 0.75, trap: null },
  { angle: 22.5, roll: 15, turn: -12, gap: 2.625, trap: null },
  { angle: 45, roll: 47, turn: -27, gap: 2.375, trap: 87 },
  { angle: 22.5, roll: -65.5, turn: 84, gap: 8.25, trap: -169 },
  { angle: 45, roll: 0, turn: 0, gap: 4, trap: 23.25 },
  { angle: 22.5, roll: 15, turn: -78, gap: 7.125, trap: 0 },
];
