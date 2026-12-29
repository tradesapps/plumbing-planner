import { chooseMovement, type MoveOption } from "./move-filter";
export function showMovementFilter(host: HTMLElement, options: MoveOption[]) {
  const box = document.createElement("div");
  box.className = "moveFilter";
  box.innerHTML = `<label>Movement limit (in)<input type="number" min="0" step="any" id="moveCap" value="0.015625" placeholder="Any"></label>
 <div class="tools"><button data-amount="0">Zero</button><button data-amount="0.015625">1/64″</button><button data-amount="0.03125">1/32″</button><button data-amount="">Any</button></div>
 <strong id="movePick"></strong><small id="saving"></small>
 <small>Planning guide only. All previews stay available. Tip tolerance stays fixed.</small>`;
  host.prepend(box);
  const input = box.querySelector("input")!,
    pick = box.querySelector("strong")!,
    saving = box.querySelector("small")!;
  const rows = Array.from(host.querySelectorAll<HTMLElement>(".missRow"));
  function show() {
    for (const row of rows) row.classList.remove("suggest");
    saving.textContent = "";
    if (!input.validity.valid) {
      pick.textContent = "Use a nonnegative distance.";
      return;
    }
    const r = chooseMovement(
      options,
      input.value === "" ? null : input.valueAsNumber,
    );
    if (!r.pick) {
      pick.textContent = r.excluded
        ? "No outlet cut can meet this limit."
        : "No verified fit within this limit. Search incomplete.";
      return;
    }
    const row = rows.find((row) => row.id === r.pick!.key);
    row?.classList.add("suggest");
    pick.textContent = "Suggested · " + r.pick.label;
    if (r.saving !== null)
      saving.textContent =
        r.saving === 0
          ? "No shorter move is possible."
          : "A custom length could reduce movement by at most " +
            Math.ceil(r.saving * 1e6) / 1e6 +
            "″.";
  }
  input.oninput = show;
  box.querySelectorAll("button").forEach(
    (b) =>
      (b.onclick = () => {
        input.value = b.dataset.amount!;
        show();
      }),
  );
  show();
}
