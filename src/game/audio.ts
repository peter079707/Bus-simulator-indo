import type { FuelType, HornMode } from './types';

function makeSoftClipCurve(drive: number): Float32Array<ArrayBuffer> {
  const n = 256;
  const buf = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buf);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    curve[i] = Math.tanh(x * drive);
  }
  return curve;
}

export class BusAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  // Smooth Inline-6 Turbo Diesel / EV synth nodes
  private engineSubOsc: OscillatorNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineHarmOsc: OscillatorNode | null = null;
  private engineExhaustGain: GainNode | null = null;
  private engineExhaustFilter: BiquadFilterNode | null = null;
  private engineFilterLow: BiquadFilterNode | null = null;
  private engineFilterMid: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  // Filtered air-rush turbocharger (no harsh sine whistle!)
  private turboFilter: BiquadFilterNode | null = null;
  private turboGain: GainNode | null = null;
  private turboBoost = 0;
  private lastThrottle = false;

  // Continuous tire roll & rain ambiance
  private tireGain: GainNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;

  // Warm brassy dual-tone air horn / Telolet
  private hornGain: GainNode | null = null;
  private hornFilter: BiquadFilterNode | null = null;
  private hornOscA: OscillatorNode | null = null;
  private hornOscB: OscillatorNode | null = null;
  private hornOscC: OscillatorNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private unlocked = false;
  private teloletTimer = 0;
  private reverseBeepTimer = 0;

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.72;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Soft pink-ish continuous loop noise buffer (2.5s, seamless energy)
      const loopLen = Math.floor(ctx.sampleRate * 2.5);
      const loopBuf = ctx.createBuffer(1, loopLen, ctx.sampleRate);
      const rd = loopBuf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < loopLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        rd[i] = (b0 + b1 + b2 + white * 0.08) * 0.85;
      }
      this.noiseBuffer = loopBuf;

      // --- 1. Smooth Warm Inline-6 Turbo Diesel Core (zero AM buzz!) ---
      const engineBus = ctx.createGain();
      engineBus.gain.value = 0;
      engineBus.connect(master);
      this.engineGain = engineBus;

      const shaper = ctx.createWaveShaper();
      shaper.curve = makeSoftClipCurve(1.45);
      shaper.oversample = '2x';

      // Deep warm exhaust lowpass
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 165;
      lp.Q.value = 0.9;

      // Gentle chesty diesel resonance (no kazoo peaking spike!)
      const mid = ctx.createBiquadFilter();
      mid.type = 'peaking';
      mid.frequency.value = 120;
      mid.Q.value = 1.0;
      mid.gain.value = 2.8;

      // Exact octave sub-rumble (zero detune beating!)
      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.value = 19;
      const subGain = ctx.createGain();
      subGain.gain.value = 0.85;

      // Primary combustion tone
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 38;
      const oscGain = ctx.createGain();
      oscGain.gain.value = 0.28;

      // Exact upper octave warmth (rounded triangle)
      const harm = ctx.createOscillator();
      harm.type = 'triangle';
      harm.frequency.value = 76;
      const harmGain = ctx.createGain();
      harmGain.gain.value = 0.24;

      // Filtered exhaust airflow noise (gives real mechanical diesel chug & throatiness!)
      const exhNoise = ctx.createBufferSource();
      exhNoise.buffer = loopBuf;
      exhNoise.loop = true;
      const exhFilter = ctx.createBiquadFilter();
      exhFilter.type = 'bandpass';
      exhFilter.frequency.value = 180;
      exhFilter.Q.value = 0.7;
      const exhGain = ctx.createGain();
      exhGain.gain.value = 0.25;
      exhNoise.connect(exhFilter);
      exhFilter.connect(exhGain);
      exhGain.connect(lp);
      exhNoise.start();

      sub.connect(subGain);
      osc.connect(oscGain);
      harm.connect(harmGain);
      subGain.connect(lp);
      oscGain.connect(shaper);
      harmGain.connect(shaper);
      shaper.connect(mid);
      mid.connect(lp);
      lp.connect(engineBus);

      sub.start();
      osc.start();
      harm.start();

      this.engineSubOsc = sub;
      this.engineOsc = osc;
      this.engineHarmOsc = harm;
      this.engineExhaustFilter = exhFilter;
      this.engineExhaustGain = exhGain;
      this.engineFilterLow = lp;
      this.engineFilterMid = mid;

      // --- 2. Filtered Air-Rush Turbocharger (replaces piercing sine whistle) ---
      const turboSrc = ctx.createBufferSource();
      turboSrc.buffer = loopBuf;
      turboSrc.loop = true;
      const turboF = ctx.createBiquadFilter();
      turboF.type = 'bandpass';
      turboF.frequency.value = 1400;
      turboF.Q.value = 6.5;
      const tGain = ctx.createGain();
      tGain.gain.value = 0;
      turboSrc.connect(turboF);
      turboF.connect(tGain);
      tGain.connect(master);
      turboSrc.start();
      this.turboFilter = turboF;
      this.turboGain = tGain;

      // --- 3. Tire / Asphalt Rolling Sound ---
      const tireSrc = ctx.createBufferSource();
      tireSrc.buffer = loopBuf;
      tireSrc.loop = true;
      const tFilter = ctx.createBiquadFilter();
      tFilter.type = 'bandpass';
      tFilter.frequency.value = 340;
      tFilter.Q.value = 0.7;
      const tireGain = ctx.createGain();
      tireGain.gain.value = 0;
      tireSrc.connect(tFilter);
      tFilter.connect(tireGain);
      tireGain.connect(master);
      tireSrc.start();
      this.tireFilter = tFilter;
      this.tireGain = tireGain;

      // --- 4. Rain Ambiance ---
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = loopBuf;
      rainSrc.loop = true;
      const rFilter = ctx.createBiquadFilter();
      rFilter.type = 'bandpass';
      rFilter.frequency.value = 1650;
      rFilter.Q.value = 0.45;
      const rGain = ctx.createGain();
      rGain.gain.value = 0;
      rainSrc.connect(rFilter);
      rFilter.connect(rGain);
      rGain.connect(master);
      rainSrc.start();
      this.rainFilter = rFilter;
      this.rainGain = rGain;

      // --- 5. Warm Multi-Voice Brassy Air Horn / Telolet Basuri ---
      const hA = ctx.createOscillator();
      hA.type = 'sawtooth';
      hA.frequency.value = 349.23; // F4
      const hB = ctx.createOscillator();
      hB.type = 'sawtooth';
      hB.frequency.value = 440.0; // A4
      const hC = ctx.createOscillator();
      hC.type = 'triangle';
      hC.frequency.value = 349.23 * 0.5;
      const hFilter = ctx.createBiquadFilter();
      hFilter.type = 'lowpass';
      hFilter.frequency.value = 1150;
      hFilter.Q.value = 1.6;
      const hGain = ctx.createGain();
      hGain.gain.value = 0;
      hA.connect(hFilter);
      hB.connect(hFilter);
      hC.connect(hFilter);
      hFilter.connect(hGain);
      hGain.connect(master);
      hA.start();
      hB.start();
      hC.start();
      this.hornOscA = hA;
      this.hornOscB = hB;
      this.hornOscC = hC;
      this.hornFilter = hFilter;
      this.hornGain = hGain;

      this.unlocked = true;
    } catch {
      // Blocked or unsupported Web Audio
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.05);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public updateEngine(
    rpmRatio: number,
    speedMs: number,
    throttle: boolean,
    fuelType: FuelType,
    isPlaying: boolean,
    rainIntensity: number,
    isRegen: boolean,
    hornActive: boolean,
    hornMode: HornMode,
    dt: number,
    engineOn = true,
    inReverse = false,
  ): void {
    if (
      !this.ctx ||
      !this.engineOsc ||
      !this.engineSubOsc ||
      !this.engineHarmOsc ||
      !this.engineExhaustFilter ||
      !this.engineExhaustGain ||
      !this.engineFilterLow ||
      !this.engineFilterMid ||
      !this.engineGain
    ) {
      return;
    }
    const t = this.ctx.currentTime;
    const absSpd = Math.abs(speedMs);

    if (!isPlaying || !engineOn) {
      this.engineGain.gain.setTargetAtTime(0, t, 0.16);
      this.turboGain?.gain.setTargetAtTime(0, t, 0.14);
      this.tireGain?.gain.setTargetAtTime(0, t, 0.14);
      if (this.rainGain) {
        this.rainGain.gain.setTargetAtTime(rainIntensity * (isPlaying ? 0.14 : 0.04), t, 0.3);
      }
      if (this.hornGain && !isPlaying) this.hornGain.gain.setTargetAtTime(0, t, 0.05);
      this.turboBoost = 0;
      this.lastThrottle = false;
      this.reverseBeepTimer = 0;
      return;
    }

    // Authentic Indonesian bus reverse chime/beeper when in R gear
    if (inReverse && !this.muted) {
      this.reverseBeepTimer -= dt;
      if (this.reverseBeepTimer <= 0) {
        this.reverseBeepTimer = 0.78;
        this.playReverseBeep();
      }
    } else {
      this.reverseBeepTimer = 0;
    }

    // Smooth tire roll / wet road sizzle
    if (this.tireGain && this.tireFilter) {
      const tireLevel = Math.min(0.095, absSpd * 0.0032) * (1 + Math.min(0.85, rainIntensity * 0.65));
      this.tireGain.gain.setTargetAtTime(absSpd > 0.6 ? tireLevel : 0, t, 0.12);
      this.tireFilter.frequency.setTargetAtTime(
        rainIntensity > 0.2 ? 820 + absSpd * 20 : 320 + absSpd * 14,
        t,
        0.15,
      );
    }

    if (fuelType === 'electric') {
      // Gentle modern electric bus inverter hum (not a piercing high sine!)
      this.engineSubOsc.type = 'sine';
      this.engineOsc.type = 'sine';
      this.engineHarmOsc.type = 'sine';
      const baseFreq = 68 + absSpd * 7.2 + (isRegen ? 16 : 0);
      this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, t, 0.12);
      this.engineOsc.frequency.setTargetAtTime(baseFreq, t, 0.12);
      this.engineHarmOsc.frequency.setTargetAtTime(baseFreq * 2.0, t, 0.12);
      this.engineExhaustGain.gain.setTargetAtTime(0.04, t, 0.12);
      this.engineFilterMid.gain.setTargetAtTime(0, t, 0.1);
      this.engineFilterLow.frequency.setTargetAtTime(420 + absSpd * 18, t, 0.14);
      const level =
        absSpd < 0.25 && !throttle
          ? 0.004
          : 0.02 + Math.min(0.048, absSpd * 0.0018) + (throttle ? 0.018 : 0);
      this.engineGain.gain.setTargetAtTime(level, t, 0.12);
      this.turboGain?.gain.setTargetAtTime(isRegen ? 0.012 : 0, t, 0.14);
      this.turboFilter?.frequency.setTargetAtTime(680 + absSpd * 22, t, 0.14);
    } else {
      // Smooth warm inline-6 turbo diesel coach (deep purr at idle, throaty roar on gas!)
      this.engineSubOsc.type = 'sine';
      this.engineOsc.type = 'sawtooth';
      this.engineHarmOsc.type = 'triangle';

      const rpm = Math.max(0.12, Math.min(1.0, rpmRatio));
      // Deep realistic bus frequency range: idle ~36 Hz, redline ~94 Hz
      const base = 36 + rpm * 58 + (throttle ? 2.5 : 0);
      this.engineSubOsc.frequency.setTargetAtTime(base * 0.5, t, 0.09);
      this.engineOsc.frequency.setTargetAtTime(base, t, 0.09);
      this.engineHarmOsc.frequency.setTargetAtTime(base * 2.0, t, 0.09);

      this.engineFilterMid.frequency.setTargetAtTime(95 + rpm * 155, t, 0.1);
      this.engineFilterMid.gain.setTargetAtTime(throttle ? 3.8 : 1.5, t, 0.12);
      this.engineFilterLow.frequency.setTargetAtTime(
        throttle ? 195 + rpm * 280 : 128 + rpm * 115,
        t,
        0.11,
      );

      this.engineExhaustFilter.frequency.setTargetAtTime(
        throttle ? 190 + rpm * 260 : 130 + rpm * 90,
        t,
        0.12,
      );
      this.engineExhaustGain.gain.setTargetAtTime(throttle ? 0.34 + rpm * 0.25 : 0.18, t, 0.12);

      const level = throttle ? 0.155 + rpm * 0.065 : 0.088 + rpm * 0.028;
      this.engineGain.gain.setTargetAtTime(level, t, 0.1);

      // Soft filtered turbo air-rush spool & subtle blow-off on throttle lift
      const targetBoost = throttle ? Math.min(1, 0.25 + rpm * 0.75) : 0;
      this.turboBoost += (targetBoost - this.turboBoost) * Math.min(1, dt * (throttle ? 1.8 : 2.6));
      if (this.lastThrottle && !throttle && this.turboBoost > 0.5) {
        this.playAirHiss(0.038, 0.22, 1800);
      }
      this.lastThrottle = throttle;

      if (this.turboFilter && this.turboGain) {
        this.turboFilter.frequency.setTargetAtTime(1150 + this.turboBoost * 1550, t, 0.12);
        this.turboGain.gain.setTargetAtTime(this.turboBoost * 0.032, t, 0.14);
      }
    }

    if (this.rainGain && this.rainFilter) {
      this.rainGain.gain.setTargetAtTime(Math.min(0.24, rainIntensity * 0.17), t, 0.25);
      this.rainFilter.frequency.setTargetAtTime(rainIntensity > 1.0 ? 1200 : 1650, t, 0.3);
    }

    // Smooth warm brassy horn / Indonesian Telolet Basuri
    if (this.hornOscA && this.hornOscB && this.hornOscC && this.hornGain && this.hornFilter) {
      if (hornActive) {
        if (hornMode === 'telolet') {
          this.teloletTimer += dt;
          const melody = [523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 659.25];
          const step = Math.floor(this.teloletTimer * 6.8) % melody.length;
          const f = melody[step];
          this.hornOscA.frequency.setTargetAtTime(f, t, 0.018);
          this.hornOscB.frequency.setTargetAtTime(f * 1.25, t, 0.018);
          this.hornOscC.frequency.setTargetAtTime(f * 0.5, t, 0.018);
          this.hornFilter.frequency.setTargetAtTime(1450, t, 0.03);
          this.hornGain.gain.setTargetAtTime(0.11, t, 0.024);
        } else if (hornMode === 'air') {
          this.hornOscA.frequency.setTargetAtTime(349.23, t, 0.025);
          this.hornOscB.frequency.setTargetAtTime(440.0, t, 0.025);
          this.hornOscC.frequency.setTargetAtTime(174.61, t, 0.025);
          this.hornFilter.frequency.setTargetAtTime(1100, t, 0.03);
          this.hornGain.gain.setTargetAtTime(0.115, t, 0.028);
        } else {
          this.hornOscA.frequency.setTargetAtTime(392.0, t, 0.022);
          this.hornOscB.frequency.setTargetAtTime(493.88, t, 0.022);
          this.hornOscC.frequency.setTargetAtTime(196.0, t, 0.022);
          this.hornFilter.frequency.setTargetAtTime(980, t, 0.03);
          this.hornGain.gain.setTargetAtTime(0.085, t, 0.024);
        }
      } else {
        this.teloletTimer = 0;
        this.hornGain.gain.setTargetAtTime(0, t, 0.045);
      }
    }
  }

  /** Smooth enveloped pneumatic hiss — zero popping clicks! */
  public playAirHiss(volume = 0.14, duration = 0.32, freq = 2200): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, t);
    filter.frequency.exponentialRampToValueAtTime(freq * 0.62, t + duration);
    filter.Q.value = 0.9;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0008, t);
    g.gain.linearRampToValueAtTime(volume, t + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0008, t + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(t, Math.random() * 1.2);
    src.stop(t + duration + 0.03);
  }

  /** Authentic heavy coach parking air-brake lever sound (valve clunk + twin puff) */
  public playAirBrakeLever(engaged: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    // Tactile valve body clunk
    const clunk = this.ctx.createOscillator();
    clunk.type = 'triangle';
    clunk.frequency.setValueAtTime(engaged ? 190 : 240, t);
    clunk.frequency.exponentialRampToValueAtTime(engaged ? 68 : 95, t + 0.065);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.001, t);
    cg.gain.linearRampToValueAtTime(0.14, t + 0.008);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
    clunk.connect(cg);
    cg.connect(this.masterGain);
    clunk.start(t);
    clunk.stop(t + 0.095);

    if (engaged) {
      this.playAirHiss(0.22, 0.36, 2650);
    } else {
      this.playAirHiss(0.14, 0.24, 1950);
    }
  }

  public playGearShiftPuff(volume = 0.06): void {
    this.playAirHiss(volume, 0.16, 1850);
  }

  /** Crisp dashboard rocker/stalk switch click */
  public playSwitchClick(on = true): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(on ? 1250 : 920, t);
    osc.frequency.exponentialRampToValueAtTime(280, t + 0.022);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.065, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.028);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.032);
  }

  /** Soft mechanical turn-signal relay "tik-tok" (no harsh square wave!) */
  public playBlinkerClick(on: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(on ? 1480 : 1080, t);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.014);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.048, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.018);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.022);
  }

  /** Authentic bus reverse gear alert tone ("tit...") */
  public playReverseBeep(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 1180;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.048, t + 0.012);
    g.gain.setValueAtTime(0.048, t + 0.19);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.24);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.26);
  }

  public playDoorChime(opening: boolean): void {
    this.playAirHiss(0.14, 0.34, 2100);
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = opening ? [587.3, 783.99] : [783.99, 523.25];
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.001, t + i * 0.12);
      g.gain.linearRampToValueAtTime(0.065, t + i * 0.12 + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0008, t + i * 0.12 + 0.22);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t + i * 0.12);
      osc.stop(t + i * 0.12 + 0.25);
    });
  }

  public playFareChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    [659.25, 880, 1046.5].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.001, t + i * 0.08);
      g.gain.linearRampToValueAtTime(0.075, t + i * 0.08 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, t + i * 0.08 + 0.28);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t + i * 0.08);
      osc.stop(t + i * 0.08 + 0.3);
    });
  }

  public playRepairSound(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    [420, 560, 420, 680].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.001, t + i * 0.075);
      g.gain.linearRampToValueAtTime(0.05, t + i * 0.075 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0008, t + i * 0.075 + 0.065);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t + i * 0.075);
      osc.stop(t + i * 0.075 + 0.075);
    });
  }

  public playRestChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    [392, 493.88, 587.33].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.001, t + i * 0.16);
      g.gain.linearRampToValueAtTime(0.075, t + i * 0.16 + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0008, t + i * 0.16 + 0.55);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t + i * 0.16);
      osc.stop(t + i * 0.16 + 0.6);
    });
  }

  public playEngineStarter(fuelType: FuelType): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    if (fuelType === 'electric') {
      [330, 495, 660].forEach((freq, i) => {
        const osc = this.ctx!.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const g = this.ctx!.createGain();
        g.gain.setValueAtTime(0.001, t + i * 0.085);
        g.gain.linearRampToValueAtTime(0.065, t + i * 0.085 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0008, t + i * 0.085 + 0.3);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(t + i * 0.085);
        osc.stop(t + i * 0.085 + 0.32);
      });
      return;
    }

    // 1. Solenoid relay click
    this.playSwitchClick(true);

    // 2. Smooth deep 24V diesel cranking thumps
    for (let i = 0; i < 4; i++) {
      const st = t + 0.06 + i * 0.165;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(36 + i * 3, st);
      osc.frequency.linearRampToValueAtTime(52 + i * 4, st + 0.085);
      const sub = this.ctx.createOscillator();
      sub.type = 'sawtooth';
      sub.frequency.setValueAtTime(72 + i * 5, st);
      sub.frequency.linearRampToValueAtTime(92 + i * 6, st + 0.085);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 170;
      filter.Q.value = 1.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(0.14, st + 0.035);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.145);
      osc.connect(filter);
      sub.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      osc.start(st);
      sub.start(st);
      osc.stop(st + 0.155);
      sub.stop(st + 0.155);
    }

    // 3. Smooth ignition catch roar into deep idle
    const catchStart = t + 0.72;
    const catchSub = this.ctx.createOscillator();
    catchSub.type = 'triangle';
    catchSub.frequency.setValueAtTime(54, catchStart);
    catchSub.frequency.exponentialRampToValueAtTime(32, catchStart + 0.45);
    const catchGrowl = this.ctx.createOscillator();
    catchGrowl.type = 'sawtooth';
    catchGrowl.frequency.setValueAtTime(98, catchStart);
    catchGrowl.frequency.exponentialRampToValueAtTime(38, catchStart + 0.45);
    const cf = this.ctx.createBiquadFilter();
    cf.type = 'lowpass';
    cf.frequency.setValueAtTime(360, catchStart);
    cf.frequency.exponentialRampToValueAtTime(145, catchStart + 0.45);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.001, catchStart);
    cg.gain.linearRampToValueAtTime(0.16, catchStart + 0.055);
    cg.gain.exponentialRampToValueAtTime(0.001, catchStart + 0.5);
    catchSub.connect(cf);
    catchGrowl.connect(cf);
    cf.connect(cg);
    cg.connect(this.masterGain);
    catchSub.start(catchStart);
    catchGrowl.start(catchStart);
    catchSub.stop(catchStart + 0.52);
    catchGrowl.stop(catchStart + 0.52);
    this.playAirHiss(0.06, 0.25, 1650);
  }

  public playFineAlert(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.linearRampToValueAtTime(185, t + 0.22);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 540;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.085, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.26);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.28);
  }

  /** Soft, short rubber-on-glass wiper sweep (0.14s, zero static blast!) */
  public playWiperSwish(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, t);
    filter.frequency.exponentialRampToValueAtTime(980, t + 0.14);
    filter.Q.value = 2.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0008, t);
    g.gain.linearRampToValueAtTime(0.026, t + 0.045);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.17);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(t, Math.random() * 1.1);
    src.stop(t + 0.19);
  }

  /** Deep body thud + brief filtered crunch (no popping white noise!) */
  public playCrash(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;

    const thud = this.ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(115, t);
    thud.frequency.exponentialRampToValueAtTime(34, t + 0.24);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.001, t);
    tg.gain.linearRampToValueAtTime(0.28, t + 0.01);
    tg.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    thud.connect(tg);
    tg.connect(this.masterGain);
    thud.start(t);
    thud.stop(t + 0.3);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, t);
    filter.frequency.exponentialRampToValueAtTime(120, t + 0.34);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(t, Math.random());
    src.stop(t + 0.38);
  }

  public playThunder(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    src.playbackRate.value = 0.28 + Math.random() * 0.08;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(260, t);
    filter.frequency.exponentialRampToValueAtTime(72, t + 1.8);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.28, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.001, t + 2.1);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(t, Math.random());
    src.stop(t + 2.2);

    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(56, t);
    sub.frequency.exponentialRampToValueAtTime(30, t + 1.4);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.001, t);
    sg.gain.linearRampToValueAtTime(0.16, t + 0.08);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
    sub.connect(sg);
    sg.connect(this.masterGain);
    sub.start(t);
    sub.stop(t + 1.6);
  }

  public playNavChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc1.type = 'sine';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(660, t);
    osc2.frequency.setValueAtTime(880, t + 0.09);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.075, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.28);
    osc1.connect(g);
    osc2.connect(g);
    g.connect(this.masterGain);
    osc1.start(t);
    osc2.start(t + 0.09);
    osc1.stop(t + 0.14);
    osc2.stop(t + 0.28);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.unlocked = false;
  }
}
