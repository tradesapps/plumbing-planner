import { headingBound } from "../src/triple/heading-bound";
import { type Challenge } from "../src/triple/return-batch";
import { measure, heightRange } from "../src/triple/height-range";
import a from "../tests/triple/returns/A-inputs.json";
const q = (a as Challenge[]).find((r) => r.id === "A17")!;
const pin = measure(q, heightRange(q).p!, 0, "family").build.cuts[0];
console.log(JSON.stringify({ id: q.id, pin, result: headingBound(q, pin) }));
