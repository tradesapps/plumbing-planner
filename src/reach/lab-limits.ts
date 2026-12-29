import type { LabLimits } from "./lab-pair";
import { DEPTH, MAX_GAP } from "./model";

export const fields = {
  minConnector: "Connector min · in",
  maxConnector: "Connector max · in",
  minCut: "Outlet min · in",
  maxCut: "Outlet max · in",
  connector: "Connector ± in",
  outlet: "Outlet ± in",
  turn: "Roll ± degrees",
  degrees: "Axis ± degrees",
  tolerance: "Tip radius · in",
  minimumFall: "Min fall · in/ft",
};
type Key = keyof typeof fields;
const keys = Object.keys(fields) as Key[];
export function parseLimits(
  values: Record<Key, number>,
  checkFall: boolean,
): LabLimits {
  for (const k of keys) {
    if (k === "minimumFall" && !checkFall) continue;
    const v = values[k];
    if (!Number.isFinite(v) || v < 0)
      throw Error(fields[k] + " needs a nonnegative number.");
  }
  const {
    minConnector,
    maxConnector,
    minCut,
    maxCut,
    tolerance,
    minimumFall,
    connector,
    outlet,
    turn,
    degrees,
  } = values;
  if (
    minConnector < 2 * DEPTH ||
    maxConnector > 2 * DEPTH + MAX_GAP ||
    minConnector > maxConnector
  )
    throw Error("Order connector limits from 1.5″ to 13.5″.");
  if (minCut <= DEPTH || maxCut > DEPTH + 36 || minCut > maxCut)
    throw Error("Order outlet limits above 0.75″ through 36.75″.");
  if (turn > 180 || degrees > 180) throw Error("Use angles up to 180°.");
  return {
    minConnector,
    maxConnector,
    minCut,
    maxCut,
    tolerance,
    degrees,
    ...(checkFall ? { minimumFall } : {}),
    errors: { connector, outlet, turn },
  };
}

export function editLimits(
  host: HTMLElement,
  saved: LabLimits,
  defaults: LabLimits,
  change: (q: LabLimits) => void,
  invalid: (message: string) => void,
) {
  host.innerHTML =
    '<fieldset><legend>Stock, accuracy and grade</legend><div class="limitFields">' +
    keys
      .map(
        (k) =>
          "<label>" +
          fields[k] +
          '<input type="number" inputmode="decimal" min="0" step="any" id="limit-' +
          k +
          '"></label>',
      )
      .join("") +
    '</div><label><input type="checkbox" id="limit-fall"> Check fall on both runs</label><div class="tools"><button id="zeroErrors">No cut or roll error</button><button id="defaultLimits">Reset limits</button></div></fieldset><p id="limitError" role="alert" hidden></p>';
  const field = (k: Key) =>
    host.querySelector<HTMLInputElement>("#limit-" + k)!;
  const check = host.querySelector<HTMLInputElement>("#limit-fall")!;
  const error = host.querySelector<HTMLElement>("#limitError")!;
  const group = host.querySelector("fieldset")!;
  const put = (q: LabLimits) => {
    const values = { ...q, ...q.errors };
    for (const k of keys)
      field(k).value = String(values[k] ?? defaults.minimumFall);
    check.checked = q.minimumFall !== undefined;
    field("minimumFall").disabled = !check.checked;
  };
  const update = () => {
    if (group.disabled) return;
    field("minimumFall").disabled = !check.checked;
    error.hidden = true;
    try {
      const values = Object.fromEntries(
        keys.map((k) => [k, field(k).valueAsNumber]),
      ) as Record<Key, number>;
      change(parseLimits(values, check.checked));
    } catch (e) {
      const message = e instanceof Error ? e.message : "Check the limits.";
      error.textContent = message;
      error.hidden = false;
      invalid(message);
    }
  };
  put(saved);
  group.oninput = update;
  host.querySelector<HTMLButtonElement>("#zeroErrors")!.onclick = () => {
    for (const k of ["connector", "outlet", "turn"] as const)
      field(k).value = "0";
    update();
  };
  host.querySelector<HTMLButtonElement>("#defaultLimits")!.onclick = () => {
    put(defaults);
    update();
  };
  return group;
}
