// The run ledger: the game-over screen as a full accounting of the run —
// the final score broken down by where every point came from, the waves
// survived, the bosses felled, and the per-kind kill roster. Everything on
// it is a number the scoring system actually kept while the run was played.

import { FIELD, FONT, KIND_NAMES, KIND_ORDER, PALETTE } from './config.js';
import { drawKindGlyph } from './meteors.js';
import { deathRecap } from './planet.js';

/** The score-breakdown rows: label, then the sources bucket it reads. */
const SOURCE_ROWS = [
  ['KNOCKS', 'knocks'],
  ['GRAZE CHAINS', 'grazes'],
  ['CHAIN SMASHES', 'chains'],
  ['WAVE CLEARS', 'waves'],
  ['BOSS BONUS', 'boss'],
  ['DRIFT-OFF', 'drift'],
];

function formatPoints(value) {
  return value.toLocaleString('en-US');
}

/**
 * Game over as a ledger: final score big at the top, the breakdown and the
 * kill roster in two columns, the death recap and the restart line below.
 */
export function drawLedger(ctx, state) {
  const { scoring, waves, planet } = state;
  ctx.save();
  ctx.fillStyle = 'rgba(4, 8, 26, 0.84)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = `900 64px ${FONT}`;
  ctx.lineWidth = 9;
  ctx.strokeStyle = 'rgba(4, 8, 26, 0.95)';
  ctx.strokeText('GAME OVER', FIELD.width / 2, 74);
  ctx.fillStyle = PALETTE.danger;
  ctx.fillText('GAME OVER', FIELD.width / 2, 74);

  ctx.font = `700 20px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('FINAL SCORE', FIELD.width / 2, 128);
  ctx.font = `900 72px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(formatPoints(scoring.score), FIELD.width / 2, 176);

  ctx.font = `800 22px ${FONT}`;
  ctx.fillStyle = PALETTE.warning;
  ctx.fillText(
    `BEST ${formatPoints(Math.max(scoring.best, scoring.score))}    ·    WAVES SURVIVED ${scoring.wavesCleared}    ·    BOSSES FELLED ${scoring.bossesFelled}`,
    FIELD.width / 2, 232,
  );

  // Left column: where the points came from. The buckets sum to the score,
  // and the TOTAL row proves it on the face of the screen.
  const leftX = 110;
  const rightEdge = 600;
  ctx.textAlign = 'left';
  ctx.font = `900 24px ${FONT}`;
  ctx.fillStyle = PALETTE.warning;
  ctx.fillText('SCORE BREAKDOWN', leftX, 292);
  ctx.font = `700 23px ${FONT}`;
  SOURCE_ROWS.forEach(([label, key], index) => {
    const y = 336 + index * 38;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(label, leftX, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(formatPoints(scoring.sources[key]), rightEdge, y);
    ctx.textAlign = 'left';
  });
  const totalY = 336 + SOURCE_ROWS.length * 38 + 8;
  ctx.strokeStyle = 'rgba(143, 240, 255, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(leftX, totalY - 22);
  ctx.lineTo(rightEdge, totalY - 22);
  ctx.stroke();
  ctx.font = `900 25px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('TOTAL', leftX, totalY);
  ctx.textAlign = 'right';
  ctx.fillText(formatPoints(scoring.score), rightEdge, totalY);
  ctx.textAlign = 'left';

  // Right column: the TONIGHT roster — kills by kind, with each kind's
  // glyph — then the run's two chain records.
  const rosterX = 690;
  const rosterEdge = 1170;
  ctx.font = `900 24px ${FONT}`;
  ctx.fillStyle = PALETTE.warning;
  ctx.fillText('TONIGHT — KILLS BY KIND', rosterX, 292);
  ctx.font = `700 23px ${FONT}`;
  KIND_ORDER.forEach((kind, index) => {
    const y = 336 + index * 38;
    drawKindGlyph(ctx, kind, rosterX + 16, y, 13);
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(KIND_NAMES[kind], rosterX + 44, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`× ${scoring.kills[kind]}`, rosterEdge, y);
    ctx.textAlign = 'left';
  });
  const recordsY = 336 + KIND_ORDER.length * 38 + 8;
  ctx.font = `800 21px ${FONT}`;
  ctx.fillStyle = PALETTE.sling;
  ctx.fillText(
    `BEST GRAZE CHAIN ×${scoring.longestChain}    ·    BEST COMBO ×${scoring.bestCombo}`,
    rosterX, recordsY,
  );

  // The death recap: the kind and pattern that landed the final hit.
  ctx.textAlign = 'center';
  const recap = deathRecap(planet);
  if (recap) {
    ctx.font = `900 27px ${FONT}`;
    ctx.fillStyle = PALETTE.graze;
    ctx.fillText(recap.main, FIELD.width / 2, 616);
    ctx.font = `700 19px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(recap.sub, FIELD.width / 2, 648);
  } else {
    ctx.font = `900 27px ${FONT}`;
    ctx.fillStyle = PALETTE.graze;
    ctx.fillText('THE SHIELD GAVE OUT', FIELD.width / 2, 616);
  }

  ctx.font = `900 24px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('PRESS R OR SPACE FOR AN INSTANT RESTART', FIELD.width / 2, 690);
  ctx.restore();
}
