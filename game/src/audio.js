// All sound is synthesized with WebAudio: no audio files, no network. The
// context is created on the first user gesture (a browser rule), so every call
// is a no-op until then and in the screenshot scenes, where there is no sound.

export function createAudio() {
  let context = null;
  let musicTimer = null;
  let musicStep = 0;
  let muted = false;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  /** Call from any user gesture; resumes the context and starts the music loop. */
  function unlock() {
    const ctx = ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    startMusic();
  }

  function tone({ frequency, endFrequency, duration, type = 'sine', volume = 0.2, delay = 0 }) {
    const ctx = ensure();
    if (!ctx || muted) return;
    try {
      const start = ctx.currentTime + delay;
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, start);
      if (endFrequency !== undefined) oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), start + duration);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(gain).connect(ctx.destination);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.05);
    } catch {
      // Sound is garnish: a failed note never breaks the game.
    }
  }

  function noise({ duration, volume = 0.2, fromFrequency = 1200, toFrequency = 200, delay = 0 }) {
    const ctx = ensure();
    if (!ctx || muted) return;
    try {
      const start = ctx.currentTime + delay;
      const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(fromFrequency, start);
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, toFrequency), start + duration);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start(start);
      source.stop(start + duration + 0.05);
    } catch {
      // Sound is garnish: a failed note never breaks the game.
    }
  }

  // A pulsing bass line with a soft arpeggio on top, one bar of eight steps,
  // scheduled a little ahead so it keeps time without drift.
  const BASS = [55, 55, 65.41, 55, 49, 55, 73.42, 82.41];
  const ARP = [220, 277.18, 329.63, 440, 329.63, 277.18, 220, 164.81];
  function startMusic() {
    if (musicTimer !== null) return;
    musicTimer = window.setInterval(() => {
      if (muted || !context || context.state !== 'running') return;
      const step = musicStep % 8;
      tone({ frequency: BASS[step], duration: 0.22, type: 'triangle', volume: 0.11 });
      if (step % 2 === 0) tone({ frequency: ARP[step], duration: 0.16, type: 'sine', volume: 0.045 });
      musicStep += 1;
    }, 240);
  }

  return {
    unlock,
    toggleMute() {
      muted = !muted;
      return muted;
    },
    playSling() {
      noise({ duration: 0.18, volume: 0.16, fromFrequency: 2400, toFrequency: 500 });
      tone({ frequency: 320, endFrequency: 720, duration: 0.14, type: 'sine', volume: 0.1 });
    },
    playKnock() {
      tone({ frequency: 180, endFrequency: 60, duration: 0.16, type: 'square', volume: 0.16 });
      noise({ duration: 0.1, volume: 0.12, fromFrequency: 900, toFrequency: 300 });
    },
    playChain(multiplier) {
      const base = 440 + Math.min(multiplier, 8) * 55;
      tone({ frequency: base, duration: 0.12, type: 'square', volume: 0.12 });
      tone({ frequency: base * 1.5, duration: 0.16, type: 'square', volume: 0.1, delay: 0.05 });
    },
    /** The graze chime rises with the chain, so a long chain sounds richer. */
    playGraze(chain) {
      const base = 660 + Math.min(chain, 12) * 40;
      tone({ frequency: base, duration: 0.14, type: 'sine', volume: 0.14 });
      tone({ frequency: base * 1.25, duration: 0.2, type: 'sine', volume: 0.12, delay: 0.06 });
    },
    playImpact() {
      tone({ frequency: 90, endFrequency: 28, duration: 0.5, type: 'sine', volume: 0.32 });
      noise({ duration: 0.4, volume: 0.24, fromFrequency: 500, toFrequency: 60 });
    },
    playWaveClear() {
      [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => {
        tone({ frequency, duration: 0.18, type: 'triangle', volume: 0.12, delay: index * 0.07 });
      });
    },
    playGameOver() {
      [392, 311.13, 233.08, 155.56].forEach((frequency, index) => {
        tone({ frequency, duration: 0.3, type: 'triangle', volume: 0.14, delay: index * 0.16 });
      });
    },
  };
}
