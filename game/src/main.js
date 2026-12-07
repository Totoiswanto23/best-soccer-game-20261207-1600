// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and full time. A shot
// charges while K/X is held and fires on release; a click on a teammate passes to them.
//
// ?seed=N fixes the match. ?shot=start|play|action|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady.
import { BEST_KEY, SHOT, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import {
  createWorld, EVENT_GOAL, EVENT_KICKOFF, EVENT_OVER, EVENT_PASS, EVENT_POST,
  EVENT_SAVE, EVENT_SHOT,
} from './world.js';
import {
  ACTION_CONFIRM, ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, ACTION_RESTART,
  ACTION_SHOOT, createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, { charge: null, muted: audio.muted });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (x, y) => renderer.toField(x, y));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let charge = 0;
  let chargePower = 0;
  let pendingPass = false;
  let pendingPassTo = null;
  let pendingShoot = false;

  // The test hook: the play-test and the soak read the live world through this.
  window.__derby = {
    world,
    get screen() { return screen; },
    get charge() { return charge; },
    audio,
  };

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    charge = 0;
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.whistle(1);
    announce('Kickoff. Harbor Herons against Riverside Rovers.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.whistle(3);
    if (world.state.scoreHome > best) {
      best = world.state.scoreHome;
      saveBest(best);
    }
    announce(`Full time. Herons ${world.state.scoreHome}, Rovers ${world.state.scoreAway}.`);
  }

  function react(events) {
    if (events & EVENT_GOAL) {
      audio.cheer();
      const team = world.state.celebrateTeam === 'home' ? 'Herons' : 'Rovers';
      announce(`Goal! ${team} score. ${world.state.scoreHome} ${world.state.scoreAway}.`);
    }
    if (events & EVENT_KICKOFF) audio.whistle(1);
    if (events & EVENT_PASS) audio.pass();
    if (events & EVENT_SHOT) audio.kick(chargePower);
    if (events & EVENT_SAVE) audio.save();
    if (events & EVENT_POST) audio.post();
    if (events & EVENT_OVER) endGame();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions) audio.unlock();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      startGame();
      return;
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) startGame();
      return;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PASS) { pendingPass = true; pendingPassTo = null; }
      if (actions & ACTION_SHOOT) { pendingShoot = true; chargePower = charge; charge = 0; }
    }
    // A click in play: on a teammate it passes to them, otherwise it aims the shot.
    const click = input.takeClick();
    if (click && screen === SCREEN_PLAY) {
      let mate = null;
      let mateD = Infinity;
      for (const player of world.state.players) {
        if (player.team !== 'home') continue;
        const d = Math.hypot(player.x - click.x, player.y - click.y);
        if (d < 30 && d < mateD) { mate = player; mateD = d; }
      }
      const controlled = world.state.players[world.state.controlledIndex];
      if (mate && mate !== controlled && world.state.ball.owner === controlled) {
        pendingPass = true;
        pendingPassTo = mate.index;
      }
    }
  }

  function buildControl() {
    const controlled = world.state.players[world.state.controlledIndex];
    const dir = input.direction();
    const aim = input.aim;
    const control = {
      ax: dir.x,
      ay: dir.y,
      sprint: input.sprint,
      pass: pendingPass,
      shootReleased: pendingShoot,
      charge: chargePower,
      aimX: aim !== null ? aim.x : controlled.x + controlled.facingX * 320,
      aimY: aim !== null ? aim.y : controlled.y + controlled.facingY * 320,
      passToIndex: pendingPassTo,
    };
    pendingPass = false;
    pendingPassTo = null;
    pendingShoot = false;
    return control;
  }

  function step() {
    // The shot charges while K/X is held and the controlled Heron has the ball.
    const controlled = world.state.players[world.state.controlledIndex];
    if (input.shootHeld && world.state.ball.owner === controlled && screen === SCREEN_PLAY) {
      charge = Math.min(1, charge + STEP / SHOT.chargeSeconds);
    } else if (!input.shootHeld) {
      charge = 0;
    }
    const events = world.step(STEP, screen === SCREEN_PLAY ? buildControl() : null);
    react(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const frameDt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE) {
      // The title is a live derby: both sides play themselves behind the panel.
      accumulator += frameDt;
      while (accumulator >= STEP) {
        world.step(STEP, null);
        accumulator -= STEP;
      }
    } else if (screen === SCREEN_PLAY) {
      accumulator += frameDt;
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, {
      charge: charge > 0 ? charge : null,
      muted: audio.muted,
    });
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Harbor Derby. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
