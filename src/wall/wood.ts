import * as T from "three";
import type { Result } from "./model";

type Member = Result["job"]["site"]["members"][number];
type Hole = Result["job"]["site"]["openings"][number];
const maps = new Map<string, T.CanvasTexture>();
// A board-space grain field. Bend the growth rings around a few small
// knots. Keep the seed constant across solves so a bore can move without
// making the surrounding board appear to move.
function texture(name: string) {
  const prior = maps.get(name);
  if (prior) return prior;
  const canvas = document.createElement("canvas"),
    w = (canvas.width = 384),
    h = (canvas.height = 1536);
  const ctx = canvas.getContext("2d")!,
    pixels = ctx.createImageData(w, h);
  let seed = name.split("").reduce((v, c) => v * 13 + c.charCodeAt(0), 257);
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const knots = Array.from({ length: 6 }, () => ({
    x: w * rand(),
    y: h * rand(),
    r: 5 + rand() * 10,
  }));
  const pitch = rand() * 2 + 7;
  for (let y = 0; y < h; y++) {
    const drift =
      7 * Math.sin(y * 0.008) +
      3 * Math.sin(y * 0.017) +
      1.5 * Math.cos(y * 0.026);
    const band = knots.filter((k) => Math.abs(k.y - y) < k.r * 7);
    for (let x = 0; x < w; x++) {
      let grain = x + drift * (0.55 + 0.38 * Math.cos(x * 0.04)),
        dark = 0;
      for (const k of band) {
        const dx = (x - k.x) / k.r,
          dy = (y - k.y) / k.r,
          rr = dx * dx + dy * dy * 0.45;
        grain -= k.r * dx * 1.25 * Math.exp(-rr * 0.33);
        if (rr < 1.3)
          dark += (80 + 18 * Math.cos(rr * 26)) * Math.min(1, (1.3 - rr) * 3);
      }
      const wave =
        grain / pitch +
        0.7 * Math.sin(grain * 0.052 + y * 0.004) +
        0.23 * Math.cos(grain * 0.124);
      const stripe = ((Math.cos(wave * Math.PI * 2) + 1) / 2) ** 6;
      const value =
        4 * Math.sin(grain * 0.15) +
        2.5 * Math.sin(grain * 1.1) -
        stripe * 15 +
        (rand() - 0.5) * 15 -
        dark;
      const i = 4 * (x + y * w);
      pixels.data[i] = 224 + value;
      pixels.data[i + 1] = 174 + value * 1.1;
      pixels.data[i + 2] = 116 + value;
      pixels.data[i + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  maps.set(name, map);
  return map;
}

// Make actual circular openings through the member, including the inside
// wall. Use a local XY profile with extrusion along Z, then map back to Y-up.
export function timber(
  member: Member,
  hole: Hole | undefined,
  section: boolean,
) {
  const lo = new T.Vector3().copy(member.box.min),
    hi = new T.Vector3().copy(member.box.max);
  const isJoist = member.kind === "joist",
    isDeck = member.kind === "subfloor",
    isStud = member.kind === "stud";
  if (section && isDeck) {
    hi.x = 34;
    hi.z = 18;
    lo.z = 5;
  }
  if (section && isJoist) {
    hi.z = 40;
    lo.z = 5;
  }
  const dim = hi.clone().sub(lo),
    center = lo.clone().lerp(hi, 0.5);
  const width = (isJoist ? dim.z : dim.x) / 2,
    height = (isJoist ? dim.y : dim.z) / 2,
    depth = isJoist ? dim.x : dim.y;
  let geo: T.BufferGeometry;
  if (!hole) {
    geo = new T.BoxGeometry(dim.x, dim.y, dim.z);
  } else {
    const profile = new T.Shape();
    profile.moveTo(-width, -height);
    profile.lineTo(width, -height);
    profile.lineTo(width, height);
    profile.lineTo(-width, height);
    profile.closePath();
    const path = new T.Path(),
      d = new T.Vector3().copy(hole.center).sub(center);
    path.absarc(
      isJoist ? -d.z : d.x,
      isJoist ? d.y : -d.z,
      hole.diameterIn / 2,
      0,
      Math.PI * 2,
      true,
    );
    profile.holes.push(path);
    geo = new T.ExtrudeGeometry(profile, {
      depth,
      bevelEnabled: false,
      curveSegments: 48,
    });
    geo.translate(0, 0, -depth / 2);
    if (isJoist) geo.rotateY(Math.PI / 2);
    else geo.rotateX(-Math.PI / 2);
  }
  const { position, normal, uv } = geo.attributes;
  const color = [];
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    const nx = Math.abs(normal.getX(i)),
      ny = Math.abs(normal.getY(i)),
      nz = Math.abs(normal.getZ(i));
    const end = isStud ? ny : isJoist ? nz : nx;
    const transverse = isStud
      ? nx > 0.8
        ? z
        : x
      : ny > 0.8
        ? isJoist
          ? x
          : z
        : y;
    const longitudinal = isStud ? y : isJoist ? z : x;
    uv.setXY(i, transverse / 8 + 0.53, longitudinal / 34 + 0.31);
    const shade = end > 0.9 ? 0.73 : Math.max(nx, ny, nz) < 0.98 ? 0.57 : 1;
    color.push(shade, shade, shade);
  }
  geo.setAttribute("color", new T.Float32BufferAttribute(color, 3));
  const mat = new T.MeshStandardMaterial({
    map: texture(member.id),
    color: isDeck ? 0xeee4da : isJoist ? 0xf3ebe2 : 0xffffff,
    vertexColors: true,
    roughness: 0.86,
  });
  const mesh = new T.Mesh(geo, mat);
  mesh.position.copy(center);
  mesh.castShadow = mesh.receiveShadow = true;
  const line = new T.LineSegments(
    new T.EdgesGeometry(geo, 36),
    new T.LineBasicMaterial({
      color: 0x5b331a,
      transparent: true,
      opacity: 0.36,
    }),
  );
  mesh.add(line);
  if (isDeck)
    for (const offset of [-0.22, -0.06, 0.1, 0.26]) {
      const ply = new T.Mesh(
        new T.BoxGeometry(dim.x + 0.005, 0.04, dim.z + 0.005),
        new T.MeshBasicMaterial({ color: 0x855a37 }),
      );
      // Only the edges, never span the bore with a sheet.
      const edge = new T.LineSegments(
        new T.EdgesGeometry(ply.geometry),
        new T.LineBasicMaterial({
          color: 0x704024,
          transparent: true,
          opacity: 0.66,
        }),
      );
      ply.geometry.dispose();
      ply.material.dispose();
      edge.position.y = offset;
      mesh.add(edge);
    }
  return mesh;
}
