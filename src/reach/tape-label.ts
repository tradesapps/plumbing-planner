// A field fraction is shown only when it represents the actual selection.
export function tapeLabel(cut: number) {
  if (!Number.isFinite(cut) || cut <= 0) throw Error("Choose a positive cut.");
  if (!Number.isInteger(cut * 128) || Number.isInteger(cut)) return cut + "″";
  let d = 128,
    n = (cut * d) % 128;
  while (n % 2 === 0) {
    n /= 2;
    d /= 2;
  }
  const whole = Math.floor(cut);
  return (whole ? whole + " " : "") + n + "/" + d + "″";
}
export function movementLabel(v: number[]) {
  return v
    .map(
      (x, i) =>
        "XYZ"[i] +
        " " +
        (x > 0 ? "+" : "") +
        (Math.abs(x) > 0 && Math.abs(x) < 1e-7
          ? x.toPrecision(2)
          : Number(x.toFixed(7))) +
        "″",
    )
    .join("  ·  ");
}
