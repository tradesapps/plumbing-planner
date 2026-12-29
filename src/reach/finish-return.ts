import { Vector3 } from "three";
import { build } from "./model";
import { finish } from "./finish";
import { read, recall, restore, type Session } from "./session";
import type { LabLimits } from "./lab-pair";

export function outletFrame(s: Session) {
  const end = recall(s),
    alongAxis = build(s.pose).axis;
  const sideAxis = alongAxis.clone().cross(new Vector3(0, 0, 1));
  if (sideAxis.length() < 1e-9) sideAxis.set(1, 0, 0);
  sideAxis.normalize();
  return {
    end,
    sideAxis,
    request(limits: LabLimits, along: number, side: number) {
      const point = end.point
        .clone()
        .addScaledVector(alongAxis, along)
        .addScaledVector(sideAxis, side);
      return { ...limits, point: point.toArray(), axis: end.axis.toArray() };
    },
  };
}

export function returnFinish(
  current: Session,
  source: string,
  record: string | null,
) {
  if (!record) throw Error("Accept an outlet first.");
  const s = read(source);
  if (JSON.stringify(read(JSON.stringify(current))) !== JSON.stringify(s))
    throw Error("Assembly changed. Restart the trial.");
  const saved = JSON.parse(record);
  if (
    saved?.source !== source ||
    ![saved.along, saved.across, saved.command?.cut].every(Number.isFinite)
  )
    throw Error("Check the source, offsets and cut.");
  const request = outletFrame(s).request(
    saved.limits,
    saved.along,
    saved.across,
  );
  const { plan } = finish(s, request, saved.command.cut);
  if (
    !plan ||
    JSON.stringify(plan.replay.commands[0]) !== JSON.stringify(saved.command)
  )
    throw Error("Outlet result changed. Restart the trial.");
  return restore(current, JSON.stringify(plan.next));
}
