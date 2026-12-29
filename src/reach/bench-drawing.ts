import { pairGeometry, type BenchRecord } from "./bench";

// A measuring key, deliberately independent of the entered values. A zero
// gap or a badly transcribed dimension must never hide a measurement line.
export function benchDrawing(model: BenchRecord["model"]) {
  const { angle, sin, cos } = pairGeometry(model);
  const L = model === "321" ? 278 : 284;
  const f = model === "321" ? 78 : 57;
  const y = 151 + (L * sin) / 2,
    endY = y - L * sin;
  const start = 71,
    first = start + f,
    last = first + L * cos,
    end = last + f;
  function dimension(
    id: string,
    label: string,
    w: number,
    d: number,
    from: number,
  ) {
    const s = Math.sign(d);
    return `<g class="dim" data-measure="${id}">
    <path class="ext" d="M0 ${from}V${d + s * 8} M${w} ${from}V${d + s * 8}"/>
    <path d="M0 ${d}H${w} m-7 -7l14 14 M-7 ${d - 7}l14 14"/>
    <text x="${w / 2}" y="${d + (s > 0 ? 23 : -11)}">${label}</text></g>`;
  }
  function elbow(x: number, z: number, flip: number) {
    const c = 0.6 * f;
    return `<g transform="translate(${x} ${z}) rotate(${flip})">
     <path stroke="#213748" fill="none" stroke-width="44" d="M${-f} 0H${-c}Q0 0 ${c * cos} ${-c * sin}L${f * cos} ${-f * sin}"/>
     <path stroke="#375266" fill="none" stroke-width="8" d="M${-f} -12H${-c}Q-3 -12 ${c * cos - 6} ${-c * sin - 11}"/>
     <rect x="${-f}" y="-27" width="34" height="54" rx="3" class="hub"/>
     <g transform="rotate(${-angle})">
     <rect x="${f - 34}" y="-27" width="34" height="54" rx="3" class="hub"/>
     <rect x="${f - 24}" y="-17" width="24" height="34" fill="url(#buried)"/>
     <path stroke="#ffe7c3" stroke-dasharray="4 3" d="M${f - 24} -17v34"/>
     </g></g>`;
  }
  return `<svg viewBox="0 0 580 365" role="img" aria-labelledby="pairTitle pairDesc">
  <title id="pairTitle">Two parallel ${angle}° elbows seen from above</title>
  <desc id="pairDesc">Cut is the full length including both striped ends. Gap is the length showing between sockets. Measure the offset between parallel axes and advance between the two end faces.</desc>
  <defs><pattern id="buried" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><rect width="8" height="8" fill="#8f5836"/><path d="M0 0V8" stroke="#ffbe72" stroke-width="4"/></pattern>
  <linearGradient id="hub" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#1c3344"/><stop offset=".25" stop-color="#486479"/><stop offset=".65" stop-color="#253e50"/><stop offset="1" stop-color="#182f42"/></linearGradient></defs>
  <g transform="translate(${first} ${y}) rotate(${-angle}) translate(${f} 0)">
   <rect x="0" y="-17" width="${L - 2 * f}" height="34" fill="#cf6d28"/>
   <rect x="0" y="-12" width="${L - 2 * f}" height="6" fill="#ee9b54"/>
  </g>
  ${elbow(first, y, 0)}${elbow(last, endY, 180)}
  <path d="M22 ${y}H${first}L${last} ${endY}H${end + 42}" fill="none" stroke="#7694a2" stroke-width="1.5" stroke-dasharray="12 5 3 5"/>
  <text x="${start + 15}" y="${y - 40}">IN</text><text x="${end + 29}" y="${endY - 12}">OUT</text>
  <g transform="translate(${first} ${y}) rotate(${-angle}) translate(${f} 0)">
   <g transform="translate(-24 0)">${dimension("cut", "A · Cut", L - 2 * f + 48, -61, -21)}</g>
   ${dimension("gap", "B · Gap", L - 2 * f, 56, 27)}
  </g>
  <g transform="translate(${end} ${y}) rotate(-90)">${dimension("offset", "C · Offset", y - endY, 95, 0)}</g>
  <path d="M${first + 20} ${y}H${end}" class="extension"/>
  <g transform="translate(${start} 0)">${dimension("advance", "D · Advance", end - start, 318, y + 30)}</g>
  <path d="M${end} ${endY + 30}V${y + 30}" class="extension"/>
  </svg>`;
}
