import { tracer, originalGuide } from "./flow";
import * as T from "three";
import { Vector3 as V } from "three";
import { dispose, workbench } from "./workbench";
import { at, type Id, type Analysis as Result } from "./model";
import { plumbing, type Part } from "./pvc";
import { timber } from "./wood";

export const views = {
  overview: "Overview",
  wall: "Wall",
  below: "Below floor",
  plate: "Plate",
  joist: "Joist",
  full: "Full",
};
export type View = keyof typeof views;
export type Layer = "cut" | "full" | "off";

export function viewport(
  el: HTMLElement,
  onPick: (part: Part) => void,
  onView: (view: View) => void,
) {
  const {
    scene,
    camera,
    renderer,
    add,
    move,
    render,
    clearTags,
    busy,
    showTags,
    zoom,
  } = workbench(el, onPick, () => [pipes, wood]);
  let result: Result,
    pipes = new T.Group(),
    wood = new T.Group(),
    rings = new T.Group();
  let layer: Layer = "cut",
    mode: View = "overview";
  function framing() {
    renderer.shadowMap.needsUpdate = true;
    dispose(wood);
    dispose(rings);
    wood = new T.Group();
    rings = new T.Group();
    scene.add(wood, rings);
    if (layer === "off") return;
    const { members, openings } = result.job.site;
    for (const m of members) {
      if (mode === "below" && layer === "cut" && m.kind !== "joist") continue;
      const o = openings.find((h) => h.memberId === m.id);
      const mesh = timber(m, o, layer === "cut");
      wood.add(mesh);
      if (!o) continue;
      const status = result.bores.find((b) => b.bore.id === o.id)!;
      for (const s of [1, -1]) {
        const ring = new T.Mesh(
          new T.TorusGeometry(o.diameterIn / 2, 0.045, 10, 80),
          new T.MeshBasicMaterial({
            color: status.ok
              ? 0x16b78e
              : status.radialGap < 0
                ? 0xfe483d
                : 0xffa826,
          }),
        );
        ring.position.copy(o.center);
        ring.position[o.axis === "x" ? "x" : "y"] +=
          s * (m.thicknessIn / 2 + 0.008);
        if (o.axis === "x") ring.rotation.y = Math.PI / 2;
        else ring.rotation.x = Math.PI / 2;
        rings.add(ring);
      }
    }
  }
  let flow: ReturnType<typeof tracer> | null = null,
    request = 0;
  let guide: T.Group | undefined;
  function compare(base: Result | null) {
    if (!base && guide) {
      dispose(guide);
      guide = undefined;
    }
    if (base && !guide) {
      guide = originalGuide(base);
      scene.add(guide);
    }
    render();
  }
  function trace(on: boolean) {
    if (flow) dispose(flow.group);
    cancelAnimationFrame(request);
    flow = on ? tracer(result) : null;
    if (!flow) {
      render();
      return;
    }
    scene.add(flow.group);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const step = (time: number) => {
      if (!flow) return;
      flow.step(time);
      if (!busy()) renderer.render(scene, camera);
      if (!reduced) request = requestAnimationFrame(step);
    };
    step(performance.now());
  }

  function annotations() {
    clearTags();
    const { pipe: p, centers: c, bores } = result;
    const name = (id: Part, p: V, title: string, dx: number, dy: number) =>
      add(p, title, dx, dy, () => onPick(id));
    const bore = (i: number, title: string, dx: number, dy: number) => {
      const o = bores[i];
      add(
        new V().copy(o.bore.center),
        title,
        dx,
        dy,
        () => onView(i === 2 ? "joist" : "plate"),
        o.ok ? "pass" : o.radialGap < 0 ? "bad" : "warn",
      );
    };
    if (mode === "overview" || mode === "full") {
      name("stub", p.stub.a, "Lavatory", -46, -26);
      name(
        "vent",
        at(c.T, p.vent.axis, mode === "full" ? 43 : 6),
        "Vent",
        38,
        -22,
      );
      bore(1, "Floor drop", 42, -26);
      bore(2, "Joist", -34, 28);
      name("J", c.J, "45° wye", 48, -24);
    } else if (mode === "wall") {
      name("stub", p.stub.a, "2″ stub", -30, 30);
      name("T", c.T, "Vent tee", 32, -45);
      name("H", c.H, "90°", 44, -24);
      bore(1, "Bottom plate", 42, -26);
    } else if (mode === "below") {
      name("S", c.S, "Long sweep", 45, -27);
      name("J", c.J, "45° wye", 40, 28);
      name(
        "lead",
        p.lead.first.clone().lerp(p.lead.last, 0.68),
        "3″ main",
        28,
        35,
      );
      bore(2, "Joist", -38, -22);
    } else if (mode === "plate") {
      bore(1, "Plate", 48, -45);
      bore(0, "Subfloor", -54, 25);
      name("S", c.S, "Sweep", 35, 14);
    } else {
      bore(2, "Joist bore", 45, -42);
      name("lead", new V(13, -5.27, 30), "3″ main", 25, 35);
    }
  }
  function view(v: View) {
    mode = v;
    framing();
    annotations();
    const { centers: c } = result;
    switch (v) {
      case "overview":
        move(new V(21, 8, 20), new V(0.45, 0.32, 1), 65, 61);
        break;
      case "wall":
        move(new V(17, 14, 14), new V(0.15, 0.1, 1), 40, 44);
        break;
      case "below":
        move(new V(25, -5, 22), new V(0.23, -0.88, 1), 64, 37);
        break;
      case "plate":
        move(new V(c.S.x, -1, 14), new V(1, 0.29, 0.56), 21, 18);
        break;
      case "joist":
        move(new V(8, -5, 30), new V(1, -0.34, 0.82), 21, 20);
        break;
      case "full":
        move(new V(23, 30, 22), new V(0.53, 0.29, 1), 70, 105);
        break;
    }
  }
  function emphasize(pick: Part | null, holds: Id[]) {
    pipes.traverse((o) => {
      if (
        !(o instanceof T.Mesh) ||
        !(o.material instanceof T.MeshStandardMaterial)
      )
        return;
      const part = o.userData.part;
      if (!o.userData.base) o.userData.base = o.material.color.clone();
      o.material.color.copy(o.userData.base);
      if (holds.includes(part))
        o.material.color.lerp(new T.Color(0x34c2a6), 0.77);
      else if (part === pick) o.material.color.lerp(new T.Color(0x60c8fa), 0.7);
    });
    render();
  }
  function load(m: Result) {
    result = m;
    dispose(pipes);
    pipes = plumbing(m);
    scene.add(pipes);
    framing();
    annotations();
    if (flow) trace(true);
    render();
  }
  return {
    view,
    load,
    emphasize,
    trace,
    compare,
    showWood: (v: Layer) => {
      layer = v;
      framing();
      render();
    },
    showTags,
    zoom,
  };
}
