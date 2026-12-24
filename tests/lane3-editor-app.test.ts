/**
 * @vitest-environment jsdom
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import bathroom from "./fixtures/thomas-bathroom-2026-12-08.json";
import realFixture from "../public/fixtures/thomas-job-real.json";
import { buildJobProject, type JobInput } from "../src/job";
import { LOCAL_SAVE_KEY, loadLocal, saveLocal } from "../src/storage";
import type { ObstacleInput } from "../src/obstacles";

const bathroomJob = bathroom.job as unknown as JobInput;
const realJob = realFixture as unknown as JobInput;

function mockCanvas(): void {
  HTMLCanvasElement.prototype.getContext = function getContext(kind?: string) {
    const canvas = this;
    if (kind === "2d") {
      return new Proxy(
        { canvas, font: "", fillStyle: "", strokeStyle: "" },
        {
          get(target, prop) {
            if (prop in target) return target[prop as keyof typeof target];
            if (prop === "measureText") return (text: string) => ({ width: String(text).length * 8 });
            if (prop === "getImageData" || prop === "createImageData") return () => ({ data: new Uint8ClampedArray(4) });
            return () => undefined;
          },
          set(target, prop, value) {
            (target as Record<string | symbol, unknown>)[prop] = value;
            return true;
          },
        },
      ) as unknown as CanvasRenderingContext2D;
    }
    const constants: Record<string, number> = {
      VERSION: 0x1f02,
      VENDOR: 0x1f00,
      RENDERER: 0x1f01,
      MAX_TEXTURE_SIZE: 0x0d33,
      MAX_CUBE_MAP_TEXTURE_SIZE: 0x851c,
      MAX_COMBINED_TEXTURE_IMAGE_UNITS: 0x8b4d,
      MAX_TEXTURE_IMAGE_UNITS: 0x8872,
      MAX_VERTEX_TEXTURE_IMAGE_UNITS: 0x8b4c,
      MAX_VERTEX_ATTRIBS: 0x8869,
      MAX_VERTEX_UNIFORM_VECTORS: 0x8dfb,
      MAX_VARYING_VECTORS: 0x8dfc,
      MAX_FRAGMENT_UNIFORM_VECTORS: 0x8dfd,
      MAX_SAMPLES: 0x8d57,
      MAX_VIEWPORT_DIMS: 0x0d3a,
      ALIASED_LINE_WIDTH_RANGE: 0x846e,
      SCISSOR_BOX: 0x0c10,
      VIEWPORT: 0x0ba2,
      UNPACK_ROW_LENGTH: 0x0cf2,
      UNPACK_IMAGE_HEIGHT: 0x806e,
      MAX_UNIFORM_BUFFER_BINDINGS: 0x8a2f,
      ACTIVE_UNIFORMS: 0x8b86,
      ACTIVE_ATTRIBUTES: 0x8b89,
      LINK_STATUS: 0x8b82,
      COMPILE_STATUS: 0x8b81,
    };
    return new Proxy(
      { canvas },
      {
        get(_target, prop) {
          if (prop === "canvas") return canvas;
          if (typeof prop === "string" && prop in constants) return constants[prop];
          if (prop === "getParameter") {
            return (parameter: number) => {
              if (parameter === constants.VERSION) return "WebGL 1.0";
              if (parameter === constants.VENDOR) return "Mock";
              if (parameter === constants.RENDERER) return "Mock";
              if (parameter === constants.MAX_VIEWPORT_DIMS) return new Int32Array([16384, 16384]);
              if (parameter === constants.ALIASED_LINE_WIDTH_RANGE) return new Float32Array([1, 1]);
              if (parameter === constants.SCISSOR_BOX || parameter === constants.VIEWPORT) {
                return new Int32Array([0, 0, canvas.width || 640, canvas.height || 480]);
              }
              return 16;
            };
          }
          if (prop === "getExtension") return () => null;
          if (prop === "getSupportedExtensions") return () => [];
          if (prop === "getShaderPrecisionFormat") return () => ({ precision: 1, rangeMin: 1, rangeMax: 1 });
          if (prop === "getProgramParameter") {
            return (_program: unknown, parameter: number) => {
              if (parameter === constants.ACTIVE_UNIFORMS || parameter === constants.ACTIVE_ATTRIBUTES) return 0;
              return true;
            };
          }
          if (prop === "getShaderParameter") return () => true;
          if (prop === "getProgramInfoLog" || prop === "getShaderInfoLog") return () => "";
          if (prop === "getAttribLocation") return () => 0;
          if (prop === "getUniformLocation") return () => ({});
          if (prop === "getActiveUniform" || prop === "getActiveAttrib") return () => ({ name: "unused", size: 1, type: 0x1406 });
          if (prop === "checkFramebufferStatus") return () => 0x8cd5;
          if (
            prop === "createBuffer" ||
            prop === "createProgram" ||
            prop === "createShader" ||
            prop === "createTexture" ||
            prop === "createFramebuffer" ||
            prop === "createRenderbuffer"
          ) {
            return () => ({});
          }
          if (typeof prop === "string" && prop === prop.toUpperCase()) return 1;
          return () => undefined;
        },
      },
    ) as unknown as CanvasRenderingContext2D;
  } as typeof HTMLCanvasElement.prototype.getContext;
}

async function waitFor(predicate: () => boolean, timeoutMs = 5000): Promise<void> {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) throw new Error("Timed out waiting for the editor.");
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

function click(id: string): void {
  const button = document.querySelector<HTMLButtonElement>(`#${id}`);
  if (!button) throw new Error(`Missing #${id}`);
  button.click();
}

function setField(field: string, value: string): void {
  const input = document.querySelector<HTMLInputElement>(`[data-field="${field}"]`);
  if (!input) throw new Error(`Missing field ${field}`);
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function obstacleForm(id: string) {
  const card = document.querySelector<HTMLElement>(`[data-obstacle="${id}"]`);
  if (!card) throw new Error(`Missing obstacle ${id}`);
  const text = (field: string) => card.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-field="${field}"]`)?.value ?? "";
  return {
    kind: text("kind"),
    along: text("along"),
    bays: text("bays"),
    heightFromBottomIn: text("heightFromBottomIn"),
    thicknessIn: text("thicknessIn"),
    removable: card.querySelector<HTMLInputElement>('[data-field="removable"]')?.checked === true,
  };
}

function validationState() {
  return {
    wallLength: document.querySelector<HTMLInputElement>('[data-field="wallLength"]')?.value ?? "",
    hint: document.querySelector<HTMLElement>('[data-hint="wallLength"]')?.textContent ?? "",
    hintBad: document.querySelector<HTMLElement>('[data-hint="wallLength"]')?.classList.contains("bad") ?? false,
    banner: document.querySelector<HTMLElement>('[data-role="banner"]')?.textContent ?? "",
    bannerHidden: document.querySelector<HTMLElement>('[data-role="banner"]')?.classList.contains("hidden") ?? true,
    problems: document.querySelector<HTMLElement>('[data-role="problems"]')?.textContent ?? "",
  };
}

describe("Lane 3 real app editor callbacks", () => {
  beforeAll(async () => {
    mockCanvas();
    document.body.innerHTML = `<div id="app"></div>`;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("thomas-bathroom-2026-12-08.json")) {
        return new Response(JSON.stringify({ job: bathroomJob }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      return new Response("missing", { status: 404 });
    });
    history.replaceState(null, "", "/?router=lane");
    await import("../src/main");
    await waitFor(() => !!document.querySelector("#lane3-enter") && !!document.querySelector('[data-field="wallLength"]'));
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    ["lane", "0", "Wall length has to be greater than zero"],
    ["classic", "nope", "Wall length needs feet"],
  ] as const)("keeps unfinished %s validation for wall length %s after enter and exit", async (router, value, message) => {
    const routerField = document.querySelector<HTMLSelectElement>('[data-field="router"]');
    if (!routerField) throw new Error("Missing router field");
    routerField.value = router;
    routerField.dispatchEvent(new Event("change", { bubbles: true }));
    setField("wallLength", value);
    const before = validationState();
    expect(before.wallLength).toBe(value);
    expect(before.hint).toContain(message);
    expect(before.hintBad).toBe(true);
    expect(before.bannerHidden).toBe(false);
    expect(before.banner).toContain("Fix the highlighted length before the model updates.");
    expect(before.problems).toContain(message);

    click("lane3-enter");
    await waitFor(() => document.body.classList.contains("lane3-viewer"));
    click("lane3-exit");
    await waitFor(() => !document.body.classList.contains("lane3-viewer"));

    const after = validationState();
    expect(after.wallLength).toBe(value);
    expect(after.hint).toContain(message);
    expect(after.hintBad).toBe(true);
    expect(after.bannerHidden).toBe(false);
    expect(after.banner).toContain("Fix the highlighted length before the model updates.");
    expect(after.problems).toContain(message);
  });

  it("still keeps the sample project through enter, exit, and Save locally", async () => {
    setField("wallLength", "12");
    click("sample");
    click("save");
    const before = loadLocal();
    expect(before?.mode).toBe("sample");
    expect(before?.project.name).toBe("Hall bath wet wall");
    expect(before?.project.runs).toHaveLength(7);
    expect(before?.project.runs[0]?.id).toBe("stack");
    click("lane3-enter");
    await waitFor(() => document.body.classList.contains("lane3-viewer"));
    click("lane3-exit");
    await waitFor(() => !document.body.classList.contains("lane3-viewer"));
    click("save");
    const after = loadLocal();
    expect(after?.mode).toBe("sample");
    expect(after?.project.name).toBe("Hall bath wet wall");
    expect(after?.project.runs).toHaveLength(7);
    expect(after?.project.runs[0]?.id).toBe("stack");
  });

  it("still keeps a bare imported project through enter, exit, and Save locally", async () => {
    const sample = loadLocal()?.project;
    expect(sample?.name).toBe("Hall bath wet wall");
    localStorage.setItem(LOCAL_SAVE_KEY, JSON.stringify(sample));
    click("load");
    click("save");
    const before = loadLocal();
    expect(before?.mode).toBe("imported");
    expect(before?.project.runs).toHaveLength(7);
    click("lane3-enter");
    await waitFor(() => document.body.classList.contains("lane3-viewer"));
    click("lane3-exit");
    await waitFor(() => !document.body.classList.contains("lane3-viewer"));
    click("save");
    const after = loadLocal();
    expect(after?.mode).toBe("imported");
    expect(after?.project.name).toBe("Hall bath wet wall");
    expect(after?.project.runs).toHaveLength(7);
    expect(after?.project.runs[0]?.id).toBe("stack");
  });

  it("keeps two framing obstacles distinct after Lane 3 enter, exit, and a name-only save", async () => {
    const obstacles: ObstacleInput[] = [
      {
        id: "blocking-a",
        kind: "blocking",
        along: "36\"",
        bays: [1, 2],
        heightFromBottomIn: 1.5,
        thicknessIn: 3.5,
        removable: true,
      },
      {
        id: "strongback-b",
        kind: "strongback",
        along: "84\"",
        bays: [3],
        heightFromBottomIn: 5.5,
        thicknessIn: 1.5,
        removable: false,
      },
    ];
    const job = { ...structuredClone(realJob), name: "Two obstacle lane job", router: "lane" as const, obstacles };
    const built = buildJobProject(job);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    saveLocal({
      version: 3,
      mode: "job",
      autosaveSeconds: job.autosaveSeconds,
      job,
      project: built.project,
    });
    click("load");
    await waitFor(() => !!document.querySelector('[data-obstacle="blocking-a"]') && !!document.querySelector('[data-obstacle="strongback-b"]'));
    const beforeA = obstacleForm("blocking-a");
    const beforeB = obstacleForm("strongback-b");
    expect(beforeA.kind).toBe("blocking");
    expect(beforeA.along.replace(/"$/, "")).toBe("36");
    expect(beforeA.bays).toBe("1, 2");
    expect(beforeA.heightFromBottomIn).toBe("1.5");
    expect(beforeA.thicknessIn).toBe("3.5");
    expect(beforeA.removable).toBe(true);
    expect(beforeB.kind).toBe("strongback");
    expect(beforeB.along.replace(/"$/, "")).toBe("84");
    expect(beforeB.bays).toBe("3");
    expect(beforeB.heightFromBottomIn).toBe("5.5");
    expect(beforeB.thicknessIn).toBe("1.5");
    expect(beforeB.removable).toBe(false);
    expect(beforeA).not.toEqual(beforeB);

    click("lane3-enter");
    await waitFor(() => document.body.classList.contains("lane3-viewer"));
    click("lane3-exit");
    await waitFor(() => !document.body.classList.contains("lane3-viewer"));

    expect(obstacleForm("blocking-a")).toEqual(beforeA);
    expect(obstacleForm("strongback-b")).toEqual(beforeB);

    setField("name", "Renamed two obstacle job");
    click("save");
    const saved = loadLocal();
    expect(saved?.job.name).toBe("Renamed two obstacle job");
    expect(saved?.job.obstacles).toHaveLength(2);
    expect(saved?.job.obstacles?.[0]).toMatchObject({
      id: "blocking-a",
      kind: "blocking",
      bays: [1, 2],
      heightFromBottomIn: 1.5,
      thicknessIn: 3.5,
      removable: true,
    });
    expect(saved?.job.obstacles?.[1]).toMatchObject({
      id: "strongback-b",
      kind: "strongback",
      bays: [3],
      heightFromBottomIn: 5.5,
      thicknessIn: 1.5,
      removable: false,
    });
    expect(saved?.job.obstacles?.[0]?.along.replace(/"$/, "")).toBe("36");
    expect(saved?.job.obstacles?.[1]?.along.replace(/"$/, "")).toBe("84");
    expect(saved?.job.obstacles?.[0]).not.toMatchObject({
      kind: saved?.job.obstacles?.[1]?.kind,
      along: saved?.job.obstacles?.[1]?.along,
    });
  });
});
