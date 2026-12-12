// maze-generator.js — builds one depth of the labyrinth: a braided maze
// (recursive backtracker + loop carving) with a far exit, barred gates whose
// keys are always reachable first, prism shards in the dead ends, and
// sentinel patrol posts. Pure logic, no DOM, so it can be tested headless.

import { Rng } from './rng.js';

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, bit: 1, opposite: 4 },
  { name: 'east', dx: 1, dy: 0, bit: 2, opposite: 8 },
  { name: 'south', dx: 0, dy: 1, bit: 4, opposite: 1 },
  { name: 'west', dx: -1, dy: 0, bit: 8, opposite: 2 },
];

/** The five campaign depths: bigger halls, more gates, more sentinels. */
export const DEPTHS = [
  { cols: 15, rows: 11, gates: 1, sentinels: 1, shards: 8, parSeconds: 45, braid: 0.10,
    palette: { name: 'Amethyst Shallows', floor: ['#2b1b63', '#33206e', '#3a2578'], wall: ['#8a7bff', '#b18cff', '#6d5df0'], glow: '#5ee7ff' } },
  { cols: 19, rows: 13, gates: 1, sentinels: 2, shards: 10, parSeconds: 65, braid: 0.12,
    palette: { name: 'Emerald Current', floor: ['#0d3b3a', '#104744', '#14524c'], wall: ['#2ee6a8', '#5ee7c8', '#1fb98a'], glow: '#6dffa8' } },
  { cols: 23, rows: 15, gates: 2, sentinels: 3, shards: 12, parSeconds: 90, braid: 0.13,
    palette: { name: 'Ruby Undertow', floor: ['#47143a', '#521a44', '#5d1f4e'], wall: ['#ff5e8a', '#ff8ac2', '#e63e73'], glow: '#ffb84d' } },
  { cols: 27, rows: 17, gates: 2, sentinels: 4, shards: 14, parSeconds: 115, braid: 0.14,
    palette: { name: 'Sapphire Deep', floor: ['#12275e', '#162e6e', '#1b357e'], wall: ['#4da3ff', '#5ee7ff', '#2f7fe0'], glow: '#8a7bff' } },
  { cols: 31, rows: 19, gates: 3, sentinels: 5, shards: 16, parSeconds: 145, braid: 0.15,
    palette: { name: 'The Golden Abyss', floor: ['#3a2a10', '#453315', '#513c1a'], wall: ['#ffb84d', '#ffd75e', '#e08f2f'], glow: '#ffe95e' } },
];

const keyOf = (x, y) => x + ',' + y;

/** Carve a perfect maze with the recursive backtracker (iterative). */
function carvePerfectMaze(cols, rows, rng) {
  const walls = new Uint8Array(cols * rows).fill(15);
  const visited = new Uint8Array(cols * rows);
  const stack = [[0, rows - 1]];
  visited[(rows - 1) * cols] = 1;
  while (stack.length > 0) {
    const [x, y] = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nx = x + d.dx, ny = y + d.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !visited[ny * cols + nx];
    });
    if (options.length === 0) { stack.pop(); continue; }
    const dir = rng.pick(options);
    const nx = x + dir.dx, ny = y + dir.dy;
    walls[y * cols + x] &= ~dir.bit;
    walls[ny * cols + nx] &= ~dir.opposite;
    visited[ny * cols + nx] = 1;
    stack.push([nx, ny]);
  }
  return walls;
}

/** Knock out extra walls so the maze has loops: wrong turns cost time, not a dead run. */
function braidLoops(walls, cols, rows, rng, fraction) {
  let removed = 0;
  const target = Math.floor(cols * rows * fraction);
  let guard = cols * rows * 8;
  while (removed < target && guard-- > 0) {
    const x = rng.int(cols), y = rng.int(rows);
    const dir = rng.pick(DIRS);
    const nx = x + dir.dx, ny = y + dir.dy;
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
    if (!(walls[y * cols + x] & dir.bit)) continue;
    walls[y * cols + x] &= ~dir.bit;
    walls[ny * cols + nx] &= ~dir.opposite;
    removed++;
  }
}

/**
 * Breadth-first distances from (sx, sy). `blocked` is a Set of "x,y" cells
 * that cannot be entered (locked gates). Returns { dist, parent }.
 */
export function bfs(walls, cols, rows, sx, sy, blocked = new Set()) {
  const dist = new Int32Array(cols * rows).fill(-1);
  const parent = new Int32Array(cols * rows).fill(-1);
  const queue = [sy * cols + sx];
  dist[sy * cols + sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const x = cur % cols, y = Math.floor(cur / cols);
    for (const dir of DIRS) {
      if (walls[cur] & dir.bit) continue;
      const nx = x + dir.dx, ny = y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const next = ny * cols + nx;
      if (dist[next] !== -1 || blocked.has(keyOf(nx, ny))) continue;
      dist[next] = dist[cur] + 1;
      parent[next] = cur;
      queue.push(next);
    }
  }
  return { dist, parent };
}

/** Reconstruct a cell path from a bfs parent map. */
export function pathFrom(parent, cols, tx, ty) {
  const path = [];
  let cur = ty * cols + tx;
  while (cur !== -1) {
    path.push({ x: cur % cols, y: Math.floor(cur / cols) });
    cur = parent[cur];
  }
  return path.reverse();
}

/**
 * Generate depth `depthIndex` (0-based) from `seed`.
 * Guarantees: exit is the farthest reachable cell from the start; each gate
 * sits on the solution route and its key is reachable before that gate.
 */
export function generateDepth(seed, depthIndex) {
  const spec = DEPTHS[depthIndex];
  const { cols, rows } = spec;
  const rng = new Rng(`prism-tide:${seed}:depth:${depthIndex + 1}`);
  const walls = carvePerfectMaze(cols, rows, rng);
  braidLoops(walls, cols, rows, rng, spec.braid);

  const start = { x: 0, y: rows - 1 };
  const fromStart = bfs(walls, cols, rows, start.x, start.y);
  let exit = start, best = -1;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const d = fromStart.dist[y * cols + x];
      if (d > best) { best = d; exit = { x, y }; }
    }
  }
  const solution = pathFrom(fromStart.parent, cols, exit.x, exit.y);

  // Gates on the solution route, spread out; keys in reachable side halls.
  const gates = [];
  const keys = [];
  const occupied = new Set([keyOf(start.x, start.y), keyOf(exit.x, exit.y)]);
  for (let g = 0; g < spec.gates; g++) {
    const at = Math.floor(solution.length * (g + 1) / (spec.gates + 1));
    let cell = solution[Math.min(at, solution.length - 2)];
    if (occupied.has(keyOf(cell.x, cell.y))) {
      cell = solution.find((c) => !occupied.has(keyOf(c.x, c.y))) || cell;
    }
    gates.push({ x: cell.x, y: cell.y, open: false });
    occupied.add(keyOf(cell.x, cell.y));

    // Key must be reachable with every gate so far (including this one) shut.
    const blocked = new Set(gates.map((gate) => keyOf(gate.x, gate.y)));
    const reach = bfs(walls, cols, rows, start.x, start.y, blocked);
    const candidates = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const d = reach.dist[y * cols + x];
        if (d >= 4 && !occupied.has(keyOf(x, y))) candidates.push({ x, y, d });
      }
    }
    candidates.sort((a, b) => b.d - a.d);
    const keyCell = candidates.length ? rng.pick(candidates.slice(0, Math.max(3, candidates.length >> 2))) : start;
    keys.push({ x: keyCell.x, y: keyCell.y, taken: false });
    occupied.add(keyOf(keyCell.x, keyCell.y));
  }

  // Shards favour dead ends and far corners: detours that pay.
  const deadEnds = [], corners = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (occupied.has(keyOf(x, y))) continue;
      const open = DIRS.filter((d) => !(walls[y * cols + x] & d.bit)).length;
      if (open === 1) deadEnds.push({ x, y });
      else if (fromStart.dist[y * cols + x] > best * 0.55) corners.push({ x, y });
    }
  }
  rng.shuffle(deadEnds); rng.shuffle(corners);
  const shards = [...deadEnds, ...corners].slice(0, spec.shards)
    .map((c) => ({ x: c.x, y: c.y, taken: false }));
  for (const s of shards) occupied.add(keyOf(s.x, s.y));

  // Sentinel posts: far from the start, spread apart, on open junctions.
  const posts = [];
  const postPool = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const d = fromStart.dist[y * cols + x];
      if (d > best * 0.35 && !occupied.has(keyOf(x, y))) postPool.push({ x, y, d });
    }
  }
  rng.shuffle(postPool);
  for (const cell of postPool) {
    if (posts.length >= spec.sentinels) break;
    if (posts.every((p) => Math.abs(p.x - cell.x) + Math.abs(p.y - cell.y) >= 6)) posts.push({ x: cell.x, y: cell.y });
  }
  while (posts.length < spec.sentinels && postPool.length) posts.push(postPool.pop());

  return {
    depthIndex, spec, cols, rows, walls, start, exit, solution,
    gates, keys, shards, sentinelPosts: posts,
    solutionLength: solution.length - 1,
  };
}

/** Can the player step from (x,y) in `dir`, given shut gates? */
export function canStep(level, x, y, dir) {
  if (level.walls[y * level.cols + x] & dir.bit) return false;
  const nx = x + dir.dx, ny = y + dir.dy;
  if (nx < 0 || ny < 0 || nx >= level.cols || ny >= level.rows) return false;
  const gate = level.gates.find((g) => g.x === nx && g.y === ny);
  return !gate || gate.open;
}
