import { coverage } from "../src/triple/coverage";
for (const source of ["print", "revit324"] as const)
  for (const y of [-8.75, -7, -6, -5]) {
    const { results, ...report } = coverage(y, source);
    console.log(
      JSON.stringify({
        ...report,
        unresolved: results
          .filter((k) => k.status === "open")
          .map((k) => k.order),
      }),
    );
  }
