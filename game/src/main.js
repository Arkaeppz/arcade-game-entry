// SLINGMOON — boot and the one loop. Input is read every frame, the world
// advances in fixed 1/60 s steps (several in a slow frame, none in a fast
// one), and the renderer paints what is there. The game moves between five
// screens: title, play, the between-wave refit choice, paused and the
// game-over ledger.
//
// ?seed=N fixes the falling pattern. ?shot=cover|escalation|refit|gameover
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.

import { BEST_KEY, LIVES, PLANET, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createPlanet, planetGraze, planetHit, updatePlanet } from './planet.js';
import { createMoonlet, firePulse, updateMoonlet, updatePulses } from './moonlet.js';
import { distanceToPlanet, spawnMeteor, splitMeteor, updateMeteors } from './meteors.js';
import { createWaves, meteorCleared, startWave, updateWaves } from './waves.js';
import { grazeHits, meteorBossHits, meteorHits, planetHits, pulseBossHits, pulseHits } from './collisions.js';
import { createScoring, recordKill, scoreBossKill, scoreChain, scoreClear, scoreGraze, scoreKnock, scoreWaveClear, updateScoring } from './scoring.js';
import { createBoss, hitBoss, updateBoss } from './bosses.js';
import { applyRefit, createRefits, openRefit, refitCardAt } from './refits.js';
import { createRenderer, spawnChainBurst, spawnGrazeSparks, spawnImpactBurst, updateParticles, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_REFIT, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const input = createInput(canvas);
const renderer = createRenderer(canvas);

/** A fresh game state: planet, moonlet, empty field, zeroed score. */
function createState(seedValue) {
  return {
    rng: createRandom(seedValue),
    time: 0,
    screen: SCREEN_TITLE,
    shake: 0,
    planet: createPlanet(),
    moonlet: createMoonlet(),
    meteors: [],
    pulses: [],
    particles: [],
    scoring: createScoring(),
    waves: createWaves(),
    /** The boss entity while a boss wave's giant stands, else null. */
    boss: null,
    /** The between-wave refit choice: offers, owned mods, live effects. */
    refits: createRefits(),
    /** Seconds until the attract mode spawns its next drifting meteor. */
    attractTimer: 0,
  };
}

let state = createState(seed);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

/** Back to the title screen, with the attract mode drifting behind it. */
function toTitle() {
  const best = state.scoring.best;
  state = createState(seed);
  state.scoring.best = best;
  state.screen = SCREEN_TITLE;
  state.attractTimer = 0;
}

/** Start a fresh game: wave 1, full shield, zero score. */
function startGame() {
  const best = state.scoring.best;
  state = createState(seed);
  state.scoring.best = best;
  state.screen = SCREEN_PLAY;
  startWave(state.waves, state.rng, 1);
  audio.unlock();
  announce(`Playing. Wave 1. ${LIVES} shields. Sling the rocks away.`);
}

function endGame() {
  state.screen = SCREEN_OVER;
  if (state.scoring.score > state.scoring.best) {
    state.scoring.best = state.scoring.score;
    if (!shot) saveBest(state.scoring.best);
  }
  audio.playGameOver();
  const recap = state.planet.lastHit
    ? `Wave ${state.planet.lastHit.wave}, a ${state.planet.lastHit.kind} on the ${state.planet.lastHit.pattern} pattern.`
    : 'The shield gave out.';
  announce(`Game over. Final score ${state.scoring.score}. Best ${state.scoring.best}. ${recap} Press R to restart.`);
}

/** Screen readers (and anyone watching the page's text) hear the screen changes and each hit. */
function announce(message) {
  status.textContent = message;
}

/** The attract mode: slow meteors drift past and burn up near the planet. */
function stepTitle(dt) {
  state.attractTimer -= dt;
  if (state.attractTimer <= 0 && state.meteors.length < 7) {
    const meteor = spawnMeteor(state.rng, 'rock', 1);
    // Wide aim error, so they sail past the planet instead of threatening it.
    meteor.vx += (state.rng.next() - 0.5) * 120;
    meteor.vy += (state.rng.next() - 0.5) * 120;
    state.meteors.push(meteor);
    state.attractTimer = 1.1;
  }
  updateMoonlet(state.moonlet, dt, 0, input);
  updateMeteors(state.meteors, dt);
  for (let index = state.meteors.length - 1; index >= 0; index -= 1) {
    if (distanceToPlanet(state.meteors[index]) < PLANET.radius + 26) {
      spawnImpactBurst(state.particles, state.meteors[index].x, state.meteors[index].y, state.rng);
      state.meteors.splice(index, 1);
    }
  }
}

/** Wear the boss down by one; on the killing hit, pay out and clear the sky. */
function damageBoss() {
  const boss = state.boss;
  if (!boss) return;
  if (!hitBoss(boss, 1)) return;
  scoreBossKill(state.scoring, boss);
  spawnImpactBurst(state.particles, boss.x, boss.y, state.rng);
  spawnChainBurst(state.particles, boss.x, boss.y, state.rng);
  audio.playChain(3);
  announce(`${boss.name} down. Boss bonus scored.`);
  state.boss = null;
}

/** Take a refit card: apply its effect and start the next wave. */
function chooseRefit(index) {
  const def = applyRefit(state, state.refits, index);
  if (!def) return;
  state.screen = SCREEN_PLAY;
  audio.playWaveClear();
  if (!state.waves.active) startWave(state.waves, state.rng, state.waves.wave + 1);
  announce(`${def.name} fitted. Wave ${state.waves.wave}.`);
}

/** One fixed step of live play: move, spawn, collide, score, and end the game when the shield is gone. */
function stepPlay(dt) {
  const mods = state.refits.mods;
  updateMoonlet(state.moonlet, dt, input.orbitDirection(), input, mods.orbitMult);

  const fire = input.takeFire();
  if (fire) {
    const pulse = firePulse(state.moonlet, fire.x, fire.y, mods);
    if (pulse) {
      state.pulses.push(pulse);
      audio.playSling();
    }
  }

  updatePulses(state.pulses, dt);
  const removed = updateMeteors(state.meteors, dt);
  for (const meteor of removed) {
    // A meteor that flew off the field unknocked still pays a little; one
    // that flew off knocked was slung there, and counts as a kill.
    if (!meteor.knocked) scoreClear(state.scoring, meteor);
    else recordKill(state.scoring, meteor.kind);
    meteorCleared(state.waves, meteor);
  }

  // The boss, on its waves: field it once, then let it hold and shed.
  if (state.waves.bossWave && state.waves.active && !state.waves.bossSpawned) {
    state.waves.bossSpawned = true;
    state.boss = createBoss(state.rng, state.waves.wave);
    announce(`${state.boss.name}. Boss wave — wear it down.`);
  }
  if (state.boss) updateBoss(state.boss, state.rng, state.meteors, dt, state.waves.wave);

  if (updateWaves(state.waves, state.rng, state.meteors, dt, state.boss !== null) === 'clear') {
    scoreWaveClear(state.scoring, state.waves.wave);
    audio.playWaveClear();
    announce(`Wave ${state.waves.wave} clear. Choose a refit.`);
    // The refit choice opens between waves; the loop starts the next wave
    // when a card is taken, so the intermission fallback is disarmed.
    state.waves.intermission = 0;
    openRefit(state.refits, state.rng);
    state.screen = SCREEN_REFIT;
    return;
  }

  const hits = pulseHits(state.pulses, state.meteors, mods.knockMult);
  for (const meteor of hits.knocked) {
    scoreKnock(state.scoring, meteor);
    audio.playKnock();
  }
  for (const meteor of hits.split) {
    recordKill(state.scoring, meteor.kind);
    const shards = splitMeteor(state.rng, meteor, state.waves.wave);
    state.meteors.push(...shards);
    spawnChainBurst(state.particles, meteor.x, meteor.y, state.rng);
    meteorCleared(state.waves, meteor);
  }
  for (const meteor of hits.destroyed) {
    recordKill(state.scoring, meteor.kind);
    spawnChainBurst(state.particles, meteor.x, meteor.y, state.rng);
    meteorCleared(state.waves, meteor);
  }

  // What is left of the pulses can still reach the boss, and a knocked
  // meteor slammed into the giant counts as a hit on it too.
  const bossPulseHits = pulseBossHits(state.pulses, state.boss);
  for (let index = 0; index < bossPulseHits.length && state.boss; index += 1) {
    damageBoss();
    audio.playKnock();
  }
  const bossMeteorHits = meteorBossHits(state.meteors, state.boss);
  for (let index = 0; index < bossMeteorHits.length && state.boss; index += 1) {
    spawnChainBurst(state.particles, state.boss.x, state.boss.y, state.rng);
    damageBoss();
  }

  for (const pair of meteorHits(state.meteors)) {
    const midX = (pair.a.x + pair.b.x) / 2;
    const midY = (pair.a.y + pair.b.y) / 2;
    scoreChain(state.scoring, midX, midY);
    audio.playChain(state.scoring.combo);
    spawnChainBurst(state.particles, midX, midY, state.rng);
  }

  for (const impact of planetHits(state.meteors)) {
    spawnImpactBurst(state.particles, PLANET.x + Math.cos(impact.angle) * PLANET.radius, PLANET.y + Math.sin(impact.angle) * PLANET.radius, state.rng);
    audio.playImpact();
    state.shake = 0.6;
    const shieldLeft = planetHit(state.planet, impact.angle, state.waves.wave, impact.meteor.kind, state.waves.pattern);
    meteorCleared(state.waves, impact.meteor);
    announce(shieldLeft === 1 ? 'Hit. 1 shield left.' : `Hit. ${shieldLeft} shields left.`);
    if (shieldLeft === 0) {
      endGame();
      return;
    }
  }

  const grazeBandOuter = PLANET.radius + PLANET.grazeBand + mods.grazeBandBonus;
  for (const meteor of grazeHits(state.meteors, grazeBandOuter)) {
    scoreGraze(state.scoring, meteor);
    audio.playGraze(state.scoring.grazeChain);
    planetGraze(state.planet);
    spawnGrazeSparks(state.particles, meteor.x, meteor.y, state.rng);
  }
}

/** One fixed step of the world, whatever screen is showing. */
function stepGame(dt) {
  state.time += dt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 1.8);
  updatePlanet(state.planet, dt);
  updateScoring(state.scoring, dt);
  updateParticles(state.particles, dt);
  if (state.screen === SCREEN_TITLE) stepTitle(dt);
  else if (state.screen === SCREEN_PLAY) stepPlay(dt);
  else if (state.screen === SCREEN_OVER) updateMeteors(state.meteors, dt);
}

const game = {
  get state() {
    return state;
  },
  input,
  audio,
  toTitle,
  startGame,
  chooseRefit,
  step(dt) {
    stepGame(dt);
  },
};

// A handle for play-testing and debugging (the hosted game ignores it).
window.__slingmoon = { game, version: '4.0.0' };

function runShot(name) {
  const scene = stageShot(name, game);
  state.scoring.best = scene.best;
  let painted = 0;
  function paint() {
    renderer.draw(state, scene.screen, input);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  state.scoring.best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_RESTART) {
      startGame();
      return;
    }
    // On the refit screen a number key or a click on a card takes it; the
    // click is a choice here, never a sling shot or a restart.
    if (state.screen === SCREEN_REFIT) {
      const pick = input.takeRefitPick();
      if (pick >= 0) {
        chooseRefit(pick);
        return;
      }
      const click = input.takeFire();
      if (click) {
        const index = refitCardAt(click.x, click.y);
        if (index >= 0) chooseRefit(index);
      }
      return;
    }
    // A click on the title or game-over screen starts the game; on the play
    // screen the click is a sling shot, and stepPlay consumes it.
    const fire = (state.screen === SCREEN_TITLE || state.screen === SCREEN_OVER) ? input.takeFire() : null;
    if (fire && (state.screen === SCREEN_TITLE || state.screen === SCREEN_OVER)) {
      audio.unlock();
      startGame();
      return;
    }
    if (actions & ACTION_CONFIRM && (state.screen === SCREEN_TITLE || state.screen === SCREEN_OVER)) {
      audio.unlock();
      startGame();
    } else if (actions & ACTION_PAUSE && state.screen === SCREEN_PLAY) {
      state.screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && state.screen === SCREEN_PAUSED) {
      state.screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (state.screen === SCREEN_TITLE || state.screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (state.screen === SCREEN_TITLE || state.screen === SCREEN_PLAY)) {
        stepGame(STEP);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      // The game-over screen keeps its particles and meteors drifting.
      if (state.screen === SCREEN_OVER) stepGame(STEP);
    }
    renderer.draw(state, state.screen, input);
  }

  // Leaving the tab pauses a running game rather than letting rocks fall unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.screen === SCREEN_PLAY) {
      state.screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('SLINGMOON. Hold the mouse to aim, release to sling. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
