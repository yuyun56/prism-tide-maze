// game.js — PRISM TIDE: campaign state, movement, tools, scoring and the
// frame loop. Five seeded depths of stained-glass labyrinth: chart the map
// as you walk, spend keys on barred gates, dodge the sentinel orbs, gather
// prism shards, and reach the golden exit before par time runs away.

import { DEPTHS, bfs, canStep, generateDepth } from './maze-generator.js';
import { Sentinel } from './sentinels.js';
import { PrismAudio } from './audio.js';
import { CELL, drawBoard, drawMinimap } from './renderer.js';
import { attachInput, dirByName } from './input.js';
import { Rng } from './rng.js';

const params = new URLSearchParams(location.search);
const seed = params.get('seed') ?? String(Math.floor(Math.random() * 1e9));
const shotMode = params.get('shot');
const startDepth = Math.max(1, Math.min(DEPTHS.length, Number(params.get('depth')) || 1)) - 1;

const board = document.getElementById('board');
const boardCtx = board.getContext('2d');
const minimapCtx = document.getElementById('minimap').getContext('2d');
const el = (id) => document.getElementById(id);
const audio = new PrismAudio();

const DASH_COOLDOWN_MS = 2500;
const STEP_COOLDOWN_MS = 128;
const EXPLORE_RADIUS = 3;

const state = {
  mode: 'title', // title | playing | paused | depthWin | campaignWin | gameOver
  depthIndex: startDepth,
  level: null,
  player: null,
  sentinels: [],
  explored: new Set(),
  revealed: new Set(),
  particles: [],
  floaters: [],
  hearts: 3,
  keysHeld: 0,
  shardsGot: 0,
  pulses: 3,
  score: 0,
  steps: 0,
  depthSteps: 0,
  elapsedMs: 0,
  depthElapsedMs: 0,
  dashReadyAt: 0,
  lastStepAt: 0,
  checkpoint: null,
  campaign: { shards: 0, steps: 0, caught: 0, timeMs: 0 },
};

function formatTime(ms) {
  const totalSeconds = ms / 1000;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds - minutes * 60;
  return minutes + ':' + seconds.toFixed(1).padStart(4, '0');
}
function formatPar(seconds) {
  return 'par ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

let toastTimer = 0;
function toast(text) {
  const node = el('toast');
  node.textContent = text;
  node.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.add('hidden'), 2400);
}

function burst(x, y, color, count = 16, size = 3) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.6 + Math.random() * 2.4;
    state.particles.push({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.7,
      life: 620, maxLife: 620, color, size: size * (0.6 + Math.random() * 0.8),
    });
  }
}
function floater(x, y, text, color = '#ffd75e') {
  state.floaters.push({ x, y, text, color, life: 1100, maxLife: 1100 });
}

/** Mark halls around the player as charted on the minimap. */
function exploreAround(x, y, radius = EXPLORE_RADIUS) {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > radius * radius + 1) continue;
      const cx = x + dx, cy = y + dy;
      if (cx >= 0 && cy >= 0 && cx < state.level.cols && cy < state.level.rows) {
        state.explored.add(cx + ',' + cy);
      }
    }
  }
}

function loadDepth(depthIndex, keepCampaign = true) {
  state.depthIndex = depthIndex;
  state.level = generateDepth(seed, depthIndex);
  const rng = new Rng(`prism-tide:${seed}:sentinels:${depthIndex + 1}`);
  const speedScale = 1 + depthIndex * 0.07;
  state.sentinels = state.level.sentinelPosts.map((post) => new Sentinel(state.level, post, rng, speedScale));
  state.player = {
    x: state.level.start.x, y: state.level.start.y,
    renderX: state.level.start.x, renderY: state.level.start.y,
    facing: dirByName('east'), trail: [], invulnUntil: 0,
  };
  state.checkpoint = { ...state.level.start };
  state.explored = new Set();
  state.revealed = new Set();
  state.particles = [];
  state.floaters = [];
  state.keysHeld = 0;
  state.shardsGot = 0;
  state.pulses = 3;
  state.depthSteps = 0;
  state.depthElapsedMs = 0;
  state.dashReadyAt = 0;
  if (!keepCampaign) {
    state.hearts = 3;
    state.score = 0;
    state.steps = 0;
    state.elapsedMs = 0;
    state.campaign = { shards: 0, steps: 0, caught: 0, timeMs: 0 };
  }
  exploreAround(state.player.x, state.player.y);
  updateObjective();
}

function updateObjective() {
  const shut = state.level.gates.filter((g) => !g.open).length;
  const node = el('objective');
  if (shut > 0 && state.keysHeld === 0) {
    node.textContent = `Depth ${state.depthIndex + 1} — ${state.level.spec.palette.name}. Find a golden key: ${shut} barred gate${shut > 1 ? 's stand' : ' stands'} between you and the exit.`;
  } else if (shut > 0) {
    node.textContent = `Key in hand — walk into a barred gate to open it. ${shut} still shut.`;
  } else {
    node.textContent = 'The way is open. Follow the golden compass to the EXIT portal!';
  }
}

function showBanner({ kicker, title, text, stats = [], button }) {
  el('banner-kicker').textContent = kicker;
  el('banner-title').textContent = title;
  el('banner-text').innerHTML = text;
  el('banner-stats').innerHTML = stats
    .map(([value, label]) => `<div class="stat"><b>${value}</b><span>${label}</span></div>`)
    .join('');
  el('banner-button').textContent = button;
  el('banner').classList.remove('hidden');
}
function hideBanner() { el('banner').classList.add('hidden'); }

function showTitle() {
  state.mode = 'title';
  showBanner({
    kicker: 'PRISM TIDE',
    title: 'The Chromatic Labyrinth',
    text: 'Five depths of stained-glass halls. Chart the map as you walk, spend golden keys on barred gates, ' +
      'outrun the sentinel orbs, gather prism shards — and reach the <b style="color:#ffd75e">golden EXIT</b> before par time slips away.',
    stats: [['5', 'depths'], ['◆', 'shards to gather'], ['♥♥♥', 'hearts']],
    button: 'Enter the labyrinth',
  });
}

function startCampaign() {
  audio.unlock();
  loadDepth(startDepth, false);
  state.mode = 'playing';
  hideBanner();
  toast(`Depth ${state.depthIndex + 1} — ${state.level.spec.palette.name}`);
}

function winDepth() {
  const parMs = state.level.spec.parSeconds * 1000;
  const parBonus = Math.max(0, Math.round((parMs - state.depthElapsedMs) / 1000)) * 20;
  const depthScore = 1000 + parBonus + state.shardsGot * 50;
  state.score += depthScore;
  state.campaign.shards += state.shardsGot;
  state.campaign.steps += state.depthSteps;
  state.campaign.timeMs += state.depthElapsedMs;
  burst(state.level.exit.x, state.level.exit.y, '#ffd75e', 42, 4);
  burst(state.level.exit.x, state.level.exit.y, '#5ee7ff', 30, 3);
  if (state.depthIndex >= DEPTHS.length - 1) {
    state.mode = 'campaignWin';
    audio.campaignWin();
    showBanner({
      kicker: 'THE TIDE IS YOURS',
      title: 'Labyrinth Conquered!',
      text: 'All five depths charted, every gate opened, the Golden Abyss behind you. The prism light is yours.',
      stats: [
        [state.score.toLocaleString('en-US'), 'final score'],
        [formatTime(state.campaign.timeMs), 'total time'],
        [String(state.campaign.steps), 'total steps'],
        ['◆ ' + state.campaign.shards, 'shards'],
        [String(state.campaign.caught), 'times caught'],
      ],
      button: 'Play again',
    });
  } else {
    state.mode = 'depthWin';
    audio.depthWin();
    if (state.hearts < 5) state.hearts++;
    showBanner({
      kicker: `DEPTH ${state.depthIndex + 1} CLEARED`,
      title: state.level.spec.palette.name + ' — escaped!',
      text: `Depth score <b style="color:#ffd75e">${depthScore.toLocaleString('en-US')}</b>` +
        (parBonus > 0 ? ` including a ${parBonus} par-time bonus.` : '. Beat par next time for a bonus.') +
        ' A heart is restored for the descent.',
      stats: [
        [formatTime(state.depthElapsedMs), 'time'],
        [String(state.depthSteps), 'steps'],
        ['◆ ' + state.shardsGot + '/' + state.level.shards.length, 'shards'],
        [state.score.toLocaleString('en-US'), 'score'],
      ],
      button: `Descend to Depth ${state.depthIndex + 2}`,
    });
  }
}

function gameOver() {
  state.mode = 'gameOver';
  audio.gameOver();
  showBanner({
    kicker: 'THE SENTINELS PREVAIL',
    title: 'Lost in the Glass',
    text: `The orbs caught you once too often on Depth ${state.depthIndex + 1}. The chart remembers — try the depth again.`,
    stats: [
      [state.score.toLocaleString('en-US'), 'score'],
      [formatTime(state.elapsedMs), 'time'],
      [String(state.steps), 'steps'],
    ],
    button: 'Try again',
  });
}

function caughtBySentinel() {
  const now = performance.now();
  if (now < state.player.invulnUntil) return;
  state.hearts--;
  state.campaign.caught++;
  audio.caught();
  burst(state.player.x, state.player.y, '#ff4d6d', 26, 3.6);
  if (state.hearts <= 0) { gameOver(); return; }
  state.player.x = state.checkpoint.x;
  state.player.y = state.checkpoint.y;
  state.player.renderX = state.checkpoint.x;
  state.player.renderY = state.checkpoint.y;
  state.player.trail = [];
  state.player.invulnUntil = now + 2200;
  for (const s of state.sentinels) s.chasing = false;
  exploreAround(state.player.x, state.player.y);
  toast(`Caught! −1 ♥ — back to your checkpoint (${state.hearts} left)`);
}

/** Pickups and exit checks for the cell the player now stands on. */
function settleCell() {
  const { player, level } = state;
  for (const shard of level.shards) {
    if (!shard.taken && shard.x === player.x && shard.y === player.y) {
      shard.taken = true;
      state.shardsGot++;
      state.score += 100;
      audio.shard();
      burst(player.x, player.y, '#5ee7ff', 14, 2.6);
      floater(player.x, player.y, '+100 ◆', '#5ee7ff');
    }
  }
  for (const keyItem of level.keys) {
    if (!keyItem.taken && keyItem.x === player.x && keyItem.y === player.y) {
      keyItem.taken = true;
      state.keysHeld++;
      state.score += 150;
      state.checkpoint = { x: player.x, y: player.y };
      audio.key();
      burst(player.x, player.y, '#ffd75e', 18, 3);
      floater(player.x, player.y, 'KEY! +150', '#ffd75e');
      toast('Golden key taken — checkpoint set. Find a barred gate!');
      updateObjective();
    }
  }
  if (player.x === level.exit.x && player.y === level.exit.y) { winDepth(); return; }
  if (performance.now() >= player.invulnUntil && state.sentinels.some((s) => s.touches(player))) {
    caughtBySentinel();
  }
}

/** One step (or a bump). Returns true when the player moved. */
function tryStep(dir, now) {
  const { player, level } = state;
  player.facing = dir;
  const nx = player.x + dir.dx, ny = player.y + dir.dy;
  const gate = level.gates.find((g) => g.x === nx && g.y === ny && !g.open);
  if (gate && !(level.walls[player.y * level.cols + player.x] & dir.bit)) {
    if (state.keysHeld > 0) {
      gate.open = true;
      state.keysHeld--;
      state.score += 200;
      state.checkpoint = { x: gate.x, y: gate.y };
      audio.gate();
      burst(gate.x, gate.y, '#ffb84d', 24, 3.2);
      floater(gate.x, gate.y, 'GATE OPEN +200', '#ffb84d');
      toast('The barred gate swings open!');
      updateObjective();
    } else {
      audio.bump();
      toast('Barred shut — you need a golden key 🗝');
      return false;
    }
  }
  if (!canStep(level, player.x, player.y, dir)) {
    audio.bump();
    return false;
  }
  player.trail.push({ x: player.x, y: player.y });
  if (player.trail.length > 9) player.trail.shift();
  player.x = nx;
  player.y = ny;
  state.steps++;
  state.depthSteps++;
  state.lastStepAt = now;
  audio.step();
  exploreAround(player.x, player.y);
  settleCell();
  return true;
}

function move(dir) {
  audio.unlock();
  if (state.mode !== 'playing') return;
  const now = performance.now();
  if (now - state.lastStepAt < STEP_COOLDOWN_MS) return;
  tryStep(dir, now);
}

/** Dash: up to three cells in the facing direction, on a cooldown. */
function dash() {
  audio.unlock();
  if (state.mode !== 'playing') return;
  const now = performance.now();
  if (now < state.dashReadyAt) { toast('Dash is still recharging…'); return; }
  let moved = 0;
  for (let i = 0; i < 3 && state.mode === 'playing'; i++) {
    if (!tryStep(state.player.facing, now)) break;
    moved++;
  }
  if (moved > 0) {
    state.dashReadyAt = now + DASH_COOLDOWN_MS;
    audio.dash();
    burst(state.player.x, state.player.y, '#6dffa8', 12, 2.4);
    floater(state.player.x, state.player.y, 'DASH ⇢', '#6dffa8');
  }
}

/** Reveal pulse: chart a wide ring of halls on the minimap. */
function pulse() {
  audio.unlock();
  if (state.mode !== 'playing') return;
  if (state.pulses <= 0) { toast('No reveal pulses left this depth'); return; }
  state.pulses--;
  audio.pulse();
  const { player, level } = state;
  for (let dy = -6; dy <= 6; dy++) {
    for (let dx = -6; dx <= 6; dx++) {
      if (dx * dx + dy * dy > 38) continue;
      const cx = player.x + dx, cy = player.y + dy;
      if (cx >= 0 && cy >= 0 && cx < level.cols && cy < level.rows) state.revealed.add(cx + ',' + cy);
    }
  }
  burst(player.x, player.y, '#ffe95e', 30, 2.6);
  toast('Reveal pulse — nearby halls charted ◎');
}

function togglePause() {
  if (state.mode === 'playing') {
    state.mode = 'paused';
    showBanner({
      kicker: 'PAUSED', title: 'The Tide Holds Still',
      text: 'Take a breath. The sentinels wait with you.',
      stats: [[formatTime(state.depthElapsedMs), 'time'], [String(state.depthSteps), 'steps']],
      button: 'Resume',
    });
  } else if (state.mode === 'paused') {
    state.mode = 'playing';
    hideBanner();
  }
}

function restartDepth() {
  if (state.mode === 'title') return;
  const scoreBefore = state.score;
  loadDepth(state.depthIndex, true);
  state.score = scoreBefore;
  if (state.hearts < 1) state.hearts = 3;
  state.mode = 'playing';
  hideBanner();
  toast(`Depth ${state.depthIndex + 1} restarted`);
}

function confirmBanner() {
  if (state.mode === 'title' || state.mode === 'gameOver' || state.mode === 'campaignWin') startCampaign();
  else if (state.mode === 'depthWin') {
    loadDepth(state.depthIndex + 1, true);
    state.mode = 'playing';
    hideBanner();
    toast(`Depth ${state.depthIndex + 1} — ${state.level.spec.palette.name}`);
  } else if (state.mode === 'paused') togglePause();
}

el('banner-button').addEventListener('click', confirmBanner);
el('btn-pause').addEventListener('click', togglePause);
el('btn-restart').addEventListener('click', restartDepth);
el('btn-mute').addEventListener('click', () => {
  const muted = audio.toggleMute();
  el('btn-mute').textContent = muted ? '✕' : '♪';
  toast(muted ? 'Sound off' : 'Sound on');
});

function playerScreenPos() {
  const viewCols = board.width / CELL, viewRows = board.height / CELL;
  const axis = (pos, view, size) => size <= view
    ? (size - view) / 2
    : Math.max(0, Math.min(pos + 0.5 - view / 2, size - view));
  const camX = axis(state.player.renderX, viewCols, state.level.cols);
  const camY = axis(state.player.renderY, viewRows, state.level.rows);
  return {
    x: (state.player.renderX - camX + 0.5) * CELL,
    y: (state.player.renderY - camY + 0.5) * CELL,
  };
}

attachInput(board, {
  move,
  holdMove: move,
  dash,
  pulse,
  pause: togglePause,
  restart: restartDepth,
  mute: () => el('btn-mute').click(),
  confirm: confirmBanner,
  unlockAudio: () => audio.unlock(),
}, playerScreenPos);

/* ---------- HUD ---------- */
let lastHudAt = 0;
function updateHud(now) {
  if (now - lastHudAt < 90) return;
  lastHudAt = now;
  el('hud-depth').textContent = `${state.depthIndex + 1} / ${DEPTHS.length}`;
  el('hud-time').textContent = formatTime(state.depthElapsedMs);
  el('hud-par').textContent = formatPar(state.level.spec.parSeconds);
  el('hud-steps').textContent = String(state.depthSteps);
  el('hud-hearts').textContent = '♥'.repeat(Math.max(0, state.hearts)) + '♡'.repeat(Math.max(0, 3 - state.hearts));
  el('hud-keys').textContent = '🗝 ' + state.keysHeld;
  el('hud-shards').textContent = `◆ ${state.shardsGot}/${state.level.shards.length}`;
  el('hud-score').textContent = state.score.toLocaleString('en-US');
  const dashLeft = Math.max(0, state.dashReadyAt - now);
  el('dash-meter').style.width = (100 - (dashLeft / DASH_COOLDOWN_MS) * 100) + '%';
  el('pulse-pips').textContent = '●'.repeat(state.pulses) + '○'.repeat(Math.max(0, 3 - state.pulses));
  const total = state.level.cols * state.level.rows;
  const charted = new Set([...state.explored, ...state.revealed]).size;
  el('map-percent').textContent = Math.round((charted / total) * 100) + '% charted';
}

/* ---------- Screenshot staging (?shot=cover|title|deep|win) ----------
   Stages a representative real run state so screenshots show the actual
   game mid-play: player part-way along the solution, chart partly filled,
   shards gathered, a sentinel in view. */
function stageMidRun(depthIndex, fraction, elapsedMs, steps, hearts) {
  loadDepth(depthIndex, false);
  const { level } = state;
  const at = Math.floor(level.solution.length * fraction);
  const spot = level.solution[at];
  state.player.x = spot.x;
  state.player.y = spot.y;
  state.player.renderX = spot.x;
  state.player.renderY = spot.y;
  const next = level.solution[Math.min(at + 1, level.solution.length - 1)];
  state.player.facing = { dx: Math.sign(next.x - spot.x), dy: Math.sign(next.y - spot.y) };
  if (state.player.facing.dx === 0 && state.player.facing.dy === 0) state.player.facing = dirByName('east');
  state.player.trail = level.solution.slice(Math.max(0, at - 8), at).map((c) => ({ x: c.x, y: c.y }));
  for (let i = 0; i <= at; i += 2) exploreAround(level.solution[i].x, level.solution[i].y);
  exploreAround(spot.x, spot.y, 4);
  // First gate already opened with its key; the rest still bar the way.
  if (level.gates.length > 0) level.gates[0].open = true;
  if (level.keys.length > 0) level.keys[0].taken = true;
  state.keysHeld = level.keys.length > 1 ? 1 : 0;
  let taken = 0;
  for (const shard of level.shards) {
    if (taken < Math.floor(level.shards.length / 2) && state.explored.has(shard.x + ',' + shard.y)) {
      shard.taken = true;
      taken++;
    }
  }
  state.shardsGot = taken;
  state.score = 1250 + taken * 100 + depthIndex * 1400;
  state.steps = steps;
  state.depthSteps = steps;
  state.elapsedMs = elapsedMs;
  state.depthElapsedMs = elapsedMs;
  state.hearts = hearts;
  state.pulses = 2;
  state.checkpoint = { ...spot };
  // Bring one sentinel into view, a few halls away, mid-patrol.
  const { dist } = bfs(level.walls, level.cols, level.rows, spot.x, spot.y);
  const nearCells = [];
  for (let y = 0; y < level.rows; y++) {
    for (let x = 0; x < level.cols; x++) {
      const d = dist[y * level.cols + x];
      if (d >= 4 && d <= 6 && Math.abs(x - spot.x) <= 8 && Math.abs(y - spot.y) <= 5) nearCells.push({ x, y });
    }
  }
  if (nearCells.length && state.sentinels.length) {
    const cell = nearCells[Math.floor(nearCells.length / 2)];
    const s = state.sentinels[0];
    s.x = cell.x; s.y = cell.y; s.renderX = cell.x; s.renderY = cell.y;
    s.home = { ...cell };
    exploreAround(cell.x, cell.y, 2);
  }
  updateObjective();
  state.mode = 'playing';
  hideBanner();
}

function stageShot() {
  if (shotMode === 'cover') stageMidRun(2, 0.46, 83400, 142, 3);
  else if (shotMode === 'deep') stageMidRun(4, 0.34, 121700, 218, 2);
  else if (shotMode === 'win') {
    stageMidRun(4, 0.97, 138200, 264, 3);
    state.score = 9840;
    state.campaign = { shards: 47, steps: 812, caught: 2, timeMs: 402600 };
    state.player.x = state.level.exit.x;
    state.player.y = state.level.exit.y;
    state.player.renderX = state.level.exit.x;
    state.player.renderY = state.level.exit.y;
    winDepth();
  } else {
    // Title over a partly charted first depth, so the backdrop shows the game.
    loadDepth(startDepth, false);
    const route = state.level.solution;
    for (let i = 0; i < route.length * 0.62; i += 2) exploreAround(route[i].x, route[i].y);
    showTitle();
  }
}

/* ---------- Frame loop ---------- */
let lastFrameAt = performance.now();
function frame(now) {
  const dt = Math.min(100, now - lastFrameAt);
  lastFrameAt = now;
  // Screenshot staging holds the run still (visuals still animate) so the
  // staged timer, hearts and sentinel positions are exactly what renders.
  const frozenForShot = shotMode === 'cover' || shotMode === 'deep';
  if (state.mode === 'playing' && !frozenForShot) {
    state.elapsedMs += dt;
    state.depthElapsedMs += dt;
    for (const sentinel of state.sentinels) {
      if (sentinel.update(dt, state.player) === 'caught') caughtBySentinel();
      if (state.mode !== 'playing') break;
    }
  }
  // Player render position glides between cells.
  const glide = Math.min(1, dt / 105);
  state.player.renderX += (state.player.x - state.player.renderX) * glide;
  state.player.renderY += (state.player.y - state.player.renderY) * glide;
  for (const particle of state.particles) {
    particle.life -= dt;
    particle.x += particle.vx * dt / 1000;
    particle.y += particle.vy * dt / 1000;
    particle.vy += 2.2 * dt / 1000;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const floaterItem of state.floaters) floaterItem.life -= dt;
  state.floaters = state.floaters.filter((f) => f.life > 0);

  drawBoard(boardCtx, state, now);
  drawMinimap(minimapCtx, state, now);
  updateHud(now);
  requestAnimationFrame(frame);
}

if (shotMode) stageShot();
else { loadDepth(startDepth, false); showTitle(); }
requestAnimationFrame(frame);
