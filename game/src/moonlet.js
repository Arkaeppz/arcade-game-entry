// The moonlet the player pilots: it auto-orbits the planet, and the player
// aims the sling with the mouse and tightens or widens the orbit with W/S.
// Releasing the mouse fires a kinetic pulse from the moonlet toward the aim.

import { FIELD, MOONLET, PALETTE, PLANET } from './config.js';

export function createMoonlet() {
  return {
    angle: -Math.PI / 2,
    radius: MOONLET.orbitStart,
    x: PLANET.x,
    y: PLANET.y - MOONLET.orbitStart,
    /** True while the mouse button is held: the sling line is drawn. */
    aiming: false,
    /** Seconds until the next pulse may be fired. */
    cooldown: 0,
  };
}

export function updateMoonlet(moonlet, dt, orbitDirection, input, speedMult = 1) {
  moonlet.angle += MOONLET.angularSpeed * speedMult * dt;
  moonlet.radius = Math.min(
    MOONLET.orbitMax,
    Math.max(MOONLET.orbitMin, moonlet.radius + orbitDirection * MOONLET.orbitSpeed * dt),
  );
  moonlet.x = PLANET.x + Math.cos(moonlet.angle) * moonlet.radius;
  moonlet.y = PLANET.y + Math.sin(moonlet.angle) * moonlet.radius;
  moonlet.aiming = input.state.mouseDown;
  if (moonlet.cooldown > 0) moonlet.cooldown -= dt;
}

/**
 * Fire a pulse from the moonlet toward the aim point. Returns the pulse, or
 * null while the cooldown is running. `mods` carries the refit effects
 * that shape a shot: the Rapid Sling's shorter cooldown, the Wide Sling's
 * fatter pulse.
 */
export function firePulse(moonlet, aimX, aimY, mods) {
  if (moonlet.cooldown > 0) return null;
  const dx = aimX - moonlet.x;
  const dy = aimY - moonlet.y;
  const length = Math.hypot(dx, dy);
  if (length < 4) return null;
  moonlet.cooldown = MOONLET.fireCooldown * (mods?.fireCooldownMult ?? 1);
  return {
    x: moonlet.x,
    y: moonlet.y,
    vx: (dx / length) * MOONLET.pulseSpeed,
    vy: (dy / length) * MOONLET.pulseSpeed,
    radius: MOONLET.pulseRadius + (mods?.pulseRadiusBonus ?? 0),
    life: 1.4,
    trail: [],
  };
}

export function updatePulses(pulses, dt) {
  for (let index = pulses.length - 1; index >= 0; index -= 1) {
    const pulse = pulses[index];
    pulse.trail.push({ x: pulse.x, y: pulse.y });
    if (pulse.trail.length > 10) pulse.trail.shift();
    pulse.x += pulse.vx * dt;
    pulse.y += pulse.vy * dt;
    pulse.life -= dt;
    if (pulse.life <= 0 || pulse.x < -40 || pulse.x > FIELD.width + 40 || pulse.y < -40 || pulse.y > FIELD.height + 40) {
      pulses.splice(index, 1);
    }
  }
}

/** The moonlet, its orbit path, and the stretched sling line while aiming. */
export function drawMoonlet(ctx, moonlet, input, time) {
  // Faint orbit path, so the player always sees where the moonlet travels.
  ctx.save();
  ctx.strokeStyle = 'rgba(230, 236, 242, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(PLANET.x, PLANET.y, moonlet.radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Sling line: an elastic arc from the moonlet to the cursor, with a pull dot.
  // Read the mouse straight from the input: the flag on the moonlet is only
  // refreshed while the world steps, and a staged scene paints without one.
  if (input.state.mouseDown) {
    const mx = input.state.mouseX;
    const my = input.state.mouseY;
    const midX = (moonlet.x + mx) / 2;
    const midY = (moonlet.y + my) / 2;
    const dx = mx - moonlet.x;
    const dy = my - moonlet.y;
    const length = Math.hypot(dx, dy);
    const sag = Math.min(26, length * 0.12);
    const nx = -dy / (length || 1);
    const ny = dx / (length || 1);
    ctx.save();
    ctx.strokeStyle = PALETTE.sling;
    ctx.lineWidth = 3.5;
    ctx.setLineDash([13, 8]);
    ctx.lineDashOffset = -time * 60;
    ctx.beginPath();
    ctx.moveTo(moonlet.x, moonlet.y);
    ctx.quadraticCurveTo(midX + nx * sag, midY + ny * sag, mx, my);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = PALETTE.sling;
    ctx.beginPath();
    ctx.arc(mx, my, 5, 0, Math.PI * 2);
    ctx.fill();
    // Arrowhead at the aim point, showing the pulse's direction.
    const angle = Math.atan2(dy, dx);
    ctx.fillStyle = 'rgba(143, 240, 255, 0.85)';
    ctx.beginPath();
    ctx.moveTo(mx + Math.cos(angle) * 12, my + Math.sin(angle) * 12);
    ctx.lineTo(mx + Math.cos(angle + 2.5) * 9, my + Math.sin(angle + 2.5) * 9);
    ctx.lineTo(mx + Math.cos(angle - 2.5) * 9, my + Math.sin(angle - 2.5) * 9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // The moonlet itself: a cratered moon with the same ink outline as every
  // other sprite, so the hero reads as one bold shape among bold shapes.
  const bob = Math.sin(time * 3) * 1.5;
  ctx.save();
  ctx.translate(moonlet.x, moonlet.y + bob);
  const body = ctx.createRadialGradient(-5, -6, 2, 0, 0, MOONLET.radius);
  body.addColorStop(0, '#ffffff');
  body.addColorStop(0.6, PALETTE.moonlet);
  body.addColorStop(1, PALETTE.moonletShade);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, MOONLET.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.fillStyle = 'rgba(141, 153, 168, 0.7)';
  ctx.beginPath();
  ctx.arc(-5, -3, 4.5, 0, Math.PI * 2);
  ctx.arc(6, 5, 3.2, 0, Math.PI * 2);
  ctx.arc(3, -9, 2.6, 0, Math.PI * 2);
  ctx.fill();
  // Sling band around the moonlet.
  ctx.strokeStyle = PALETTE.sling;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, 0, MOONLET.radius + 5, moonlet.angle * 0.5, moonlet.angle * 0.5 + Math.PI * 1.2);
  ctx.stroke();
  ctx.restore();
}

/** Pulses: white-hot cores with a thick cyan trail that survives the shrink. */
export function drawPulses(ctx, pulses) {
  for (const pulse of pulses) {
    ctx.save();
    ctx.strokeStyle = 'rgba(127, 231, 255, 0.6)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    pulse.trail.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.lineTo(pulse.x, pulse.y);
    ctx.stroke();
    const glow = ctx.createRadialGradient(pulse.x, pulse.y, 1, pulse.x, pulse.y, pulse.radius * 2.2);
    glow.addColorStop(0, '#ffffff');
    glow.addColorStop(0.4, PALETTE.pulse);
    glow.addColorStop(1, 'rgba(127, 231, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(pulse.x, pulse.y, pulse.radius * 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
