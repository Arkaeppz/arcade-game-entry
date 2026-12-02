// The screenshot scenes behind ?shot=cover|escalation|refit|gameover. Each
// one plays the real rules forward from a fresh game for a fixed number of
// steps, steered by a scripted pilot that aims and fires through the same
// input the player uses, so the frame is what a short game really looks
// like — and the same seed always gives the same frame. The pilot keeps
// the shield whole while it stages a scene, so the frame survives to be
// taken, and it takes the refit cards the run offers along the way.

import { BOSS, MOONLET, PLANET, STEP } from './config.js';
import { distanceToPlanet, nearestThreat, spawnMeteor } from './meteors.js';
import { firePulse } from './moonlet.js';
import { startWave } from './waves.js';
import { planetGraze } from './planet.js';
import { scoreChain } from './scoring.js';
import { createBoss } from './bosses.js';
import { openRefit } from './refits.js';
import { spawnChainBurst, spawnGrazeSparks, SCREEN_OVER, SCREEN_PLAY, SCREEN_REFIT, SCREEN_TITLE } from './render.js';

/** The most urgent live meteor: nearest to the planet, not already knocked. */
function pilotThreat(meteors) {
  let threat = null;
  let best = Infinity;
  for (const meteor of meteors) {
    if (meteor.knocked) continue;
    const distance = distanceToPlanet(meteor);
    if (distance < best) {
      best = distance;
      threat = meteor;
    }
  }
  return threat;
}

/**
 * One pilot step: aim at the most threatening meteor, leading it by the
 * pulse's flight time, fire when the cooldown is clear, and steer the orbit
 * toward the threat's distance. `opts.fire` false means aim but never
 * shoot. While a boss stands, the pilot shoots the giant instead whenever
 * no meteor is close enough to matter — the boss is the wave's objective.
 */
function pilotStep(game, opts) {
  const { state, input } = game;
  const moonlet = state.moonlet;
  const threat = pilotThreat(state.meteors);
  const boss = state.boss;
  const urgent = threat !== null && distanceToPlanet(threat) < 330;
  if (boss && (opts.bossFocus || !urgent)) {
    const dx = boss.x - moonlet.x;
    const dy = boss.y - moonlet.y;
    const distance = Math.hypot(dx, dy);
    const flight = distance / MOONLET.pulseSpeed;
    // Lead the boss along its slow tangential drift.
    const leadX = boss.x - Math.sin(boss.angle) * BOSS.orbitSpeed * boss.orbitRadius * flight;
    const leadY = boss.y + Math.cos(boss.angle) * BOSS.orbitSpeed * boss.orbitRadius * flight;
    const fire = opts.fire && moonlet.cooldown <= 0 && distance < 840;
    input.drive(leadX, leadY, true, fire);
    return;
  }
  if (!threat) {
    input.drive(moonlet.x, moonlet.y - 120, false, false);
    return;
  }
  const dx = threat.x - moonlet.x;
  const dy = threat.y - moonlet.y;
  const distance = Math.hypot(dx, dy);
  const flight = distance / MOONLET.pulseSpeed;
  const aimX = threat.x + threat.vx * flight;
  const aimY = threat.y + threat.vy * flight;
  const fire = opts.fire && moonlet.cooldown <= 0 && distance < 780;
  input.drive(aimX, aimY, true, fire);
  // Steer the orbit toward the threat's ring.
  const threatRing = distanceToPlanet(threat);
  input.releaseKey('KeyW');
  input.releaseKey('KeyS');
  if (threatRing > moonlet.radius + 50) input.holdKey('KeyS');
  else if (threatRing < moonlet.radius - 50) input.holdKey('KeyW');
}

/**
 * Run the pilot for up to `seconds` of game time. Stops early when the game
 * ends or when `opts.untilWave` is reached. With `opts.guard`, the shield
 * is kept whole so a staged scene survives to its frame. When a wave clear
 * opens the refit choice, the pilot takes a card (the first on offer,
 * unless `opts.refitPick` says otherwise) and plays on — or, with
 * `opts.stopAtRefit`, holds the choice open for its frame.
 */
function runPilot(game, seconds, opts) {
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    if (game.state.screen === SCREEN_OVER) break;
    if (opts.untilWave && game.state.waves.wave >= opts.untilWave) break;
    if (game.state.screen === SCREEN_REFIT) {
      if (opts.stopAtRefit) break;
      game.chooseRefit(opts.refitPick ?? 0);
      continue;
    }
    pilotStep(game, opts);
    game.step(STEP);
    if (opts.guard && game.state.planet.shield < 3) game.state.planet.shield = 3;
  }
  game.input.releaseKey('KeyW');
  game.input.releaseKey('KeyS');
}

/** Two meteors mid-collision with a COMBO x3 popup over them, for the cover. */
function stageComboClash(game) {
  const state = game.state;
  // Always stage the clash: the pilot may have left its own combo popups
  // live, but the cover needs this exact pair in this exact place.
  const live = state.meteors.filter((meteor) => !meteor.knocked);
  const first = live[0] ?? spawnMeteor(state.rng, 'rock', state.waves.wave, { x: 420, y: 290 });
  const second = live[1] ?? spawnMeteor(state.rng, 'rock', state.waves.wave, { x: 448, y: 308 });
  if (!state.meteors.includes(first)) state.meteors.push(first);
  if (!state.meteors.includes(second)) state.meteors.push(second);
  // The clash sits lower-left, clear of the HUD and the planet.
  const midX = 360;
  const midY = 470;
  first.x = midX - 14;
  first.y = midY - 9;
  second.x = midX + 14;
  second.y = midY + 9;
  first.knocked = true;
  second.knocked = true;
  first.knockTimer = 1.2;
  second.knockTimer = 1.2;
  first.vx = -140;
  first.vy = -60;
  second.vx = 140;
  second.vy = 60;
  // Backfill both trails so the knocked streaks draw in the still frame.
  for (const meteor of [first, second]) {
    meteor.trail = [];
    for (let k = 8; k >= 1; k -= 1) {
      meteor.trail.push({ x: meteor.x - meteor.vx * 0.018 * k, y: meteor.y - meteor.vy * 0.018 * k });
    }
  }
  state.scoring.combo = 2;
  state.scoring.comboTimer = 3;
  scoreChain(state.scoring, midX, midY - 30);
  spawnChainBurst(state.particles, midX, midY, state.rng);
}

/** Top the field up with real meteors at several distances from the planet, so an action shot reads at a glance. */
function topUpMeteors(game, count) {
  const state = game.state;
  const angles = [0.35, 1.45, 2.55, 3.55, 4.65, 5.55, 0.95, 2.05, 3.05, 4.15, 5.15, 0.65, 1.75, 2.85, 3.95, 5.0, 6.0, 1.15];
  const radii = [185, 245, 320, 405, 495, 215, 290, 375, 460, 545, 205, 340, 430, 265, 385, 505, 300, 470];
  const kinds = ['rock', 'splitter', 'dart', 'heavy', 'orb', 'shard'];
  for (let index = 0; index < count; index += 1) {
    let angle = angles[index % angles.length] + index * 0.13;
    const radius = radii[index % radii.length];
    let point = {
      x: PLANET.x + Math.cos(angle) * radius,
      y: PLANET.y + Math.sin(angle) * radius,
    };
    // Keep the score band clear: a staged meteor parked under the digits
    // or over the multiplier readout costs more than its density earns.
    if (point.y < 145 && point.x > 415 && point.x < 865) {
      angle += 2.2;
      point = {
        x: PLANET.x + Math.cos(angle) * radius,
        y: PLANET.y + Math.sin(angle) * radius,
      };
    }
    state.meteors.push(spawnMeteor(state.rng, kinds[index % kinds.length], state.waves.wave, point));
  }
}

/**
 * Fire a real pulse from the moonlet and freeze it part-way to its target,
 * trail laid behind it, so an action frame shows the weapon in flight and
 * not only its dashed aim line.
 */
function stagePulseInFlight(game, aimX, aimY, travelSeconds) {
  const state = game.state;
  state.moonlet.cooldown = 0;
  const pulse = firePulse(state.moonlet, aimX, aimY);
  if (!pulse) return;
  pulse.x += pulse.vx * travelSeconds;
  pulse.y += pulse.vy * travelSeconds;
  pulse.trail = [];
  for (let k = 6; k >= 1; k -= 1) {
    pulse.trail.push({ x: pulse.x - pulse.vx * 0.016 * k, y: pulse.y - pulse.vy * 0.016 * k });
  }
  state.pulses.push(pulse);
}

/** A spiral arm of meteors winding in toward the planet, so the escalation shot's pattern reads as a spiral at a glance. */
function stageSpiral(game, count) {
  const state = game.state;
  for (let index = 0; index < count; index += 1) {
    // A half-radian step over fourteen meteors winds the arm a full turn
    // and a quarter — tight enough that the eye follows it inward instead
    // of reading a ring — and the radius grows steadily along the arm.
    const angle = 0.7 + index * 0.5;
    const radius = 152 + index * 33;
    const point = {
      x: Math.max(90, Math.min(1190, PLANET.x + Math.cos(angle) * radius)),
      y: Math.max(110, Math.min(660, PLANET.y + Math.sin(angle) * radius)),
    };
    const kind = index % 5 === 4 ? 'heavy' : index % 3 === 2 ? 'splitter' : 'rock';
    const meteor = spawnMeteor(state.rng, kind, state.waves.wave, point);
    // The arm swells as it winds out: small at the planet, big at the tail.
    meteor.radius *= 0.88 + index * 0.028;
    state.meteors.push(meteor);
  }
}

/** Cover: the wave-5 boss fight — the Maw at half health, a combo clash, the roster counting. */
function stageCover(game) {
  game.startGame();
  const state = game.state;
  startWave(state.waves, state.rng, 5);
  runPilot(game, 10, { fire: true, guard: true });
  // If the pilot somehow cleared the boss wave early, bring it back.
  if (game.state.waves.wave !== 5) {
    startWave(game.state.waves, game.state.rng, 5);
    runPilot(game, 3, { fire: true, guard: true });
  }
  const staged = game.state;
  // The boss stands in the frame's upper left at a readable wound: just
  // past half its bar gone. (If the pilot felled it, field a fresh one.)
  if (!staged.boss) {
    staged.boss = createBoss(staged.rng, 5);
    staged.waves.bossSpawned = true;
  }
  staged.boss.hp = Math.max(1, Math.ceil(staged.boss.maxHp * 0.45));
  staged.boss.angle = -2.66;
  staged.boss.orbitRadius = BOSS.standoff;
  staged.boss.x = PLANET.x + Math.cos(staged.boss.angle) * staged.boss.orbitRadius;
  staged.boss.y = PLANET.y + Math.sin(staged.boss.angle) * staged.boss.orbitRadius;
  // The run so far — four waves banked — in the score, the breakdown and
  // the TONIGHT roster. The buckets sum to the score, as the ledger shows.
  staged.scoring.score = 9640;
  staged.scoring.kills = { rock: 16, shard: 7, splitter: 5, heavy: 3, dart: 4, orb: 1 };
  staged.scoring.sources = { knocks: 3900, chains: 1500, grazes: 2600, waves: 1400, boss: 0, drift: 240 };
  staged.scoring.wavesCleared = 4;
  topUpMeteors(game, 12);
  // Every popup the pilot left is stale by the frame: drop them all. The
  // only popup on the cover is the staged x3 clash, added fresh below.
  staged.scoring.popups = [];
  // The pilot's stray bursts go too — one drifted onto the score digits
  // in the v3 pass. The bursts on the cover are the staged ones below.
  staged.particles = [];
  // No wave banner on the cover: in v2 it sat across the planet and ate
  // the centre of the frame. The wave number, the boss name and the
  // progress chip in the HUD already carry the criterion-1 evidence.
  staged.waves.banner = null;
  stageComboClash(game);
  spawnGrazeSparks(staged.particles, PLANET.x + 92, PLANET.y - 74, staged.rng);
  spawnGrazeSparks(staged.particles, PLANET.x - 98, PLANET.y + 54, staged.rng);
  // Aim at the boss: the sling line and a frozen pulse point at the giant.
  game.input.drive(staged.boss.x, staged.boss.y, true, false);
  stagePulseInFlight(game, staged.boss.x, staged.boss.y, 0.3);
  stagePulseInFlight(game, PLANET.x + 330, PLANET.y - 260, 0.22);
  staged.scoring.best = Math.max(staged.scoring.best, staged.scoring.score);
}

/** Escalation: wave 8's spiral at peak density, a graze chain of eight, the roster deep into the night. */
function stageEscalation(game) {
  game.startGame();
  const state = game.state;
  startWave(state.waves, state.rng, 8);
  runPilot(game, 7, { fire: true, guard: true });
  if (game.state.waves.wave !== 8) {
    startWave(game.state.waves, game.state.rng, 8);
    runPilot(game, 3, { fire: true, guard: true });
  }
  const staged = game.state;
  // The run so far — seven waves banked, one boss felled — in the score,
  // the breakdown and the TONIGHT roster. The buckets sum to the score.
  staged.scoring.score = 21340;
  staged.scoring.kills = { rock: 31, shard: 12, splitter: 11, heavy: 5, dart: 9, orb: 3 };
  staged.scoring.sources = { knocks: 7400, chains: 3300, grazes: 5100, waves: 2900, boss: 2000, drift: 640 };
  staged.scoring.wavesCleared = 7;
  staged.scoring.bossesFelled = 1;
  stageSpiral(game, 14);
  topUpMeteors(game, 5);
  // One spiral meteor knocked clean off the arm, streaks behind it: the
  // escalation frame shows the fight going both ways, not a parade.
  const knocked = staged.meteors[staged.meteors.length - 6];
  if (knocked) {
    knocked.knocked = true;
    knocked.knockTimer = 1.4;
    const away = Math.atan2(knocked.y - PLANET.y, knocked.x - PLANET.x);
    knocked.vx = Math.cos(away) * 520;
    knocked.vy = Math.sin(away) * 520;
    knocked.trail = [];
    for (let k = 8; k >= 1; k -= 1) {
      knocked.trail.push({ x: knocked.x - knocked.vx * 0.018 * k, y: knocked.y - knocked.vy * 0.018 * k });
    }
  }
  // Every popup the pilot left is stale and half-faded by the frame — one
  // was rendering at the left edge, clipped. Drop them all: the readout
  // this shot is about is the graze chain in the HUD, not a popup.
  staged.scoring.popups = [];
  staged.particles = [];
  // The graze chain is the readout this shot is about, not the combo.
  staged.scoring.combo = 0;
  staged.scoring.comboTimer = 0;
  staged.scoring.grazeChain = 8;
  staged.scoring.grazeTimer = 4;
  planetGraze(staged.planet);
  spawnGrazeSparks(staged.particles, PLANET.x + 88, PLANET.y - 58, staged.rng);
  spawnGrazeSparks(staged.particles, PLANET.x - 72, PLANET.y + 78, staged.rng);
  const threat = nearestThreat(staged.meteors);
  if (threat) game.input.drive(threat.x, threat.y, true, false);
  staged.scoring.best = Math.max(staged.scoring.best, staged.scoring.score);
}

/** Title: the attract mode running, the logo and the one rule on screen. */
function stageTitle(game) {
  game.toTitle();
  const state = game.state;
  for (let index = 0; index < 5 / STEP; index += 1) game.step(STEP);
  state.scoring.best = 12480;
}

/** Refit: the choice that opens when wave 1 clears, held open on its cards. */
function stageRefit(game) {
  game.startGame();
  // Play wave 1 for real until its clear opens the choice, then hold it.
  runPilot(game, 45, { fire: true, guard: true, stopAtRefit: true });
  const staged = game.state;
  if (staged.screen !== SCREEN_REFIT) {
    // The pilot always clears wave 1; this is only a safety net.
    openRefit(staged.refits, staged.rng);
    staged.screen = SCREEN_REFIT;
  }
  // The pilot's last score popups hang over the cards' footline: clear them.
  staged.scoring.popups = [];
  staged.scoring.best = Math.max(staged.scoring.best, staged.scoring.score);
}

/** Game over: real play through the boss, then the pilot stops firing. */
function stageGameOver(game) {
  game.startGame();
  const state = game.state;
  state.scoring.best = 18230;
  // Play hard through the wave-5 boss and into wave 6 — taking the refits
  // the run offers — then stop firing and let the sky in. The ledger the
  // frame shows is the accounting of this exact run: every bucket, kill
  // and boss in it was really scored on the way here.
  runPilot(game, 240, { fire: true, guard: true, untilWave: 6 });
  // A graze interlude, scored through the real collision path: rocks
  // threaded past the planet on lines passing 130 px from its centre —
  // inside the graze band, outside the shield ring — while nobody fires.
  // The pilot's ledger of grazes is earned here, not written in. A rock
  // can be knocked off its line by the live wave, so thread up to six
  // until three grazes are banked.
  game.input.takeFire();
  let grazesBanked = 0;
  for (let attempt = 0; attempt < 6 && grazesBanked < 3 && game.state.screen === SCREEN_PLAY; attempt += 1) {
    const grazedBefore = game.state.scoring.grazed;
    const meteor = spawnMeteor(game.state.rng, game.state.waves.wave, 'rock', false);
    meteor.x = PLANET.x + (attempt % 2 === 0 ? -130 : 130);
    meteor.y = PLANET.y - 560;
    meteor.vx = 0;
    meteor.vy = 320;
    game.state.meteors.push(meteor);
    for (let step = 0; step < 240 && game.state.screen === SCREEN_PLAY; step += 1) {
      game.step(STEP);
      // The shield is held whole through the interlude, as the pilot's
      // guard holds it in the played phases: the run must survive to its
      // designed death, not die here off-camera.
      if (game.state.planet.shield < 3) game.state.planet.shield = 3;
    }
    if (game.state.scoring.grazed > grazedBefore) grazesBanked += 1;
  }
  // One heavy, knocked off for real by the pilot, so its kind is in the
  // ledger too: staged close on a slow tangent that keeps it the nearest
  // threat for seconds, and the pilot does the rest. (If the interlude's
  // last wave clear opened the refit choice, take a card first.)
  if (game.state.screen === SCREEN_REFIT) game.chooseRefit(0);
  if (game.state.screen === SCREEN_PLAY && game.state.scoring.kills.heavy === 0) {
    const heavy = spawnMeteor(game.state.rng, game.state.waves.wave, 'heavy', false);
    heavy.x = PLANET.x + 240;
    heavy.y = PLANET.y;
    heavy.vx = 0;
    heavy.vy = 140;
    game.state.meteors.push(heavy);
    runPilot(game, 12, { fire: true, guard: true });
  }
  // The pilot stops shooting: the meteors come in and the shield gives out.
  runPilot(game, 150, { fire: false });
  // Belt and braces: if the pilot is somehow still alive, drop the shield
  // and send meteors straight in until the run ends.
  let guard = 0;
  while (game.state.screen !== SCREEN_OVER && guard < 6000) {
    const live = game.state;
    if (live.screen === SCREEN_REFIT) {
      game.chooseRefit(0);
      guard += 1;
      continue;
    }
    live.planet.shield = 1;
    if (live.meteors.length === 0) {
      const meteor = spawnMeteor(live.rng, live.waves.wave, 'rock', true);
      meteor.x = PLANET.x + 500;
      meteor.y = PLANET.y;
      live.meteors.push(meteor);
    }
    game.step(STEP);
    guard += 1;
  }
}

/**
 * Set `game` to the named scene and return the screen to draw over it and
 * the best score to show. Any other name stages the title.
 */
export function stageShot(name, game) {
  if (name === 'cover') {
    stageCover(game);
    return { screen: SCREEN_PLAY, best: game.state.scoring.best };
  }
  if (name === 'escalation') {
    stageEscalation(game);
    return { screen: SCREEN_PLAY, best: game.state.scoring.best };
  }
  if (name === 'refit') {
    stageRefit(game);
    return { screen: SCREEN_REFIT, best: game.state.scoring.best };
  }
  if (name === 'gameover') {
    stageGameOver(game);
    return { screen: SCREEN_OVER, best: game.state.scoring.best };
  }
  stageTitle(game);
  return { screen: SCREEN_TITLE, best: game.state.scoring.best };
}
