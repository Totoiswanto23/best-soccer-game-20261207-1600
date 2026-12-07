// The screenshot scenes behind ?shot=start|play|action|end. Each one plays the real
// rules forward from a fresh world, steered by the game's own AI on both sides (the
// same brains a match uses), so the frame is what a real game looks like and the same
// seed always gives the same frame.
import { FIELD, PITCH, STEP } from './config.js';
import { EVENT_GOAL, EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 0;
const PLAY_CAP_SECONDS = 60;
const ACTION_CAP_SECONDS = 90;
const END_CAP_SECONDS = 150;

/** True while a pass is travelling to its receiver. */
function passInFlight(state) {
  const ball = state.ball;
  if (ball.owner !== null || ball.passTarget === null) return false;
  return Math.hypot(ball.vx, ball.vy) > 300;
}

/** True while a shot is flying at a goal, close enough to see the keeper react. */
function shotOnGoal(state) {
  const ball = state.ball;
  if (!ball.shot || ball.owner !== null) return false;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed < 500) return false;
  const toRight = ball.vx > 0;
  const lineX = toRight ? PITCH.x + PITCH.width : PITCH.x;
  const distToLine = Math.abs(ball.x - lineX);
  // Close enough that the keeper has already left their line: the dive triggers
  // at 290 px, so at 200 px they are visibly mid-dive, not still standing.
  return distToLine < 200;
}

/** A scripted shot on goal, used only if the autopilot never shoots in 90 seconds:
// the home forward takes it from the edge of the box and the keeper dives. */
function scriptedShot(world) {
  world.reset();
  const shooter = world.state.players[3];
  shooter.x = 1000;
  shooter.y = 215;
  shooter.facingX = 1;
  shooter.facingY = 0;
  world.debugGiveBall(3);
  world.step(STEP, {
    ax: 0, ay: 0, sprint: false, pass: false,
    shootReleased: true, charge: 0.9,
    aimX: PITCH.x + PITCH.width, aimY: 205,
  });
  for (let i = 0; i < 15; i += 1) world.step(STEP, null);
}

/**
 * Set `world` to the named scene (start, play, action or end; any other name is start)
 * and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'action' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, null);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    for (let i = 0; i < PLAY_CAP_SECONDS / STEP; i += 1) {
      world.step(STEP, null);
      if (world.state.elapsed > 8 && passInFlight(world.state)) break;
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'action') {
    let found = false;
    for (let i = 0; i < ACTION_CAP_SECONDS / STEP; i += 1) {
      world.step(STEP, null);
      if (shotOnGoal(world.state)) { found = true; break; }
    }
    if (!found) scriptedShot(world);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  // end: a whole match, autopilot against autopilot, until the final whistle.
  for (let i = 0; i < END_CAP_SECONDS / STEP; i += 1) {
    if (world.step(STEP, null) & EVENT_OVER) break;
  }
  return { screen: world.state.phase === 'over' ? SCREEN_OVER : SCREEN_PLAY, best: 0 };
}
