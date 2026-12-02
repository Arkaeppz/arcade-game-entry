// SLINGMOON — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The planet sits at the centre of the screen and is what the meteors want. */
export const PLANET = {
  x: FIELD.width / 2,
  y: FIELD.height / 2,
  radius: 80,
  /** The shield ring the moonlet orbits inside of; grazes are judged against this band. */
  shieldRadius: 118,
  /** A meteor that comes closer than radius + this without hitting scores a graze. */
  grazeBand: 44,
};

export const LIVES = 3;

export const MOONLET = {
  radius: 19,
  /** Orbit radius: W / Up tightens it, S / Down widens it. */
  orbitMin: 148,
  orbitMax: 308,
  orbitStart: 216,
  orbitSpeed: 260,
  /** Radians per second the moonlet sweeps around the planet on its own. */
  angularSpeed: 1.05,
  /** Seconds between sling shots. */
  fireCooldown: 0.22,
  /** How fast a fired pulse travels, pixels per second. */
  pulseSpeed: 980,
  pulseRadius: 14,
};

export const METEOR = {
  /** Base speed of a wave-1 rock, pixels per second; grows with the wave. */
  speed: 96,
  speedPerWave: 11,
  speedJitter: 26,
  /** Pixels of sideways aim error: small enough to threaten, large enough to graze. */
  aimJitter: 92,
  /** A knocked meteor flies off this much faster than it came in. */
  knockBoost: 640,
  /** How long a knocked meteor stays "hot" for chain collisions, in seconds. */
  knockHot: 1.6,
  radii: { rock: 28, shard: 18, splitter: 34, heavy: 44, dart: 16, orb: 38 },
  /** Hits to destroy: heavies are armoured and need two, void orbs three. */
  hits: { rock: 1, shard: 1, splitter: 1, heavy: 2, dart: 1, orb: 3 },
  /** Speed multiplier per kind: darts streak in, void orbs drift. */
  speedKind: { dart: 1.75, orb: 0.55 },
  /** What a knock on each kind pays before the combo factor: risk pays. */
  value: { rock: 100, shard: 100, splitter: 100, heavy: 150, dart: 200, orb: 300 },
  /** Points for knocking a meteor clean off course. */
  knockPoints: 100,
  /** Points for a meteor smashed out of the field by a chain hit. */
  chainPoints: 150,
  /** Base points for a graze; multiplied by the graze chain. */
  grazePoints: 250,
  /** Points for a meteor that simply flies off the screen unknocked. */
  clearPoints: 25,
};

/** Seconds between spawns inside a wave, shrinking as waves climb. */
export const SPAWN = { interval: 1.0, intervalPerWave: 0.05, minInterval: 0.36 };

/** How long a wave's banner stays up, and the breather between waves. */
export const WAVE = { bannerSeconds: 2.2, intermissionSeconds: 2.0, maxWave: 99 };

/** Bosses: one every fifth wave, hovering at a standoff while it sheds minions. */
export const BOSS = {
  /** How far from the planet a boss holds while it orbits, in pixels. */
  standoff: 430,
  /** Radians per second a boss drifts around the planet. */
  orbitSpeed: 0.13,
  /** Seconds between the minions a live boss sheds. */
  minionInterval: 2.6,
  /** Most live minions a boss keeps in the field at once. */
  maxMinions: 6,
  /** Points for felling a boss, plus this much per wave number. */
  killBase: 1500,
  killPerWave: 100,
};

/** Combo: chain hits inside this window keep the multiplier alive. */
export const COMBO = { windowSeconds: 3.0, maxMultiplier: 8 };
/** Graze chain: grazes inside this window multiply each other. */
export const GRAZE = { windowSeconds: 4.0, maxChain: 12 };

export const PALETTE = {
  /** The hard ink outline every sprite carries, so shapes stay bold when shrunk. */
  ink: '#0a0e24',
  space: '#04081a',
  nebulaA: '#1b2a6b',
  nebulaB: '#3d1e63',
  star: '#e8f0ff',
  planetCore: '#ffd27a',
  planetMid: '#ff9a3d',
  planetEdge: '#e85d26',
  planetShade: '#8a2f16',
  moonlet: '#e6ecf2',
  moonletShade: '#8d99a8',
  rock: '#9c7a5e',
  rockDark: '#5f4636',
  rockHot: '#ffffff',
  shard: '#ff8c42',
  shardCore: '#ffd27a',
  splitter: '#6fae8e',
  splitterDark: '#3d6b58',
  dart: '#bfe9ff',
  dartDark: '#3d7ea6',
  orb: '#4b2a7a',
  orbCore: '#c77dff',
  continent: '#3f7d6b',
  continentDark: '#2a5a4c',
  threat: '#ff5a3c',
  warning: '#ffb02e',
  pulse: '#7fe7ff',
  sling: '#8ff0ff',
  graze: '#5cf2c8',
  combo: '#ffc233',
  text: '#f4f7ff',
  muted: '#9aa7c2',
  panel: 'rgba(6, 12, 32, 0.72)',
  danger: '#ff4d4d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'slingmoon.best';

/** Directions of a planet impact, for the death recap line. */
export const COMPASS = ['FROM THE RIGHT', 'FROM THE LOWER RIGHT', 'FROM BELOW', 'FROM THE LOWER LEFT', 'FROM THE LEFT', 'FROM THE UPPER LEFT', 'FROM ABOVE', 'FROM THE UPPER RIGHT'];

/** The five named wave patterns, in the order they first appear. */
export const PATTERNS = ['LINE', 'FAN', 'SPIRAL', 'SPLITTERS', 'HEAVY ESCORT'];

/** Display names for the meteor kinds, for the death recap. */
export const KIND_NAMES = { rock: 'ROCK', shard: 'SHARD', splitter: 'SPLITTER', heavy: 'HEAVY', dart: 'DART', orb: 'VOID ORB' };

/** The roster order the kill counters and the run ledger list kinds in. */
export const KIND_ORDER = ['rock', 'shard', 'splitter', 'heavy', 'dart', 'orb'];
