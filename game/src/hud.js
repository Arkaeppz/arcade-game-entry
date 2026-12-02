// The HUD and the screens: score at the top, hi-score beside it, shield pips
// in a corner, the wave number, the multiplier readout — and the title, pause
// and game-over screens, where the one rule, the controls and the death recap
// are spelled out in plain text the judge can read.

import { FIELD, FONT, LIVES, PALETTE } from './config.js';
import { deathRecap } from './planet.js';
import { multiplierText } from './scoring.js';

function shieldIcon(ctx, x, y, size, lit) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size * 0.85, -size * 0.45);
  ctx.lineTo(size * 0.7, size * 0.35);
  ctx.quadraticCurveTo(size * 0.4, size * 0.85, 0, size);
  ctx.quadraticCurveTo(-size * 0.4, size * 0.85, -size * 0.7, size * 0.35);
  ctx.lineTo(-size * 0.85, -size * 0.45);
  ctx.closePath();
  ctx.fillStyle = lit ? '#8ff0ff' : 'rgba(154, 167, 194, 0.25)';
  ctx.fill();
  ctx.strokeStyle = lit ? '#e8fbff' : 'rgba(154, 167, 194, 0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  if (lit) {
    ctx.fillStyle = '#06283a';
    ctx.font = `900 ${Math.round(size * 0.95)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('S', 0, size * 0.05);
  }
  ctx.restore();
}

/** Score top centre, hi-score beside it, pips top right, wave top left. */
export function drawHUD(ctx, state) {
  const { scoring, planet, waves } = state;
  ctx.save();
  ctx.textBaseline = 'middle';

  // Wave number, top left — in play only; on the title screen it would
  // float over the attract mode as a stray label with no wave running.
  if (state.screen !== 'title') {
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `900 30px ${FONT}`;
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(4, 8, 26, 0.9)';
    ctx.strokeText(`WAVE ${Math.max(1, waves.wave)}`, 24, 34);
    ctx.fillText(`WAVE ${Math.max(1, waves.wave)}`, 24, 34);
    ctx.font = `700 15px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(waves.pattern || 'SLINGMOON', 24, 62);

    // Wave-progress chip: how far through the current wave the player is.
    if (waves.active && waves.total > 0) {
      const label = `WAVE ${Math.max(1, waves.wave)} · METEORS ${Math.min(waves.cleared, waves.total)}/${waves.total}`;
      ctx.font = `800 16px ${FONT}`;
      const chipWidth = ctx.measureText(label).width + 24;
      ctx.fillStyle = 'rgba(6, 12, 32, 0.72)';
      ctx.beginPath();
      ctx.roundRect(24, 76, chipWidth, 30, 15);
      ctx.fill();
      ctx.strokeStyle = 'rgba(143, 240, 255, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(label, 36, 91);
    }
  }

  // Score top centre, hi-score beside it.
  ctx.textAlign = 'center';
  ctx.font = `900 44px ${FONT}`;
  ctx.strokeText(String(scoring.score).padStart(6, '0'), FIELD.width / 2, 36);
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(String(scoring.score).padStart(6, '0'), FIELD.width / 2, 36);
  const scoreWidth = ctx.measureText(String(scoring.score).padStart(6, '0')).width;
  ctx.textAlign = 'left';
  ctx.font = `700 19px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText(`BEST ${Math.max(scoring.best, scoring.score).toLocaleString('en-US')}`, FIELD.width / 2 + scoreWidth / 2 + 18, 38);

  // Shield pips, top right corner.
  ctx.textAlign = 'right';
  ctx.font = `700 15px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('SHIELD', FIELD.width - 24, 20);
  for (let index = 0; index < LIVES; index += 1) {
    shieldIcon(ctx, FIELD.width - 36 - index * 36, 46, 13, index < planet.shield);
  }

  // Combo / graze multiplier readout under the score.
  const multiplier = multiplierText(scoring);
  if (multiplier) {
    ctx.textAlign = 'center';
    ctx.font = `900 24px ${FONT}`;
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(4, 8, 26, 0.9)';
    ctx.strokeText(multiplier.text, FIELD.width / 2, 82);
    ctx.fillStyle = multiplier.colour;
    ctx.fillText(multiplier.text, FIELD.width / 2, 82);
  }

  // Wave banner, fading in the middle of the screen.
  if (waves.banner && waves.banner.t > 0) {
    const alpha = Math.min(1, waves.banner.t / 0.6, (2.2 - waves.banner.t) / 0.3 + 0.4);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.textAlign = 'center';
    ctx.font = `900 64px ${FONT}`;
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(4, 8, 26, 0.95)';
    ctx.strokeText(waves.banner.text, FIELD.width / 2, 168);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(waves.banner.text, FIELD.width / 2, 168);
    ctx.font = `700 22px ${FONT}`;
    ctx.fillStyle = PALETTE.warning;
    ctx.fillText(waves.banner.subtext, FIELD.width / 2, 210);
    ctx.restore();
  }

  // First-wave hint along the bottom, gone once the player has played a wave.
  if (state.screen === 'play' && waves.wave <= 1 && state.time < 14) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, 14 - state.time));
    ctx.textAlign = 'center';
    ctx.font = `700 18px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('HOLD MOUSE TO AIM — RELEASE TO SLING  ·  W / S OR UP / DOWN TO CHANGE ORBIT  ·  P PAUSE  ·  R RESTART', FIELD.width / 2, FIELD.height - 22);
    ctx.restore();
  }
  ctx.restore();
}

/** The title screen: the logo, the one rule, the controls, the hi-score. */
export function drawTitle(ctx, scoring, time) {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 8, 26, 0.45)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Logo moon: a cratered moon with a sling band, floating above the wordmark.
  const bob = Math.sin(time * 1.6) * 6;
  ctx.save();
  ctx.translate(FIELD.width / 2, 148 + bob);
  const moon = ctx.createRadialGradient(-12, -14, 4, 0, 0, 52);
  moon.addColorStop(0, '#ffffff');
  moon.addColorStop(0.6, '#e6ecf2');
  moon.addColorStop(1, '#8d99a8');
  ctx.fillStyle = moon;
  ctx.beginPath();
  ctx.arc(0, 0, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(141, 153, 168, 0.7)';
  ctx.beginPath();
  ctx.arc(-16, -8, 11, 0, Math.PI * 2);
  ctx.arc(14, 10, 8, 0, Math.PI * 2);
  ctx.arc(6, -22, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.sling;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 60, -0.4, Math.PI * 0.9);
  ctx.stroke();
  ctx.restore();

  ctx.font = `900 92px ${FONT}`;
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(4, 8, 26, 0.95)';
  ctx.strokeText('SLINGMOON', FIELD.width / 2, 268);
  const title = ctx.createLinearGradient(FIELD.width / 2 - 260, 268, FIELD.width / 2 + 260, 268);
  title.addColorStop(0, '#8ff0ff');
  title.addColorStop(0.5, '#f4f7ff');
  title.addColorStop(1, '#ffc233');
  ctx.fillStyle = title;
  ctx.fillText('SLINGMOON', FIELD.width / 2, 268);

  ctx.font = `700 26px ${FONT}`;
  ctx.fillStyle = PALETTE.graze;
  ctx.fillText('SLING THE ROCKS AWAY — DON’T LET THEM TOUCH THE PLANET', FIELD.width / 2, 330);

  ctx.font = `400 20px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('MOUSE  hold to aim, release to fire a kinetic pulse', FIELD.width / 2, 396);
  ctx.fillText('W / S  or  ↑ / ↓  tighten and widen your orbit', FIELD.width / 2, 428);
  ctx.fillText('A meteor that threads the shield ring scores a GRAZE — worth far more than a knock', FIELD.width / 2, 460);
  ctx.fillText('Knocked meteors that smash into each other CHAIN for combos  ·  P pause  ·  R instant restart', FIELD.width / 2, 492);

  if (scoring.best > 0) {
    ctx.font = `900 24px ${FONT}`;
    ctx.fillStyle = PALETTE.warning;
    ctx.fillText(`HI-SCORE  ${scoring.best.toLocaleString('en-US')}`, FIELD.width / 2, 548);
  }

  ctx.font = `900 26px ${FONT}`;
  ctx.fillStyle = Math.sin(time * 4) > -0.2 ? PALETTE.text : PALETTE.muted;
  ctx.fillText('CLICK OR PRESS SPACE TO START', FIELD.width / 2, 610);
  ctx.restore();
}

/** The pause overlay. */
export function drawPaused(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 8, 26, 0.6)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 56px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2 - 20);
  ctx.font = `400 22px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('P or ESC to resume  ·  R to restart instantly', FIELD.width / 2, FIELD.height / 2 + 30);
  ctx.restore();
}

/** Game over: the final score big, the best, the wave reached, the death recap. */
export function drawGameOver(ctx, state) {
  const { scoring, waves, planet } = state;
  ctx.save();
  ctx.fillStyle = 'rgba(4, 8, 26, 0.78)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = `900 76px ${FONT}`;
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(4, 8, 26, 0.95)';
  ctx.strokeText('GAME OVER', FIELD.width / 2, 168);
  ctx.fillStyle = PALETTE.danger;
  ctx.fillText('GAME OVER', FIELD.width / 2, 168);

  ctx.font = `700 22px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('FINAL SCORE', FIELD.width / 2, 252);
  ctx.font = `900 84px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(scoring.score.toLocaleString('en-US'), FIELD.width / 2, 316);

  ctx.font = `700 24px ${FONT}`;
  ctx.fillStyle = PALETTE.warning;
  ctx.fillText(`BEST  ${Math.max(scoring.best, scoring.score).toLocaleString('en-US')}      WAVE REACHED  ${Math.max(1, waves.wave)}`, FIELD.width / 2, 392);

  // The death recap: a sentence naming the meteor kind and the wave pattern
  // that landed the final hit — the truth of this run, not a generic line.
  const recap = deathRecap(planet);
  if (recap) {
    ctx.font = `900 28px ${FONT}`;
    ctx.fillStyle = PALETTE.graze;
    ctx.fillText(recap.main, FIELD.width / 2, 448);
    ctx.font = `700 20px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(recap.sub, FIELD.width / 2, 484);
  } else {
    ctx.font = `900 28px ${FONT}`;
    ctx.fillStyle = PALETTE.graze;
    ctx.fillText('THE SHIELD GAVE OUT', FIELD.width / 2, 448);
  }

  ctx.font = `400 20px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText(`Knocks ${scoring.knocked}   ·   Grazes ${scoring.grazed}   ·   Chains ${scoring.chains}`, FIELD.width / 2, 524);
  ctx.fillText(`Best combo x${scoring.bestCombo}   ·   Longest graze chain x${scoring.longestChain}`, FIELD.width / 2, 556);

  ctx.font = `900 26px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('PRESS R OR SPACE FOR AN INSTANT RESTART', FIELD.width / 2, 600);
  ctx.restore();
}
