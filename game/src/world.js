// Harbor Derby — the rules and state, with no drawing and no browser in it: the pitch,
// the ball's physics, possession, passing, shooting, stamina, the keepers, the AI of
// both teams, the clock and the goals. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react (sound, banner) without the world
// knowing about screens or sound. Nothing here calls Math.random: chance comes from
// the seeded random passed to createWorld, so a seed replays the same match.
import {
  BALL, BOX, CELEBRATION_SECONDS, CENTER_CIRCLE, CORNER_ARC, CROWD_COUNT, FIELD,
  FORMATION, GOAL, KEEPER, MATCH_SECONDS, PALETTE, PASS, PENALTY_SPOT, PITCH,
  PLAYER, SHOT, SIX_YARD, STEP, TEAMS,
} from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_PASS = 2;
export const EVENT_SHOT = 4;
export const EVENT_SAVE = 8;
export const EVENT_OVER = 16;
export const EVENT_KICKOFF = 32;
export const EVENT_POST = 64;

const HOME = 'home';
const AWAY = 'away';
const GOAL_TOP = FIELD.height / 2 - GOAL.halfHeight;
const GOAL_BOTTOM = FIELD.height / 2 + GOAL.halfHeight;
const LEFT_LINE = PITCH.x;
const RIGHT_LINE = PITCH.x + PITCH.width;
const CROWD_COLORS = ['#64748b', '#94a3b8', '#cbd5e1', '#14b8a6', '#f59e0b', '#f8fafc', '#38bdf8'];

function clamp(value, min, max) {
  return value < min ? min : value > max ? value : value;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Where a team's goal is: the line the other team attacks. */
function goalLineX(team) {
  return team === HOME ? LEFT_LINE : RIGHT_LINE;
}

export function createWorld(random) {
  const players = [];
  for (let teamIndex = 0; teamIndex < 2; teamIndex += 1) {
    const team = teamIndex === 0 ? HOME : AWAY;
    for (let i = 0; i < 5; i += 1) {
      players.push({
        team, index: teamIndex * 5 + i, role: FORMATION[i].role,
        number: TEAMS[team].numbers[i],
        x: 0, y: 0, vx: 0, vy: 0, dvx: 0, dvy: 0, facingX: TEAMS[team].attacks, facingY: 0,
        stamina: 100, sprinting: false, shield: 0, tackleTimer: 0,
        diveTimer: 0, diveX: 0, diveY: 0, passTimer: 1 + random() * 2,
        anchorX: 0, anchorY: 0, jumpPhase: random() * Math.PI * 2,
      });
    }
  }

  const ball = {
    x: FIELD.width / 2, y: FIELD.height / 2, z: 0, vx: 0, vy: 0, vz: 0,
    owner: null, passTarget: null, shot: false, trail: [],
  };

  const crowd = [];
  for (let i = 0; i < CROWD_COUNT; i += 1) {
    crowd.push({
      x: 16 + random() * (FIELD.width - 32),
      y: i % 2 === 0 ? 6 + random() * 42 : FIELD.height - 48 + random() * 42,
      color: CROWD_COLORS[Math.floor(random() * CROWD_COLORS.length)],
      phase: random() * Math.PI * 2,
    });
  }

  const state = {
    players, ball, crowd,
    scoreHome: 0, scoreAway: 0,
    timeLeft: MATCH_SECONDS, elapsed: 0,
    phase: 'play', celebrateTimer: 0, celebrateTeam: null,
    controlledIndex: 4, excitement: 0,
    stats: { passes: 0, shots: 0, saves: 0, steals: 0 },
    seed: 0,
  };

  /** Formation anchor for a player, in pitch coordinates. */
  function anchorOf(player) {
    const f = FORMATION[player.index % 5];
    const fx = player.team === HOME ? f.x : 1 - f.x;
    return { x: PITCH.x + fx * PITCH.width, y: PITCH.y + f.y * PITCH.height };
  }

  /** Kickoff spots: the forwards straddle the centre spot, everyone else in shape. */
  function kickoffSpots() {
    const spots = players.map((p) => anchorOf(p));
    // Home #9 (index 4) takes the kickoff, just left of the ball; away #10 waits opposite.
    spots[4] = { x: FIELD.width / 2 - 26, y: FIELD.height / 2 };
    spots[3] = { x: FIELD.width / 2 - 90, y: FIELD.height / 2 - 70 };
    spots[9] = { x: FIELD.width / 2 + 60, y: FIELD.height / 2 + 40 };
    spots[8] = { x: FIELD.width / 2 + 110, y: FIELD.height / 2 - 60 };
    return spots;
  }

  function resetPositions(kickoffOwner) {
    const spots = kickoffSpots();
    for (let i = 0; i < players.length; i += 1) {
      const p = players[i];
      const a = anchorOf(p);
      p.anchorX = a.x; p.anchorY = a.y;
      p.x = spots[i].x; p.y = spots[i].y;
      p.vx = 0; p.vy = 0; p.dvx = 0; p.dvy = 0; p.stamina = 100; p.shield = 0; p.tackleTimer = 0;
      p.diveTimer = 0; p.passTimer = 1 + random() * 2;
      p.facingX = TEAMS[p.team].attacks; p.facingY = 0;
    }
    ball.x = FIELD.width / 2; ball.y = FIELD.height / 2; ball.z = 0;
    ball.vx = 0; ball.vy = 0; ball.vz = 0;
    ball.owner = kickoffOwner; ball.passTarget = null; ball.shot = false;
    ball.trail.length = 0;
    // The human always drives a Heron: when the Rovers restart, control stays
    // with the home kickoff taker (index 4) instead of following the ball to
    // the away taker — otherwise the human would steer the other team.
    state.controlledIndex = kickoffOwner === null || kickoffOwner.team !== HOME ? 4 : kickoffOwner.index;
  }

  function reset() {
    state.scoreHome = 0; state.scoreAway = 0;
    state.timeLeft = MATCH_SECONDS; state.elapsed = 0;
    state.phase = 'play'; state.celebrateTimer = 0; state.celebrateTeam = null;
    state.excitement = 0;
    state.stats = { passes: 0, shots: 0, saves: 0, steals: 0 };
    resetPositions(players[4]);
  }

  function kickoffAfterGoal(scoringTeam) {
    // The team that conceded restarts with the ball.
    const restartOwner = scoringTeam === HOME ? players[9] : players[4];
    resetPositions(restartOwner);
    state.phase = 'play';
    state.celebrateTimer = 0;
    state.celebrateTeam = null;
    return EVENT_KICKOFF;
  }

  /** Move a player toward (tx, ty) at up to `speed`, with a soft arrival — unless
   * `arrive` is false, for a presser who wants contact, not a polite stop.
   * Sets the DESIRED velocity only: the actual velocity chases it at PLAYER.accel,
   * so turns have weight and a presser overshoots a veering carrier. Positions are
   * integrated for everyone at once after every brain has run, so no team chases a
   * position the other has already left. */
  function steer(player, tx, ty, speed, dt, arrive = true) {
    const dx = tx - player.x;
    const dy = ty - player.y;
    const d = Math.hypot(dx, dy);
    if (d < 2) { player.dvx = 0; player.dvy = 0; return; }
    const want = arrive ? speed * Math.min(1, d / 48) : speed;
    player.dvx = (dx / d) * want;
    player.dvy = (dy / d) * want;
    player.facingX = dx / d;
    player.facingY = dy / d;
  }

  /** Integrate every player's velocity for one step, keeping them on the pitch. */
  function integrate(dt) {
    for (const p of players) {
      const maxDelta = PLAYER.accel * dt;
      p.vx += clamp(p.dvx - p.vx, -maxDelta, maxDelta);
      p.vy += clamp(p.dvy - p.vy, -maxDelta, maxDelta);
      p.x = clamp(p.x + p.vx * dt, PITCH.x + PLAYER.radius, RIGHT_LINE - PLAYER.radius);
      p.y = clamp(p.y + p.vy * dt, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
    }
  }

  function speedOf(player, sprinting) {
    let speed = sprinting ? PLAYER.sprintSpeed : PLAYER.baseSpeed;
    if (player.stamina < PLAYER.tiredBelow) speed *= PLAYER.tiredFactor;
    return speed;
  }

  function spendStamina(player, sprinting, dt) {
    player.sprinting = sprinting;
    if (sprinting) player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
    else player.stamina = Math.min(100, player.stamina + PLAYER.staminaRegen * dt);
  }

  function teamHasBall(team) {
    return ball.owner !== null && ball.owner.team === team;
  }

  /** The AI carrier's pass/shot is QUEUED, not applied at once: every brain in a
   * step must decide from the same snapshot, so the team whose carrier thinks
   * first cannot change the ball under the other team's feet. */
  let pendingAction = null;
  function queuePass(player, target) {
    if (!pendingAction) pendingAction = { kind: 'pass', from: player, target };
    return 0;
  }
  function queueShoot(player, power, aimX, aimY) {
    if (!pendingAction) pendingAction = { kind: 'shoot', from: player, power, aimX, aimY };
    return 0;
  }

  /** The best pass target for `from`, leading the receiver down the aim direction. */
  function pickReceiver(from, aimX, aimY) {
    let best = null;
    let bestScore = -Infinity;
    const aimLen = Math.hypot(aimX, aimY) || 1;
    const ax = aimX / aimLen;
    const ay = aimY / aimLen;
    for (const mate of players) {
      if (mate.team !== from.team || mate === from) continue;
      const dx = mate.x - from.x;
      const dy = mate.y - from.y;
      const d = Math.hypot(dx, dy) || 1;
      const align = (dx / d) * ax + (dy / d) * ay;
      const forward = (dx / d) * TEAMS[from.team].attacks;
      const score = align * 2 + forward * 1.0 - d / 900;
      if (score > bestScore) { bestScore = score; best = mate; }
    }
    // Always a receiver: a backwards pass to a defender is a real option when
    // nobody is ahead (kickoff, a crowded box), and the alignment weight already
    // prefers the teammate in front whenever one is there.
    return best;
  }

  function doPass(from, target) {
    // Intercept, not a guess: solve for the time T where the ball, travelling at
    // its pass speed, meets the receiver — |target + vel*T - ball| = speed*T.
    // A fixed lead overshoots short passes (the ball arrives long before the
    // receiver does) and every pass would fly past its man. A small seeded error
    // across the pass line remains, so a defender in the lane can intercept it.
    const rx = target.x - ball.x;
    const ry = target.y - ball.y;
    const d0 = Math.hypot(rx, ry) || 1;
    const speed = clamp(d0 * 1.9, PASS.minSpeed, PASS.maxSpeed);
    const vx = target.vx;
    const vy = target.vy;
    const a = vx * vx + vy * vy - speed * speed;
    const b = 2 * (rx * vx + ry * vy);
    const c = rx * rx + ry * ry;
    let flight = d0 / speed;
    if (Math.abs(a) > 1e-6) {
      const disc = b * b - 4 * a * c;
      if (disc >= 0) {
        const root = Math.sqrt(disc);
        const candidates = [(-b + root) / (2 * a), (-b - root) / (2 * a)]
          .filter((t) => t > 0)
          .sort((x, y) => x - y);
        if (candidates.length > 0) flight = candidates[0];
      }
    } else if (b !== 0) {
      const t = -c / b;
      if (t > 0) flight = t;
    }
    flight = clamp(flight, 0.05, 1.2);
    const err = (random() - 0.5) * 30;
    const tx = target.x + vx * flight + (-ry / d0) * err;
    const ty = target.y + vy * flight + (rx / d0) * err;
    const dx = tx - ball.x;
    const dy = ty - ball.y;
    const d = Math.hypot(dx, dy) || 1;
    ball.owner = null;
    ball.passTarget = target;
    ball.shot = false;
    ball.vx = (dx / d) * speed;
    ball.vy = (dy / d) * speed;
    ball.vz = 0;
    state.stats.passes += 1;
    return EVENT_PASS;
  }

  function doShoot(from, power, aimX, aimY) {
    const dx = aimX - ball.x;
    const dy = aimY - ball.y;
    const d = Math.hypot(dx, dy) || 1;
    const speed = SHOT.minSpeed + power * (SHOT.maxSpeed - SHOT.minSpeed);
    ball.owner = null;
    ball.passTarget = null;
    ball.shot = true;
    ball.vx = (dx / d) * speed;
    ball.vy = (dy / d) * speed;
    ball.vz = SHOT.riseBase + power * SHOT.risePerPower;
    state.stats.shots += 1;
    return EVENT_SHOT;
  }

  function goalMouthY(y) {
    return y > GOAL_TOP && y < GOAL_BOTTOM;
  }

  function goalScored(team) {
    if (team === HOME) state.scoreHome += 1;
    else state.scoreAway += 1;
    state.phase = 'celebrate';
    state.celebrateTimer = CELEBRATION_SECONDS;
    state.celebrateTeam = team;
    state.excitement = 1;
    ball.owner = null;
    ball.passTarget = null;
    ball.shot = false;
    ball.vx = 0; ball.vy = 0; ball.vz = 0;
    return EVENT_GOAL;
  }

  /** The free ball's physics: friction, bounce, posts, the goal line, the keeper's gloves. */
  function stepBall(dt) {
    let events = 0;
    const speed = Math.hypot(ball.vx, ball.vy);
    const decay = Math.exp(-BALL.friction * dt);
    ball.vx *= decay;
    ball.vy *= decay;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (ball.z > 0 || ball.vz !== 0) {
      ball.vz -= BALL.gravity * dt;
      ball.z += ball.vz * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        ball.vz = ball.vz < -90 ? -ball.vz * 0.35 : 0;
      }
    }
    if (speed > 320) {
      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > 10) ball.trail.shift();
    } else if (ball.trail.length > 0) ball.trail.shift();

    // Posts: four steel circles the ball pings off (only below the crossbar).
    if (ball.z < GOAL.crossbarZ) {
      const posts = [
        { x: LEFT_LINE, y: GOAL_TOP }, { x: LEFT_LINE, y: GOAL_BOTTOM },
        { x: RIGHT_LINE, y: GOAL_TOP }, { x: RIGHT_LINE, y: GOAL_BOTTOM },
      ];
      for (const post of posts) {
        const dx = ball.x - post.x;
        const dy = ball.y - post.y;
        const d = Math.hypot(dx, dy);
        const min = GOAL.postRadius + BALL.radius;
        if (d > 0.01 && d < min) {
          const nx = dx / d;
          const ny = dy / d;
          const dot = ball.vx * nx + ball.vy * ny;
          if (dot < 0) {
            ball.vx -= 2 * dot * nx;
            ball.vy -= 2 * dot * ny;
            ball.vx *= 0.7; ball.vy *= 0.7;
            events |= EVENT_POST;
          }
          ball.x = post.x + nx * min;
          ball.y = post.y + ny * min;
        }
      }
    }

    // The goal line: inside the mouth and under the bar it is a goal. A ball over the
    // bar sails into the net's depth and meets the back board; outside the mouth the
    // ball bounces off the boards behind the goal.
    const inMouth = goalMouthY(ball.y);
    if (ball.x - BALL.radius < LEFT_LINE) {
      if (inMouth && ball.z < GOAL.crossbarZ && ball.vx < 0) return events | goalScored(AWAY);
      if (inMouth && ball.z >= GOAL.crossbarZ) {
        if (ball.x - BALL.radius < LEFT_LINE - GOAL.depth) {
          ball.x = LEFT_LINE - GOAL.depth + BALL.radius;
          if (ball.vx < 0) ball.vx = -ball.vx * 0.55;
        }
      } else {
        ball.x = LEFT_LINE + BALL.radius;
        if (ball.vx < 0) ball.vx = -ball.vx * 0.55;
      }
    } else if (ball.x + BALL.radius > RIGHT_LINE) {
      if (inMouth && ball.z < GOAL.crossbarZ && ball.vx > 0) return events | goalScored(HOME);
      if (inMouth && ball.z >= GOAL.crossbarZ) {
        if (ball.x + BALL.radius > RIGHT_LINE + GOAL.depth) {
          ball.x = RIGHT_LINE + GOAL.depth - BALL.radius;
          if (ball.vx > 0) ball.vx = -ball.vx * 0.55;
        }
      } else {
        ball.x = RIGHT_LINE - BALL.radius;
        if (ball.vx > 0) ball.vx = -ball.vx * 0.55;
      }
    }
    if (ball.y - BALL.radius < PITCH.y) {
      ball.y = PITCH.y + BALL.radius;
      if (ball.vy < 0) ball.vy = -ball.vy * 0.55;
    } else if (ball.y + BALL.radius > PITCH.y + PITCH.height) {
      ball.y = PITCH.y + PITCH.height - BALL.radius;
      if (ball.vy > 0) ball.vy = -ball.vy * 0.55;
    }

    // The keeper's gloves: a fast shot on target inside the save radius is parried.
    // (continue, never break: a shot at the other goal must still reach its keeper.)
    for (const keeper of players) {
      if (keeper.role !== 'GK') continue;
      if (!ball.shot) continue;
      const towardGoal = keeper.team === HOME ? ball.vx < 0 : ball.vx > 0;
      if (!towardGoal) continue;
      const d = dist(ball.x, ball.y, keeper.x, keeper.y);
      if (d < KEEPER.saveRadius + BALL.radius && ball.z < 42) {
        // Parry it back into the field, away from this keeper's own goal: the home
        // keeper guards the left goal, so "away" is to the right, and vice versa.
        const away = keeper.team === HOME ? 1 : -1;
        const gx = goalLineX(keeper.team);
        const spread = (ball.y - FIELD.height / 2) / GOAL.halfHeight;
        ball.vx = away * (240 + random() * 100);
        ball.vy = clamp(spread, -1, 1) * 240 + (random() - 0.5) * 100;
        ball.vz = 150;
        ball.shot = false;
        ball.x = gx + away * (KEEPER.standOff + 8);
        state.stats.saves += 1;
        events |= EVENT_SAVE;
        break;
      }
    }
    return events;
  }

  /** A loose ball is trapped by the nearest player inside the control radius. */
  function tryTrap() {
    if (ball.owner !== null || ball.z > 24) return null;
    const speed = Math.hypot(ball.vx, ball.vy);
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      const radius = ball.passTarget === p ? BALL.receiveRadius : BALL.controlRadius;
      const d = dist(ball.x, ball.y, p.x, p.y);
      const canTrap = ball.passTarget === p ? speed < 520 : speed < BALL.trapSpeed;
      if (canTrap && d < radius && d < bestD) { best = p; bestD = d; }
    }
    if (best === null) return null;
    ball.owner = best;
    ball.passTarget = null;
    ball.shot = false;
    ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.z = 0;
    ball.trail.length = 0;
    best.shield = PLAYER.shieldSeconds;
    if (best.team === HOME) state.controlledIndex = best.index;
    return best;
  }

  /** The carrier dribbles: the ball rides just ahead of their facing. */
  function carryBall(owner) {
    ball.x = owner.x + owner.facingX * 16;
    ball.y = owner.y + owner.facingY * 16;
    ball.z = 0;
    ball.vx = owner.vx;
    ball.vy = owner.vy;
  }

  /** The keeper reads the ball: holds the line, dives at a hard shot on target. */
  function keeperBrain(keeper, dt) {
    const gx = goalLineX(keeper.team);
    // Into the field from this keeper's goal (home guards the left goal, so the
    // field is to the right), and the direction a ball travels to score here.
    const fieldDir = keeper.team === HOME ? 1 : -1;
    const toGoalDir = -fieldDir;
    const ballComing = (ball.vx * toGoalDir > 0) && ball.shot;
    const ballDist = Math.abs(ball.x - gx);
    if (keeper.diveTimer > 0) {
      keeper.diveTimer -= dt;
      steer(keeper, keeper.diveX, keeper.diveY, KEEPER.diveSpeed, dt);
      return;
    }
    if (ballComing && Math.hypot(ball.vx, ball.vy) > KEEPER.triggerSpeed && ballDist < KEEPER.triggerDistance) {
      // Dive at where the ball will cross the line — with a keeper's guess in it,
      // so a well-placed shot to the corner can still beat them.
      const timeToLine = ballDist / Math.max(1, Math.abs(ball.vx));
      const crossY = clamp(ball.y + ball.vy * timeToLine + (random() - 0.5) * 90, GOAL_TOP - 20, GOAL_BOTTOM + 20);
      keeper.diveX = gx + fieldDir * 10;
      keeper.diveY = crossY;
      keeper.diveTimer = KEEPER.diveSeconds;
      steer(keeper, keeper.diveX, keeper.diveY, KEEPER.diveSpeed, dt);
      return;
    }
    const holdX = gx + fieldDir * KEEPER.standOff;
    const holdY = clamp(FIELD.height / 2 + (ball.y - FIELD.height / 2) * 0.3, GOAL_TOP + 6, GOAL_BOTTOM - 6);
    steer(keeper, holdX, holdY, PLAYER.baseSpeed, dt);
  }

  /** An outfield AI player: press, mark, support or make the forward run. */
  function outfieldBrain(player, dt) {
    const mine = teamHasBall(player.team);
    const carrier = ball.owner;
    const attackDir = TEAMS[player.team].attacks;
    let tx = player.anchorX;
    let ty = player.anchorY;
    let sprint = false;

    if (mine && carrier) {
      // In possession: shift the shape toward the ball; a forward runs beyond it.
      tx = player.anchorX + (ball.x - player.anchorX) * 0.35;
      ty = player.anchorY + (ball.y - player.anchorY) * 0.35;
      if (player.role === 'FW') {
        tx = clamp(ball.x + attackDir * 150, PITCH.x + 60, RIGHT_LINE - 60);
        ty = clamp(ball.y + (player.index % 2 === 0 ? -70 : 70), PITCH.y + 30, PITCH.y + PITCH.height - 30);
        sprint = dist(player.x, player.y, tx, ty) > 120;
      }
    } else if (carrier) {
      // Defending: the nearest outfielder presses the carrier; the second-nearest
      // holds a goal-side spot to cut the lane, instead of both chasing the ball.
      const ranked = players
        .filter((p) => p.team === player.team && p.role !== 'GK')
        .sort((a, b) => dist(a.x, a.y, carrier.x, carrier.y) - dist(b.x, b.y, carrier.x, carrier.y));
      if (ranked[0] === player) {
        // Chase where the carrier will be, not where they were: both sides move
        // at once now, so a presser aiming at a stale spot never closes in.
        tx = carrier.x + carrier.vx * 0.03;
        ty = carrier.y + carrier.vy * 0.03;
        // Fast from afar, but slower than the carrier up close: the dribble can
        // shake a presser who arrives too hot, instead of being glued forever.
        const dClose = dist(player.x, player.y, tx, ty);
        const pressSpeed = dClose > 120 ? PLAYER.sprintSpeed : dClose > 40 ? 205 : 195;
        steer(player, tx, ty, pressSpeed, dt, false);
        spendStamina(player, dClose > 120, dt);
        return;
      }
      if (ranked[1] === player) {
        // Goal-side: between the carrier and our own goal, cutting the lane.
        const gx = player.team === HOME ? LEFT_LINE : RIGHT_LINE;
        tx = carrier.x + (gx - carrier.x) * 0.25;
        ty = carrier.y + (FIELD.height / 2 - carrier.y) * 0.25;
      } else {
        tx = player.anchorX + (ball.x - player.anchorX) * 0.2;
        ty = player.anchorY + (ball.y - player.anchorY) * 0.2;
      }
    } else {
      // Loose ball: the two nearest outfielders chase it, so it is recovered
      // quickly instead of rolling around while everyone watches.
      const chasers = players
        .filter((p) => p.team === player.team && p.role !== 'GK')
        .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y))
        .slice(0, 2);
      if (chasers.includes(player)) {
        tx = ball.x; ty = ball.y;
        sprint = dist(player.x, player.y, tx, ty) > 140;
      }
    }

    steer(player, tx, ty, speedOf(player, sprint), dt);
    spendStamina(player, sprint, dt);
  }

  /** The AI ball-carrier (away team only — a home carrier is always player-controlled). */
  function carrierBrain(player, dt) {
    const goalX = player.team === HOME ? RIGHT_LINE : LEFT_LINE;
    const goalY = FIELD.height / 2;
    const dGoal = dist(player.x, player.y, goalX, goalY);
    player.passTimer -= dt;
    const nearestFoe = players
      .filter((p) => p.team !== player.team)
      .sort((a, b) => dist(a.x, a.y, player.x, player.y) - dist(b.x, b.y, player.x, player.y))[0];
    // Pressed hard means a defender is right on the carrier's boots. Even then the
    // carrier only lays it off once they have held the ball a while: a dribble past
    // the press comes first, so moves build instead of pinging from foot to foot.
    const pressedHard = nearestFoe && dist(nearestFoe.x, nearestFoe.y, player.x, player.y) < 20;

    if (dGoal < 360) {
      const aimY = goalY + (random() - 0.5) * (GOAL.halfHeight * 1.7);
      return queueShoot(player, 0.55 + random() * 0.45, goalX, aimY);
    }
    if ((pressedHard && player.passTimer <= 2) || player.passTimer <= 0) {
      player.passTimer = 3.5 + random() * 2.5;
      // Aim at the goal itself: a small (goalY - y) offset, once normalised,
      // tilted the aim up to 31 degrees and made a defender on that side look
      // "more aligned" than the forward on the other side — the kickoff pass
      // kept going backwards to a defender instead of up to the running forward.
      const target = pickReceiver(player, goalX - player.x, goalY - player.y);
      if (target) return queuePass(player, target);
    }
    // Dribble at the goal, veering around a defender standing in the run. The
    // old veer only shifted the target's y by 70 px — about 10 degrees on a
    // 400 px run — so a forward stationed in the kickoff lane was run into
    // head-on and stole the ball on almost every attack. The evade is
    // perpendicular to the goal direction, 130 px to the clear side, and only
    // when the defender is actually in front (ahead > 0.4) and close (< 70 px).
    let evadeX = 0;
    let evadeY = 0;
    const nearestFoeD = nearestFoe ? dist(nearestFoe.x, nearestFoe.y, player.x, player.y) : Infinity;
    if (nearestFoe && nearestFoeD < 70) {
      const toGoalX = goalX - player.x;
      const toGoalY = goalY - player.y;
      const toFoeX = nearestFoe.x - player.x;
      const toFoeY = nearestFoe.y - player.y;
      const gLen = Math.hypot(toGoalX, toGoalY) || 1;
      const ahead = (toGoalX * toFoeX + toGoalY * toFoeY) / (gLen * (nearestFoeD || 1));
      if (ahead > 0.4) {
        const px = -toGoalY / gLen;
        const py = toGoalX / gLen;
        const side = (px * toFoeX + py * toFoeY) > 0 ? -1 : 1;
        evadeX = px * side * 130;
        evadeY = py * side * 130;
      }
    }
    const tx = goalX + evadeX;
    const ty = goalY + (player.y - goalY) * 0.4 + evadeY;
    steer(player, tx, ty, PLAYER.dribbleSpeed, dt);
    spendStamina(player, true, dt);
    return 0;
  }

  /**
   * One fixed step. `control` drives the home player at state.controlledIndex:
   * { ax, ay, sprint, pass, shootReleased, charge, aimX, aimY, passToIndex }.
   * Pass null to let the autopilot drive the home side too (title screen, shots).
   */
  function step(dt, control) {
    let events = 0;
    state.elapsed += dt;
    if (state.excitement > 0) state.excitement = Math.max(0, state.excitement - dt * 0.25);

    if (state.phase === 'celebrate') {
      state.celebrateTimer -= dt;
      if (state.celebrateTimer <= 0) events |= kickoffAfterGoal(state.celebrateTeam);
      return events;
    }
    if (state.phase === 'over') return events;

    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      state.phase = 'over';
      return events | EVENT_OVER;
    }

    // The controlled home player (or the autopilot, when control is null).
    const controlled = players[state.controlledIndex];
    const isKicker = ball.owner === controlled;
    if (control) {
      const moving = control.ax !== 0 || control.ay !== 0;
      const sprint = control.sprint && moving && controlled.stamina > 0;
      const speed = speedOf(controlled, sprint);
      if (moving) {
        const len = Math.hypot(control.ax, control.ay) || 1;
        controlled.dvx = (control.ax / len) * speed;
        controlled.dvy = (control.ay / len) * speed;
        controlled.facingX = control.ax / len;
        controlled.facingY = control.ay / len;
      } else if (ball.owner === null && ball.passTarget === controlled) {
        // Pass assist: a pass to the controlled player must not freeze them in
        // place (the auto-switch hands them control the moment the ball is
        // loose, and a standing receiver watches their own pass sail past).
        // With no input, they run onto the ball instead; any input wins.
        const d = dist(controlled.x, controlled.y, ball.x, ball.y);
        if (d > BALL.receiveRadius) {
          steer(controlled, ball.x, ball.y, speedOf(controlled, d > 140), dt);
        } else {
          controlled.dvx = 0;
          controlled.dvy = 0;
        }
      } else {
        controlled.dvx = 0;
        controlled.dvy = 0;
      }
      spendStamina(controlled, sprint, dt);

      if (isKicker && control.pass) {
        const target = control.passToIndex !== null && control.passToIndex !== undefined
          ? players[control.passToIndex]
          : pickReceiver(controlled, control.aimX - controlled.x, control.aimY - controlled.y);
        if (target && target !== controlled) events |= doPass(controlled, target);
      }
      if (isKicker && control.shootReleased) {
        const aimX = control.aimX !== null && control.aimX !== undefined ? control.aimX : (controlled.team === HOME ? RIGHT_LINE : LEFT_LINE);
        const aimY = control.aimY !== null && control.aimY !== undefined ? control.aimY : FIELD.height / 2;
        events |= doShoot(controlled, clamp(control.charge || 0, 0, 1), aimX, aimY);
      }
    }
    // With no control (title screen, screenshot staging) the controlled player is
    // driven by the same carrier brain as everyone else, in the loop below.

    // Everyone else thinks for themselves (with no control, the controlled player
    // included: carrierBrain drives them through this same loop). The shield ticks
    // down here for everyone, controlled player included, exactly once a step.
    // Every brain reads the ball as it stood when the step began: a carrier's
    // pass or shot is queued and applied only after the loop, so no brain acts
    // on a ball another brain has already moved.
    const ownerAtStart = ball.owner;
    pendingAction = null;
    for (const p of players) {
      if (p.shield > 0) p.shield -= dt;
      if (p === controlled && control) continue;
      if (p.role === 'GK') keeperBrain(p, dt);
      else if (ownerAtStart === p) events |= carrierBrain(p, dt);
      else outfieldBrain(p, dt);
    }
    // The queued carrier action lands now, on the same snapshot it was chosen from.
    if (pendingAction !== null) {
      if (pendingAction.kind === 'pass') events |= doPass(pendingAction.from, pendingAction.target);
      else events |= doShoot(pendingAction.from, pendingAction.power, pendingAction.aimX, pendingAction.aimY);
      pendingAction = null;
    }
    // Every brain has spoken from the same snapshot: now everyone moves at once.
    integrate(dt);

    // The ball: dribbled, or free under physics.
    if (ball.owner !== null) carryBall(ball.owner);
    else events |= stepBall(dt);

    // Tackles: an opponent glued to the carrier wins it.
    if (ball.owner !== null && ball.owner.shield <= 0) {
      const owner = ball.owner;
      for (const foe of players) {
        if (foe.team === owner.team) continue;
        if (dist(foe.x, foe.y, owner.x, owner.y) < PLAYER.tackleRadius) {
          foe.tackleTimer += dt;
          if (foe.tackleTimer >= PLAYER.tackleSeconds) {
            foe.tackleTimer = 0;
            ball.owner = foe;
            foe.shield = PLAYER.shieldSeconds;
            state.stats.steals += 1;
            if (foe.team === HOME) state.controlledIndex = foe.index;
            break;
          }
        } else foe.tackleTimer = Math.max(0, foe.tackleTimer - dt * 2);
      }
    }

    tryTrap();

    // Auto-switch: the controlled Heron is the one nearest a loose ball.
    if (ball.owner === null) {
      const current = players[state.controlledIndex];
      let nearest = current;
      let nearestD = dist(current.x, current.y, ball.x, ball.y);
      for (let i = 0; i < 5; i += 1) {
        const d = dist(players[i].x, players[i].y, ball.x, ball.y);
        if (d < nearestD - 40) { nearest = players[i]; nearestD = d; }
      }
      state.controlledIndex = nearest.index;
    }

    return events;
  }

  reset();

  return {
    state, reset, step,
    /** Test hooks: place the ball, set the clock, force a shot scenario. */
    debugPlaceBall(x, y, vx, vy) {
      ball.owner = null; ball.passTarget = null; ball.shot = false;
      ball.x = x; ball.y = y; ball.z = 0; ball.vx = vx; ball.vy = vy; ball.vz = 0;
      ball.trail.length = 0;
    },
    debugSetTime(seconds) { state.timeLeft = seconds; },
    debugGiveBall(playerIndex) {
      const p = players[playerIndex];
      ball.owner = p; ball.passTarget = null; ball.shot = false;
      ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.z = 0;
      carryBall(p);
      if (p.team === HOME) state.controlledIndex = p.index;
    },
  };
}
