import { defineConfig } from "vitest/config";

export default defineConfig({
  build: {
    rollupOptions: {
      input: [
        "index.html",
        "classic.html",
        "wall.html",
        "study.html",
        "pair.html",
        "bay.html",
        "crossing.html",
        "receiver.html",
        "join.html",
        "ends.html",
        "vent.html",
        "low.html",
        "reverse.html",
        "riser.html",
        "gauge.html",
        "direct.html",
        "head.html",
        "sweep.html",
        "studs.html",
        "section.html",
        "tandem.html",
        "propose.html",
        "share.html",
        "branch.html",
        "locked.html",
        "stack.html",
        "landing.html",
        "return.html",
        "misses.html",
      ],
    },
  },
  server: { host: "0.0.0.0", port: 5173 },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
