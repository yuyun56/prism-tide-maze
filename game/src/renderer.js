// renderer.js — all drawing: the stained-glass board (camera follows the
// player) and the chart/minimap that fills in as halls are explored.

import { DIRS } from './maze-generator.js';
import { cellHash } from './rng.js';

export const CELL = 46;
const BOARD_W = 920;
const BOARD_H = 698;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Camera top-left in cell units, clamped so the maze fills the board. */
function cameraFor(state) {
  const { level, player } = state;
  const viewCols = BOARD_W / CELL, viewRows = BOARD_H / CELL;
  // Centre a maze smaller than the viewport; otherwise follow, clamped.
  const axis = (pos, view, size) => size <= view
    ? (size - view) / 2
    : Math.max(0, Math.min(pos + 0.5 - view / 2, size - view));
  return {
    x: axis(player.renderX, viewCols, level.cols),
    y: axis(player.renderY, viewRows, level.rows),
  };
}

function drawFloor(ctx, state, cam) {
  const { level } = state;
  const pal = level.spec.palette;
  const x0 = Math.max(0, Math.floor(cam.x)), x1 = Math.min(level.cols - 1, Math.ceil(cam.x + BOARD_W / CELL));
  const y0 = Math.max(0, Math.floor(cam.y)), y1 = Math.min(level.rows - 1, Math.ceil(cam.y + BOARD_H / CELL));
  // Deep indigo sea behind/beyond the maze.
  const sea = ctx.createLinearGradient(0, 0, BOARD_W, BOARD_H);
  sea.addColorStop(0, '#1c1250'); sea.addColorStop(0.55, '#241664'); sea.addColorStop(1, '#150d3d');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const px = (x - cam.x) * CELL, py = (y - cam.y) * CELL;
      const pick = cellHash(x, y, level.depthIndex);
      ctx.fillStyle = pal.floor[Math.floor(pick * pal.floor.length) % pal.floor.length];
      ctx.fillRect(px, py, CELL, CELL);
      // Stained-glass facet: a lighter diagonal pane on some tiles.
      if (pick > 0.55) {
        ctx.fillStyle = 'rgba(255,255,255,0.055)';
        ctx.beginPath();
        ctx.moveTo(px, py + CELL); ctx.lineTo(px + CELL, py); ctx.lineTo(px + CELL, py + CELL);
        ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(10,6,36,0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, CELL - 1, CELL - 1);
      if (!state.explored.has(x + ',' + y)) {
        ctx.fillStyle = 'rgba(8,5,30,0.34)';
        ctx.fillRect(px, py, CELL, CELL);
      }
    }
  }
}

function drawWalls(ctx, state, cam) {
  const { level } = state;
  const pal = level.spec.palette;
  const x0 = Math.max(0, Math.floor(cam.x) - 1), x1 = Math.min(level.cols - 1, Math.ceil(cam.x + BOARD_W / CELL));
  const y0 = Math.max(0, Math.floor(cam.y) - 1), y1 = Math.min(level.rows - 1, Math.ceil(cam.y + BOARD_H / CELL));
  ctx.lineCap = 'round';
  // Two passes: dark lead came first, then the jewel glass core.
  for (const pass of [0, 1]) {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const walls = level.walls[y * level.cols + x];
        const px = (x - cam.x) * CELL, py = (y - cam.y) * CELL;
        for (const dir of DIRS) {
          if (!(walls & dir.bit)) continue;
          // Draw each shared wall once (north/west belong to the neighbour).
          if ((dir.name === 'south' && y < level.rows - 1) || (dir.name === 'east' && x < level.cols - 1)) continue;
          let ax = px, ay = py, bx = px, by = py;
          if (dir.name === 'north') { bx = px + CELL; }
          if (dir.name === 'south') { ay = py + CELL; bx = px + CELL; by = py + CELL; }
          if (dir.name === 'west') { by = py + CELL; }
          if (dir.name === 'east') { ax = px + CELL; bx = px + CELL; by = py + CELL; }
          if (pass === 0) {
            ctx.strokeStyle = 'rgba(12,7,40,0.92)';
            ctx.lineWidth = 11;
          } else {
            const pick = cellHash(x * 3 + dir.bit, y * 3, level.depthIndex + 7);
            ctx.strokeStyle = pal.wall[Math.floor(pick * pal.wall.length) % pal.wall.length];
            ctx.lineWidth = 6.5;
            ctx.shadowColor = pal.glow;
            ctx.shadowBlur = 7;
          }
          ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
          ctx.shadowBlur = 0;
        }
      }
    }
  }
}

function cellCenter(cam, x, y) {
  return { px: (x - cam.x + 0.5) * CELL, py: (y - cam.y + 0.5) * CELL };
}

function drawExit(ctx, state, cam, now) {
  const { level } = state;
  const { px, py } = cellCenter(cam, level.exit.x, level.exit.y);
  const pulse = 0.5 + 0.5 * Math.sin(now / 280);
  // Light beam so the way out reads at a glance, even shrunk in a screenshot.
  const beam = ctx.createLinearGradient(px, py - 150, px, py);
  beam.addColorStop(0, 'rgba(255,215,94,0)');
  beam.addColorStop(1, `rgba(255,215,94,${0.34 + pulse * 0.2})`);
  ctx.fillStyle = beam;
  ctx.fillRect(px - 13, py - 150, 26, 150);
  const halo = ctx.createRadialGradient(px, py, 2, px, py, 42 + pulse * 10);
  halo.addColorStop(0, 'rgba(255,240,170,0.95)');
  halo.addColorStop(0.45, 'rgba(255,195,64,0.55)');
  halo.addColorStop(1, 'rgba(255,195,64,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(px, py, 52, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = i === 0 ? '#fff3c4' : '#ffd75e';
    ctx.lineWidth = 3.5 - i * 0.7;
    ctx.beginPath();
    ctx.arc(px, py, 9 + i * 7 + pulse * 2.5, now / 900 + i, now / 900 + i + Math.PI * 1.55);
    ctx.stroke();
  }
  ctx.fillStyle = '#fff7d6';
  ctx.beginPath(); ctx.arc(px, py, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.font = '700 13px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(20,12,4,0.75)';
  const labelW = 52;
  roundRect(ctx, px - labelW / 2, py - 46, labelW, 20, 10); ctx.fill();
  ctx.fillStyle = '#ffd75e';
  ctx.fillText('EXIT', px, py - 32);
}

function drawPickups(ctx, state, cam, now) {
  const { level } = state;
  for (const shard of level.shards) {
    if (shard.taken) continue;
    const { px, py } = cellCenter(cam, shard.x, shard.y);
    const bob = Math.sin(now / 420 + shard.x * 1.7 + shard.y) * 3;
    ctx.save();
    ctx.translate(px, py + bob);
    ctx.rotate(now / 1400 + shard.x);
    ctx.shadowColor = '#5ee7ff'; ctx.shadowBlur = 12;
    ctx.fillStyle = '#5ee7ff';
    ctx.beginPath();
    ctx.moveTo(0, -11); ctx.lineTo(7, 0); ctx.lineTo(0, 11); ctx.lineTo(-7, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(0, -11); ctx.lineTo(7, 0); ctx.lineTo(0, 0);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  for (const keyItem of level.keys) {
    if (keyItem.taken) continue;
    const { px, py } = cellCenter(cam, keyItem.x, keyItem.y);
    const bob = Math.sin(now / 380 + keyItem.x) * 2.5;
    ctx.save();
    ctx.translate(px, py + bob);
    ctx.shadowColor = '#ffd75e'; ctx.shadowBlur = 14;
    ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(-6, -4, 7, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-1, 1); ctx.lineTo(11, 11); ctx.stroke();
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(6, 6); ctx.lineTo(11, 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(10, 10); ctx.lineTo(15, 6); ctx.stroke();
    ctx.restore();
  }
  for (const gate of level.gates) {
    if (gate.open) continue;
    const px = (gate.x - cam.x) * CELL, py = (gate.y - cam.y) * CELL;
    ctx.fillStyle = 'rgba(46,26,8,0.88)';
    roundRect(ctx, px + 3, py + 3, CELL - 6, CELL - 6, 7); ctx.fill();
    ctx.strokeStyle = '#ffb84d'; ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const bx = px + 10 + i * 9;
      ctx.beginPath(); ctx.moveTo(bx, py + 6); ctx.lineTo(bx, py + CELL - 6); ctx.stroke();
    }
    ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(px + 5, py + CELL / 2); ctx.lineTo(px + CELL - 5, py + CELL / 2); ctx.stroke();
    // Padlock.
    ctx.fillStyle = '#ffd75e';
    roundRect(ctx, px + CELL / 2 - 8, py + CELL / 2 - 4, 16, 14, 3); ctx.fill();
    ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(px + CELL / 2, py + CELL / 2 - 4, 6, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#4a2c05';
    ctx.beginPath(); ctx.arc(px + CELL / 2, py + CELL / 2 + 3, 2.6, 0, Math.PI * 2); ctx.fill();
  }
}

function drawSentinels(ctx, state, cam, now) {
  for (const s of state.sentinels) {
    const { px, py } = cellCenter(cam, s.renderX, s.renderY);
    const pulse = 0.5 + 0.5 * Math.sin(now / 240 + s.home.x);
    const halo = ctx.createRadialGradient(px, py, 2, px, py, 34);
    halo.addColorStop(0, s.chasing ? 'rgba(255,77,109,0.75)' : 'rgba(255,77,109,0.42)');
    halo.addColorStop(1, 'rgba(255,77,109,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(px, py, 34, 0, Math.PI * 2); ctx.fill();
    // Spiked violet orb.
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(now / 1600);
    ctx.fillStyle = '#7c2d5e';
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const r = i % 2 === 0 ? 17 : 12.5;
      const a = (i / 16) * Math.PI * 2;
      const vx = Math.cos(a) * r, vy = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
    }
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ff4d6d';
    ctx.beginPath(); ctx.arc(px, py, 11 + pulse * 1.6, 0, Math.PI * 2); ctx.fill();
    // The watching eye, aimed at the player when chasing.
    const dx = state.player.renderX - s.renderX, dy = state.player.renderY - s.renderY;
    const len = Math.hypot(dx, dy) || 1;
    const ex = s.chasing ? (dx / len) * 3.4 : Math.sin(now / 700 + s.home.y) * 2.6;
    const ey = s.chasing ? (dy / len) * 3.4 : Math.cos(now / 900) * 2;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(px + ex, py + ey, 5.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2a0a18';
    ctx.beginPath(); ctx.arc(px + ex * 1.5, py + ey * 1.5, 2.7, 0, Math.PI * 2); ctx.fill();
    if (s.chasing) {
      ctx.font = '700 15px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff8fab';
      ctx.fillText('!', px, py - 24);
    }
  }
}

function drawPlayer(ctx, state, cam, now) {
  const p = state.player;
  const { px, py } = cellCenter(cam, p.renderX, p.renderY);
  // Rainbow trail.
  for (let i = 0; i < p.trail.length; i++) {
    const t = p.trail[i];
    const tp = cellCenter(cam, t.x, t.y);
    ctx.fillStyle = `hsla(${(now / 9 + i * 36) % 360}, 95%, 68%, ${0.05 + (i / p.trail.length) * 0.16})`;
    ctx.beginPath(); ctx.arc(tp.px, tp.py, 6 + i * 0.8, 0, Math.PI * 2); ctx.fill();
  }
  const blink = now < p.invulnUntil && Math.floor(now / 110) % 2 === 0;
  if (blink) ctx.globalAlpha = 0.35;
  const halo = ctx.createRadialGradient(px, py, 2, px, py, 40);
  halo.addColorStop(0, 'rgba(255,255,255,0.85)');
  halo.addColorStop(0.4, 'rgba(94,231,255,0.4)');
  halo.addColorStop(1, 'rgba(94,231,255,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(px, py, 40, 0, Math.PI * 2); ctx.fill();
  // Faceted prism body.
  const r = 15 + Math.sin(now / 300) * 1.2;
  const facets = ['#ff5e8a', '#ffb84d', '#ffe95e', '#6dffa8', '#5ee7ff', '#8a7bff'];
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * Math.PI * 2 + now / 2400;
    const a1 = ((i + 1) / 6) * Math.PI * 2 + now / 2400;
    ctx.fillStyle = facets[i];
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.cos(a0) * r, py + Math.sin(a0) * r);
    ctx.lineTo(px + Math.cos(a1) * r, py + Math.sin(a1) * r);
    ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(px, py, 6.4, 0, Math.PI * 2); ctx.fill();
  // Eyes look toward facing.
  const ex = p.facing.dx * 2.6, ey = p.facing.dy * 2.6;
  ctx.fillStyle = '#241664';
  ctx.beginPath(); ctx.arc(px - 2.6 + ex, py - 0.6 + ey, 1.7, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(px + 2.6 + ex, py - 0.6 + ey, 1.7, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
}

/** Golden edge chevron pointing to the exit when it is off-screen. */
function drawExitCompass(ctx, state, cam, now) {
  const { level, player } = state;
  const { px, py } = cellCenter(cam, level.exit.x, level.exit.y);
  if (px > -20 && px < BOARD_W + 20 && py > -20 && py < BOARD_H + 20) return;
  const pp = cellCenter(cam, player.renderX, player.renderY);
  const angle = Math.atan2(py - pp.py, px - pp.px);
  const cx = Math.max(44, Math.min(BOARD_W - 44, pp.px + Math.cos(angle) * 330));
  const cy = Math.max(44, Math.min(BOARD_H - 44, pp.py + Math.sin(angle) * 250));
  const pulse = 0.5 + 0.5 * Math.sin(now / 260);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.shadowColor = '#ffd75e'; ctx.shadowBlur = 16 + pulse * 10;
  ctx.fillStyle = 'rgba(30,20,4,0.85)';
  ctx.beginPath(); ctx.arc(0, 0, 27, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.rotate(angle);
  ctx.fillStyle = '#ffd75e';
  ctx.beginPath();
  ctx.moveTo(15, 0); ctx.lineTo(-7, -10); ctx.lineTo(-2, 0); ctx.lineTo(-7, 10);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.font = '700 11.5px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd75e';
  ctx.fillText('EXIT', cx, cy + 42);
}

function drawParticles(ctx, state, cam) {
  for (const particle of state.particles) {
    const { px, py } = cellCenter(cam, particle.x, particle.y);
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    ctx.fillStyle = particle.color;
    ctx.beginPath(); ctx.arc(px, py, particle.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.font = '700 16px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  for (const floater of state.floaters) {
    const { px, py } = cellCenter(cam, floater.x, floater.y);
    ctx.globalAlpha = Math.max(0, floater.life / floater.maxLife);
    ctx.fillStyle = floater.color;
    ctx.fillText(floater.text, px, py - 24 - (1 - floater.life / floater.maxLife) * 26);
  }
  ctx.globalAlpha = 1;
}

/** Draw the main board. `now` is a millisecond clock for animation. */
export function drawBoard(ctx, state, now) {
  const cam = cameraFor(state);
  drawFloor(ctx, state, cam);
  drawPickups(ctx, state, cam, now);
  drawExit(ctx, state, cam, now);
  drawWalls(ctx, state, cam);
  drawSentinels(ctx, state, cam, now);
  drawPlayer(ctx, state, cam, now);
  drawParticles(ctx, state, cam);
  drawExitCompass(ctx, state, cam, now);
  // Vignette to seat the board in its frame.
  const vignette = ctx.createRadialGradient(BOARD_W / 2, BOARD_H / 2, BOARD_H * 0.42, BOARD_W / 2, BOARD_H / 2, BOARD_W * 0.72);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(6,3,26,0.42)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);
}

/** Draw the chart: explored halls fill in, the exit always glows gold. */
export function drawMinimap(ctx, state, now) {
  const { level } = state;
  const W = 288, H = 216;
  ctx.fillStyle = '#140d38';
  ctx.fillRect(0, 0, W, H);
  const cell = Math.min(W / level.cols, H / level.rows);
  const ox = (W - cell * level.cols) / 2, oy = (H - cell * level.rows) / 2;
  const pal = level.spec.palette;
  for (let y = 0; y < level.rows; y++) {
    for (let x = 0; x < level.cols; x++) {
      const px = ox + x * cell, py = oy + y * cell;
      const seen = state.explored.has(x + ',' + y);
      const charted = seen || state.revealed.has(x + ',' + y);
      if (!charted) {
        ctx.fillStyle = 'rgba(120,100,220,0.13)';
        ctx.fillRect(px + cell * 0.32, py + cell * 0.32, cell * 0.36, cell * 0.36);
        continue;
      }
      ctx.fillStyle = seen ? pal.floor[2] : 'rgba(94,231,255,0.20)';
      ctx.fillRect(px, py, cell, cell);
      const walls = level.walls[y * level.cols + x];
      ctx.strokeStyle = seen ? pal.wall[0] : 'rgba(94,231,255,0.55)';
      ctx.lineWidth = Math.max(1.4, cell * 0.22);
      ctx.beginPath();
      if (walls & 1) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (walls & 8) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      if (y === level.rows - 1 && (walls & 4)) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
      if (x === level.cols - 1 && (walls & 2)) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
      ctx.stroke();
    }
  }
  const dot = (x, y, r, color, glow) => {
    ctx.save();
    if (glow) { ctx.shadowColor = color; ctx.shadowBlur = 9; }
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(ox + (x + 0.5) * cell, oy + (y + 0.5) * cell, r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };
  for (const shard of level.shards) {
    if (!shard.taken && state.explored.has(shard.x + ',' + shard.y)) dot(shard.x, shard.y, 2.2, '#5ee7ff');
  }
  for (const keyItem of level.keys) {
    if (!keyItem.taken && (state.explored.has(keyItem.x + ',' + keyItem.y) || state.revealed.has(keyItem.x + ',' + keyItem.y))) {
      dot(keyItem.x, keyItem.y, 3.4, '#ffb84d', true);
    }
  }
  for (const gate of level.gates) {
    if (!gate.open && state.explored.has(gate.x + ',' + gate.y)) {
      ctx.fillStyle = '#ffb84d';
      ctx.fillRect(ox + gate.x * cell + 1, oy + gate.y * cell + 1, cell - 2, cell - 2);
    }
  }
  for (const s of state.sentinels) {
    if (state.explored.has(s.x + ',' + s.y) || state.revealed.has(s.x + ',' + s.y)) dot(s.x, s.y, 3.4, '#ff4d6d', true);
  }
  // The golden exit is always charted: the destination is never a secret.
  const pulse = 3.6 + Math.sin(now / 260) * 1.1;
  dot(level.exit.x, level.exit.y, pulse + 2.6, 'rgba(255,215,94,0.35)');
  dot(level.exit.x, level.exit.y, pulse, '#ffd75e', true);
  dot(state.player.x, state.player.y, 4.2, '#ffffff', true);
  dot(state.player.x, state.player.y, 2.2, '#5ee7ff');
}
