// Drawing only: the world's state and the current screen in, pixels out. The 1280x480
// playfield is scaled to fit the window and centred, the margin filled with the
// backdrop colour. Flat shapes, canvas text for the HUD and the panels, the crowd as
// seeded dots that jump when the excitement rises.
import {
  BALL, BOX, CENTER_CIRCLE, CORNER_ARC, FIELD, GOAL, PALETTE, PENALTY_SPOT,
  PITCH, PLAYER, SIX_YARD, TEAMS,
} from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const GOAL_TOP = FIELD.height / 2 - GOAL.halfHeight;
const GOAL_BOTTOM = FIELD.height / 2 + GOAL.halfHeight;
const BOARD_TOP = PITCH.y - 10;
const BOARD_BOTTOM = PITCH.y + PITCH.height;

function clockText(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight = '') {
    const key = `${weight}|${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${'system-ui, -apple-system, "Segoe UI", sans-serif'}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function drawStands(state) {
    context.fillStyle = PALETTE.standTop;
    context.fillRect(0, 0, FIELD.width, BOARD_TOP);
    context.fillStyle = PALETTE.standBottom;
    context.fillRect(0, BOARD_BOTTOM + 10, FIELD.width, FIELD.height - BOARD_BOTTOM - 10);
    // The crowd: seeded dots, jumping while the excitement is up.
    for (const fan of state.crowd) {
      const jump = state.excitement > 0.05
        ? -Math.abs(Math.sin(state.elapsed * 9 + fan.phase)) * 9 * state.excitement
        : 0;
      context.fillStyle = fan.color;
      context.beginPath();
      context.arc(fan.x, fan.y + jump, 2.4, 0, Math.PI * 2);
      context.fill();
    }
    // Advertising boards between the stands and the pitch.
    context.fillStyle = PALETTE.board;
    context.fillRect(0, BOARD_TOP, FIELD.width, 10);
    context.fillRect(0, BOARD_BOTTOM, FIELD.width, 10);
    text('HARBOR DERBY', 24, BOARD_TOP + 8, 8, PALETTE.boardText, 'left', '700');
    text('MAKE.FUN', 300, BOARD_TOP + 8, 8, PALETTE.boardText, 'left', '700');
    text('HERONS', 560, BOARD_TOP + 8, 8, PALETTE.boardText, 'left', '700');
    text('ROVERS', 800, BOARD_TOP + 8, 8, PALETTE.boardText, 'left', '700');
    text('HARBOR DERBY', FIELD.width - 24, BOARD_BOTTOM + 8, 8, PALETTE.boardText, 'right', '700');
  }

  function drawPitch() {
    // Mown stripes.
    const stripes = 8;
    const stripeW = PITCH.width / stripes;
    for (let i = 0; i < stripes; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.pitchA : PALETTE.pitchB;
      context.fillRect(PITCH.x + i * stripeW, PITCH.y, stripeW + 1, PITCH.height);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 2;
    context.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    context.beginPath();
    context.moveTo(FIELD.width / 2, PITCH.y);
    context.lineTo(FIELD.width / 2, PITCH.y + PITCH.height);
    context.stroke();
    context.beginPath();
    context.arc(FIELD.width / 2, FIELD.height / 2, CENTER_CIRCLE, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(FIELD.width / 2, FIELD.height / 2, 3, 0, Math.PI * 2);
    context.fill();
    // Boxes, six-yard areas and penalty spots, both ends.
    for (const side of [0, 1]) {
      const left = side === 0;
      const boxX = left ? PITCH.x : PITCH.x + PITCH.width - BOX.depth;
      const sixX = left ? PITCH.x : PITCH.x + PITCH.width - SIX_YARD.depth;
      const spotX = left ? PITCH.x + PENALTY_SPOT : PITCH.x + PITCH.width - PENALTY_SPOT;
      context.strokeRect(boxX, FIELD.height / 2 - BOX.halfHeight, BOX.depth, BOX.halfHeight * 2);
      context.strokeRect(sixX, FIELD.height / 2 - SIX_YARD.halfHeight, SIX_YARD.depth, SIX_YARD.halfHeight * 2);
      context.beginPath();
      context.arc(spotX, FIELD.height / 2, 3, 0, Math.PI * 2);
      context.fill();
    }
    // Corner arcs.
    context.strokeStyle = PALETTE.lineSoft;
    for (const [cx, cy, a0] of [
      [PITCH.x, PITCH.y, 0], [PITCH.x + PITCH.width, PITCH.y, Math.PI / 2],
      [PITCH.x + PITCH.width, PITCH.y + PITCH.height, Math.PI], [PITCH.x, PITCH.y + PITCH.height, -Math.PI / 2],
    ]) {
      context.beginPath();
      context.arc(cx, cy, CORNER_ARC, a0, a0 + Math.PI / 2);
      context.stroke();
    }
    context.strokeStyle = PALETTE.line;
  }

  function drawGoals() {
    for (const side of [0, 1]) {
      const left = side === 0;
      const netX = left ? PITCH.x - GOAL.depth : PITCH.x + PITCH.width;
      // The net: a pale box with a grid, behind the goal line.
      context.fillStyle = 'rgba(248,250,252,0.10)';
      context.fillRect(netX, GOAL_TOP, GOAL.depth, GOAL_BOTTOM - GOAL_TOP);
      context.strokeStyle = PALETTE.net;
      context.lineWidth = 1;
      for (let gx = netX; gx <= netX + GOAL.depth; gx += 8) {
        context.beginPath();
        context.moveTo(gx, GOAL_TOP);
        context.lineTo(gx, GOAL_BOTTOM);
        context.stroke();
      }
      for (let gy = GOAL_TOP; gy <= GOAL_BOTTOM; gy += 9) {
        context.beginPath();
        context.moveTo(netX, gy);
        context.lineTo(netX + GOAL.depth, gy);
        context.stroke();
      }
      context.lineWidth = 2;
    }
  }

  function drawPosts() {
    context.fillStyle = PALETTE.post;
    for (const [px, py] of [
      [PITCH.x, GOAL_TOP], [PITCH.x, GOAL_BOTTOM],
      [PITCH.x + PITCH.width, GOAL_TOP], [PITCH.x + PITCH.width, GOAL_BOTTOM],
    ]) {
      context.beginPath();
      context.arc(px, py, GOAL.postRadius + 1, 0, Math.PI * 2);
      context.fill();
    }
    // Crossbars.
    context.strokeStyle = PALETTE.post;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(PITCH.x, GOAL_TOP);
    context.lineTo(PITCH.x, GOAL_BOTTOM);
    context.moveTo(PITCH.x + PITCH.width, GOAL_TOP);
    context.lineTo(PITCH.x + PITCH.width, GOAL_BOTTOM);
    context.stroke();
    context.lineWidth = 2;
  }

  function drawPlayers(state, ui) {
    const controlled = state.players[state.controlledIndex];
    for (const player of state.players) {
      const team = TEAMS[player.team];
      const isKeeper = player.role === 'GK';
      const shirt = isKeeper ? team.keeperShirt : team.shirt;
      const isControlled = player === controlled;
      // The controlled player's ring and marker.
      if (isControlled) {
        context.strokeStyle = '#ffffff';
        context.lineWidth = 2.5;
        context.beginPath();
        context.arc(player.x, player.y, PLAYER.radius + 4, 0, Math.PI * 2);
        context.stroke();
        context.fillStyle = '#facc15';
        context.beginPath();
        context.moveTo(player.x - 6, player.y - PLAYER.radius - 12);
        context.lineTo(player.x + 6, player.y - PLAYER.radius - 12);
        context.lineTo(player.x, player.y - PLAYER.radius - 4);
        context.closePath();
        context.fill();
      }
      // Shadow, body, trim, number.
      context.fillStyle = 'rgba(2,6,23,0.35)';
      context.beginPath();
      context.ellipse(player.x + 2, player.y + PLAYER.radius - 2, PLAYER.radius, 4, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = shirt;
      context.beginPath();
      context.arc(player.x, player.y, PLAYER.radius, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = team.trim;
      context.lineWidth = 2;
      context.stroke();
      // Facing tick.
      context.strokeStyle = 'rgba(255,255,255,0.85)';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(player.x, player.y);
      context.lineTo(player.x + player.facingX * (PLAYER.radius + 3), player.y + player.facingY * (PLAYER.radius + 3));
      context.stroke();
      text(String(player.number), player.x, player.y + 4, 11, '#ffffff', 'center', '700');
      // Stamina bar under the controlled player; shot-charge bar above them.
      if (isControlled) {
        const barW = 34;
        const bx = player.x - barW / 2;
        const by = player.y + PLAYER.radius + 6;
        context.fillStyle = 'rgba(2,6,23,0.7)';
        context.fillRect(bx - 1, by - 1, barW + 2, 6);
        context.fillStyle = player.stamina < 25 ? '#ef4444' : player.stamina < 55 ? '#facc15' : '#4ade80';
        context.fillRect(bx, by, barW * (player.stamina / 100), 4);
        if (ui.charge !== null && ui.charge !== undefined) {
          const cy = player.y - PLAYER.radius - 20;
          context.fillStyle = 'rgba(2,6,23,0.7)';
          context.fillRect(bx - 1, cy - 1, barW + 2, 7);
          context.fillStyle = '#f97316';
          context.fillRect(bx, cy, barW * ui.charge, 5);
          text('POWER', player.x, cy - 4, 9, '#fdba74', 'center', '700');
        }
      }
    }
  }

  function drawBall(state) {
    const ball = state.ball;
    // The trail: fading ghosts of a fast ball, so it still reads at speed.
    for (let i = 0; i < ball.trail.length; i += 1) {
      const point = ball.trail[i];
      const alpha = (i / ball.trail.length) * 0.3;
      context.fillStyle = `rgba(248,250,252,${alpha.toFixed(2)})`;
      context.beginPath();
      context.arc(point.x, point.y, BALL.radius * (0.4 + 0.5 * (i / ball.trail.length)), 0, Math.PI * 2);
      context.fill();
    }
    const lift = ball.z;
    const drawY = ball.y - lift * 0.85;
    const scale = Math.max(0.72, 1 - lift * 0.0012);
    // Shadow stays on the grass and shrinks as the ball rises.
    context.fillStyle = `rgba(2,6,23,${(0.4 * Math.max(0, 1 - lift / 130)).toFixed(2)})`;
    context.beginPath();
    context.ellipse(ball.x, ball.y + 3, BALL.radius * 1.1, BALL.radius * 0.45, 0, 0, Math.PI * 2);
    context.fill();
    // The ball: white with black patches.
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(ball.x, drawY, BALL.radius * scale, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#64748b';
    context.lineWidth = 1;
    context.stroke();
    context.fillStyle = PALETTE.ballMark;
    context.beginPath();
    context.arc(ball.x, drawY, 2.2 * scale, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(ball.x - 3.4 * scale, drawY - 2.4 * scale, 1.4 * scale, 0, Math.PI * 2);
    context.arc(ball.x + 3.4 * scale, drawY + 2.4 * scale, 1.4 * scale, 0, Math.PI * 2);
    context.fill();
  }

  function drawScoreboard(state) {
    const flashing = state.phase === 'celebrate' && Math.floor(state.elapsed * 6) % 2 === 0;
    const panelX = FIELD.width / 2 - 170;
    const panelY = 4;
    context.fillStyle = flashing ? 'rgba(250,204,21,0.92)' : PALETTE.panel;
    roundRect(panelX, panelY, 340, 50, 8);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1.5;
    context.stroke();
    const ink = flashing ? '#0f172a' : PALETTE.text;
    text('HARBOR DERBY', FIELD.width / 2, panelY + 15, 10, flashing ? '#0f172a' : PALETTE.muted, 'center', '700');
    text(`HER ${state.scoreHome} – ${state.scoreAway} RIV`, FIELD.width / 2 - 34, panelY + 40, 22, ink, 'center', '800');
    text(clockText(state.timeLeft), FIELD.width / 2 + 118, panelY + 40, 22, flashing ? '#0f172a' : PALETTE.gold, 'center', '800');
  }

  function drawHint(ui) {
    context.fillStyle = 'rgba(2,6,23,0.72)';
    roundRect(10, FIELD.height - 26, 560, 20, 5);
    context.fill();
    text('WASD / arrows move   ·   SPACE pass   ·   hold K shoot   ·   SHIFT sprint   ·   click a teammate to pass   ·   P pause   ·   M sound', 20, FIELD.height - 12, 12, '#cbd5e1', 'left');
    if (ui.muted) text('SOUND OFF (M)', FIELD.width - 16, FIELD.height - 12, 12, '#f87171', 'right', '700');
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 620;
    const height = 150 + lines.length * 30;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(2,6,23,0.86)';
    roundRect(x, y, width, height, 12);
    context.fill();
    context.strokeStyle = accent || PALETTE.panelEdge;
    context.lineWidth = 2;
    context.stroke();
    text(title, FIELD.width / 2, y + 62, 46, PALETTE.text, 'center', '800');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 106 + i * 30, 19, '#cbd5e1', 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 26, 19, PALETTE.gold, 'center', '700');
  }

  function drawGoalBanner(state) {
    const team = TEAMS[state.celebrateTeam];
    const pulse = 1 + 0.06 * Math.sin(state.elapsed * 10);
    context.save();
    context.translate(FIELD.width / 2, FIELD.height / 2 - 40);
    context.scale(pulse, pulse);
    context.fillStyle = 'rgba(2,6,23,0.55)';
    roundRect(-190, -58, 380, 116, 14);
    context.fill();
    text('GOAL!', 0, 12, 84, PALETTE.banner, 'center', '900');
    text(`${team.name} score!`, 0, 44, 22, '#ffffff', 'center', '700');
    context.restore();
  }

  function draw(state, screen, ui) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawStands(state);
    drawPitch();
    drawGoals();
    drawPlayers(state, ui);
    drawBall(state);
    drawPosts();
    drawScoreboard(state);
    if (screen === SCREEN_TITLE) {
      drawPanel('HARBOR DERBY', [
        'Harbor Herons vs Riverside Rovers — 5-a-side, 2 minutes.',
        'Pass, press and shoot your way to the derby. First whistle to last.',
        'WASD / arrows move · SPACE pass · hold K to charge a shot · SHIFT sprint',
        'Click a teammate to pass to them · click toward goal to aim your shot.',
      ], 'Press ENTER or click to kick off');
      return;
    }
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHint(ui);
    if (state.phase === 'celebrate') drawGoalBanner(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The derby waits for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const homeWon = state.scoreHome > state.scoreAway;
      const drawn = state.scoreHome === state.scoreAway;
      const result = drawn
        ? 'Honours shared — a derby draw.'
        : homeWon ? 'The Herons take the derby!' : 'The Rovers steal it away!';
      drawPanel('FULL TIME', [
        `HER ${state.scoreHome} – ${state.scoreAway} RIV`,
        result,
        `Passes ${state.stats.passes} · Shots ${state.stats.shots} · Saves ${state.stats.saves}`,
      ], 'Press R to play again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return {
    draw,
    /** Convert a client (mouse) point to field coordinates. */
    toField(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (clientX - rect.left - view.x) / view.scale,
        y: (clientY - rect.top - view.y) / view.scale,
      };
    },
  };
}
