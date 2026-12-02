// Refits: between waves the player picks one of three mod cards — a shield
// plate, a wider sling, a longer chain window and more. The choice is the
// run's progression: the cards are real effects on the systems they name,
// the one-off mods leave the pool once taken, and the active list is shown
// on the choice screen so a run's build is readable at a glance.

import { FIELD, FONT, PALETTE } from './config.js';

/**
 * The refit pool. `once` mods leave the pool when taken; the Aegis Plate
 * can be picked again on a later wave. `apply` mutates the run's mods (and,
 * for the plate, the planet's shield directly).
 */
export const REFITS = [
  {
    id: 'aegis', name: 'AEGIS PLATE', line: '+1 SHIELD, RIGHT NOW', once: false,
    apply(state, mods) { state.planet.shield = Math.min(5, state.planet.shield + 1); },
  },
  {
    id: 'wide', name: 'WIDE SLING', line: 'PULSES HIT WIDER — KNOCKS HIT HARDER', once: true,
    apply(state, mods) { mods.pulseRadiusBonus = 6; mods.knockMult = 1.3; },
  },
  {
    id: 'rapid', name: 'RAPID SLING', line: 'FIRE AGAIN 40% SOONER', once: true,
    apply(state, mods) { mods.fireCooldownMult = 0.6; },
  },
  {
    id: 'keeper', name: 'CHAIN KEEPER', line: 'COMBO + GRAZE WINDOWS LAST 60% LONGER', once: true,
    apply(state, mods) { mods.windowMult = 1.6; state.scoring.windowMult = 1.6; },
  },
  {
    id: 'magnet', name: 'GRAZE MAGNET', line: 'A WIDER GRAZE BAND — RISK PAYS MORE OFTEN', once: true,
    apply(state, mods) { mods.grazeBandBonus = 18; },
  },
  {
    id: 'swift', name: 'SWIFT ORBIT', line: 'THE MOONLET ORBITS 25% FASTER', once: true,
    apply(state, mods) { mods.orbitMult = 1.25; },
  },
];

/** A fresh run's refit state: nothing owned, no offers on the table. */
export function createRefits() {
  return {
    /** The three refit defs currently offered, or an empty list. */
    offers: [],
    /** Ids of the one-off mods already taken this run. */
    owned: [],
    /** The live effect values the other systems read each step. */
    mods: {
      pulseRadiusBonus: 0,
      knockMult: 1,
      fireCooldownMult: 1,
      windowMult: 1,
      grazeBandBonus: 0,
      orbitMult: 1,
    },
  };
}

/** Put three distinct offers on the table, drawn from the seeded source. */
export function openRefit(refits, rng) {
  const pool = REFITS.filter((def) => !def.once || !refits.owned.includes(def.id));
  const offers = [];
  const used = new Set();
  while (offers.length < 3 && used.size < pool.length) {
    const index = rng.int(0, pool.length - 1);
    if (used.has(index)) continue;
    used.add(index);
    offers.push(pool[index]);
  }
  refits.offers = offers;
  return offers;
}

/** Take the offered card at `index`: apply it, remember it, clear the table. */
export function applyRefit(state, refits, index) {
  const def = refits.offers[index];
  if (!def) return null;
  def.apply(state, refits.mods);
  if (def.once) refits.owned.push(def.id);
  refits.offers = [];
  return def;
}

/** Card geometry, shared by the drawing and the click test. */
export function refitCardRect(index) {
  const width = 330;
  const height = 320;
  const gap = 28;
  const totalWidth = width * 3 + gap * 2;
  return {
    x: (FIELD.width - totalWidth) / 2 + index * (width + gap),
    y: 218,
    width,
    height,
  };
}

/** Which card a point falls on, or -1 when it falls between them. */
export function refitCardAt(x, y) {
  for (let index = 0; index < 3; index += 1) {
    const rect = refitCardRect(index);
    if (x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height) return index;
  }
  return -1;
}

/** A small drawn icon per refit, bold enough to read on a shrunk card. */
function drawRefitIcon(ctx, id, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = PALETTE.sling;
  ctx.fillStyle = PALETTE.sling;
  ctx.lineWidth = 6;
  if (id === 'aegis') {
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.lineTo(29, -15);
    ctx.lineTo(24, 12);
    ctx.quadraticCurveTo(14, 30, 0, 34);
    ctx.quadraticCurveTo(-14, 30, -24, 12);
    ctx.lineTo(-29, -15);
    ctx.closePath();
    ctx.stroke();
    ctx.font = `900 30px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('S', 0, 2);
  } else if (id === 'wide') {
    for (const r of [12, 24, 36]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'rapid') {
    ctx.beginPath();
    ctx.moveTo(8, -36);
    ctx.lineTo(-16, 6);
    ctx.lineTo(2, 6);
    ctx.lineTo(-8, 36);
    ctx.lineTo(16, -6);
    ctx.lineTo(-2, -6);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'keeper') {
    for (const dx of [-16, 16]) {
      ctx.beginPath();
      ctx.arc(dx, 0, 17, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (id === 'magnet') {
    ctx.beginPath();
    ctx.arc(0, -4, 26, Math.PI, 0, false);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-26, -4);
    ctx.lineTo(-26, 22);
    ctx.moveTo(26, -4);
    ctx.lineTo(26, 22);
    ctx.stroke();
    ctx.fillStyle = PALETTE.danger;
    ctx.fillRect(-33, 22, 14, 12);
    ctx.fillRect(19, 22, 14, 12);
  } else {
    // swift: a circular arrow around the moonlet's orbit.
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0.5, Math.PI * 1.75);
    ctx.stroke();
    const endAngle = Math.PI * 1.75;
    const ex = Math.cos(endAngle) * 28;
    const ey = Math.sin(endAngle) * 28;
    ctx.beginPath();
    ctx.moveTo(ex + 14, ey - 2);
    ctx.lineTo(ex - 4, ey - 10);
    ctx.lineTo(ex - 2, ey + 12);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Wrap a card's effect line to the card's width, at most two lines. */
function wrapLine(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3);
}

/**
 * The refit choice screen: the cleared wave, three cards with names and
 * one-line effects, the keys that take them, and the mods already active.
 */
export function drawRefit(ctx, state) {
  const { refits, waves } = state;
  ctx.save();
  ctx.fillStyle = 'rgba(4, 8, 26, 0.72)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = `900 30px ${FONT}`;
  ctx.fillStyle = PALETTE.graze;
  ctx.fillText(`WAVE ${Math.max(1, waves.wave)} CLEAR`, FIELD.width / 2, 92);
  ctx.font = `900 54px ${FONT}`;
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(4, 8, 26, 0.95)';
  ctx.strokeText('CHOOSE A REFIT', FIELD.width / 2, 148);
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('CHOOSE A REFIT', FIELD.width / 2, 148);

  refits.offers.forEach((def, index) => {
    const rect = refitCardRect(index);
    ctx.fillStyle = 'rgba(10, 18, 44, 0.95)';
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, rect.width, rect.height, 18);
    ctx.fill();
    ctx.strokeStyle = PALETTE.warning;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    // Number badge: the key that takes this card.
    ctx.fillStyle = PALETTE.warning;
    ctx.beginPath();
    ctx.arc(rect.x + 40, rect.y + 40, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a1005';
    ctx.font = `900 26px ${FONT}`;
    ctx.fillText(String(index + 1), rect.x + 40, rect.y + 41);
    drawRefitIcon(ctx, def.id, rect.x + rect.width / 2, rect.y + 108);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `900 31px ${FONT}`;
    ctx.fillText(def.name, rect.x + rect.width / 2, rect.y + 196);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 19px ${FONT}`;
    const lines = wrapLine(ctx, def.line, rect.width - 44);
    lines.forEach((line, lineIndex) => {
      ctx.fillText(line, rect.x + rect.width / 2, rect.y + 238 + lineIndex * 26);
    });
  });

  ctx.font = `700 20px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('CLICK A CARD — OR PRESS 1 · 2 · 3', FIELD.width / 2, 592);
  if (refits.owned.length > 0) {
    const names = refits.owned
      .map((id) => REFITS.find((def) => def.id === id)?.name)
      .filter(Boolean)
      .join('  ·  ');
    ctx.font = `800 19px ${FONT}`;
    ctx.fillStyle = PALETTE.sling;
    ctx.fillText(`ACTIVE: ${names}`, FIELD.width / 2, 640);
  }
  ctx.restore();
}
