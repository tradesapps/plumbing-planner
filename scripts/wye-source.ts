import { tandem } from "../src/pass/tandem";
import { wyeSource } from "../src/pass/wye-source";
for (let i = 0; i <= 64; i++) {
  const q = tandem({ a: 111, b: 132 + i / 32 });
  for (let j = 0; j <= 8; j++)
    console.log(JSON.stringify(wyeSource(q, j / 32)));
}
