// Harbor Derby — every tuning number and colour in one place. The playfield is a
// fixed 1280x480 logical area (the screenshot size), so the renderer draws it 1:1 at
// 1280x480 and scales it to fit any other window. Goals sit on the left and right ends.

export const FIELD = { width: 1280, height: 480 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A full match, in seconds of game time. */
export const MATCH_SECONDS = 120;

/** Seconds the GOAL! banner and crowd celebration last before the next kickoff. */
export const CELEBRATION_SECONDS = 2.6;

/** The pitch rectangle, inside the stands and advertising boards. */
export const PITCH = { x: 56, y: 62, width: 1168, height: 356 };
/** The goal mouth, centred on the pitch's middle line. */
export const GOAL = { halfHeight: 45, depth: 16, postRadius: 4, crossbarZ: 26 };
export const BOX = { depth: 130, halfHeight: 100 };
export const SIX_YARD = { depth: 58, halfHeight: 60 };
export const PENALTY_SPOT = 96;
export const CENTER_CIRCLE = 55;
export const CORNER_ARC = 14;

export const BALL = {
  radius: 7,
  /** Rolling friction: velocity decays by this factor per second (exponential). */
  friction: 1.35,
  /** Below this speed a loose ball can be trapped by a nearby player. */
  trapSpeed: 170,
  /** How close a player must be to trap or receive a loose ball. */
  controlRadius: 20,
  /** A shot or pass leaves the ball free; the intended receiver traps it this close. */
  receiveRadius: 24,
  gravity: 900,
};

export const PLAYER = {
  radius: 12,
  baseSpeed: 168,
  sprintSpeed: 242,
  /** Players speed up and slow down at this rate: a presser overshoots when the
   * carrier turns, so a dribble can shake a tackle — and movement feels weighted. */
  accel: 1500,
  /** Dribbling slows the carrier a touch — a defender can catch a runner with the ball. */
  dribbleSpeed: 218,
  /** Sprint drains stamina this fast (points per second); it refills slower. */
  staminaDrain: 30,
  staminaRegen: 15,
  /** Below this stamina a player runs tired (this fraction of base speed). */
  tiredBelow: 25,
  tiredFactor: 0.82,
  /** An opponent this close to the carrier for this long wins the ball. */
  tackleRadius: 20,
  tackleSeconds: 0.35,
  /** After a steal or a trap the new owner cannot lose the ball this long. */
  shieldSeconds: 0.3,
};

export const PASS = { minSpeed: 330, maxSpeed: 640 };
export const SHOT = { minSpeed: 520, maxSpeed: 800, chargeSeconds: 0.7, riseBase: 60, risePerPower: 140 };
export const KEEPER = {
  /** How far in front of the goal line the keeper stands at rest. */
  standOff: 26,
  /** Burst speed while diving at a shot. */
  diveSpeed: 420,
  diveSeconds: 0.55,
  /** A shot this fast, this close and on target triggers the dive. */
  triggerSpeed: 460,
  triggerDistance: 290,
  /** How close the keeper must get to parry the ball. */
  saveRadius: 25,
};

export const TEAMS = {
  home: {
    key: 'home',
    name: 'Harbor Herons',
    short: 'HER',
    shirt: '#14b8a6',
    trim: '#0f766e',
    shorts: '#134e4a',
    keeperShirt: '#facc15',
    numbers: [1, 2, 3, 7, 9],
    attacks: 1, // attacks the right-hand goal
  },
  away: {
    key: 'away',
    name: 'Riverside Rovers',
    short: 'RIV',
    shirt: '#f59e0b',
    trim: '#b45309',
    shorts: '#451a03',
    keeperShirt: '#a78bfa',
    numbers: [1, 4, 5, 8, 10],
    attacks: -1, // attacks the left-hand goal
  },
};

/** Formations: [x, y] fractions of the pitch, from the team's own goal outward. */
export const FORMATION = [
  { role: 'GK', x: 0.04, y: 0.5 },
  { role: 'DF', x: 0.24, y: 0.26 },
  { role: 'DF', x: 0.24, y: 0.74 },
  { role: 'FW', x: 0.52, y: 0.32 },
  { role: 'FW', x: 0.52, y: 0.68 },
];

export const PALETTE = {
  backdrop: '#0b1220',
  standTop: '#1e293b',
  standBottom: '#1e293b',
  standSeatA: '#334155',
  standSeatB: '#475569',
  board: '#f8fafc',
  boardText: '#0f172a',
  pitchA: '#2f9e4f',
  pitchB: '#2a8f47',
  line: 'rgba(255,255,255,0.92)',
  lineSoft: 'rgba(255,255,255,0.55)',
  net: 'rgba(255,255,255,0.75)',
  post: '#f8fafc',
  ball: '#f8fafc',
  ballMark: '#0f172a',
  text: '#f8fafc',
  muted: '#94a3b8',
  gold: '#facc15',
  panel: 'rgba(2,6,23,0.88)',
  panelEdge: '#38bdf8',
  banner: '#facc15',
  danger: '#ef4444',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Crowd dots per stand, placed once per reset from the seeded random. */
export const CROWD_COUNT = 260;

export const BEST_KEY = 'harbor-derby.best';
