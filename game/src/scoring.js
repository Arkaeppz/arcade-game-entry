// Scoring: knocks, chain combos, graze chains, wave clears — and the floating
// popups that show the player what each one paid. Risk pays: a graze is worth
// far more than a plain knock, and graze chains multiply.

import { BOSS, COMBO, GRAZE, METEOR, PALETTE } from './config.js';

export function createScoring() {
  return {
    score: 0,
    best: 0,
    /** Chain combo from meteor-vs-meteor smashes; 0 means no combo running. */
    combo: 0,
    comboTimer: 0,
    /** Consecutive grazes inside the window; multiplies each graze's value. */
    grazeChain: 0,
    grazeTimer: 0,
    /** Floating score popups: { x, y, text, colour, t, life }. */
    popups: [],
    knocked: 0,
    grazed: 0,
    chains: 0,
    /** Best combo multiplier reached this run, for the game-over stats. */
    bestCombo: 0,
    /** Longest graze chain reached this run, for the game-over stats. */
    longestChain: 0,
    /**
     * Where every point came from, for the run ledger: each scoring
     * function adds into its own bucket, and the buckets sum to the score.
     */
    sources: { knocks: 0, chains: 0, grazes: 0, waves: 0, boss: 0, drift: 0 },
    /** Kills per meteor kind this run — the TONIGHT roster counters. */
    kills: { rock: 0, shard: 0, splitter: 0, heavy: 0, dart: 0, orb: 0 },
    /** Bosses felled this run. */
    bossesFelled: 0,
    /** Waves cleared this run. */
    wavesCleared: 0,
    /** Combo/graze window stretch from the Chain Keeper refit (1 = stock). */
    windowMult: 1,
  };
}

/** Count one kill of a kind: destroyed, split open, or knocked off the field. */
export function recordKill(scoring, kind) {
  if (kind in scoring.kills) scoring.kills[kind] += 1;
}

export function addPopup(scoring, x, y, text, colour) {
  // Keep popups on screen: clamp the anchor inside the field.
  const clampedX = Math.max(90, Math.min(1190, x));
  scoring.popups.push({ x: clampedX, y, text, colour: colour ?? PALETTE.text, t: 0, life: 1.1 });
  if (scoring.popups.length > 12) scoring.popups.shift();
}

/** A pulse knocked a meteor off course: its kind's value, plus the combo pays. */
export function scoreKnock(scoring, meteor) {
  const value = METEOR.value[meteor.kind] ?? METEOR.knockPoints;
  const points = value * (1 + Math.min(scoring.combo, COMBO.maxMultiplier));
  scoring.score += points;
  scoring.sources.knocks += points;
  scoring.knocked += 1;
  addPopup(scoring, meteor.x, meteor.y - meteor.radius - 6, `+${points}`, PALETTE.pulse);
  return points;
}

/** Two meteors smashed together: the combo climbs and pays more each time. */
export function scoreChain(scoring, x, y) {
  scoring.combo = Math.min(scoring.combo + 1, COMBO.maxMultiplier);
  scoring.bestCombo = Math.max(scoring.bestCombo, scoring.combo);
  scoring.comboTimer = COMBO.windowSeconds * scoring.windowMult;
  scoring.chains += 1;
  const points = METEOR.chainPoints * scoring.combo;
  scoring.score += points;
  scoring.sources.chains += points;
  addPopup(scoring, x, y, `COMBO x${scoring.combo}  +${points}`, PALETTE.combo);
  return points;
}

/** A meteor threaded the graze band: the big money, multiplied by the chain. */
export function scoreGraze(scoring, meteor) {
  scoring.grazeChain = Math.min(scoring.grazeChain + 1, GRAZE.maxChain);
  scoring.longestChain = Math.max(scoring.longestChain, scoring.grazeChain);
  scoring.grazeTimer = GRAZE.windowSeconds * scoring.windowMult;
  scoring.grazed += 1;
  const points = METEOR.grazePoints * scoring.grazeChain;
  scoring.score += points;
  scoring.sources.grazes += points;
  addPopup(scoring, meteor.x, meteor.y - meteor.radius - 6, `GRAZE x${scoring.grazeChain}  +${points}`, PALETTE.graze);
  return points;
}

/** A wave cleared with the planet untouched: a flat bonus that grows per wave. */
export function scoreWaveClear(scoring, wave) {
  const points = 400 + wave * 100;
  scoring.score += points;
  scoring.sources.waves += points;
  scoring.wavesCleared += 1;
  addPopup(scoring, 640, 580, `WAVE ${wave} CLEAR  +${points}`, PALETTE.combo);
  return points;
}

/** A meteor that flew off the field unknocked still pays a little. */
export function scoreClear(scoring, meteor) {
  scoring.score += METEOR.clearPoints;
  scoring.sources.drift += METEOR.clearPoints;
}

/** A boss felled: the run's biggest single payout, in its own ledger bucket. */
export function scoreBossKill(scoring, boss) {
  const points = BOSS.killBase + boss.wave * BOSS.killPerWave;
  scoring.score += points;
  scoring.sources.boss += points;
  scoring.bossesFelled += 1;
  addPopup(scoring, boss.x, boss.y - boss.radius - 10, `BOSS DOWN  +${points}`, PALETTE.combo);
  return points;
}

export function updateScoring(scoring, dt) {
  if (scoring.comboTimer > 0) {
    scoring.comboTimer -= dt;
    if (scoring.comboTimer <= 0) scoring.combo = 0;
  }
  if (scoring.grazeTimer > 0) {
    scoring.grazeTimer -= dt;
    if (scoring.grazeTimer <= 0) scoring.grazeChain = 0;
  }
  for (let index = scoring.popups.length - 1; index >= 0; index -= 1) {
    const popup = scoring.popups[index];
    popup.t += dt;
    popup.y -= 34 * dt;
    if (popup.t >= popup.life) scoring.popups.splice(index, 1);
  }
}

/** The live multiplier readout: the combo when it runs, else the graze chain. */
export function multiplierText(scoring) {
  if (scoring.combo > 1) return { text: `COMBO x${scoring.combo}`, colour: PALETTE.combo };
  if (scoring.grazeChain > 1) return { text: `GRAZE CHAIN x${scoring.grazeChain}`, colour: PALETTE.graze };
  if (scoring.grazeChain === 1) return { text: 'GRAZE x1', colour: PALETTE.graze };
  return null;
}

/** Floating score popups, rising and fading; clamped inside the field. */
export function drawPopups(ctx, scoring) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 22px system-ui, sans-serif';
  for (const popup of scoring.popups) {
    const alpha = popup.t < popup.life * 0.6 ? 1 : 1 - (popup.t - popup.life * 0.6) / (popup.life * 0.4);
    ctx.globalAlpha = Math.max(0, alpha);
    const halfWidth = ctx.measureText(popup.text).width / 2 + 8;
    const x = Math.max(halfWidth, Math.min(1280 - halfWidth, popup.x));
    const y = Math.max(16, Math.min(704, popup.y));
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(4, 8, 26, 0.9)';
    ctx.strokeText(popup.text, x, y);
    ctx.fillStyle = popup.colour;
    ctx.fillText(popup.text, x, y);
  }
  ctx.restore();
}
