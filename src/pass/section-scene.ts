import { Vector3 as V } from "three";
import { workbench } from "../wall/workbench";
import { headScene, type Lens } from "./head-scene";
import { reverseScene, type ReverseLens } from "./reverse-scene";
import type { Section } from "./section";
export type View = Lens | ReverseLens | "section" | "whole";
export function sectionScene(
  el: HTMLElement,
  focus: (v: View) => void,
  shared?: ReturnType<typeof workbench>,
) {
  const stage: ReturnType<typeof workbench> =
    shared ??
    workbench<View>(el, focus, () => [...upper.groups(), ...lower.groups()]);
  const lower = reverseScene(el, focus, stage);
  const upper = headScene(el, focus, stage);
  stage.renderer.domElement.setAttribute(
    "aria-label",
    "Shower drain and vent. Orbit or select a component to inspect.",
  );
  function draw(
    s: Pick<Section, "row" | "header">,
    lens: View,
    wood: boolean,
    tags: boolean,
    move: boolean,
    mainCuts?: { a: V; b: V }[],
    redirect?: { stop: V; main: V },
    added?: { p: V; r: number; section: boolean },
  ) {
    const q = s.row.fixed,
      t = q.base.t;
    const h = t.trial.h;
    const low = ["bay", "bore", "trap", "far", "edge"].includes(lens);
    const showLower = () => {
      lower.draw(
        {
          ...t.trial,
          h: { ...h, settings: { ...h.settings, header: s.header } },
        },
        low ? (lens as ReverseLens) : "bay",
        wood,
        tags,
        move && low,
        t,
        false,
        mainCuts,
        redirect?.stop,
        added,
      );
    };
    const custom = lens === "section" || lens === "whole";
    const showUpper = () =>
      upper.draw(
        q,
        custom || low ? "wall" : (lens as Lens),
        s.row.physical.i,
        wood,
        tags,
        move && !low && !custom,
      );
    if (low) {
      showUpper();
      showLower();
    } else {
      showLower();
      showUpper();
    }
    if (custom) {
      stage.clearTags();
      const mark = q.fitting!.join;
      const tag = (
        p: V,
        label: string,
        dx: number,
        dy: number,
        l: View,
        tone = "",
      ) => stage.add(p, label, dx, dy, () => focus(l), tone);
      if (lens === "section") {
        if (move) stage.move(new V(9, 15, 6), new V(-0.46, 0.4, 0.96), 99, 82);
        tag(q.start, "Held riser", 32, -56, "turn", "pass");
        tag(mark, "Vent stack", -34, -41, "end");
        tag(h.shower, "Shower", 39, 34, "trap", "warn");
        tag(
          h.near,
          s.header ? "Header clash" : "Near turn",
          -35,
          56,
          "bay",
          s.header ? "warn" : "",
        );
      } else {
        if (move)
          stage.move(new V(10, 8, 104), new V(-1, 0.82, 0.28), 258, 150);
        tag(redirect?.main ?? h.q.join, "3″ main", -29, -49, "far");
        tag(q.start, "Wall", 31, -28, "section");
        tag(h.shower, "Shower", 34, 51, "trap");
      }
      stage.showTags(tags);
    }
  }
  return {
    draw,
    groups: () => [...lower.groups(), ...upper.groups()],
    zoom: stage.zoom,
  };
}
