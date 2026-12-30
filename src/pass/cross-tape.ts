// Two identical 2" 324-to-324 cuts using catalog A=1/2. Roll measured
// from straight back toward increasing X. Slope k is dz/dx of pinned vent.
export type TapeSetting = {
  ticks: number;
  mark: "middle" | "degrees" | "halves";
};
export function tapeRoll(
  setting: TapeSetting,
  k: number,
  ventZ: number,
  right: number,
) {
  const { ticks, mark } = setting;
  if (
    !Number.isSafeInteger(ticks) ||
    ticks < 62 ||
    ticks > 82 ||
    !["middle", "degrees", "halves"].includes(mark) ||
    !(k > 0 && k < 0.03 && right > 0 && ventZ > 1.75)
  )
    throw Error("Check crossing tape");
  const radius = (ticks / 16 + 1) * Math.sin(Math.PI / 8);
  const extra = 1.59375;
  const normal = Math.hypot(1, k);
  const phi = Math.atan(k);
  const vent = 2.1375 * normal + 1.75 - ventZ;
  const need = vent / (radius * normal);
  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  const half = Math.acos(clamp(need));
  const min = Math.max(
    0,
    phi - half,
    Math.acos(clamp((extra + 0.25) / radius)),
  );
  const max = Math.min(Math.asin(clamp(right / radius)), phi + half);
  const deg = 180 / Math.PI;
  const open = need <= 1 && min <= max;
  const raw = ((min + max) / 2) * deg;
  const step = mark === "middle" ? 0 : mark === "degrees" ? 1 : 0.5;
  // Outside the interval show a concrete miss instead of silently
  // changing the cut or returning an earlier solution.
  const angle = step ? Math.round(raw / step) * step : raw;
  return {
    ticks,
    mark,
    min: min * deg,
    max: max * deg,
    angle,
    open,
    step,
    side: radius * Math.sin(angle / deg),
    offset: -radius * Math.cos(angle / deg),
  };
}
