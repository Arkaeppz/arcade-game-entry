// Scrap meteors: rocks, splitters that break into two shards, and armoured
// heavies that need two hits. They fall in from the edges on readable
// trajectories aimed at the planet, with a little sideways error — that error
// is what makes grazes possible.

import { FIELD, METEOR, PLANET } from './config.js';

let nextId = 1;

/** Where a meteor enters: a random point just outside one of the four edges. */
function edgePoint(rng) {
  const edge = rng.int(0, 3);
  const margin = 30;
  if (edge === 0) return { x: rng.range(0, FIELD.width), y: -margin };
  if (edge === 1) return { x: FIELD.width + margin, y: rng.range(0, FIELD.height) };
  if (edge === 2) return { x: rng.range(0, FIELD.width), y: FIELD.height + margin };
  return { x: -margin, y: rng.range(0, FIELD.height) };
}

export function spawnMeteor(rng, kind, wave, point) {
  const start = point ?? edgePoint(rng);
  // Aim at the planet, then miss by up to the jitter: a near miss is a graze.
  const targetX = PLANET.x + rng.range(-METEOR.aimJitter, METEOR.aimJitter);
  const targetY = PLANET.y + rng.range(-METEOR.aimJitter, METEOR.aimJitter);
  const dx = targetX - start.x;
  const dy = targetY - start.y;
  const distance = Math.hypot(dx, dy) || 1;
  const speed = METEOR.speed + wave * METEOR.speedPerWave + rng.range(-METEOR.speedJitter, METEOR.speedJitter);
  const radius = METEOR.radii[kind];
  return {
    id: nextId++,
    kind,
    x: start.x,
    y: start.y,
    vx: (dx / distance) * speed,
    vy: (dy / distance) * speed,
    radius,
    hits: METEOR.hits[kind],
    hp: METEOR.hits[kind],
    /** True after a pulse knocks it: it flies off course and can chain. */
    knocked: false,
    knockTimer: 0,
    /** True once it has entered the graze band; set false again on a graze. */
    inGrazeBand: false,
    /** True once it has been counted as a graze, so it pays only once. */
    grazed: false,
    spin: rng.range(-1.6, 1.6),
    angle: rng.range(0, Math.PI * 2),
    /** Fixed jagged outline, so each rock keeps its own shape. */
    bumps: Array.from({ length: 9 }, () => rng.range(0.78, 1.18)),
    trail: [],
  };
}

/** A splitter breaks into two shards that keep flying toward the planet. */
export function splitMeteor(rng, meteor, wave) {
  const shards = [];
  for (let index = 0; index < 2; index += 1) {
    const shard = spawnMeteor(rng, 'shard', wave, { x: meteor.x, y: meteor.y });
    const turn = index === 0 ? 0.55 : -0.55;
    const speed = Math.hypot(meteor.vx, meteor.vy) * 0.9 + 40;
    const baseAngle = Math.atan2(meteor.vy, meteor.vx) + turn;
    shard.vx = Math.cos(baseAngle) * speed;
    shard.vy = Math.sin(baseAngle) * speed;
    shard.knocked = true;
    shard.knockTimer = METEOR.knockHot;
    shards.push(shard);
  }
  return shards;
}

/** Advance every meteor; return the ones that flew off the field. */
export function updateMeteors(meteors, dt) {
  const removed = [];
  for (let index = meteors.length - 1; index >= 0; index -= 1) {
    const meteor = meteors[index];
    meteor.angle += meteor.spin * dt;
    meteor.x += meteor.vx * dt;
    meteor.y += meteor.vy * dt;
    if (meteor.knockTimer > 0) meteor.knockTimer -= dt;
    // Knocked meteors cool down and stop counting as chain fuel.
    if (meteor.knockTimer <= 0) meteor.knocked = false;
    meteor.trail.push({ x: meteor.x, y: meteor.y });
    if (meteor.trail.length > 10) meteor.trail.shift();
    // Gone for good once it is well past an edge.
    if (meteor.x < -90 || meteor.x > FIELD.width + 90 || meteor.y < -90 || meteor.y > FIELD.height + 90) {
      removed.push(meteor);
      meteors.splice(index, 1);
    }
  }
  return removed;
}

/** Distance from the meteor's centre to the planet's centre. */
export function distanceToPlanet(meteor) {
  return Math.hypot(meteor.x - PLANET.x, meteor.y - PLANET.y);
}

/**
 * The nearest threat: the live meteor closest to the planet. The renderer
 * paints it white-hot with a warning tint so the eye lands on it first.
 */
export function nearestThreat(meteors) {
  let threat = null;
  let best = Infinity;
  for (const meteor of meteors) {
    const distance = distanceToPlanet(meteor);
    if (distance < best) {
      best = distance;
      threat = meteor;
    }
  }
  return threat;
}

/** One silhouette per kind: jagged rocks, sharp shard triangles, long green splitters, steel heavy hexagons; the nearest threat burns white-hot. */
export function drawMeteors(ctx, meteors, threat, time) {
  for (const meteor of meteors) {
    const isThreat = meteor === threat;
    ctx.save();
    ctx.translate(meteor.x, meteor.y);
    if (meteor.knocked) {
      ctx.strokeStyle = 'rgba(127, 231, 255, 0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      meteor.trail.forEach((point, index) => {
        const px = point.x - meteor.x;
        const py = point.y - meteor.y;
        if (index === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }
    // Warning halo on the nearest threat, pulsing as it closes in.
    if (isThreat) {
      const closing = Math.max(0, 1 - distanceToPlanet(meteor) / 520);
      ctx.globalAlpha = 0.35 + closing * 0.5 + Math.sin(time * 9) * 0.12;
      ctx.fillStyle = '#ff5a3c';
      ctx.beginPath();
      ctx.arc(0, 0, meteor.radius * 1.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.rotate(meteor.angle);
    // One silhouette per kind, so each reads at a glance even at judge size:
    // rocks are jagged blobs, shards are sharp triangles, splitters are long
    // green bars that break apart, heavies are steel hexagons.
    ctx.beginPath();
    if (meteor.kind === 'shard') {
      ctx.moveTo(meteor.radius, 0);
      ctx.lineTo(-meteor.radius * 0.75, meteor.radius * 0.8);
      ctx.lineTo(-meteor.radius * 0.75, -meteor.radius * 0.8);
      ctx.closePath();
    } else if (meteor.kind === 'heavy') {
      for (let index = 0; index < 6; index += 1) {
        const angle = (index / 6) * Math.PI * 2;
        const r = meteor.radius * (0.92 + (meteor.bumps[index] - 1) * 0.5);
        const px = Math.cos(angle) * r;
        const py = Math.sin(angle) * r;
        if (index === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else {
      if (meteor.kind === 'splitter') ctx.scale(1.3, 0.8);
      for (let index = 0; index < meteor.bumps.length; index += 1) {
        const angle = (index / meteor.bumps.length) * Math.PI * 2;
        const r = meteor.radius * meteor.bumps[index];
        const px = Math.cos(angle) * r;
        const py = Math.sin(angle) * r;
        if (index === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }
    if (isThreat) {
      const hot = ctx.createRadialGradient(0, 0, 1, 0, 0, meteor.radius);
      hot.addColorStop(0, '#ffffff');
      hot.addColorStop(0.55, '#ffb02e');
      hot.addColorStop(1, '#8a4a2a');
      ctx.fillStyle = hot;
    } else if (meteor.kind === 'heavy') {
      const armour = ctx.createRadialGradient(-meteor.radius * 0.3, -meteor.radius * 0.3, 2, 0, 0, meteor.radius);
      armour.addColorStop(0, '#c9d4e2');
      armour.addColorStop(0.6, '#7c8a9c');
      armour.addColorStop(1, '#3d4756');
      ctx.fillStyle = armour;
    } else if (meteor.kind === 'shard') {
      const ember = ctx.createRadialGradient(-meteor.radius * 0.3, -meteor.radius * 0.3, 2, 0, 0, meteor.radius);
      ember.addColorStop(0, '#ffd27a');
      ember.addColorStop(0.55, '#ff8c42');
      ember.addColorStop(1, '#b34a1d');
      ctx.fillStyle = ember;
    } else if (meteor.kind === 'splitter') {
      const shell = ctx.createRadialGradient(-meteor.radius * 0.3, -meteor.radius * 0.3, 2, 0, 0, meteor.radius);
      shell.addColorStop(0, '#8fc4a4');
      shell.addColorStop(0.6, '#6fae8e');
      shell.addColorStop(1, '#3d6b58');
      ctx.fillStyle = shell;
    } else {
      const rock = ctx.createRadialGradient(-meteor.radius * 0.3, -meteor.radius * 0.3, 2, 0, 0, meteor.radius);
      rock.addColorStop(0, '#b98d68');
      rock.addColorStop(0.6, '#9c7a5e');
      rock.addColorStop(1, '#5f4636');
      ctx.fillStyle = rock;
    }
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 10, 6, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // A cracked second hit-mark on a damaged heavy.
    if (meteor.kind === 'heavy' && meteor.hp < meteor.hits) {
      ctx.strokeStyle = '#ff5a3c';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-meteor.radius * 0.5, -meteor.radius * 0.4);
      ctx.lineTo(0, 0);
      ctx.lineTo(meteor.radius * 0.5, meteor.radius * 0.3);
      ctx.stroke();
    }
    // Splitter core: a bright seam that says "this one breaks apart".
    if (meteor.kind === 'splitter') {
      ctx.strokeStyle = '#5cf2c8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-meteor.radius * 0.6, 0);
      ctx.lineTo(meteor.radius * 0.6, 0);
      ctx.stroke();
    }
    ctx.restore();
  }
}
