import { benchChange, changeSchema } from "../src/reach/bench-change";
import { compareBench, schema as benchSchema } from "../src/reach/bench";
import { nearestPiece } from "../src/reach/nearest-piece";
import { tryPiece, placePiece } from "../src/reach/place-piece";
import { socketReport } from "../src/reach/fitting-datums";
import {measuredOutlet} from "../src/reach/measured-outlet"
import {attachFinish,readPending} from "../src/reach/pending-finish"
import {labBend} from "../src/reach/lab-bend"
import {commonWindow} from "../src/reach/common-window"
import {sharedMark} from "../src/reach/shared-mark"
import {sharedBend} from "../src/reach/shared-bend"
import {pinWindow} from "../src/reach/pin-window"
import {finish,finishCut} from "../src/reach/finish"
import {nearestFree} from "../src/reach/nearest-free"
import {nearestMark} from "../src/reach/nearest-mark"
import {nearestHeld} from "../src/reach/nearest-held"
import {correctAxis} from "../src/reach/correct-axis"
import {retarget} from "../src/reach/retarget"
import {labPair} from "../src/reach/lab-pair"
import {sharedAllowance} from "../src/reach/shared-allowance"
import {sharedTravel} from "../src/reach/shared-travel"
import {sharedPieces} from "../src/reach/shared-pieces"
import {sharedConnector} from "../src/reach/shared-connector"
import {sideMap} from "../src/reach/side-map"
import {coveredLengths} from "../src/reach/two-covered"
import {heldCuts} from "../src/reach/held-cuts"
import {pinTravel} from "../src/reach/pin-travel"
import {keptTurns} from "../src/reach/kept-turns"
import {heldMarks,twoGuardedMarks} from "../src/reach/two-guarded-marks"
import {checkTwoSetting} from "../src/reach/two-error"
import {twoMarks} from "../src/reach/two-marks"
import {nearestTwo} from "../src/reach/two-cuts"
import {twoWindows,twoSlice} from "../src/reach/two-windows"
import { outletShortfall } from "../src/reach/outlet-shortfall";
import { placeOutlet } from "../src/reach/outlet-proposal";
import { coneWindows, coneCuts } from "../src/reach/cone-window";
import { nearestOutlet } from "../src/reach/outlet-cone";
import { comparePlacement } from "../src/reach/placement-diff";
import { threeFamilies, useThreeFamily } from "../src/reach/three-families";
import { threeRanges } from "../src/reach/three-ranges";
import { threeCuts, useThreeCuts } from "../src/reach/three-cuts";
import { exitMarks, useExitMarks } from "../src/reach/exit-marks";
import { exitFamilies, useExitFamily } from "../src/reach/exit-families";
import { fixedExit, useFixedExit } from "../src/reach/fixed-exit";
import { inletCuts, withInlet, useInletCut } from "../src/reach/inlet-cuts";
import {
  outletCuts,
  checkOutletCut,
  useOutletCut,
} from "../src/reach/outlet-cuts";
import { envelope, chooseEnvelope } from "../src/reach/envelope";
import { headingWindow, placeHeading } from "../src/reach/heading-window";
import { assemblyCheck } from "../src/reach/assembly-check";
import { markSearch } from "../src/reach/mark-search";
import { firstMap } from "../src/reach/first-map";
import { commonPair } from "../src/reach/common-pair";
import { combinedTurn } from "../src/reach/combined-turn";
import { combinedWindow } from "../src/reach/combined-window";
import {
  searchConnector,
  applyConnectorPick,
} from "../src/reach/connector-search";
import { cutWindow } from "../src/reach/cut-window";
import { connectorTurn, tryConnectorTurn } from "../src/reach/connector-turn";
import { fixedTurn, tryFixedTurn } from "../src/reach/fixed-turn";
import { gridAllowance } from "../src/reach/grid-allowance";
import { compareAllowance, rollAllowance } from "../src/reach/roll-allowance";
import { fallPairs } from "../src/reach/fall-pairs";
import { fallTicks } from "../src/reach/fall-ticks";
import { fallEnvelope } from "../src/reach/fall-envelope";
import { fallRange } from "../src/reach/fall-range";
import { fallError } from "../src/reach/fall-error";
import { fallCoverage, coveredPair } from "../src/reach/fall-coverage";
import { fallBand } from "../src/reach/fall-band";
import { fallScan, matchedPair, matchedProbe } from "../src/reach/fall-scan";
import { fallAim, tryFallAim } from "../src/reach/fall-aim";
import { fallMap, fallPair, fallRow } from "../src/reach/fall-map";
import { fallTurns, tryFall } from "../src/reach/fall-turn";
import { wrapSheet } from "../src/reach/wrap-sheet";
import { wrapPairs } from "../src/reach/wrap-pairs";
import { wrapMark } from "../src/reach/wrap-mark";
import { clockSheet, clocking } from "../src/reach/clocking";
import { compareErrors } from "../src/reach/compare-errors";
import { sawRange } from "../src/reach/saw-range";
import { saw } from "../src/reach/saw";
import { markedCuts } from "../src/reach/marked-cuts";
import { setting } from "../src/reach/setting";
import { markedPairs } from "../src/reach/marks";
// Pure command replay on an isolated session. No storage or UI dependency.
import { readFileSync } from "node:fs";
import {
  adopt,
  fresh,
  read,
  apply,
  remember,
  recall,
  forget,
} from "../src/reach/session";
import { targetFrom, targetAt } from "../src/reach/solve";
import { boundRolls } from "../src/reach/pair-bounds";
import { pairMap, pairAt, choosePair } from "../src/reach/pair-map";
import { aim, chooseAim } from "../src/reach/aim";
import { rollRoom } from "../src/reach/roll-room";
import { tape } from "../src/reach/tape";
import { fitStock, moveLink } from "../src/reach/fit-stock";
import { compareStock } from "../src/reach/find-cut";
import { alignCut } from "../src/reach/align-cut";
import { compare, slide } from "../src/reach/compare";
import { fitEnds } from "../src/reach/ends";
import { improve } from "../src/reach/improve";
import { refine } from "../src/reach/refine";
import { headings } from "../src/reach/headings";
import { trapCut, atTrapCut } from "../src/reach/trap-cut";
import { atRoll, rollRanges } from "../src/reach/rolls";
import { segment, stationFit } from "../src/reach/segment";
import { land } from "../src/reach/land";
import { cutPlan } from "../src/reach/cuts";
import { parts } from "../src/reach/model";

function run(path: string) {
  const doc = JSON.parse(readFileSync(path, "utf8"));
  if (doc?.schema === benchSchema) return compareBench(doc);
  if (doc?.schema === changeSchema) return benchChange(doc);
  let state = doc.start ? read(JSON.stringify(doc.start)) : fresh();
  if (!Array.isArray(doc.commands)) throw Error("Expected a command list");
  for (const cmd of doc.commands) {
    if(cmd.type==="commonWindow"){
      if(cmd!==doc.commands.at(-1))throw Error("Use commonWindow as the final command.")
      return commonWindow(state,cmd.ends,cmd.prefer)
    }
    if(cmd.type==="sharedMark"){
      if(cmd!==doc.commands.at(-1))throw Error("Use sharedMark as the final command.")
      return sharedMark(state,cmd.ends,cmd.denominator,cmd.cut)
    }
    if(cmd.type==="sharedBend"){
      if(cmd!==doc.commands.at(-1))throw Error("Use sharedBend as the final command.")
      return sharedBend(state,cmd.ends,cmd.denominator)
    }
    if(cmd.type==="pinWindow"){
      if(cmd!==doc.commands.at(-1))throw Error("Use pinWindow as the final command.")
      return pinWindow(state,cmd.request,cmd.prefer,cmd.denominator)
    }
    if(cmd.type==="finishCut"){
      state=finishCut(state,cmd).next
      continue
    }
    if(cmd.type==="finish"){
      if(cmd!==doc.commands.at(-1))throw Error("Use finish as the final command.")
      return finish(state,cmd.request,cmd.cut)
    }
    if (cmd.type === "twoError") {
      if(cmd!==doc.commands.at(-1))throw Error("Use twoError as the final command.")
      return checkTwoSetting(state,cmd.point,cmd,cmd.turn,cmd.connector,cmd.cut,cmd.errors)
    }
    if (cmd.type === "coveredLengths") {
      if(cmd!==doc.commands.at(-1))throw Error("Use coveredLengths as the final command.")
      return coveredLengths(state,cmd.point==="saved"?recall(state).point.toArray():cmd.point,cmd,cmd.errors,cmd.connector)
    }
    if(cmd.type==="nearestFree"){
      if(cmd!==doc.commands.at(-1))throw Error("Use nearestFree as the final command.")
      return nearestFree(state,cmd,cmd.shift,cmd.resolution,cmd.budget)
    }
    if(cmd.type==="nearestMark"){
      if(cmd!==doc.commands.at(-1))throw Error("Use nearestMark as the final command.")
      return nearestMark(state,cmd,cmd.shift,cmd.denominator)
    }
    if(cmd.type==="nearestHeld"){
      if(cmd!==doc.commands.at(-1))throw Error("Use nearestHeld as the final command.")
      return nearestHeld(state,cmd,cmd.shift)
    }
    if(cmd.type==="correctAxis"){
      if(cmd!==doc.commands.at(-1))throw Error("Use correctAxis as the final command.")
      return correctAxis(state,cmd,cmd.shift,cmd)
    }
    if(cmd.type==="retarget"){
      if(cmd!==doc.commands.at(-1))throw Error("Use retarget as the final command.")
      return retarget(state,cmd,cmd.shift,cmd.requestedCut)
    }
    if(cmd.type==="saveBend"){
      if(cmd!==doc.commands.at(-1))throw Error("Use saveBend as the final command.")
      return attachFinish(JSON.stringify(state),cmd)
    }
    if(cmd.type==="measuredOutlet"){
      if(doc.commands.length!==1||!doc.start?.pendingFinish)throw Error("Use measuredOutlet alone on a saved pin with two options.")
      return measuredOutlet(state,doc.start.pendingFinish,cmd.cut)
    }
    if(cmd.type==="resumeBend"){
      if(doc.commands.length!==1)throw Error("Open a saved pin with resumeBend alone.")
      const r=readPending(JSON.stringify(doc.start))
      if(!r)throw Error("No verified pending finishes for this assembly.")
      return r
    }
    if(cmd.type==="labBend"){
      if(cmd!==doc.commands.at(-1))throw Error("Use labBend as the final command.")
      return labBend(JSON.stringify(state),cmd)
    }
    if(cmd.type==="labPair"){
      if(cmd!==doc.commands.at(-1))throw Error("Use labPair as the final command.")
      return labPair(JSON.stringify(state),cmd)
    }
    if(cmd.type==="sharedAllowance"){
      if(cmd!==doc.commands.at(-1))throw Error("Use sharedAllowance as the final command.")
      return sharedAllowance(state,cmd.ends,cmd,cmd.errors,cmd.denominator)
    }
    if(cmd.type==="sharedTravel"){
      if(cmd!==doc.commands.at(-1))throw Error("Use sharedTravel as the final command.")
      return sharedTravel(state,cmd.ends,cmd,cmd.errors,cmd.travel,cmd.requested)
    }
    if(cmd.type==="sharedPieces"){
      if(cmd!==doc.commands.at(-1))throw Error("Use sharedPieces as the final command.")
      return sharedPieces(state,cmd.ends,cmd,cmd.errors,cmd.connector)
    }
    if(cmd.type==="sharedConnector"){
      if(cmd!==doc.commands.at(-1))throw Error("Use sharedConnector as the final command.")
      return sharedConnector(state,cmd.ends,cmd,cmd.errors)
    }
    if(cmd.type==="sideMap"){
      if(cmd!==doc.commands.at(-1))throw Error("Use sideMap as the final command.")
      return sideMap(state,cmd.point==="saved"?recall(state).point.toArray():cmd.point,cmd,cmd.errors,cmd.step,cmd.radius,cmd.probe)
    }
    if (cmd.type === "heldCuts") {
      if(cmd!==doc.commands.at(-1))throw Error("Use heldCuts as the final command.")
      return heldCuts(state,cmd.point==="saved"?recall(state).point.toArray():cmd.point,cmd,cmd.errors)
    }
    if (cmd.type === "pinTravel") {
      if(cmd!==doc.commands.at(-1))throw Error("Use pinTravel as the final command.")
      return pinTravel(state,cmd.point==="saved"?recall(state).point.toArray():cmd.point,cmd,cmd.errors,cmd.travel,cmd.requested)
    }
    if (cmd.type === "keptTurns") {
      if(cmd!==doc.commands.at(-1))throw Error("Use keptTurns as the final command.")
      return keptTurns(state,cmd.point==="saved"?recall(state).point.toArray():cmd.point,cmd,cmd.connector,cmd.cut,cmd.errors,cmd.prefer)
    }
    if (cmd.type === "heldMarks") {
      if(cmd!==doc.commands.at(-1))throw Error("Use heldMarks as the final command.")
      return heldMarks(state,cmd.point==="saved"?recall(state).point.toArray():cmd.point,cmd,cmd.errors)
    }
    if (cmd.type === "twoGuardedMarks") {
      if(cmd!==doc.commands.at(-1))throw Error("Use twoGuardedMarks as the final command.")
      return twoGuardedMarks(state,cmd.point==="saved"?recall(state).point.toArray():cmd.point,cmd,cmd.errors)
    }
    if (cmd.type === "twoMarks") {
      if(cmd!==doc.commands.at(-1))throw Error("Use twoMarks as the final command.")
      return twoMarks(state,cmd.point==="saved"?recall(state).point.toArray():cmd.point,cmd)
    }
    if (cmd.type === "twoCuts") {
      if(cmd!==doc.commands.at(-1))throw Error("Use twoCuts as the final command.")
      const point=cmd.point==="saved"?recall(state).point.toArray():cmd.point
      if(cmd.turn===undefined&&(cmd.connector!==undefined||cmd.outlet!==undefined))throw Error("Choose the turn first.")
      return {nearest:nearestTwo(state,point,cmd),window:twoWindows(state,point,cmd),slice:cmd.turn===undefined?undefined:twoSlice(state,point,cmd,cmd.turn,cmd.connector,cmd.outlet)}
    }
    if (cmd.type === "outletShortfall") {
      if (cmd !== doc.commands.at(-1)) throw Error("Use outletShortfall as the final command.");
      return outletShortfall(state,cmd.point,cmd);
    }
    if (cmd.type === "placeOutlet"||cmd.type==="placeTwo") {
      state = placeOutlet(state, cmd);
      continue;
    }
    if (cmd.type === "coneWindows") {
      if (cmd !== doc.commands.at(-1)) throw Error("Use coneWindows as the last command.");
      const point = cmd.point === "saved" ? recall(state).point.toArray() : cmd.point;
      const bounds = coneWindows(state, point, cmd);
      if (cmd.turn === undefined && cmd.cut !== undefined) throw Error("Choose a turn for the cut.");
      return cmd.turn === undefined ? bounds : { ...bounds, slice: coneCuts(state, point, cmd, cmd.turn, cmd.cut) };
    }
    if (cmd.type === "nearestOutlet") {
      if (cmd !== doc.commands.at(-1)) throw Error("Use nearestOutlet as the last command.");
      return nearestOutlet(state, cmd.point === "saved" ? recall(state).point.toArray() : cmd.point, cmd);
    }
    if (cmd.type === "trapCut") {
      const point =
        cmd.point === "saved" ? recall(state).point.toArray() : cmd.point;
      if (cmd.heading === undefined) {
        if (cmd !== doc.commands.at(-1))
          throw Error("Choose a heading before continuing");
        return trapCut(state, point, cmd.cut);
      }
      const alternatives = atTrapCut(state, point, cmd.cut, cmd.heading);
      if (cmd.rank === undefined) {
        if (cmd !== doc.commands.at(-1))
          throw Error("Choose an alternative before continuing");
        return alternatives;
      }
      const fit = alternatives[cmd.rank - 1]?.fit;
      if (!Number.isInteger(cmd.rank) || !fit)
        throw Error("Choose an available roll pair, starting at 1");
      state = adopt(state, fit.pose, cmd.pin);
      continue;
    }
    if (cmd.type === "rolls") {
      const point =
        cmd.point === "saved" ? recall(state).point.toArray() : cmd.point;
      if (cmd.roll === undefined) {
        if (cmd !== doc.commands.at(-1))
          throw Error("Choose a roll before continuing");
        return rollRanges(state, point, cmd.cut);
      }
      const result = atRoll(state, point, cmd.roll, cmd.cut);
      if (cmd.apply !== true) {
        if (cmd !== doc.commands.at(-1))
          throw Error("Apply the roll before continuing");
        return result;
      }
      if (!result.fit) throw Error(result.reason);
      state = adopt(state, result.fit.pose, cmd.pin);
      continue;
    }
    if (cmd.type === "segment") {
      const line = segment(state, cmd.start, cmd.end, cmd.minimumFall);
      if (cmd.station === undefined) {
        if (cmd !== doc.commands.at(-1))
          throw Error("Select a station before continuing");
        return line;
      }
      const result = stationFit(state, line, cmd.station);
      if (cmd.apply !== true) {
        if (cmd !== doc.commands.at(-1))
          throw Error("Apply the station before continuing");
        return result;
      }
      if (!result.fit) throw Error(result.reason);
      state = adopt(state, result.fit.pose, cmd.pin);
      continue;
    }
    if (cmd.type === "land") {
      const result = land(
        state,
        cmd.point === "saved" ? recall(state).point.toArray() : cmd.point,
      );
      if (cmd.apply !== true) {
        if (cmd !== doc.commands.at(-1))
          throw Error("Apply the point fit before continuing");
        return result;
      }
      if (!result.fit) throw Error(result.reason);
      state = adopt(state, result.fit.pose, cmd.pin);
      continue;
    }
    if (cmd.type === "rollRoom") {
      if (cmd !== doc.commands.at(-1))
        throw Error("Request roll allowance last");
      return rollRoom(state, cmd.position, cmd.direction);
    }
    if (cmd.type === "gridAllowance") {
      const result = gridAllowance(state, cmd);
      if (cmd.rank === undefined) {
        if (cmd !== doc.commands.at(-1) || cmd.pin !== undefined)
          throw Error("Choose a compared pair before applying.");
        return result;
      }
      const row = result.rows[cmd.rank - 1];
      if (!Number.isInteger(cmd.rank) || !row?.lower)
        throw Error("Choose a verified allowance row starting at 1.");
      const { roll, turn } = row.choice;
      const pair = matchedPair(
        state,
        cmd.minimum === undefined ? 0.25 : cmd.minimum,
        cmd.limits,
        roll,
        turn,
      );
      state = adopt(state, pair.pose, cmd.pin);
      continue;
    }
    if (cmd.type === "rollAllowance") {
      if (cmd !== doc.commands.at(-1) || !cmd.limits)
        throw Error("Request an allowance last with end limits.");
      return rollAllowance(
        state,
        cmd.minimum === undefined ? 0.25 : cmd.minimum,
        cmd.limits,
        cmd.cap,
        cmd.steps,
      );
    }
    if (cmd.type === "fallPairs" || cmd.type === "compareAllowance") {
      if (!cmd.limits) throw Error("Supply end limits.");
      const r = fallPairs(
        state,
        cmd.minimum === undefined ? 0.25 : cmd.minimum,
        cmd.first,
        cmd.second,
        cmd.limits,
        cmd.lead,
        cmd.connector,
        cmd.division,
        cmd.budget,
      );
      if (cmd.type === "compareAllowance") {
        if (
          cmd !== doc.commands.at(-1) ||
          cmd.rank !== undefined ||
          cmd.pin !== undefined
        )
          throw Error("Compare settings last. Use fallPairs to apply.");
        return compareAllowance(
          state,
          cmd.minimum === undefined ? 0.25 : cmd.minimum,
          cmd.limits,
          r,
          cmd.first,
          cmd.second,
          cmd.cap,
          cmd.steps,
        );
      }
      if (cmd.rank === undefined) {
        if (cmd !== doc.commands.at(-1) || cmd.pin !== undefined)
          throw Error("Supply a pair rank to adopt.");
        return r;
      }
      const chosen = r.choices[cmd.rank - 1];
      if (!Number.isInteger(cmd.rank) || !chosen)
        throw Error("Choose a verified rank starting at 1.");
      const pair = matchedPair(
        state,
        cmd.minimum === undefined ? 0.25 : cmd.minimum,
        cmd.limits,
        chosen.roll,
        chosen.turn,
      );
      state = adopt(state, pair.pose, cmd.pin);
      continue;
    }
    if (cmd.type === "fallTicks") {
      if (cmd !== doc.commands.at(-1) || !cmd.limits)
        throw Error("Request connector marks last with end limits.");
      return fallTicks(
        state,
        cmd.minimum === undefined ? 0.25 : cmd.minimum,
        cmd.first,
        cmd.second,
        cmd.limits,
        cmd.circumference,
        cmd.division,
      );
    }
    if (cmd.type === "fallEnvelope") {
      if (cmd !== doc.commands.at(-1) || !cmd.limits)
        throw Error("Request the envelope last with end limits.");
      return fallEnvelope(
        state,
        cmd.minimum === undefined ? 0.25 : cmd.minimum,
        cmd.first,
        cmd.second,
        cmd.limits,
        cmd.budget,
        cmd.resolution,
      );
    }
    if (cmd.type === "inletCuts") {
      if (cmd.rank === undefined) {
        if (cmd !== doc.commands.at(-1) || cmd.pin !== undefined)
          throw Error("Select an inlet cut and path before continuing.");
        return cmd.cut === undefined
          ? inletCuts(state, cmd.point)
          : envelope(withInlet(state, cmd.cut), cmd.point);
      }
      state = useInletCut(state, cmd.point, cmd.cut, cmd.rank, cmd.pin);
      continue;
    }
    if (cmd.type === "outletCuts") {
      if (cmd.rank === undefined) {
        if (cmd !== doc.commands.at(-1) || cmd.pin !== undefined)
          throw Error("Select a cut and path before continuing.");
        return cmd.cut === undefined
          ? outletCuts(state, cmd.point)
          : checkOutletCut(state, cmd.point, cmd.cut);
      }
      state = useOutletCut(state, cmd.point, cmd.cut, cmd.rank, cmd.pin);
      continue;
    }
    if (cmd.type === "envelope") {
      if (cmd.rank === undefined) {
        if (cmd !== doc.commands.at(-1) || cmd.pin !== undefined)
          throw Error("Select a placement before applying the point fit.");
        return envelope(state, cmd.point);
      }
      state = chooseEnvelope(state, cmd.point, cmd.rank, cmd.pin);
      continue;
    }
    if (cmd.type === "headingWindow") {
      const {
        limits,
        minimum = 0.25,
        error,
        firstError = 0,
        saw,
        maxCut,
      } = cmd;
      const request = { limits, minimum, error, firstError, saw, maxCut };
      if (cmd.heading !== undefined) {
        if (cmd.pin !== undefined && cmd.pin !== "trap")
          throw Error("Only the trap can be pinned here.");
        state = placeHeading(
          state,
          request,
          cmd.mode,
          cmd.trapError,
          cmd.heading,
          cmd.pin === "trap",
        );
        continue;
      }
      if (cmd !== doc.commands.at(-1) || cmd.pin !== undefined)
        throw Error("Choose the heading before pinning.");
      return headingWindow(
        state,
        request,
        cmd.mode,
        cmd.trapError,
        cmd.budget,
        cmd.resolution,
      );
    }
    if (cmd.type === "assemblyCheck") {
      if (cmd !== doc.commands.at(-1) || cmd.pin !== undefined)
        throw Error("Check the current assembly last.");
      const {
        limits,
        minimum = 0.25,
        error,
        firstError = 0,
        saw,
        maxCut,
      } = cmd;
      return assemblyCheck(
        state,
        { limits, minimum, error, firstError, saw, maxCut },
        cmd.mode,
        cmd.trapError,
      );
    }
    if (cmd.type === "markSearch") {
      if (
        cmd !== doc.commands.at(-1) ||
        cmd.pin !== undefined ||
        cmd.cut !== undefined ||
        cmd.turn !== undefined ||
        cmd.roll !== undefined
      )
        throw Error(
          "Request the tape search last. Apply a returned choice separately.",
        );
      const {
        limits,
        minimum = 0.25,
        error,
        firstError = 0,
        saw,
        maxCut,
      } = cmd;
      return markSearch(
        state,
        { limits, minimum, error, firstError, saw, maxCut },
        cmd.marks,
        cmd.budget,
        cmd.inner,
      );
    }
    if (cmd.type === "commonPair" || cmd.type === "firstMap") {
      if (
        cmd !== doc.commands.at(-1) ||
        cmd.pin !== undefined ||
        cmd.cut !== undefined ||
        cmd.turn !== undefined
      )
        throw Error("Request a free cut and turn last.");
      const {
        limits,
        minimum = 0.25,
        error,
        firstError = 0,
        saw,
        maxCut,
      } = cmd;
      if (cmd.type === "firstMap") {
        if (cmd.roll !== undefined)
          throw Error("Use commonPair for a chosen first angle.");
        return firstMap(
          state,
          { limits, minimum, error, firstError, saw, maxCut },
          cmd.budget,
          cmd.inner,
          cmd.resolution,
          cmd.mode,
        );
      }
      return commonPair(
        state,
        { limits, minimum, error, firstError, saw, maxCut },
        cmd.roll,
        cmd.budget,
        cmd.resolution,
      );
    }
    if (cmd.type === "combinedTurn") {
      if (cmd !== doc.commands.at(-1) || cmd.pin !== undefined)
        throw Error("Request the combined turn last.");
      const {
        limits,
        minimum = 0.25,
        error,
        firstError = 0,
        saw,
        maxCut,
      } = cmd;
      return combinedTurn(
        state,
        { limits, minimum, error, firstError, saw, maxCut },
        cmd.roll,
        cmd.turn,
        cmd.cut,
        cmd.budget,
      );
    }
    if (cmd.type === "combinedWindow") {
      if (cmd !== doc.commands.at(-1) || cmd.pin !== undefined)
        throw Error("Request the combined window last.");
      const {
        limits,
        minimum = 0.25,
        error,
        firstError = 0,
        saw,
        maxCut,
      } = cmd;
      return combinedWindow(
        state,
        { limits, minimum, error, firstError, saw, maxCut },
        cmd.roll,
        cmd.turn,
        cmd.budget,
      );
    }
    if (cmd.type === "searchConnector") {
      const { limits, minimum = 0.25, error, saw, maxCut } = cmd;
      const request = {
        limits,
        minimum,
        error,
        saw,
        maxCut,
        firstError: cmd.firstError,
      };
      if (cmd.choice === undefined) {
        if (cmd !== doc.commands.at(-1) || cmd.pin !== undefined)
          throw Error("Select a checked connector before pinning.");
        return searchConnector(state, request, cmd.budget);
      }
      state = applyConnectorPick(state, request, cmd.choice, cmd.pin);
      continue;
    }
    if (cmd.type === "cutWindow") {
      if (cmd !== doc.commands.at(-1)) throw Error("Request cut window last.");
      return cutWindow(state, cmd, cmd.turn);
    }
    if (cmd.type === "connectorTurn") {
      if (cmd.turn === undefined) {
        if (cmd !== doc.commands.at(-1) || cmd.pin !== undefined)
          throw Error("Choose a second roll before applying the cut.");
        return connectorTurn(state, cmd);
      }
      state = adopt(state, tryConnectorTurn(state, cmd, cmd.turn), cmd.pin);
      continue;
    }
    if (cmd.type === "fixedTurn") {
      const minimum = cmd.minimum === undefined ? 0.25 : cmd.minimum;
      if (cmd.turn === undefined) {
        if (cmd !== doc.commands.at(-1) || cmd.pin !== undefined)
          throw Error("Choose a second roll before applying.");
        return fixedTurn(state, minimum, cmd.limits, cmd.error);
      }
      const fit = tryFixedTurn(state, minimum, cmd.limits, cmd.error, cmd.turn);
      state = adopt(state, fit.pose, cmd.pin);
      continue;
    }
    if (cmd.type === "fallError" || cmd.type === "fallRange") {
      if (cmd !== doc.commands.at(-1))
        throw Error("Request roll error analysis last.");
      return (cmd.type === "fallRange" ? fallRange : fallError)(
        state,
        cmd.minimum === undefined ? 0.25 : cmd.minimum,
        cmd.first,
        cmd.second,
        cmd.limits,
      );
    }
    if (cmd.type === "tape") {
      if (cmd !== doc.commands.at(-1))
        throw Error("Request tape comparison last");
      return tape(state, cmd.division, cmd.holdConnector);
    }
    if (
      cmd.type === "fallCoverage" ||
      cmd.type === "fallBand" ||
      cmd.type === "fallAim" ||
      cmd.type === "fallScan"
    ) {
      const minimum = cmd.minimum === undefined ? 0.25 : cmd.minimum;
      const limits = {
        position: cmd.position === undefined ? 1 / 16 : cmd.position,
        direction: cmd.direction === undefined ? 1 : cmd.direction,
      };
      if (cmd.type === "fallCoverage") {
        const r = fallCoverage(
          state,
          minimum,
          limits,
          cmd.budget,
          cmd.resolution,
        );
        if (cmd.turn !== undefined)
          throw Error("Coverage supplies the second roll.");
        if (cmd.roll === undefined) {
          if (cmd !== doc.commands.at(-1) || cmd.pin !== undefined)
            throw Error("Supply a covered first roll to apply.");
          return r;
        }
        state = adopt(state, coveredPair(state, r, cmd.roll).pose, cmd.pin);
        continue;
      }
      if (cmd.type === "fallBand") {
        const band = fallBand(state, minimum, limits, cmd.turn);
        if (cmd.roll === undefined) {
          if (cmd !== doc.commands.at(-1) || cmd.pin !== undefined)
            throw Error("Supply a first roll to apply.");
          return band;
        }
        if (
          !band.intervals.some(
            ([a, b]) => cmd.roll >= a - 1e-10 && cmd.roll <= b + 1e-10,
          )
        )
          throw Error("Choose a first roll inside the band.");
        state = adopt(
          state,
          matchedPair(state, minimum, limits, cmd.roll, cmd.turn).pose,
          cmd.pin,
        );
        continue;
      }
      if (cmd.type === "fallScan") {
        const scan = fallScan(state, minimum, limits);
        if (cmd.recovered !== undefined) {
          if (
            cmd.recovered !== true ||
            cmd.rank !== undefined ||
            cmd.roll !== undefined ||
            cmd.turn !== undefined
          )
            throw Error("Choose only the recovered pair.");
          if (!scan.recovery.best) throw Error("No recovered pair to apply.");
          state = adopt(state, scan.recovery.best.pose, cmd.pin);
          continue;
        }
        if (cmd.rank !== undefined && cmd.roll !== undefined)
          throw Error("Choose rank or an exact roll.");
        if (
          cmd.rank !== undefined &&
          (!Number.isInteger(cmd.rank) || !scan.rows[cmd.rank - 1])
        )
          throw Error("Choose a sampled match starting at 1.");
        const roll =
          cmd.rank === undefined ? cmd.roll : scan.rows[cmd.rank - 1].roll;
        if (cmd.turn === undefined) {
          if (cmd !== doc.commands.at(-1))
            throw Error("Supply a second turn first.");
          return {
            ...scan,
            probe:
              roll === undefined
                ? undefined
                : matchedProbe(state, minimum, limits, roll),
          };
        }
        state = adopt(
          state,
          matchedPair(state, minimum, limits, roll, cmd.turn).pose,
          cmd.pin,
        );
        continue;
      }
      if (cmd.turn === undefined) {
        if (cmd !== doc.commands.at(-1))
          throw Error("Choose a second turn first.");
        return fallAim(state, minimum, limits);
      }
      state = adopt(
        state,
        tryFallAim(state, minimum, limits, cmd.turn).pose,
        cmd.pin,
      );
      continue;
    }
    if (cmd.type === "fallMap") {
      const minimum = cmd.minimum === undefined ? 0.25 : cmd.minimum;
      const map = fallMap(state, minimum);
      if (cmd.turn === undefined) {
        if (cmd !== doc.commands.at(-1))
          throw Error("Choose both rolls first.");
        return {
          ...map,
          row:
            cmd.roll === undefined
              ? undefined
              : fallRow(state, minimum, cmd.roll),
        };
      }
      const trial = fallPair(state, minimum, cmd.roll, cmd.turn);
      state = adopt(state, trial.pose, cmd.pin);
      continue;
    }
    if (cmd.type === "fallTurns") {
      if (cmd.turn === undefined) {
        if (cmd !== doc.commands.at(-1))
          throw Error("Choose a second roll first.");
        return fallTurns(state, cmd.minimum);
      }
      const trial = tryFall(
        state,
        cmd.minimum === undefined ? 0.25 : cmd.minimum,
        cmd.turn,
      );
      state = adopt(state, trial.pose, cmd.pin);
      continue;
    }
    if (cmd.type === "wrapSheet") {
      if (cmd !== doc.commands.at(-1)) throw Error("Request wrap sheet last.");
      return wrapSheet(state, cmd.lead, cmd.connector);
    }
    if (cmd.type === "wrapPairs") {
      if (cmd.target !== undefined && cmd.target !== "saved")
        throw Error("Omit target or use saved.");
      const end = cmd.target === "saved" ? recall(state) : targetAt(state.pose);
      const report = wrapPairs(
        state,
        end,
        cmd.lead,
        cmd.connector,
        cmd.division,
        cmd.position,
        cmd.direction,
      );
      if (cmd.rank === undefined) {
        if (cmd !== doc.commands.at(-1))
          throw Error("Choose a wrap pair first.");
        return report;
      }
      const choice = report.choices[cmd.rank - 1];
      if (!Number.isInteger(cmd.rank) || !choice)
        throw Error("Choose a verified wrap pair.");
      state = adopt(state, choice.pose, cmd.pin);
      continue;
    }
    if (cmd.type === "wrap") {
      if (cmd !== doc.commands.at(-1)) throw Error("Request wrap last.");
      return {
        first: wrapMark(state, "first", cmd.lead, cmd.division),
        second: wrapMark(state, "last", cmd.connector, cmd.division),
      };
    }
    if (cmd.type === "clocking") {
      if (cmd !== doc.commands.at(-1)) throw Error("Request clocking last.");
      return {
        instructions: clockSheet(state),
        first: clocking(state, "first"),
        second: clocking(state, "last"),
      };
    }
    if (cmd.type === "placePiece") {
      state = placePiece(state, cmd);
      continue;
    }
    if (cmd.type === "nearestPiece") {
      if (cmd !== doc.commands.at(-1)) throw Error("Request nearestPiece last.");
      return nearestPiece(state, cmd.division);
    }
    if (cmd.type === "tryPiece") {
      if (cmd !== doc.commands.at(-1)) throw Error("Request tryPiece last.");
      return tryPiece(state, cmd.part, cmd.cut);
    }
    if (cmd.type === "sockets") {
      if (cmd !== doc.commands.at(-1)) throw Error("Request sockets last.");
      return socketReport(state);
    }
    if (cmd.type === "cuts") {
      if (cmd !== doc.commands.at(-1)) throw Error("Request cuts last");
      return cutPlan(state);
    }
    if (cmd.type === "forget") {
      state = forget(state);
      continue;
    }
    if (cmd.type === "remember" && cmd.target === undefined) {
      state = remember(state, targetAt(state.pose));
      continue;
    }
    if (cmd.type === "place" && cmd.change && typeof cmd.change === "object") {
      if (Object.keys(cmd.change).some((k) => !Object.hasOwn(state.pose, k)))
        throw Error("Unknown placement field");
      state = apply(state, cmd);
    } else if (
      cmd.type === "lock" &&
      parts.includes(cmd.part) &&
      cmd.state === "pin"
    ) {
      state = apply(state, cmd);
    } else if (
      (cmd.type === "compareErrors" ||
        cmd.type === "sawRange" ||
        cmd.type === "saw" ||
        cmd.type === "markedCuts" ||
        cmd.type === "setting" ||
        cmd.type === "marks" ||
        cmd.type === "boundRolls" ||
        cmd.type === "pairMap" ||
        cmd.type === "aim" ||
        cmd.type === "solve" ||
        cmd.type === "remember" ||
        cmd.type === "fitStock" ||
        cmd.type === "findCut" ||
        cmd.type === "alignCut" ||
        cmd.type === "headings" ||
        cmd.type === "refine" ||
        cmd.type === "improve" ||
        cmd.type === "comparePlacement" ||
        cmd.type === "threeFamilies" ||
        cmd.type === "threeRanges" ||
        cmd.type === "threeCuts" ||
        cmd.type === "exitMarks" ||
        cmd.type === "exitFamilies" ||
        cmd.type === "fixedExit" ||
        cmd.type === "compare" ||
        cmd.type === "slide" ||
        cmd.type === "ends") &&
      (cmd.target === "saved" ||
        (Array.isArray(cmd.target) &&
          cmd.target.length === 6 &&
          cmd.target.every(Number.isFinite)))
    ) {
      const target =
        cmd.target === "saved" ? recall(state) : targetFrom(cmd.target);
      if (cmd.type === "comparePlacement") {
        if (
          cmd !== doc.commands.at(-1) ||
          cmd.pin !== undefined ||
          cmd.applyHeading !== undefined
        )
          throw Error("Comparison is read-only. Use threeFamilies to apply.");
        return comparePlacement(
          state,
          target,
          cmd.angle,
          cmd.heading,
          cmd.inletCut,
          cmd.limits,
          cmd.minimum,
        );
      }
      if (cmd.type === "threeFamilies") {
        if (cmd.applyHeading === undefined) {
          if (
            cmd !== doc.commands.at(-1) ||
            cmd.pin !== undefined ||
            cmd.inletCut !== undefined ||
            cmd.angle !== undefined
          )
            throw Error(
              "Choose a verified family and heading before continuing.",
            );
          return threeFamilies(state, target, cmd.limits, cmd.minimum);
        }
        state = useThreeFamily(
          state,
          target,
          cmd.angle,
          cmd.applyHeading,
          cmd.pin,
          cmd.inletCut,
          cmd.limits,
          cmd.minimum,
        );
        continue;
      }
      if (cmd.type === "threeRanges") {
        if (
          cmd !== doc.commands.at(-1) ||
          cmd.pin !== undefined ||
          cmd.applyHeading !== undefined
        )
          throw Error("Use threeCuts to adopt a verified heading.");
        return threeRanges(state, target, cmd.limits, cmd.minimum);
      }
      if (cmd.type === "threeCuts") {
        if (cmd.applyHeading === undefined) {
          if (
            cmd !== doc.commands.at(-1) ||
            cmd.pin !== undefined ||
            cmd.inletCut !== undefined
          )
            throw Error("Choose a verified heading before continuing.");
          return threeCuts(
            state,
            target,
            cmd.step,
            cmd.probes,
            cmd.limits,
            cmd.minimum,
          );
        }
        state = useThreeCuts(
          state,
          target,
          cmd.applyHeading,
          cmd.pin,
          cmd.inletCut,
          cmd.limits,
          cmd.minimum,
        );
        continue;
      }
      if (cmd.type === "exitMarks") {
        const { path, maxInlet, maxConnector, tolerance } = cmd;
        const limits = { maxInlet, maxConnector, tolerance };
        if (cmd.apply !== true) {
          if (cmd !== doc.commands.at(-1) || cmd.pin !== undefined)
            throw Error(
              "Opt into the tape result before pinning or continuing.",
            );
          return exitMarks(state, target, path, limits);
        }
        state = useExitMarks(state, target, path, limits, cmd.pin);
        continue;
      }
      if (cmd.type === "fixedExit" || cmd.type === "exitFamilies") {
        const both = cmd.type === "exitFamilies";
        if (cmd.rank === undefined) {
          if (cmd !== doc.commands.at(-1) || cmd.pin !== undefined)
            throw Error("Choose a verified placement before continuing.");
          return both ? exitFamilies(state, target) : fixedExit(state, target);
        }
        state = (both ? useExitFamily : useFixedExit)(
          state,
          target,
          cmd.rank,
          cmd.pin,
        );
        continue;
      }
      if (cmd.type === "compareErrors") {
        const result = compareErrors(
          state,
          target,
          cmd.position,
          cmd.direction,
          cmd.step,
          cmd.division,
          cmd.holdConnector,
          cmd.error,
          cmd.first,
          cmd.second,
          cmd.limit,
          cmd.budget,
        );
        if (cmd.rank === undefined) {
          if (cmd !== doc.commands.at(-1))
            throw Error("Select a tested plan to continue.");
          return result;
        }
        const c = result.choices[cmd.rank - 1];
        if (!c || !Number.isInteger(cmd.rank) || c.status !== "covered")
          throw Error("Choose a covered plan.");
        state = apply(state, { type: "place", change: c.pose });
        continue;
      }
      if (cmd.type === "sawRange") {
        if (cmd !== doc.commands.at(-1))
          throw Error("Use sawRange as the final command.");
        return sawRange(
          state,
          target,
          cmd.holdConnector,
          cmd.position,
          cmd.direction,
          cmd.first,
          cmd.second,
          cmd.cap,
          cmd.checks,
          cmd.budget,
        );
      }
      if (cmd.type === "saw") {
        if (cmd !== doc.commands.at(-1))
          throw Error("Use saw as the last command.");
        return saw(
          state,
          target,
          cmd.error,
          cmd.holdConnector,
          cmd.position,
          cmd.direction,
          cmd.first,
          cmd.second,
          cmd.budget,
        );
      }
      if (cmd.type === "markedCuts") {
        const result = markedCuts(
          state,
          target,
          cmd.position,
          cmd.direction,
          cmd.step,
          cmd.division,
          cmd.holdConnector,
        );
        if (cmd.rank === undefined) {
          if (cmd !== doc.commands.at(-1))
            throw Error("Choose a cut set first.");
          return result;
        }
        const c = result.choices[cmd.rank - 1];
        if (!c || !Number.isInteger(cmd.rank))
          throw Error("Choose a listed cut set.");
        state = apply(state, { type: "place", change: c.pose });
        continue;
      }
      if (cmd.type === "setting") {
        if (cmd !== doc.commands.at(-1))
          throw Error("Use setting as the last command.");
        return setting(
          state,
          target,
          cmd.position,
          cmd.direction,
          cmd.first,
          cmd.second,
          cmd.budget,
        );
      }
      if (cmd.type === "marks") {
        const result = markedPairs(
          state,
          target,
          cmd.position,
          cmd.direction,
          cmd.step,
        );
        if (cmd.rank === undefined) {
          if (cmd !== doc.commands.at(-1))
            throw Error("Select a marked pair first.");
          return result;
        }
        const c = result.choices[cmd.rank - 1];
        if (!c || !Number.isInteger(cmd.rank))
          throw Error("Select an available marked pair.");
        const fit = choosePair(
          state,
          target,
          c.roll,
          cmd.position,
          cmd.direction,
          c.rank,
          c.turn,
        );
        state = apply(state, { type: "place", change: fit.pose });
        continue;
      }
      if (cmd.type === "boundRolls") {
        if (cmd !== doc.commands.at(-1))
          throw Error("Use pairMap with a selected first roll to continue.");
        return boundRolls(
          state,
          target,
          cmd.position,
          cmd.direction,
          cmd.budget,
          cmd.resolution,
        );
      }
      if (cmd.type === "pairMap") {
        if (cmd.rank === undefined) {
          if (cmd !== doc.commands.at(-1))
            throw Error("Select a verified roll pair first");
          return cmd.roll === undefined
            ? pairMap(state, target, cmd.position, cmd.direction, cmd.step)
            : pairAt(state, target, cmd.roll, cmd.position, cmd.direction);
        }
        const roll =
          cmd.roll === undefined
            ? pairMap(state, target, cmd.position, cmd.direction, cmd.step)
                .recommended?.roll
            : cmd.roll;
        if (roll === undefined) throw Error("No verified first roll.");
        const result = choosePair(
          state,
          target,
          roll,
          cmd.position,
          cmd.direction,
          cmd.rank,
          cmd.angle,
        );
        state = apply(state, { type: "place", change: result.pose });
        continue;
      }
      if (cmd.type === "aim") {
        const r = aim(state, target, cmd.position, cmd.direction);
        if (cmd.rank === undefined) {
          if (cmd !== doc.commands.at(-1))
            throw Error("Select a joint window before continuing");
          return r;
        }
        const result = chooseAim(state, target, r, cmd.rank, cmd.angle);
        state = apply(state, { type: "place", change: result.pose });
        continue;
      }
      if (cmd.type === "remember") {
        state = remember(state, target);
        continue;
      }
      if (
        cmd.type === "fitStock" ||
        cmd.type === "findCut" ||
        cmd.type === "alignCut" ||
        cmd.type === "headings" ||
        cmd.type === "refine" ||
        cmd.type === "improve"
      ) {
        const report =
          cmd.type === "fitStock"
            ? fitStock(state, target, cmd.cut)
            : cmd.type === "findCut"
              ? compareStock(state, target, cmd.stock)
              : cmd.type === "alignCut"
                ? alignCut(state, target, cmd.cut)
                : cmd.type === "improve"
                  ? improve(
                      state,
                      target,
                      refine(state, target, cmd.step, cmd.budget),
                    )
                  : cmd.type === "refine"
                    ? refine(state, target, cmd.step, cmd.budget)
                    : headings(state, target, cmd.step);
        if (cmd.rank === undefined) {
          if (cmd !== doc.commands.at(-1))
            throw Error("Choose a heading rank before continuing");
          return report;
        }
        if (!Number.isInteger(cmd.rank) || !report.choices[cmd.rank - 1])
          throw Error("Choose a listed heading rank, starting at 1");
        let choice = report.choices[cmd.rank - 1];
        if (cmd.type === "fitStock" && cmd.station !== undefined) {
          const moved = moveLink(state, target, choice, cmd.station);
          if ("reason" in moved) throw Error(moved.reason);
          choice = moved;
        }
        state = adopt(state, choice.pose, cmd.pin);
        continue;
      }
      if (
        cmd.type === "compare" ||
        cmd.type === "slide" ||
        cmd.type === "ends"
      ) {
        const options =
          cmd.type === "ends"
            ? ([45, 22.5] as const).map((a) =>
                fitEnds(state, target, a, cmd.station),
              )
            : cmd.type === "slide"
              ? ([45, 22.5] as const).map((a) =>
                  slide(state, target, a, cmd.station),
                )
              : compare(state, target);
        if (cmd.select === undefined) {
          if (cmd !== doc.commands.at(-1))
            throw Error("Select a bend pair before continuing");
          return options;
        }
        const choice = options.find((r) => r.angle === cmd.select);
        if (!choice || "reason" in choice)
          throw Error(choice?.reason ?? "Select 45 or 22.5");
        state = adopt(state, choice.pose, cmd.pin);
      } else state = apply(state, { type: "solve", target });
    } else
      throw Error(
        "Replay accepts placement, pin, remember, forget, cuts, land, segment, rolls, trapCut, compare, slide, ends, headings, refine, improve and solve commands only",
      );
  }
  return state;
}
try {
  const result = run(process.argv[2]);
  console.log(
    typeof result === "string" ? result : JSON.stringify(result, null, 2),
  );
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
}
