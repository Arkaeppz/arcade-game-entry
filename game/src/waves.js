// Waves: five named patterns that escalate in a readable way, each announced
// on screen with its name, and every fifth wave a named boss with an escort.
// A wave is a spawn queue; the wave clears when the queue is empty, no
// meteor is left alive and no boss still stands, then the refit choice
// opens before the next one, harder and faster.

import { PATTERNS, SPAWN, WAVE } from './config.js';
import { bossForWave, isBossWave } from './bosses.js';
import { spawnMeteor } from './meteors.js';

export function createWaves() {
  return {
    wave: 0,
    /** Meteors still to spawn in this wave: { kind, delay, point? }. */
    queue: [],
    spawnTimer: 0,
    /** { text, subtext, t } while the banner is up, else null. */
    banner: null,
    /** Seconds of breather before the next wave starts. */
    intermission: 0,
    /** True while the wave is running (queue or live meteors). */
    active: false,
    /** True on a boss wave: the main loop fields the boss for this wave. */
    bossWave: false,
    /** True once this wave's boss has been fielded (it never re-enters). */
    bossSpawned: false,
    pattern: '',
    /** Meteors the wave threw in total, for the progress chip. */
    total: 0,
    /** Queue meteors that have left the field, for the progress chip. */
    cleared: 0,
  };
}

/** How many meteors a wave throws, growing with the wave number. */
function waveCount(wave) {
  return Math.min(34, 6 + wave * 3);
}

/** Which pattern a wave uses: the five rotate, a boss takes every fifth. */
export function patternForWave(wave) {
  if (isBossWave(wave)) return 'BOSS';
  return PATTERNS[(wave - 1) % PATTERNS.length];
}

/** The banner line for a wave: its number, its pattern, and a one-line read. */
function bannerFor(wave, pattern) {
  if (pattern === 'BOSS') {
    const boss = bossForWave(wave);
    return { text: boss.name, subtext: `BOSS — ${boss.read}`, t: WAVE.bannerSeconds };
  }
  const reads = {
    LINE: 'ONE FILE — SLING THEM ALL',
    FAN: 'A SPREAD — WATCH THE EDGES',
    SPIRAL: 'THEY CURL IN — MIND THE GAPS',
    SPLITTERS: 'THEY BREAK APART — HIT THEM TWICE',
    'HEAVY ESCORT': 'ARMOURED — TWO HITS EACH',
  };
  return { text: `WAVE ${wave}`, subtext: `${pattern} — ${reads[pattern]}`, t: WAVE.bannerSeconds };
}

/**
 * Build the spawn queue for a wave. LINE sends one file from one edge; FAN a
 * spread from a corner; SPIRAL rotating entry points; SPLITTERS a pack of
 * splitters; HEAVY ESCORT an armoured heavy screened by rocks.
 */
export function startWave(waves, rng, wave) {
  waves.wave = wave;
  waves.pattern = patternForWave(wave);
  waves.bossWave = waves.pattern === 'BOSS';
  waves.bossSpawned = false;
  waves.queue = [];
  const count = waveCount(wave);
  const interval = Math.max(SPAWN.minInterval, SPAWN.interval - wave * SPAWN.intervalPerWave);
  const pattern = waves.pattern;
  if (pattern === 'BOSS') {
    // The boss's escort: a thinner stream of rocks and darts — the giant
    // itself, fielded by the main loop, is the wave's real weight.
    const escort = Math.max(6, Math.round(count * 0.55));
    for (let index = 0; index < escort; index += 1) {
      waves.queue.push({ kind: index % 4 === 3 ? 'dart' : 'rock', delay: index * interval * 1.15 });
    }
  } else if (pattern === 'LINE') {
    const edge = rng.int(0, 3);
    for (let index = 0; index < count; index += 1) {
      // Darts streak down the file once the run is old enough to read them.
      const kind = wave >= 4 && index % 5 === 4 ? 'dart' : 'rock';
      waves.queue.push({ kind, delay: index * interval * 0.8, edge });
    }
  } else if (pattern === 'FAN') {
    const corner = rng.pick([
      { x: -30, y: -30 }, { x: 1310, y: -30 }, { x: -30, y: 750 }, { x: 1310, y: 750 },
    ]);
    for (let index = 0; index < count; index += 1) {
      const kind = index % 4 === 3 ? 'dart' : index % 3 === 2 ? 'splitter' : 'rock';
      waves.queue.push({ kind, delay: index * interval, point: corner });
    }
  } else if (pattern === 'SPIRAL') {
    for (let index = 0; index < count; index += 1) {
      const angle = (index / count) * Math.PI * 2;
      const point = {
        x: 640 + Math.cos(angle) * 760,
        y: 360 + Math.sin(angle) * 520,
      };
      // A void orb drifts in the curl now and then: slow, fat, three hits.
      const kind = index % 6 === 5 ? 'orb' : index % 4 === 3 ? 'splitter' : 'rock';
      waves.queue.push({ kind, delay: index * interval * 0.7, point });
    }
  } else if (pattern === 'SPLITTERS') {
    for (let index = 0; index < count; index += 1) {
      const kind = wave >= 6 && index % 5 === 4 ? 'orb' : index % 2 === 0 ? 'splitter' : 'rock';
      waves.queue.push({ kind, delay: index * interval * 0.8 });
    }
  } else {
    // HEAVY ESCORT: one heavy first, then rocks, then a second heavy late —
    // and on later runs a void orb drifting behind the armour.
    waves.queue.push({ kind: 'heavy', delay: 0 });
    for (let index = 1; index < count; index += 1) {
      let kind = index === Math.floor(count / 2) ? 'heavy' : 'rock';
      if (wave >= 5 && index === Math.floor(count * 0.75)) kind = 'orb';
      waves.queue.push({ kind, delay: index * interval * 0.85 });
    }
  }
  waves.banner = bannerFor(wave, pattern);
  waves.spawnTimer = 0;
  waves.active = true;
  waves.intermission = 0;
  // The chip counts the queue actually thrown (a boss wave's escort is
  // thinner than a full wave's count).
  waves.total = waves.queue.length;
  waves.cleared = 0;
}

/**
 * One of the wave's own meteors left the field (knocked off, destroyed, flown
 * away or impacted). Shards do not count: they were never in the queue, and
 * counting them would push the chip past the wave's total.
 */
export function meteorCleared(waves, meteor) {
  if (!waves.active || meteor.kind === 'shard' || meteor.minion) return;
  waves.cleared = Math.min(waves.total, waves.cleared + 1);
}

/**
 * Advance the wave: spawn what is due, count down the banner, and report
 * 'clear' when the queue is empty, no meteor is alive and no boss stands.
 * The intermission fallback only matters outside live play (the loop opens
 * the refit choice on a clear and starts the next wave itself).
 */
export function updateWaves(waves, rng, meteors, dt, bossAlive = false) {
  if (waves.banner && waves.banner.t > 0) waves.banner.t -= dt;
  if (!waves.active) {
    if (waves.intermission > 0) {
      waves.intermission -= dt;
      if (waves.intermission <= 0) startWave(waves, rng, waves.wave + 1);
    }
    return null;
  }
  waves.spawnTimer -= dt;
  while (waves.queue.length > 0 && waves.queue[0].delay <= 0) {
    const spawn = waves.queue.shift();
    meteors.push(spawnMeteor(rng, spawn.kind, waves.wave, spawn.point));
  }
  for (const spawn of waves.queue) spawn.delay -= dt;
  if (waves.queue.length === 0 && meteors.length === 0 && !bossAlive) {
    waves.active = false;
    waves.intermission = WAVE.intermissionSeconds;
    return 'clear';
  }
  return null;
}
