// Collisions, all in one place: pulses knocking meteors, knocked meteors
// smashing into each other for chains, meteors hitting the planet, and the
// graze band that pays for flying close. Each function returns the events it
// found so the loop can score them, play sound and paint feedback.

import { METEOR, PLANET } from './config.js';
import { distanceToPlanet } from './meteors.js';

/**
 * Pulses against meteors. A hit knocks the meteor off course (away from the
 * planet, along the pulse), chips armoured heavies, and destroys what it
 * breaks. `knockMult` is the Wide Sling refit's harder shove. Returns
 * { knocked: [], destroyed: [], split: [] } with the meteors.
 */
export function pulseHits(pulses, meteors, knockMult = 1) {
  const events = { knocked: [], destroyed: [], split: [] };
  for (let p = pulses.length - 1; p >= 0; p -= 1) {
    const pulse = pulses[p];
    let consumed = false;
    for (let m = meteors.length - 1; m >= 0; m -= 1) {
      const meteor = meteors[m];
      const dx = meteor.x - pulse.x;
      const dy = meteor.y - pulse.y;
      const distance = Math.hypot(dx, dy);
      if (distance > meteor.radius + pulse.radius) continue;
      consumed = true;
      meteor.hp -= 1;
      // Knockback: shove it along the pulse and away from the planet.
      const awayX = meteor.x - PLANET.x;
      const awayY = meteor.y - PLANET.y;
      const awayLength = Math.hypot(awayX, awayY) || 1;
      const pulseLength = Math.hypot(pulse.vx, pulse.vy) || 1;
      meteor.vx += ((pulse.vx / pulseLength) * 0.7 + (awayX / awayLength) * 0.5) * METEOR.knockBoost * knockMult;
      meteor.vy += ((pulse.vy / pulseLength) * 0.7 + (awayY / awayLength) * 0.5) * METEOR.knockBoost * knockMult;
      meteor.knocked = true;
      meteor.knockTimer = METEOR.knockHot;
      events.knocked.push(meteor);
      if (meteor.hp <= 0) {
        if (meteor.kind === 'splitter') events.split.push(meteor);
        else events.destroyed.push(meteor);
        meteors.splice(m, 1);
      }
      break;
    }
    if (consumed) pulses.splice(p, 1);
  }
  return events;
}

/**
 * Meteor against meteor. When a knocked meteor smashes into another, both
 * bounce apart and the chain grows: that is the combo. Returns the pairs that
 * collided, each { a, b }.
 */
export function meteorHits(meteors) {
  const pairs = [];
  for (let a = 0; a < meteors.length; a += 1) {
    for (let b = a + 1; b < meteors.length; b += 1) {
      const first = meteors[a];
      const second = meteors[b];
      const dx = second.x - first.x;
      const dy = second.y - first.y;
      const distance = Math.hypot(dx, dy);
      const minDistance = first.radius + second.radius;
      if (distance >= minDistance || distance === 0) continue;
      // Only a knocked meteor smashing in counts as a chain hit.
      if (!first.knocked && !second.knocked) continue;
      const nx = dx / distance;
      const ny = dy / distance;
      // Push them apart along the normal and swap the along-normal speed.
      const overlap = (minDistance - distance) / 2;
      first.x -= nx * overlap;
      first.y -= ny * overlap;
      second.x += nx * overlap;
      second.y += ny * overlap;
      const relative = (second.vx - first.vx) * nx + (second.vy - first.vy) * ny;
      if (relative < 0) {
        const impulse = -relative;
        first.vx -= nx * impulse;
        first.vy -= ny * impulse;
        second.vx += nx * impulse;
        second.vy += ny * impulse;
      }
      first.knocked = true;
      second.knocked = true;
      first.knockTimer = Math.max(first.knockTimer, METEOR.knockHot * 0.6);
      second.knockTimer = Math.max(second.knockTimer, METEOR.knockHot * 0.6);
      pairs.push({ a: first, b: second });
    }
  }
  return pairs;
}

/**
 * Pulses against the boss. A pulse that reaches the boss is spent on it:
 * the caller wears the boss down by one per pulse returned.
 */
export function pulseBossHits(pulses, boss) {
  const hits = [];
  if (!boss) return hits;
  for (let index = pulses.length - 1; index >= 0; index -= 1) {
    const pulse = pulses[index];
    const distance = Math.hypot(boss.x - pulse.x, boss.y - pulse.y);
    if (distance <= boss.radius + pulse.radius) {
      hits.push(pulse);
      pulses.splice(index, 1);
    }
  }
  return hits;
}

/**
 * Knocked meteors against the boss: sling a meteor INTO the giant and it
 * counts — the meteor ricochets off and the boss takes the hit. Returns
 * the meteors that struck it.
 */
export function meteorBossHits(meteors, boss) {
  const hits = [];
  if (!boss) return hits;
  for (const meteor of meteors) {
    if (!meteor.knocked) continue;
    const dx = meteor.x - boss.x;
    const dy = meteor.y - boss.y;
    const distance = Math.hypot(dx, dy) || 1;
    if (distance > boss.radius + meteor.radius) continue;
    // Ricochet: reflect the velocity off the boss's surface and push out.
    const nx = dx / distance;
    const ny = dy / distance;
    const dot = meteor.vx * nx + meteor.vy * ny;
    meteor.vx -= 2 * dot * nx;
    meteor.vy -= 2 * dot * ny;
    meteor.x = boss.x + nx * (boss.radius + meteor.radius + 2);
    meteor.y = boss.y + ny * (boss.radius + meteor.radius + 2);
    meteor.knockTimer = Math.max(meteor.knockTimer, METEOR.knockHot * 0.6);
    hits.push(meteor);
  }
  return hits;
}

/**
 * Meteors against the planet. A meteor whose centre reaches the planet's body
 * is an impact: it is removed and the event carries the impact angle so the
 * death recap can name the direction. Returns the impacts.
 */
export function planetHits(meteors) {
  const impacts = [];
  for (let index = meteors.length - 1; index >= 0; index -= 1) {
    const meteor = meteors[index];
    if (distanceToPlanet(meteor) <= PLANET.radius + meteor.radius * 0.4) {
      impacts.push({ meteor, angle: Math.atan2(meteor.y - PLANET.y, meteor.x - PLANET.x) });
      meteors.splice(index, 1);
    }
  }
  return impacts;
}

/**
 * Grazes: a meteor that enters the graze band (just outside the shield ring)
 * and leaves it again without hitting the planet scores a graze. `bandOuter`
 * is the band's outer edge — the Graze Magnet refit widens it. Returns the
 * meteors that grazed this step.
 */
export function grazeHits(meteors, bandOuter = PLANET.radius + PLANET.grazeBand) {
  const grazed = [];
  for (const meteor of meteors) {
    if (meteor.grazed || meteor.knocked) continue;
    const distance = distanceToPlanet(meteor);
    if (distance <= bandOuter) {
      meteor.inGrazeBand = true;
    } else if (meteor.inGrazeBand) {
      // It was inside the band and got out again without an impact: a graze.
      meteor.inGrazeBand = false;
      meteor.grazed = true;
      grazed.push(meteor);
    }
  }
  return grazed;
}
