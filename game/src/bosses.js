// Bosses: every fifth wave is one of three named giants of Slingmoon's own
// sky — a comet maw, a void lantern, a broken moon. A boss flies in, holds
// at a standoff from the planet, drifts slowly around it and sheds minion
// meteors until the player's pulses (or a knocked meteor slammed into it)
// wear its health bar down. The wave cannot clear while a boss lives.

import { BOSS, FONT, PALETTE, PLANET } from './config.js';
import { spawnMeteor } from './meteors.js';

/**
 * The three bosses, in the order they first appear. `hp` is the health of
 * the first appearance; each later appearance of any boss adds 6.
 */
export const BOSSES = [
  { kind: 'maw', name: "HALLEY'S MAW", read: 'IT EATS COMETS FOR BREAKFAST', radius: 74, hp: 14, minion: 'rock' },
  { kind: 'lantern', name: 'THE VOID LANTERN', read: 'ITS LIGHT IS A TRAP', radius: 66, hp: 18, minion: 'shard' },
  { kind: 'khronos', name: 'KHRONOS, THE BROKEN MOON', read: 'IT FELL ONCE — IT REMEMBERS', radius: 80, hp: 22, minion: 'rock' },
];

/** Which boss a boss wave fields, and how tough it is this time around. */
export function bossForWave(wave) {
  const appearance = Math.max(1, Math.floor(wave / 5));
  const def = BOSSES[(appearance - 1) % BOSSES.length];
  return { ...def, hp: def.hp + (appearance - 1) * 6 };
}

/** True for the waves that field a boss: every fifth. */
export function isBossWave(wave) {
  return wave > 0 && wave % 5 === 0;
}

/**
 * Bring a boss in: it starts far outside the field on a random bearing and
 * eases in to its standoff ring around the planet.
 */
export function createBoss(rng, wave) {
  const def = bossForWave(wave);
  const angle = rng.range(0, Math.PI * 2);
  return {
    ...def,
    wave,
    maxHp: def.hp,
    angle,
    /** Distance from the planet; starts far out, eases to the standoff. */
    orbitRadius: 780,
    x: PLANET.x + Math.cos(angle) * 780,
    y: PLANET.y + Math.sin(angle) * 780,
    /** Seconds left on the white hit flash. */
    flash: 0,
    /** Seconds until it sheds its next minion. */
    minionTimer: 1.2,
    /** Fixed jagged outline for the maw, so its silhouette never changes. */
    bumps: Array.from({ length: 11 }, () => rng.range(0.8, 1.16)),
    spin: rng.range(0.2, 0.5),
    faceAngle: rng.range(0, Math.PI * 2),
  };
}

/**
 * Advance a boss: ease in to the standoff, drift around the planet, and
 * shed minions of its kind up to the live cap. Minions are flagged so the
 * wave's progress chip never counts them against the wave's own total.
 */
export function updateBoss(boss, rng, meteors, dt, wave) {
  if (boss.flash > 0) boss.flash = Math.max(0, boss.flash - dt);
  boss.faceAngle += boss.spin * dt;
  boss.angle += BOSS.orbitSpeed * dt;
  boss.orbitRadius += (BOSS.standoff - boss.orbitRadius) * Math.min(1, dt * 0.7);
  boss.x = PLANET.x + Math.cos(boss.angle) * boss.orbitRadius;
  boss.y = PLANET.y + Math.sin(boss.angle) * boss.orbitRadius;
  boss.minionTimer -= dt;
  if (boss.minionTimer <= 0) {
    boss.minionTimer = BOSS.minionInterval;
    const live = meteors.filter((meteor) => meteor.minion).length;
    if (live < BOSS.maxMinions && boss.orbitRadius < BOSS.standoff + 90) {
      const minion = spawnMeteor(rng, boss.minion, wave, { x: boss.x, y: boss.y });
      minion.minion = true;
      meteors.push(minion);
    }
  }
}

/** Wear a boss down. Returns true when this hit felled it. */
export function hitBoss(boss, damage) {
  boss.hp -= damage;
  boss.flash = 0.28;
  return boss.hp <= 0;
}

/** The jagged comet-head outline of the Maw, traced but not filled. */
function traceMaw(ctx, boss) {
  ctx.beginPath();
  for (let index = 0; index < boss.bumps.length; index += 1) {
    const angle = (index / boss.bumps.length) * Math.PI * 2;
    const r = boss.radius * boss.bumps[index];
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (index === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** Facet shading clipped inside a traced outline: pale to the light, dark away. */
function paintFacets(ctx, radius) {
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(255, 240, 214, 0.32)';
  ctx.beginPath();
  ctx.moveTo(-radius * 1.1, -radius * 1.1);
  ctx.lineTo(radius * 0.45, -radius * 1.1);
  ctx.lineTo(-radius * 0.25, radius * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(10, 6, 20, 0.34)';
  ctx.beginPath();
  ctx.moveTo(radius * 1.1, radius * 1.1);
  ctx.lineTo(-radius * 0.5, radius * 1.1);
  ctx.lineTo(radius * 0.3, -radius * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** The Maw: a jagged comet head with a flame tail and a white-hot gullet. */
function drawMaw(ctx, boss, time) {
  // Flame tail: three tongues trailing tangentially behind the drift.
  const back = boss.angle + Math.PI / 2 + Math.PI;
  ctx.save();
  ctx.rotate(back - boss.faceAngle);
  for (const [offset, length, width] of [[-0.35, 1.9, 0.34], [0, 2.4, 0.44], [0.35, 1.7, 0.3]]) {
    const flicker = 1 + Math.sin(time * 11 + offset * 7) * 0.12;
    const grad = ctx.createLinearGradient(0, 0, -boss.radius * length * flicker, 0);
    grad.addColorStop(0, 'rgba(255, 156, 66, 0.85)');
    grad.addColorStop(1, 'rgba(255, 92, 60, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, Math.sin(offset) * boss.radius * 0.6);
    ctx.lineTo(-boss.radius * length * flicker, Math.sin(offset) * boss.radius * 0.6 + Math.sin(offset + 1.2) * boss.radius * width);
    ctx.lineTo(0, Math.sin(offset) * boss.radius * 0.6 + boss.radius * width * 1.6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  const body = ctx.createRadialGradient(-boss.radius * 0.3, -boss.radius * 0.3, 4, 0, 0, boss.radius);
  body.addColorStop(0, '#d8a97c');
  body.addColorStop(0.6, '#9c7a5e');
  body.addColorStop(1, '#5f4636');
  traceMaw(ctx, boss);
  ctx.fillStyle = body;
  ctx.fill();
  traceMaw(ctx, boss);
  paintFacets(ctx, boss.radius);
  traceMaw(ctx, boss);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 5;
  ctx.stroke();
  // The gullet: a white-hot jagged crack across the face.
  ctx.strokeStyle = '#fff3cf';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-boss.radius * 0.55, boss.radius * 0.1);
  ctx.lineTo(-boss.radius * 0.2, boss.radius * 0.3);
  ctx.lineTo(boss.radius * 0.15, boss.radius * 0.05);
  ctx.lineTo(boss.radius * 0.5, boss.radius * 0.28);
  ctx.stroke();
  ctx.fillStyle = '#ff8c42';
  ctx.beginPath();
  ctx.arc(-boss.radius * 0.28, -boss.radius * 0.3, boss.radius * 0.1, 0, Math.PI * 2);
  ctx.arc(boss.radius * 0.3, -boss.radius * 0.24, boss.radius * 0.08, 0, Math.PI * 2);
  ctx.fill();
}

/** The Void Lantern: a dark sphere with a burning core and a brass ring. */
function drawLantern(ctx, boss, time) {
  // Hanging links above the sphere.
  ctx.strokeStyle = '#8d99a8';
  ctx.lineWidth = 5;
  for (let index = 0; index < 3; index += 1) {
    ctx.beginPath();
    ctx.arc(0, -boss.radius - 12 - index * 17, 8, 0, Math.PI * 2);
    ctx.stroke();
  }
  const body = ctx.createRadialGradient(-boss.radius * 0.3, -boss.radius * 0.35, 4, 0, 0, boss.radius);
  body.addColorStop(0, '#6d439e');
  body.addColorStop(0.6, PALETTE.orb);
  body.addColorStop(1, '#24103f');
  ctx.beginPath();
  ctx.arc(0, 0, boss.radius, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, boss.radius, 0, Math.PI * 2);
  paintFacets(ctx, boss.radius);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(0, 0, boss.radius, 0, Math.PI * 2);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 5;
  ctx.stroke();
  // The burning core: its light is the trap.
  const pulse = 0.85 + Math.sin(time * 3.2) * 0.15;
  const core = ctx.createRadialGradient(0, 0, 1, 0, 0, boss.radius * 0.52 * pulse);
  core.addColorStop(0, '#ffffff');
  core.addColorStop(0.35, PALETTE.orbCore);
  core.addColorStop(1, 'rgba(199, 125, 255, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, boss.radius * 0.52 * pulse, 0, Math.PI * 2);
  ctx.fill();
  // Brass ring around the sphere.
  ctx.strokeStyle = '#ffb02e';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, 0, boss.radius * 0.78, 0, Math.PI * 2);
  ctx.stroke();
}

/** Khronos: a cracked crescent moon, pale gold, with crater pocks. */
function drawKhronos(ctx, boss) {
  ctx.save();
  ctx.rotate(0.6);
  const body = ctx.createRadialGradient(-boss.radius * 0.3, -boss.radius * 0.3, 4, 0, 0, boss.radius);
  body.addColorStop(0, '#fff3cf');
  body.addColorStop(0.6, '#ffd27a');
  body.addColorStop(1, '#c98a2d');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, boss.radius, 0, Math.PI * 2);
  ctx.fill();
  // The bite: a shadow disc cuts the crescent.
  ctx.fillStyle = PALETTE.space;
  ctx.beginPath();
  ctx.arc(boss.radius * 0.52, -boss.radius * 0.3, boss.radius * 0.78, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, boss.radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(boss.radius * 0.52, -boss.radius * 0.3, boss.radius * 0.78, 0, Math.PI * 2);
  ctx.stroke();
  // Cracks across the lit face: it fell once.
  ctx.strokeStyle = 'rgba(90, 52, 10, 0.85)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-boss.radius * 0.6, -boss.radius * 0.5);
  ctx.lineTo(-boss.radius * 0.3, -boss.radius * 0.1);
  ctx.lineTo(-boss.radius * 0.42, boss.radius * 0.3);
  ctx.moveTo(-boss.radius * 0.3, -boss.radius * 0.1);
  ctx.lineTo(-boss.radius * 0.02, boss.radius * 0.12);
  ctx.stroke();
  ctx.fillStyle = 'rgba(160, 104, 32, 0.5)';
  for (const [cx, cy, cr] of [[-0.55, 0.42, 0.13], [-0.2, -0.55, 0.1], [-0.62, -0.15, 0.09]]) {
    ctx.beginPath();
    ctx.arc(boss.radius * cx, boss.radius * cy, boss.radius * cr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** A boss, drawn big and bold: silhouette, facets, ink outline, hit flash. */
export function drawBoss(ctx, boss, time) {
  ctx.save();
  ctx.translate(boss.x, boss.y);
  // Danger halo, so the eye finds the giant first.
  ctx.globalAlpha = 0.3 + Math.sin(time * 5) * 0.08;
  ctx.fillStyle = '#ff5a3c';
  ctx.beginPath();
  ctx.arc(0, 0, boss.radius * 1.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.rotate(boss.faceAngle);
  if (boss.kind === 'maw') drawMaw(ctx, boss, time);
  else if (boss.kind === 'lantern') drawLantern(ctx, boss, time);
  else drawKhronos(ctx, boss);
  ctx.restore();
  if (boss.flash > 0) {
    ctx.globalAlpha = Math.min(1, boss.flash * 3.2);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, boss.radius * 1.02, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/**
 * The boss name plate and health bar, top centre under the score: the name
 * at poster size and a segmented bar that shows the damage at a glance.
 */
export function drawBossBar(ctx, boss) {
  const width = 560;
  const x = (1280 - width) / 2;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 27px ${FONT}`;
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(4, 8, 26, 0.95)';
  ctx.strokeText(boss.name, 640, 112);
  ctx.fillStyle = '#ffb02e';
  ctx.fillText(boss.name, 640, 112);
  // Bar shell.
  ctx.fillStyle = 'rgba(6, 12, 32, 0.8)';
  ctx.beginPath();
  ctx.roundRect(x, 128, width, 20, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 3;
  ctx.stroke();
  // Fill, shifting from gold to red as the boss wears down.
  const fraction = Math.max(0, boss.hp / boss.maxHp);
  if (fraction > 0) {
    ctx.fillStyle = fraction > 0.5 ? '#ffc233' : fraction > 0.25 ? '#ff8c42' : '#ff4d4d';
    ctx.beginPath();
    ctx.roundRect(x + 3, 131, (width - 6) * fraction, 14, 7);
    ctx.fill();
  }
  // Segment ticks, one per 4 health, so partial damage reads exactly.
  ctx.strokeStyle = 'rgba(4, 8, 26, 0.65)';
  ctx.lineWidth = 2;
  for (let hp = 4; hp < boss.maxHp; hp += 4) {
    const tickX = x + 3 + (width - 6) * (hp / boss.maxHp);
    ctx.beginPath();
    ctx.moveTo(tickX, 130);
    ctx.lineTo(tickX, 146);
    ctx.stroke();
  }
  ctx.restore();
}
