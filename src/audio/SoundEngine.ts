import type { BrakingZone, EvaState, ShipPhysicsState } from '../types/game';

interface ContinuousGraph {
  roarGain: GainNode;
  roarFilter: BiquadFilterNode;
  subOsc: OscillatorNode;
  subGain: GainNode;
  retroGain: GainNode;
  windGain: GainNode;
  windFilter: BiquadFilterNode;
  jetpackGain: GainNode;
  jetpackOscA: OscillatorNode;
  jetpackOscB: OscillatorNode;
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private continuous: ContinuousGraph | null = null;
  private muted = false;
  private unlocked = false;
  private lastThermalAlarmMs = 0;
  private lastRadarChimeMs = 0;
  private unlockHandler: (() => void) | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      this.unlockHandler = () => {
        this.unlock();
      };
      window.addEventListener('pointerdown', this.unlockHandler, { passive: true });
      window.addEventListener('keydown', this.unlockHandler, { passive: true });
      window.addEventListener('touchstart', this.unlockHandler, { passive: true });
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.72;
        this.masterGain.connect(this.ctx.destination);
        this.noiseBuffer = this.createNoiseBuffer(this.ctx, 2.5);
        this.buildContinuousGraph(this.ctx, this.masterGain, this.noiseBuffer);
      } catch {
        return;
      }
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {
        // Ignore resume failure until next user gesture
      });
    }

    if (this.ctx && this.ctx.state === 'running') {
      this.unlocked = true;
      this.detachUnlockListeners();
    }
  }

  private detachUnlockListeners(): void {
    if (typeof window === 'undefined' || !this.unlockHandler) return;
    window.removeEventListener('pointerdown', this.unlockHandler);
    window.removeEventListener('keydown', this.unlockHandler);
    window.removeEventListener('touchstart', this.unlockHandler);
    this.unlockHandler = null;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.72, this.ctx.currentTime, 0.03);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public dispose(): void {
    this.detachUnlockListeners();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.continuous = null;
      this.noiseBuffer = null;
      this.unlocked = false;
    }
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Warm pink-tinted noise for richer rocket/wind textures
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.22) * 1.4));
    }
    return buffer;
  }

  private buildContinuousGraph(
    ctx: AudioContext,
    master: GainNode,
    noiseBuffer: AudioBuffer
  ): void {
    // 1. Main rocket roar (filtered noise + sub-bass rumble)
    const roarSrc = ctx.createBufferSource();
    roarSrc.buffer = noiseBuffer;
    roarSrc.loop = true;

    const roarFilter = ctx.createBiquadFilter();
    roarFilter.type = 'lowpass';
    roarFilter.frequency.value = 320;
    roarFilter.Q.value = 1.1;

    const roarGain = ctx.createGain();
    roarGain.gain.value = 0;

    roarSrc.connect(roarFilter);
    roarFilter.connect(roarGain);
    roarGain.connect(master);
    roarSrc.start();

    const subOsc = ctx.createOscillator();
    subOsc.type = 'sawtooth';
    subOsc.frequency.value = 46;

    const subFilter = ctx.createBiquadFilter();
    subFilter.type = 'lowpass';
    subFilter.frequency.value = 115;

    const subGain = ctx.createGain();
    subGain.gain.value = 0;

    subOsc.connect(subFilter);
    subFilter.connect(subGain);
    subGain.connect(master);
    subOsc.start();

    // 2. Retro-thruster high-pressure hiss
    const retroSrc = ctx.createBufferSource();
    retroSrc.buffer = noiseBuffer;
    retroSrc.loop = true;

    const retroFilter = ctx.createBiquadFilter();
    retroFilter.type = 'bandpass';
    retroFilter.frequency.value = 1950;
    retroFilter.Q.value = 1.6;

    const retroGain = ctx.createGain();
    retroGain.gain.value = 0;

    retroSrc.connect(retroFilter);
    retroFilter.connect(retroGain);
    retroGain.connect(master);
    retroSrc.start();

    // 3. Planetary wind howl
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuffer;
    windSrc.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 380;
    windFilter.Q.value = 4.2;

    const windGain = ctx.createGain();
    windGain.gain.value = 0;

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    windSrc.start();

    // 4. EVA Jetpack gentle electric-ion hum
    const jetpackOscA = ctx.createOscillator();
    jetpackOscA.type = 'triangle';
    jetpackOscA.frequency.value = 162;

    const jetpackOscB = ctx.createOscillator();
    jetpackOscB.type = 'sine';
    jetpackOscB.frequency.value = 244;

    const jetpackFilter = ctx.createBiquadFilter();
    jetpackFilter.type = 'lowpass';
    jetpackFilter.frequency.value = 620;

    const jetpackGain = ctx.createGain();
    jetpackGain.gain.value = 0;

    jetpackOscA.connect(jetpackFilter);
    jetpackOscB.connect(jetpackFilter);
    jetpackFilter.connect(jetpackGain);
    jetpackGain.connect(master);
    jetpackOscA.start();
    jetpackOscB.start();

    this.continuous = {
      roarGain,
      roarFilter,
      subOsc,
      subGain,
      retroGain,
      windGain,
      windFilter,
      jetpackGain,
      jetpackOscA,
      jetpackOscB,
    };
  }

  public updateContinuous(ship: ShipPhysicsState, eva: EvaState): void {
    if (!this.ctx || !this.continuous || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const g = this.continuous;

    if (this.muted || ship.phase === 'FAILURE') {
      g.roarGain.gain.setTargetAtTime(0, now, 0.05);
      g.subGain.gain.setTargetAtTime(0, now, 0.05);
      g.retroGain.gain.setTargetAtTime(0, now, 0.05);
      g.windGain.gain.setTargetAtTime(0, now, 0.08);
      g.jetpackGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    // Main rocket & booster roar
    const coreFiring =
      !eva.active && ship.phase !== 'PRELAUNCH' && ship.coreFuel > 0 && ship.throttle > 0.01;
    const boostersFiring =
      !eva.active && ship.boostersAttached && ship.boostersIgnited && ship.boosterFuel > 0;
    const throttlePower = coreFiring ? ship.throttle : 0;
    const boosterBoost = boostersFiring ? 0.55 : 0;
    const thrustLevel = Math.min(1.4, throttlePower + boosterBoost);

    const targetRoar = thrustLevel > 0.01 ? 0.09 + thrustLevel * 0.24 : 0;
    const targetSub = thrustLevel > 0.01 ? 0.06 + thrustLevel * 0.14 : 0;
    const targetRoarFreq = 260 + thrustLevel * 920;
    const targetSubFreq = 40 + thrustLevel * 28;

    g.roarGain.gain.setTargetAtTime(targetRoar, now, 0.05);
    g.roarFilter.frequency.setTargetAtTime(targetRoarFreq, now, 0.06);
    g.subGain.gain.setTargetAtTime(targetSub, now, 0.05);
    g.subOsc.frequency.setTargetAtTime(targetSubFreq, now, 0.06);

    // Retro-thruster hiss
    const retroOn =
      !eva.active &&
      ship.phase !== 'PRELAUNCH' &&
      (ship.retroThrustersActive || (ship.brakingActive && ship.coreFuel > 0));
    g.retroGain.gain.setTargetAtTime(retroOn ? 0.17 : 0, now, 0.04);

    // Planetary wind howl
    const windSpeed = Math.max(0, ship.currentWindSpeed);
    const windNorm = Math.min(1, windSpeed / 22);
    const windGainTarget = windNorm > 0.03 ? windNorm * 0.14 : 0;
    const windFreq = 240 + windNorm * 560 + Math.sin(now * 1.7) * 55;
    g.windGain.gain.setTargetAtTime(windGainTarget, now, 0.12);
    g.windFilter.frequency.setTargetAtTime(windFreq, now, 0.12);

    // EVA Jetpack hum
    const jetOn = eva.active && eva.jetpackFiring && eva.jetpackFuel > 0;
    g.jetpackGain.gain.setTargetAtTime(jetOn ? 0.11 : 0, now, 0.04);
    if (jetOn) {
      g.jetpackOscA.frequency.setTargetAtTime(168 + Math.sin(now * 9) * 6, now, 0.04);
      g.jetpackOscB.frequency.setTargetAtTime(252 + Math.cos(now * 7) * 8, now, 0.04);
    }
  }

  private ensureReady(): { ctx: AudioContext; master: GainNode } | null {
    if (this.muted) return null;
    if (!this.unlocked) {
      this.unlock();
    }
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return null;
    return { ctx: this.ctx, master: this.masterGain };
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ): void {
    const ready = this.ensureReady();
    if (!ready) return;
    const { ctx, master } = ready;
    const start = ctx.currentTime + delay;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, start);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + duration);
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + Math.min(0.015, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  private playNoiseBurst(
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    volume: number,
    q = 1.0,
    delay = 0
  ): void {
    const ready = this.ensureReady();
    if (!ready || !this.noiseBuffer) return;
    const { ctx, master } = ready;
    const start = ctx.currentTime + delay;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqStart, start);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), start + duration);
    }
    filter.Q.value = q;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + Math.min(0.02, duration * 0.15));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(start, Math.random() * 0.6);
    src.stop(start + duration + 0.02);
  }

  public playIgnition(): void {
    // Relay click + deep ignition thump + roaring flame ramp
    this.playTone(980, 620, 0.04, 'square', 0.08, 0);
    this.playTone(110, 38, 0.55, 'sawtooth', 0.26, 0.03);
    this.playNoiseBurst(0.75, 'lowpass', 220, 1450, 0.34, 1.1, 0.03);
  }

  public playStageSep(): void {
    // Explosive bolt snap + pneumatic push + metallic clunk
    this.playTone(190, 58, 0.16, 'triangle', 0.25, 0);
    this.playNoiseBurst(0.18, 'bandpass', 1400, 420, 0.26, 1.2, 0.01);
    this.playNoiseBurst(0.28, 'highpass', 2200, 900, 0.12, 0.8, 0.05);
  }

  public playFairingPop(): void {
    // Dual hollow clamshell release
    this.playTone(340, 140, 0.11, 'sine', 0.2, 0);
    this.playTone(390, 165, 0.11, 'sine', 0.16, 0.045);
    this.playNoiseBurst(0.22, 'bandpass', 1800, 750, 0.18, 1.5, 0.02);
  }

  public playChuteOpen(): void {
    // Mortar pop + crisp fabric snap + billow
    this.playTone(160, 72, 0.12, 'triangle', 0.22, 0);
    this.playNoiseBurst(0.12, 'highpass', 1600, 900, 0.24, 1.0, 0.02);
    this.playNoiseBurst(0.55, 'lowpass', 900, 260, 0.26, 1.4, 0.08);
  }

  public playChuteBlocked(): void {
    // Double low avionics reject buzz
    this.playTone(235, 195, 0.11, 'sawtooth', 0.14, 0);
    this.playTone(185, 150, 0.14, 'sawtooth', 0.14, 0.13);
  }

  public playRadarChime(zone: BrakingZone): void {
    const nowMs = Date.now();
    if (nowMs - this.lastRadarChimeMs < 420) return;
    this.lastRadarChimeMs = nowMs;

    switch (zone) {
      case 'CRUISE':
        this.playTone(587.33, 587.33, 0.14, 'sine', 0.09, 0);
        break;
      case 'PREPARE':
        this.playTone(659.25, 659.25, 0.11, 'triangle', 0.12, 0);
        this.playTone(880, 880, 0.14, 'triangle', 0.12, 0.13);
        break;
      case 'BRAKE_NOW':
        this.playTone(880, 880, 0.1, 'square', 0.1, 0);
        this.playTone(660, 660, 0.12, 'square', 0.1, 0.11);
        this.playTone(880, 880, 0.12, 'square', 0.11, 0.23);
        break;
      case 'OVERSHOOT':
        this.playTone(1046, 784, 0.12, 'sawtooth', 0.13, 0);
        this.playTone(1046, 784, 0.12, 'sawtooth', 0.13, 0.14);
        this.playTone(1046, 784, 0.15, 'sawtooth', 0.14, 0.28);
        break;
      case 'APPROACH_SAFE':
        this.playTone(523.25, 523.25, 0.12, 'sine', 0.11, 0);
        this.playTone(783.99, 783.99, 0.2, 'sine', 0.12, 0.12);
        break;
    }
  }

  public playThermalAlarm(): void {
    const nowMs = Date.now();
    if (nowMs - this.lastThermalAlarmMs < 850) return;
    this.lastThermalAlarmMs = nowMs;

    this.playTone(740, 980, 0.16, 'sawtooth', 0.11, 0);
    this.playTone(980, 740, 0.16, 'sawtooth', 0.11, 0.18);
  }

  public playTouchdown(): void {
    // Strut hydraulic thump + warm NASA mission chime
    this.playTone(130, 44, 0.24, 'triangle', 0.26, 0);
    this.playNoiseBurst(0.18, 'lowpass', 520, 160, 0.16, 1.0, 0.01);
    this.playTone(523.25, 523.25, 0.16, 'sine', 0.13, 0.14);
    this.playTone(659.25, 659.25, 0.18, 'sine', 0.13, 0.26);
    this.playTone(783.99, 783.99, 0.34, 'sine', 0.15, 0.38);
  }

  public playCrash(): void {
    // Heavy explosion impact + metallic debris
    this.playTone(115, 24, 0.72, 'sawtooth', 0.34, 0);
    this.playNoiseBurst(0.95, 'lowpass', 1200, 110, 0.42, 0.9, 0);
    this.playNoiseBurst(0.45, 'bandpass', 2400, 500, 0.22, 2.0, 0.04);
  }

  public playCrystalCollect(): void {
    // Shimmering crystalline chime arpeggio
    const notes = [880, 1108.73, 1318.51, 1760];
    notes.forEach((freq, idx) => {
      this.playTone(freq, freq * 1.01, 0.22, 'sine', 0.11, idx * 0.055);
      this.playTone(freq * 1.5, freq * 1.5, 0.14, 'triangle', 0.04, idx * 0.055);
    });
  }

  public playFlagPlant(): void {
    // Metallic pole stake + heroic Retro-NASA chord
    this.playTone(280, 120, 0.09, 'triangle', 0.18, 0);
    this.playTone(440, 440, 0.18, 'triangle', 0.12, 0.09);
    this.playTone(554.37, 554.37, 0.18, 'triangle', 0.12, 0.2);
    this.playTone(659.25, 659.25, 0.26, 'triangle', 0.13, 0.31);
    this.playTone(880, 880, 0.42, 'sine', 0.14, 0.43);
  }

  public playUpgrade(): void {
    // Ratchet clicks + ascending power-up synth
    this.playTone(420, 520, 0.05, 'square', 0.07, 0);
    this.playTone(520, 640, 0.05, 'square', 0.07, 0.06);
    this.playTone(587.33, 880, 0.24, 'triangle', 0.14, 0.13);
    this.playTone(880, 1174.66, 0.34, 'sine', 0.14, 0.24);
  }

  public playUiClick(): void {
    // Crisp tactile switch click
    this.playTone(1350, 720, 0.028, 'triangle', 0.09, 0);
  }

  public playRobotChirp(): void {
    // Adorable expressive WALL-E melodic rising/warbling synth chirp
    const ready = this.ensureReady();
    if (!ready) return;
    const { ctx, master } = ready;
    const now = ctx.currentTime;

    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const gain = ctx.createGain();

    oscA.type = 'sine';
    oscB.type = 'triangle';

    // Expressive melodic glide: 540 -> 880 -> 760 -> 1080 Hz
    oscA.frequency.setValueAtTime(540, now);
    oscA.frequency.exponentialRampToValueAtTime(880, now + 0.11);
    oscA.frequency.exponentialRampToValueAtTime(760, now + 0.2);
    oscA.frequency.exponentialRampToValueAtTime(1080, now + 0.34);

    oscB.frequency.setValueAtTime(540 * 1.5, now);
    oscB.frequency.exponentialRampToValueAtTime(880 * 1.5, now + 0.11);
    oscB.frequency.exponentialRampToValueAtTime(760 * 1.5, now + 0.2);
    oscB.frequency.exponentialRampToValueAtTime(1080 * 1.5, now + 0.34);

    const oscBGain = ctx.createGain();
    oscBGain.gain.value = 0.28;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.025);
    gain.gain.setValueAtTime(0.14, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

    oscA.connect(gain);
    oscB.connect(oscBGain);
    oscBGain.connect(gain);
    gain.connect(master);

    oscA.start(now);
    oscB.start(now);
    oscA.stop(now + 0.4);
    oscB.stop(now + 0.4);
  }

  public playLaserShot(): void {
    // Punchy Retro-NASA twin pew-pew laser sweep (1350 Hz -> 190 Hz x2 staggered 65ms)
    this.playTone(1350, 190, 0.15, 'sawtooth', 0.14, 0);
    this.playTone(1580, 260, 0.13, 'triangle', 0.11, 0.006);
    this.playTone(1350, 190, 0.16, 'sawtooth', 0.14, 0.065);
    this.playTone(1620, 240, 0.14, 'triangle', 0.11, 0.071);
    this.playNoiseBurst(0.07, 'highpass', 2600, 1200, 0.08, 1.2, 0.01);
  }

  public playBouncePad(): void {
    // Playful spring-boing upward synth whoosh (180 Hz -> 780 Hz with subtle wobble)
    const ready = this.ensureReady();
    if (!ready) return;
    const { ctx, master } = ready;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(780, now + 0.36);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(22, now);
    lfoGain.gain.setValueAtTime(36, now);
    lfoGain.gain.exponentialRampToValueAtTime(6, now + 0.36);

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

    osc.connect(gain);
    gain.connect(master);

    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.44);
    lfo.stop(now + 0.44);

    // Subtle upward air whoosh
    this.playNoiseBurst(0.24, 'bandpass', 420, 1650, 0.1, 1.1, 0.02);
  }

  public playPartyFireworks(): void {
    // Cheerful 4-note major disco arpeggio + 2 soft filtered noise firework pops
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const delay = idx * 0.075;
      this.playTone(freq, freq * 1.015, 0.22, 'triangle', 0.13, delay);
      this.playTone(freq * 2, freq * 2, 0.14, 'sine', 0.05, delay + 0.01);
    });
    // Two soft firework crackle pops
    this.playNoiseBurst(0.26, 'bandpass', 1900, 480, 0.18, 1.4, 0.24);
    this.playNoiseBurst(0.32, 'bandpass', 2400, 390, 0.2, 1.2, 0.42);
  }
}
