import { it, expect } from "vitest";
import { read } from "../src/reach/session";
import { proposalReader, previewProposal } from "../src/reach/proposal-file";
import d from "../examples/outlet-proposal.json";
const raw = JSON.stringify(d);
const s = read(JSON.stringify(d.start));
it("previews one proposed pin and leaves the active job untouched", () => {
  const result = previewProposal(s, raw);
  expect(result.next.pose.tail).toBe(4.1875);
  expect(result.next.locks.last).toBe("pin");
  expect(s).toEqual(d.start);
  expect(() => previewProposal(result.next, raw)).toThrow(/different job/);
  const locks = Object.fromEntries(Object.entries(s.locks).reverse());
  expect(
    previewProposal(s, JSON.stringify({ ...d, start: { ...d.start, locks } })),
  ).toEqual(result);
});
it("requires identical placement, locks and remembered goal", () => {
  for (const edit of [
    { pose: { ...s.pose, turn: 1 } },
    { locks: { ...s.locks, pipe: "installed" } },
    { outlet: [1, 2, 3, 1, 0, 0] },
  ]) {
    expect(() =>
      previewProposal(s, JSON.stringify({ ...d, start: { ...s, ...edit } })),
    ).toThrow(/different job/);
  }
});
it("rejects unsupported commands, missed tolerances and incompatible direction restrictions", () => {
  for (const commands of [
    [],
    [...d.commands, ...d.commands],
    [{ type: "correct", part: "pipe" }],
    [{ ...d.commands[0], cut: 10 }],
    [{ ...d.commands[0], degrees: 5, axis: [1, 0, 0] }],
  ]) {
    expect(() =>
      previewProposal(s, JSON.stringify({ ...d, commands })),
    ).toThrow();
  }
  expect(() => previewProposal(s, "{")).toThrow();
});
it("drops superseded successes and errors after a new file or edit", async () => {
  const loader = proposalReader();
  const file = { text: async () => raw };
  const first = loader.open(s, file);
  const current = loader.open(s, file);
  expect(await first).toBeUndefined();
  expect((await current)?.next.pose.turn).toBe(27);
  const stale = loader.open(s, {
    text: async () => {
      throw Error("stale read");
    },
  });
  loader.cancel();
  expect(await stale).toBeUndefined();
  const abandoned = loader.open(s, file);
  loader.cancel();
  expect(await abandoned).toBeUndefined();
});
