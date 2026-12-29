import fixture from "../../examples/shared-bend.json";
import { read } from "./session";

export function chooseDemo() {
  const end = fixture.commands[0].ends[1];
  return read(
    JSON.stringify({
      ...fixture.start,
      pose: { ...fixture.start.pose, turn: 60, tail: 6.25 },
      outlet: [...end.point, ...end.axis],
    }),
  );
}
export const choiceGuide = `<div class="demoBand" id="choiceGuide">
<div class="row"><strong>One pin · two finishes</strong><button id="restartChoice">Restart</button></div>
<small id="choiceInfo"></small><div id="tryHere"></div>
<div class="row"><a href="./" id="returnLab">Return to lab</a><button id="glueBend">Record bend as installed</button></div>
<small>Tab-only example · 2″ ABS · Check grade and clearance separately.</small>
</div>`;
