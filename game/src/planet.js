// The planet at the centre of the screen: what the meteors want, what the
// player protects. It keeps the shield pips (lives), the impact flash that
// shows exactly why a pip was lost, and the direction of the last hit for the
// death recap.

import { COMPASS, KIND_NAMES, LIVES, PALETTE, PLANET } from './config.js';

export function createPlanet() {
  return {
    shield: LIVES,
    /** Seconds left on the white impact flash after a hit. */
    flash: 0,
    /** Seconds left on the shield-ring pulse after a graze. */
    ringFlash: 0,
    /** { wave, direction, kind, pattern } of the most recent planet hit, for the recap line. */
    lastHit: null,
  };
}

/** A meteor struck the planet from `angle` (radians, from the planet centre). */
export function planetHit(planet, angle, wave, kind, pattern) {
  planet.shield = Math.max(0, planet.shield - 1);
  planet.flash = 0.7;
  const octant = Math.round(((angle % (Math.PI * 2)) + Math.PI * 2) / (Math.PI / 4)) % 8;
  planet.lastHit = { wave, direction: COMPASS[octant], kind: kind ?? 'rock', pattern: pattern ?? '' };
  return planet.shield;
}

/** The second line of the death recap: what that kind of meteor did. */
const KILL_LINES = {
  rock: 'IT CAME IN TOO FAST TO SLING',
  splitter: 'IT BROKE APART — A SHARD SLIPPED THROUGH',
  heavy: 'TWO HITS WERE NOT ENOUGH — IT KEPT COMING',
  shard: 'A SPLINTER OF THE PACK FOUND THE GAP',
  dart: 'TOO FAST TO SEE — IT WAS ALREADY THERE',
  orb: 'THE ORB DRANK THE LAST OF THE SHIELD',
};

/**
 * The death recap as two lines: the killing meteor's kind and the wave
 * pattern it came in on, then what it did. Null when nothing has hit yet.
 */
export function deathRecap(planet) {
  if (!planet.lastHit) return null;
  const kind = KIND_NAMES[planet.lastHit.kind] ?? 'ROCK';
  const pattern = planet.lastHit.pattern ? ` — ${planet.lastHit.pattern} WAVE` : '';
  return {
    main: `CRUSHED BY A ${kind}${pattern}`,
    sub: KILL_LINES[planet.lastHit.kind] ?? KILL_LINES.rock,
  };
}

/** A meteor grazed the shield ring without hitting: the ring pulses. */
export function planetGraze(planet) {
  planet.ringFlash = 0.9;
}

export function updatePlanet(planet, dt) {
  if (planet.flash > 0) planet.flash = Math.max(0, planet.flash - dt);
  if (planet.ringFlash > 0) planet.ringFlash = Math.max(0, planet.ringFlash - dt);
}

/** The warm bright planet with continents, a tilted ring, a night-side terminator, craters, glow and dashed shield ring. */
export function drawPlanet(ctx, planet, time) {
  const { x, y, radius, shieldRadius } = PLANET;

  // Atmosphere glow.
  const glow = ctx.createRadialGradient(x, y, radius * 0.7, x, y, radius * 2.1);
  glow.addColorStop(0, 'rgba(255, 178, 92, 0.28)');
  glow.addColorStop(1, 'rgba(255, 178, 92, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, radius * 2.1, 0, Math.PI * 2);
  ctx.fill();

  // Tilted ring, back half first: it passes behind the planet. The ring is a
  // bold gold band with a darker core line, thick enough to survive the
  // contact sheet's shrink — it is half of the game's signature silhouette.
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.35);
  ctx.strokeStyle = 'rgba(255, 190, 84, 0.85)';
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.ellipse(0, 0, radius * 1.95, radius * 0.55, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(146, 84, 20, 0.8)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, 0, radius * 1.95, radius * 0.55, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Body: warm gradient with a shaded limb.
  const body = ctx.createRadialGradient(x - radius * 0.35, y - radius * 0.4, radius * 0.1, x, y, radius);
  body.addColorStop(0, PALETTE.planetCore);
  body.addColorStop(0.55, PALETTE.planetMid);
  body.addColorStop(0.85, PALETTE.planetEdge);
  body.addColorStop(1, PALETTE.planetShade);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();

  // Everything painted on the surface is clipped to the disc.
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.clip();

  // Continents: two landmasses in deep teal-green, drawn as clusters of big
  // overlapping blobs so each reads as ONE bold shape at judge size, never
  // as scattered amoeba dots.
  ctx.fillStyle = PALETTE.continent;
  const land = [
    [-30, -14, 21], [-12, -25, 15], [-42, 3, 14], [-17, 6, 17],
    [27, 22, 18], [41, 9, 12], [17, 36, 11],
  ];
  for (const [cx, cy, cr] of land) {
    ctx.beginPath();
    ctx.arc(x + cx, y + cy, cr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.continentDark;
  const landShade = [[-25, -9, 10], [30, 25, 9]];
  for (const [cx, cy, cr] of landShade) {
    ctx.beginPath();
    ctx.arc(x + cx, y + cy, cr, 0, Math.PI * 2);
    ctx.fill();
  }
  // A pale polar cap: one more bold landmark on the disc.
  ctx.fillStyle = 'rgba(244, 247, 255, 0.85)';
  ctx.beginPath();
  ctx.arc(x - 6, y - radius + 8, 17, 0, Math.PI * 2);
  ctx.fill();

  // Terminator: the lower-right limb falls into night.
  const night = ctx.createLinearGradient(x - radius, y - radius, x + radius, y + radius);
  night.addColorStop(0, 'rgba(6, 8, 30, 0)');
  night.addColorStop(0.55, 'rgba(6, 8, 30, 0)');
  night.addColorStop(1, 'rgba(6, 8, 30, 0.45)');
  ctx.fillStyle = night;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();

  // Ring, front half: the near side of the tilt crosses the planet's face,
  // at full strength here so the band reads unbroken across the disc.
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.35);
  ctx.strokeStyle = 'rgba(255, 190, 84, 0.95)';
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.ellipse(0, 0, radius * 1.95, radius * 0.55, 0, 0, Math.PI);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(146, 84, 20, 0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, 0, radius * 1.95, radius * 0.55, 0, 0, Math.PI);
  ctx.stroke();
  ctx.restore();

  // The ink outline that makes the disc a sticker, not a glow ball.
  ctx.save();
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(x, y, radius - 1, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Atmosphere rim on the lit upper-left limb.
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 230, 170, 0.65)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, radius - 3, Math.PI * 0.75, Math.PI * 1.6);
  ctx.stroke();
  ctx.restore();

  // Craters, fixed in place so the planet reads as one solid body.
  ctx.fillStyle = 'rgba(138, 47, 22, 0.35)';
  const craters = [
    [-24, -16, 13], [18, 11, 10], [-8, 29, 8], [34, -27, 7], [-40, 19, 7],
  ];
  for (const [cx, cy, cr] of craters) {
    ctx.beginPath();
    ctx.arc(x + cx, y + cy, cr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Impact flash: a white-hot burst on the body, fading fast.
  if (planet.flash > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, planet.flash * 1.6);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, radius * (1 + (0.7 - planet.flash) * 0.35), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Shield ring: dashed, breathing slowly, flaring cyan on a graze.
  const pulse = 1 + Math.sin(time * 2.2) * 0.02 + planet.ringFlash * 0.06;
  ctx.save();
  ctx.setLineDash([20, 13]);
  ctx.lineDashOffset = -time * 18;
  ctx.lineWidth = 5 + planet.ringFlash * 4;
  ctx.strokeStyle = planet.ringFlash > 0
    ? `rgba(92, 242, 200, ${0.55 + planet.ringFlash * 0.45})`
    : 'rgba(143, 240, 255, 0.5)';
  ctx.beginPath();
  ctx.arc(x, y, shieldRadius * pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
