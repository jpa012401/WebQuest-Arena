// Sound Manager for WebQuest Arena
// Phase 8: Sound effects with mute toggle

class SoundManager {
  constructor() {
    this.enabled = this.loadPreference();
    this.audioContext = null;
    this.sounds = {};
    this.initialized = false;
  }

  // Initialize AudioContext (must be called after user interaction)
  init() {
    if (this.initialized) return;

    try {
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
      this.initialized = true;
      console.log('SoundManager initialized');
    } catch (error) {
      console.warn('Web Audio API not supported:', error);
      this.enabled = false;
    }
  }

  // Load mute preference from localStorage
  loadPreference() {
    const stored = localStorage.getItem('webquest_sound_enabled');
    return stored === null ? true : stored === 'true';
  }

  // Save mute preference to localStorage
  savePreference() {
    localStorage.setItem('webquest_sound_enabled', this.enabled.toString());
  }

  // Toggle sound on/off
  toggle() {
    this.enabled = !this.enabled;
    this.savePreference();
    return this.enabled;
  }

  // Set sound enabled state
  setEnabled(enabled) {
    this.enabled = enabled;
    this.savePreference();
  }

  // Check if sound is enabled
  isEnabled() {
    return this.enabled;
  }

  // Generate 8-bit style sounds using Web Audio API
  // All sounds are synthesized procedurally - no external files needed

  // Play a correct answer sound (rising chime)
  playCorrect() {
    if (!this.enabled || !this.initialized) return;
    this.init();

    const ctx = this.audioContext;
    const now = ctx.currentTime;

    // Create oscillator for the main tone
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = 'square';
    osc2.type = 'square';
    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    // Rising arpeggio (C5 -> E5 -> G5)
    osc1.frequency.setValueAtTime(523.25, now);       // C5
    osc1.frequency.setValueAtTime(659.25, now + 0.1); // E5
    osc1.frequency.setValueAtTime(783.99, now + 0.2); // G5

    osc2.frequency.setValueAtTime(523.25 * 2, now);
    osc2.frequency.setValueAtTime(659.25 * 2, now + 0.1);
    osc2.frequency.setValueAtTime(783.99 * 2, now + 0.2);

    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.3);
    osc2.stop(now + 0.3);
  }

  // Play a wrong answer sound (descending buzz)
  playWrong() {
    if (!this.enabled || !this.initialized) return;
    this.init();

    const ctx = this.audioContext;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.connect(gain);
    gain.connect(ctx.destination);

    // Descending tone
    osc.frequency.setValueAtTime(300, now);
    osc.frequency.exponentialRampToValueAtTime(100, now + 0.3);

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);

    osc.start(now);
    osc.stop(now + 0.3);
  }

  // Play level up fanfare
  playLevelUp() {
    if (!this.enabled || !this.initialized) return;
    this.init();

    const ctx = this.audioContext;
    const now = ctx.currentTime;

    // Create a more elaborate fanfare
    const notes = [
      { freq: 392.00, time: 0 },     // G4
      { freq: 523.25, time: 0.1 },   // C5
      { freq: 659.25, time: 0.2 },   // E5
      { freq: 783.99, time: 0.3 },   // G5
      { freq: 1046.50, time: 0.45 }, // C6 (hold)
    ];

    notes.forEach((note, index) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'square';
      osc.frequency.value = note.freq;
      osc.connect(gain);
      gain.connect(ctx.destination);

      const startTime = now + note.time;
      const duration = index === notes.length - 1 ? 0.3 : 0.12;

      gain.gain.setValueAtTime(0, startTime);
      gain.gain.linearRampToValueAtTime(0.15, startTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.01, startTime + duration);

      osc.start(startTime);
      osc.stop(startTime + duration);
    });
  }

  // Play badge earned jingle
  playBadgeEarned() {
    if (!this.enabled || !this.initialized) return;
    this.init();

    const ctx = this.audioContext;
    const now = ctx.currentTime;

    // Magical achievement sound
    const frequencies = [880, 1108.73, 1318.51, 1760]; // A5, C#6, E6, A6

    frequencies.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.value = freq;
      osc.connect(gain);
      gain.connect(ctx.destination);

      const startTime = now + i * 0.08;
      gain.gain.setValueAtTime(0.12, startTime);
      gain.gain.exponentialRampToValueAtTime(0.01, startTime + 0.4);

      osc.start(startTime);
      osc.stop(startTime + 0.4);
    });

    // Add a sparkle effect
    setTimeout(() => {
      if (!this.enabled) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2000, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(4000, ctx.currentTime + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    }, 320);
  }

  // Play realm complete victory tune
  playRealmComplete() {
    if (!this.enabled || !this.initialized) return;
    this.init();

    const ctx = this.audioContext;
    const now = ctx.currentTime;

    // Victory fanfare sequence
    const melody = [
      { freq: 523.25, time: 0, dur: 0.15 },     // C5
      { freq: 523.25, time: 0.15, dur: 0.15 },  // C5
      { freq: 523.25, time: 0.30, dur: 0.15 },  // C5
      { freq: 659.25, time: 0.45, dur: 0.3 },   // E5
      { freq: 587.33, time: 0.75, dur: 0.15 },  // D5
      { freq: 659.25, time: 0.90, dur: 0.15 },  // E5
      { freq: 783.99, time: 1.05, dur: 0.4 },   // G5
    ];

    melody.forEach(note => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'square';
      osc.frequency.value = note.freq;
      osc.connect(gain);
      gain.connect(ctx.destination);

      const startTime = now + note.time;
      gain.gain.setValueAtTime(0.12, startTime);
      gain.gain.setValueAtTime(0.12, startTime + note.dur - 0.05);
      gain.gain.exponentialRampToValueAtTime(0.01, startTime + note.dur);

      osc.start(startTime);
      osc.stop(startTime + note.dur);
    });
  }

  // Play game start horn
  playGameStart() {
    if (!this.enabled || !this.initialized) return;
    this.init();

    const ctx = this.audioContext;
    const now = ctx.currentTime;

    // Epic quest begin horn
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'square';

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    // Horn-like rising tone
    osc1.frequency.setValueAtTime(196, now);      // G3
    osc1.frequency.setValueAtTime(261.63, now + 0.2); // C4
    osc1.frequency.setValueAtTime(329.63, now + 0.4); // E4

    osc2.frequency.setValueAtTime(392, now);      // G4
    osc2.frequency.setValueAtTime(523.25, now + 0.2); // C5
    osc2.frequency.setValueAtTime(659.25, now + 0.4); // E5

    gain.gain.setValueAtTime(0.15, now);
    gain.gain.setValueAtTime(0.15, now + 0.5);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.7);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.7);
    osc2.stop(now + 0.7);
  }

  // Play streak/combo sound
  playStreak(multiplier = 1.5) {
    if (!this.enabled || !this.initialized) return;
    this.init();

    const ctx = this.audioContext;
    const now = ctx.currentTime;

    // Higher pitch for higher multiplier
    const baseFreq = 600 + (multiplier - 1) * 200;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.setValueAtTime(baseFreq * 1.5, now + 0.05);
    osc.frequency.setValueAtTime(baseFreq * 2, now + 0.1);

    osc.connect(gain);
    gain.connect(ctx.destination);

    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);

    osc.start(now);
    osc.stop(now + 0.15);
  }

  // Play timer warning beep
  playTimerWarning() {
    if (!this.enabled || !this.initialized) return;
    this.init();

    const ctx = this.audioContext;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'square';
    osc.frequency.value = 880; // A5 - urgent tone

    osc.connect(gain);
    gain.connect(ctx.destination);

    gain.gain.setValueAtTime(0.1, now);
    gain.gain.setValueAtTime(0.1, now + 0.08);
    gain.gain.setValueAtTime(0, now + 0.1);

    osc.start(now);
    osc.stop(now + 0.1);
  }

  // Play XP gain sound
  playXpGain() {
    if (!this.enabled || !this.initialized) return;
    this.init();

    const ctx = this.audioContext;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(800, now);
    osc.frequency.exponentialRampToValueAtTime(1200, now + 0.1);

    osc.connect(gain);
    gain.connect(ctx.destination);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);

    osc.start(now);
    osc.stop(now + 0.1);
  }

  // Play click/select sound
  playClick() {
    if (!this.enabled || !this.initialized) return;
    this.init();

    const ctx = this.audioContext;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'square';
    osc.frequency.value = 600;

    osc.connect(gain);
    gain.connect(ctx.destination);

    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.start(now);
    osc.stop(now + 0.05);
  }

  // Play countdown tick
  playCountdownTick() {
    if (!this.enabled || !this.initialized) return;
    this.init();

    const ctx = this.audioContext;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.value = 440;

    osc.connect(gain);
    gain.connect(ctx.destination);

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.start(now);
    osc.stop(now + 0.15);
  }

  // Play "GO!" sound for countdown
  playGo() {
    if (!this.enabled || !this.initialized) return;
    this.init();

    const ctx = this.audioContext;
    const now = ctx.currentTime;

    // Triumphant chord
    const freqs = [523.25, 659.25, 783.99]; // C5, E5, G5 - major chord

    freqs.forEach(freq => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'square';
      osc.frequency.value = freq;
      osc.connect(gain);
      gain.connect(ctx.destination);

      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);

      osc.start(now);
      osc.stop(now + 0.4);
    });
  }

  // Play quest complete fanfare
  playQuestComplete() {
    if (!this.enabled || !this.initialized) return;
    this.init();

    const ctx = this.audioContext;
    const now = ctx.currentTime;

    // Grand finale fanfare
    const melody = [
      { freq: 392.00, time: 0, dur: 0.2 },      // G4
      { freq: 392.00, time: 0.2, dur: 0.2 },    // G4
      { freq: 392.00, time: 0.4, dur: 0.2 },    // G4
      { freq: 311.13, time: 0.6, dur: 0.4 },    // Eb4
      { freq: 349.23, time: 1.0, dur: 0.2 },    // F4
      { freq: 349.23, time: 1.2, dur: 0.2 },    // F4
      { freq: 349.23, time: 1.4, dur: 0.2 },    // F4
      { freq: 311.13, time: 1.6, dur: 0.6 },    // Eb4
    ];

    // Play melody
    melody.forEach(note => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'square';
      osc.frequency.value = note.freq;
      osc.connect(gain);
      gain.connect(ctx.destination);

      const startTime = now + note.time;
      gain.gain.setValueAtTime(0.12, startTime);
      gain.gain.setValueAtTime(0.12, startTime + note.dur - 0.05);
      gain.gain.exponentialRampToValueAtTime(0.01, startTime + note.dur);

      osc.start(startTime);
      osc.stop(startTime + note.dur);
    });

    // Add harmony
    const harmony = [
      { freq: 523.25, time: 0, dur: 0.6 },      // C5
      { freq: 466.16, time: 0.6, dur: 0.4 },    // Bb4
      { freq: 523.25, time: 1.0, dur: 0.6 },    // C5
      { freq: 466.16, time: 1.6, dur: 0.6 },    // Bb4
    ];

    harmony.forEach(note => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.value = note.freq;
      osc.connect(gain);
      gain.connect(ctx.destination);

      const startTime = now + note.time;
      gain.gain.setValueAtTime(0.08, startTime);
      gain.gain.exponentialRampToValueAtTime(0.01, startTime + note.dur);

      osc.start(startTime);
      osc.stop(startTime + note.dur);
    });
  }
}

// Create global instance
const soundManager = new SoundManager();

// Export for both module and global usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { SoundManager, soundManager };
}
