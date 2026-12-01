// The renderer: a fixed 1280x720 canvas scaled to the window, a deep-space
// backdrop with a seeded starfield and nebulae, then the planet, the meteors,
// the moonlet and its sling, the pulses, the particles and the popups, and
// finally the HUD and the screen overlays.

import { FIELD, PALETTE, PLANET } from './config.js';
import { createRandom } from './random.js';
import { drawPlanet } from './planet.js';
import { drawMoonlet, drawPulses } from './moonlet.js';
import { drawMeteors, nearestThreat } from './meteors.js';
import { drawPopups } from './scoring.js';
import { drawGameOver, drawHUD, drawPaused, drawTitle } from './hud.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** A white-hot burst where a meteor hit the planet. */
export function spawnImpactBurst(particles, x, y, rng) {
  for (let index = 0; index < 26; index += 1) {
    const angle = (index / 26) * Math.PI * 2 + rng.next() * 0.3;
    const speed = 120 + rng.next() * 260;
    particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 2 + rng.next() * 4,
      colour: index % 3 === 0 ? '#ffffff' : index % 3 === 1 ? '#ff9a3d' : '#ff5a3c',
      t: 0, life: 0.5 + rng.next() * 0.4,
    });
  }
}

/** Green sparks where a graze was threaded. */
export function spawnGrazeSparks(particles, x, y, rng) {
  for (let index = 0; index < 14; index += 1) {
    const angle = rng.next() * Math.PI * 2;
    const speed = 60 + rng.next() * 140;
    particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 1.5 + rng.next() * 2.5,
      colour: '#5cf2c8',
      t: 0, life: 0.4 + rng.next() * 0.3,
    });
  }
}

/** Gold stars where two meteors smashed together. */
export function spawnChainBurst(particles, x, y, rng) {
  for (let index = 0; index < 16; index += 1) {
    const angle = (index / 16) * Math.PI * 2;
    const speed = 90 + rng.next() * 160;
    particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 2 + rng.next() * 3,
      colour: '#ffc233',
      t: 0, life: 0.4 + rng.next() * 0.3,
    });
  }
}

export function updateParticles(particles, dt) {
  for (let index = particles.length - 1; index >= 0; index -= 1) {
    const particle = particles[index];
    particle.t += dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vx *= 1 - 2.2 * dt;
    particle.vy *= 1 - 2.2 * dt;
    if (particle.t >= particle.life) particles.splice(index, 1);
  }
}

export function createRenderer(canvas) {
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;
  const ctx = canvas.getContext('2d');

  // The starfield and nebulae are seeded once, so the backdrop never shimmers.
  const rng = createRandom(1337);
  const stars = Array.from({ length: 170 }, () => ({
    x: rng.range(0, FIELD.width),
    y: rng.range(0, FIELD.height),
    radius: rng.range(0.6, 2.1),
    twinkle: rng.range(0.5, 2.4),
    phase: rng.range(0, Math.PI * 2),
  }));
  const nebulae = [
    { x: 210, y: 130, radius: 260, colour: '27, 42, 107' },
    { x: 1080, y: 590, radius: 300, colour: '61, 30, 99' },
    { x: 1050, y: 110, radius: 200, colour: '20, 60, 90' },
  ];

  function drawBackground(time) {
    ctx.fillStyle = PALETTE.space;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const nebula of nebulae) {
      const glow = ctx.createRadialGradient(nebula.x, nebula.y, 10, nebula.x, nebula.y, nebula.radius);
      glow.addColorStop(0, `rgba(${nebula.colour}, 0.5)`);
      glow.addColorStop(1, `rgba(${nebula.colour}, 0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(nebula.x - nebula.radius, nebula.y - nebula.radius, nebula.radius * 2, nebula.radius * 2);
    }
    ctx.fillStyle = PALETTE.star;
    for (const star of stars) {
      ctx.globalAlpha = 0.45 + 0.4 * Math.sin(time * star.twinkle + star.phase);
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawParticles(particles) {
    for (const particle of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - particle.t / particle.life);
      ctx.fillStyle = particle.colour;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  return {
    draw(state, screen, input) {
      const { time } = state;
      ctx.save();
      // A planet hit shakes the frame a touch — the flash, not the shake, carries it.
      // The offset comes from the clock, not Math.random, so a staged frame repeats.
      if (state.shake > 0) {
        const magnitude = state.shake * 7;
        ctx.translate(Math.sin(time * 91.7) * magnitude, Math.cos(time * 113.3) * magnitude);
      }
      drawBackground(time);
      const threat = nearestThreat(state.meteors);
      drawPlanet(ctx, state.planet, time);
      drawMeteors(ctx, state.meteors, threat, time);
      drawMoonlet(ctx, state.moonlet, input, time);
      drawPulses(ctx, state.pulses);
      drawParticles(state.particles);
      drawPopups(ctx, state.scoring);
      ctx.restore();

      if (screen === SCREEN_TITLE) drawTitle(ctx, state.scoring, time);
      else if (screen === SCREEN_PAUSED) drawPaused(ctx);
      else if (screen === SCREEN_OVER) drawGameOver(ctx, state);
      else drawHUD(ctx, state);

      // The HUD stays on the title's attract mode too, so the sheet's title
      // shot still shows a score, pips and a wave number.
      if (screen === SCREEN_TITLE) drawHUD(ctx, state);
    },
  };
}
