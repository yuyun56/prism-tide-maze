// sentinels.js — the patrol orbs that make a wrong turn cost something.
// Each sentinel walks a patrol route between two posts; if the player comes
// within sight range it gives chase along the shortest hall path, and gives
// up back to its route when the player breaks away.

import { bfs, pathFrom } from './maze-generator.js';

const SIGHT_RANGE = 6;      // cells (path distance) at which a chase starts
const LOSE_RANGE = 9;       // path distance at which a chase is abandoned
const STEP_MS = 340;        // patrol pace
const CHASE_STEP_MS = 265;  // chase pace — dash or a loop shakes it off

export class Sentinel {
  constructor(level, post, rng, speedScale = 1) {
    this.level = level;
    this.x = post.x;
    this.y = post.y;
    this.renderX = post.x;
    this.renderY = post.y;
    this.home = { ...post };
    this.farPost = this.pickFarPost(rng);
    this.route = [];
    this.routeIndex = 0;
    this.chasing = false;
    this.stepTimer = rng.range(0, STEP_MS);
    this.speedScale = speedScale;
    this.planRoute(this.farPost);
  }

  /** A patrol partner post a good walk away from home. */
  pickFarPost(rng) {
    const { dist } = bfs(this.level.walls, this.level.cols, this.level.rows, this.home.x, this.home.y);
    const candidates = [];
    for (let y = 0; y < this.level.rows; y++) {
      for (let x = 0; x < this.level.cols; x++) {
        const d = dist[y * this.level.cols + x];
        if (d >= 8 && d <= 20) candidates.push({ x, y });
      }
    }
    return candidates.length ? rng.pick(candidates) : { ...this.home };
  }

  /** Route to a target cell (gates count as shut: sentinels respect bars). */
  planRoute(target) {
    const blocked = new Set(this.level.gates.filter((g) => !g.open).map((g) => g.x + ',' + g.y));
    const { dist, parent } = bfs(this.level.walls, this.level.cols, this.level.rows, this.x, this.y, blocked);
    if (dist[target.y * this.level.cols + target.x] < 0) { this.route = []; return false; }
    this.route = pathFrom(parent, this.level.cols, target.x, target.y).slice(1);
    this.routeIndex = 0;
    return true;
  }

  /** Path distance to the player, or Infinity when walled off by a gate. */
  distanceTo(player) {
    const blocked = new Set(this.level.gates.filter((g) => !g.open).map((g) => g.x + ',' + g.y));
    const { dist } = bfs(this.level.walls, this.level.cols, this.level.rows, this.x, this.y, blocked);
    const d = dist[player.y * this.level.cols + player.x];
    return d < 0 ? Infinity : d;
  }

  /**
   * Advance by dtMs. Returns 'caught' when the sentinel reaches the player.
   */
  update(dtMs, player) {
    // Smooth render position glides toward the logical cell.
    const glide = Math.min(1, dtMs / 150);
    this.renderX += (this.x - this.renderX) * glide;
    this.renderY += (this.y - this.renderY) * glide;

    const distToPlayer = this.distanceTo(player);
    if (!this.chasing && distToPlayer <= SIGHT_RANGE) {
      this.chasing = true;
      this.route = [];
    } else if (this.chasing && distToPlayer > LOSE_RANGE) {
      this.chasing = false;
      this.planRoute(this.home);
    }

    this.stepTimer -= dtMs * this.speedScale;
    if (this.stepTimer > 0) return null;
    this.stepTimer = this.chasing ? CHASE_STEP_MS : STEP_MS;

    if (this.chasing) {
      if (!this.planRoute(player)) { this.chasing = false; return null; }
    } else if (this.routeIndex >= this.route.length) {
      // Reached one end of the patrol: head for the other.
      const target = (this.x === this.home.x && this.y === this.home.y) ? this.farPost : this.home;
      if (!this.planRoute(target)) this.planRoute(this.home);
    }

    const next = this.route[this.routeIndex++];
    if (next) { this.x = next.x; this.y = next.y; }
    if (this.x === player.x && this.y === player.y) return 'caught';
    return null;
  }

  /** True when standing on the player's cell (player walked into it). */
  touches(player) {
    return this.x === player.x && this.y === player.y;
  }
}
