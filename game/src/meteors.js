// Scrap meteors: rocks, splitters that break into two shards, and armoured
// heavies that need two hits. They fall in from the edges on readable
// trajectories aimed at the planet, with a little sideways error — that error
// is what makes grazes possible.

import { FIELD, METEOR, PALETTE, PLANET } from './config.js';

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
  const baseSpeed = METEOR.speed + wave * METEOR.speedPerWave + rng.range(-METEOR.speedJitter, METEOR.speedJitter);
  const speed = baseSpeed * (METEOR.speedKind[kind] ?? 1);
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

/**
 * A small flat glyph of a kind, for the kill counters and the run ledger:
 * the same silhouette the sprite carries, shrunk to icon size.
 */
export function drawKindGlyph(ctx, kind, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  if (kind === 'shard' || kind === 'dart') {
    ctx.moveTo(r, 0);
    ctx.lineTo(-r * 0.75, r * 0.8);
    ctx.lineTo(-r * 0.75, -r * 0.8);
    ctx.closePath();
  } else if (kind === 'heavy') {
    for (let index = 0; index < 6; index += 1) {
      const angle = (index / 6) * Math.PI * 2;
      const px = Math.cos(angle) * r * 0.95;
      const py = Math.sin(angle) * r * 0.95;
      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (kind === 'splitter') {
    ctx.rect(-r, -r * 0.45, r * 2, r * 0.9);
  } else if (kind === 'orb') {
    ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
  } else {
    for (let index = 0; index < 7; index += 1) {
      const angle = (index / 7) * Math.PI * 2;
      const rr = r * (index % 2 === 0 ? 1 : 0.82);
      const px = Math.cos(angle) * rr;
      const py = Math.sin(angle) * rr;
      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
  const fills = {
    rock: PALETTE.rock, shard: PALETTE.shard, splitter: PALETTE.splitter,
    heavy: '#c9d4e2', dart: PALETTE.dart, orb: PALETTE.orbCore,
  };
  ctx.fillStyle = fills[kind] ?? PALETTE.rock;
  ctx.fill();
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

/** Trace one meteor's silhouette path (no fill or stroke): each kind keeps its own shape. */
function traceMeteorOutline(ctx, meteor) {
  ctx.beginPath();
  if (meteor.kind === 'dart') {
    // A sleek needle: a long point and two short fins.
    ctx.moveTo(meteor.radius * 1.5, 0);
    ctx.lineTo(-meteor.radius * 0.9, meteor.radius * 0.62);
    ctx.lineTo(-meteor.radius * 0.45, 0);
    ctx.lineTo(-meteor.radius * 0.9, -meteor.radius * 0.62);
    ctx.closePath();
  } else if (meteor.kind === 'orb') {
    ctx.arc(0, 0, meteor.radius, 0, Math.PI * 2);
  } else if (meteor.kind === 'shard') {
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
}

/** The flat base colour under a meteor's facet shading, per kind. */
function meteorBaseFill(ctx, meteor, isThreat) {
  if (isThreat) {
    const hot = ctx.createRadialGradient(0, 0, 1, 0, 0, meteor.radius);
    hot.addColorStop(0, '#ffffff');
    hot.addColorStop(0.55, '#ffb02e');
    hot.addColorStop(1, '#8a4a2a');
    return hot;
  }
  if (meteor.kind === 'heavy') {
    const armour = ctx.createRadialGradient(-meteor.radius * 0.3, -meteor.radius * 0.3, 2, 0, 0, meteor.radius);
    armour.addColorStop(0, '#c9d4e2');
    armour.addColorStop(0.6, '#7c8a9c');
    armour.addColorStop(1, '#3d4756');
    return armour;
  }
  if (meteor.kind === 'shard') {
    const ember = ctx.createRadialGradient(-meteor.radius * 0.3, -meteor.radius * 0.3, 2, 0, 0, meteor.radius);
    ember.addColorStop(0, '#ffd27a');
    ember.addColorStop(0.55, '#ff8c42');
    ember.addColorStop(1, '#b34a1d');
    return ember;
  }
  if (meteor.kind === 'dart') {
    const needle = ctx.createRadialGradient(-meteor.radius * 0.3, -meteor.radius * 0.3, 2, 0, 0, meteor.radius);
    needle.addColorStop(0, '#ffffff');
    needle.addColorStop(0.55, PALETTE.dart);
    needle.addColorStop(1, PALETTE.dartDark);
    return needle;
  }
  if (meteor.kind === 'orb') {
    const voidOrb = ctx.createRadialGradient(-meteor.radius * 0.3, -meteor.radius * 0.3, 2, 0, 0, meteor.radius);
    voidOrb.addColorStop(0, '#6d439e');
    voidOrb.addColorStop(0.6, PALETTE.orb);
    voidOrb.addColorStop(1, '#24103f');
    return voidOrb;
  }
  if (meteor.kind === 'splitter') {
    const shell = ctx.createRadialGradient(-meteor.radius * 0.3, -meteor.radius * 0.3, 2, 0, 0, meteor.radius);
    shell.addColorStop(0, '#8fc4a4');
    shell.addColorStop(0.6, '#6fae8e');
    shell.addColorStop(1, '#3d6b58');
    return shell;
  }
  const rock = ctx.createRadialGradient(-meteor.radius * 0.3, -meteor.radius * 0.3, 2, 0, 0, meteor.radius);
  rock.addColorStop(0, '#c49a72');
  rock.addColorStop(0.6, '#9c7a5e');
  rock.addColorStop(1, '#5f4636');
  return rock;
}

/**
 * Facet shading clipped inside the silhouette: one pale facet toward the
 * light and one dark facet away from it, so a flat colour becomes a chunky
 * cut gem of a sprite that still reads when the sheet shrinks it.
 */
function paintMeteorFacets(ctx, meteor) {
  const r = meteor.radius;
  ctx.save();
  traceMeteorOutline(ctx, meteor);
  ctx.clip();
  ctx.fillStyle = 'rgba(255, 240, 214, 0.38)';
  ctx.beginPath();
  ctx.moveTo(-r * 1.1, -r * 1.1);
  ctx.lineTo(r * 0.45, -r * 1.1);
  ctx.lineTo(-r * 0.25, r * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(10, 6, 20, 0.34)';
  ctx.beginPath();
  ctx.moveTo(r * 1.1, r * 1.1);
  ctx.lineTo(-r * 0.5, r * 1.1);
  ctx.lineTo(r * 0.3, -r * 0.3);
  ctx.closePath();
  ctx.fill();
  if (meteor.kind === 'rock' || meteor.kind === 'splitter') {
    ctx.fillStyle = 'rgba(10, 6, 20, 0.3)';
    ctx.beginPath();
    ctx.arc(-r * 0.3, r * 0.25, r * 0.22, 0, Math.PI * 2);
    ctx.arc(r * 0.35, -r * 0.1, r * 0.15, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Bold sticker sprites: one silhouette per kind, facet shading, a hard ink outline; the nearest threat burns white-hot inside a red ring. */
export function drawMeteors(ctx, meteors, threat, time) {
  for (const meteor of meteors) {
    const isThreat = meteor === threat;
    ctx.save();
    ctx.translate(meteor.x, meteor.y);
    if (meteor.knocked) {
      // Three streaks fan out behind a knocked meteor: motion you can see
      // in a still frame, not a hairline.
      const back = meteor.trail[0] ?? meteor;
      const bx = back.x - meteor.x;
      const by = back.y - meteor.y;
      const length = Math.hypot(bx, by) || 1;
      const ux = bx / length;
      const uy = by / length;
      for (const spread of [-0.35, 0, 0.35]) {
        const cos = Math.cos(spread);
        const sin = Math.sin(spread);
        const dx = ux * cos - uy * sin;
        const dy = ux * sin + uy * cos;
        ctx.strokeStyle = 'rgba(127, 231, 255, 0.5)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(-dx * meteor.radius * 0.7, -dy * meteor.radius * 0.7);
        ctx.lineTo(dx * length * 0.95, dy * length * 0.95);
        ctx.stroke();
      }
    }
    // Warning halo on the nearest threat, pulsing as it closes in, with a
    // hard red ring so the threat keeps its edge at any size.
    if (isThreat) {
      const closing = Math.max(0, 1 - distanceToPlanet(meteor) / 520);
      ctx.globalAlpha = 0.35 + closing * 0.5 + Math.sin(time * 9) * 0.12;
      ctx.fillStyle = '#ff5a3c';
      ctx.beginPath();
      ctx.arc(0, 0, meteor.radius * 1.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ff5a3c';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, meteor.radius * 1.45, 0, Math.PI * 2);
      ctx.stroke();
    }
    // A dart flies point-first: its needle follows its velocity, not its spin.
    if (meteor.kind === 'dart') ctx.rotate(Math.atan2(meteor.vy, meteor.vx));
    else ctx.rotate(meteor.angle);
    if (meteor.kind === 'splitter') ctx.scale(1.3, 0.8);
    // One silhouette per kind, so each reads at a glance even at judge size:
    // rocks are jagged blobs, shards are sharp triangles, splitters are long
    // green bars that break apart, heavies are steel hexagons.
    traceMeteorOutline(ctx, meteor);
    ctx.fillStyle = meteorBaseFill(ctx, meteor, isThreat);
    ctx.fill();
    paintMeteorFacets(ctx, meteor);
    traceMeteorOutline(ctx, meteor);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4.5;
    ctx.stroke();
    // A cracked second hit-mark on a damaged heavy.
    if (meteor.kind === 'heavy' && meteor.hp < meteor.hits) {
      ctx.strokeStyle = '#ff5a3c';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-meteor.radius * 0.5, -meteor.radius * 0.4);
      ctx.lineTo(0, 0);
      ctx.lineTo(meteor.radius * 0.5, meteor.radius * 0.3);
      ctx.stroke();
    }
    // Armour rivets on a heavy: three steel dots that say "two hits".
    if (meteor.kind === 'heavy') {
      ctx.fillStyle = '#e8f0ff';
      for (const [rx, ry] of [[-0.42, -0.3], [0.42, -0.3], [0, 0.42]]) {
        ctx.beginPath();
        ctx.arc(meteor.radius * rx, meteor.radius * ry, meteor.radius * 0.11, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Shard heart: a white-hot core inside the ember triangle.
    if (meteor.kind === 'shard') {
      ctx.fillStyle = '#fff6da';
      ctx.beginPath();
      ctx.arc(0, 0, meteor.radius * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Splitter core: a bright seam that says "this one breaks apart".
    if (meteor.kind === 'splitter') {
      ctx.strokeStyle = '#5cf2c8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-meteor.radius * 0.6, 0);
      ctx.lineTo(meteor.radius * 0.6, 0);
      ctx.stroke();
      ctx.fillStyle = '#eafff8';
      ctx.beginPath();
      ctx.arc(0, 0, meteor.radius * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
    // Dart spine: a bright line down the needle, so its direction reads.
    if (meteor.kind === 'dart') {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(meteor.radius * 1.1, 0);
      ctx.lineTo(-meteor.radius * 0.5, 0);
      ctx.stroke();
    }
    // Void orb: a pulsing core inside a thin ring — it drinks light.
    if (meteor.kind === 'orb') {
      const pulse = 0.8 + Math.sin(time * 3.4 + meteor.id) * 0.2;
      ctx.fillStyle = PALETTE.orbCore;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(0, 0, meteor.radius * 0.34 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(199, 125, 255, 0.8)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, meteor.radius * 0.68, 0, Math.PI * 2);
      ctx.stroke();
      // Hit pips around the rim: one darkens per hit taken.
      for (let pip = 0; pip < meteor.hits; pip += 1) {
        const pipAngle = -Math.PI / 2 + pip * (Math.PI * 2 / meteor.hits);
        ctx.fillStyle = pip < meteor.hits - meteor.hp ? 'rgba(10, 6, 20, 0.9)' : '#eafff8';
        ctx.beginPath();
        ctx.arc(Math.cos(pipAngle) * meteor.radius * 0.86, Math.sin(pipAngle) * meteor.radius * 0.86, meteor.radius * 0.09, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
