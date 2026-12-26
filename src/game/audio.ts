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

  // Multi-layer Inline-6 Turbo Diesel / EV synth nodes
  private engineSubOsc: OscillatorNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineHarmOsc: OscillatorNode | null = null;
  private engineLfo: OscillatorNode | null = null;
  private engineLfoGain: GainNode | null = null;
  private engineRumbleGain: GainNode | null = null;
  private engineFilterLow: BiquadFilterNode | null = null;
  private engineFilterMid: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private tireGain: GainNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private turboBoost = 0;
  private lastThrottle = false;

  private hornGain: GainNode | null = null;
  private hornOscA: OscillatorNode | null = null;
  private hornOscB: OscillatorNode | null = null;
  private rainGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private hissBuffer: AudioBuffer | null = null;
  private muted = false;
  private unlocked = false;
  private teloletTimer = 0;

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.78;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Shared soft noise buffer for hiss, exhaust air, thunder, and tire roll
      const len = Math.floor(ctx.sampleRate * 1.4);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      this.hissBuffer = buf;

      // --- 1. Multi-layer Inline-6 Diesel Core ---
      const engineBus = ctx.createGain();
      engineBus.gain.value = 0;
      engineBus.connect(master);
      this.engineGain = engineBus;

      const shaper = ctx.createWaveShaper();
      shaper.curve = makeSoftClipCurve(2.1);
      shaper.oversample = '2x';

      // Warm exhaust body lowpass
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 185;
      lp.Q.value = 1.4;

      // Mid cylinder formant resonance
      const bp = ctx.createBiquadFilter();
      bp.type = 'peaking';
      bp.frequency.value = 135;
      bp.Q.value = 1.8;
      bp.gain.value = 6.5;

      // Sub combustion rumble
      const sub = ctx.createOscillator();
      sub.type = 'triangle';
      sub.frequency.value = 28;
      const subGain = ctx.createGain();
      subGain.gain.value = 0.75;

      // Main exhaust sawtooth (warmed via shaper + heavy filtering)
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 46;
      const oscGain = ctx.createGain();
      oscGain.gain.value = 0.48;

      // Slightly detuned 3rd/2nd harmonic layer for inline-6 throatiness
      const harm = ctx.createOscillator();
      harm.type = 'triangle';
      harm.frequency.value = 69;
      const harmGain = ctx.createGain();
      harmGain.gain.value = 0.34;

      // Cylinder firing pulse LFO (authentic diesel chug-chug modulation!)
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 10.5;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 0.16;

      const rumbleMod = ctx.createGain();
      rumbleMod.gain.value = 0.85;

      lfo.connect(lfoDepth);
      lfoDepth.connect(rumbleMod.gain);

      sub.connect(subGain);
      osc.connect(oscGain);
      harm.connect(harmGain);

      subGain.connect(rumbleMod);
      oscGain.connect(shaper);
      harmGain.connect(shaper);
      shaper.connect(rumbleMod);

      rumbleMod.connect(bp);
      bp.connect(lp);
      lp.connect(engineBus);

      sub.start();
      osc.start();
      harm.start();
      lfo.start();

      // Subtle turbocharger spool whistle
      const turbo = ctx.createOscillator();
      turbo.type = 'sine';
      turbo.frequency.value = 1150;
      const tGain = ctx.createGain();
      tGain.gain.value = 0;
      turbo.connect(tGain);
      tGain.connect(master);
      turbo.start();

      this.engineSubOsc = sub;
      this.engineOsc = osc;
      this.engineHarmOsc = harm;
      this.engineLfo = lfo;
      this.engineLfoGain = lfoDepth;
      this.engineRumbleGain = rumbleMod;
      this.engineFilterLow = lp;
      this.engineFilterMid = bp;
      this.turboOsc = turbo;
      this.turboGain = tGain;

      // Continuous loop noise buffer for tire rolling & rain
      const loopLen = ctx.sampleRate * 2;
      const loopBuf = ctx.createBuffer(1, loopLen, ctx.sampleRate);
      const rd = loopBuf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      for (let i = 0; i < loopLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99 * b0 + white * 0.05;
        b1 = 0.96 * b1 + white * 0.12;
        rd[i] = (b0 + b1 + white * 0.06) * 0.55;
      }

      // Tire / road rolling hiss
      const tireSrc = ctx.createBufferSource();
      tireSrc.buffer = loopBuf;
      tireSrc.loop = true;
      const tFilter = ctx.createBiquadFilter();
      tFilter.type = 'bandpass';
      tFilter.frequency.value = 420;
      tFilter.Q.value = 0.9;
      const tireGain = ctx.createGain();
      tireGain.gain.value = 0;
      tireSrc.connect(tFilter);
      tFilter.connect(tireGain);
      tireGain.connect(master);
      tireSrc.start();
      this.tireFilter = tFilter;
      this.tireGain = tireGain;

      // Rain ambiance
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = loopBuf;
      rainSrc.loop = true;
      const rFilter = ctx.createBiquadFilter();
      rFilter.type = 'bandpass';
      rFilter.frequency.value = 1750;
      rFilter.Q.value = 0.55;
      const rGain = ctx.createGain();
      rGain.gain.value = 0;
      rainSrc.connect(rFilter);
      rFilter.connect(rGain);
      rGain.connect(master);
      rainSrc.start();
      this.rainFilter = rFilter;
      this.rainGain = rGain;

      // Dual-tone horn oscillators
      const hA = ctx.createOscillator();
      hA.type = 'sawtooth';
      hA.frequency.value = 345;
      const hB = ctx.createOscillator();
      hB.type = 'sawtooth';
      hB.frequency.value = 432;
      const hFilter = ctx.createBiquadFilter();
      hFilter.type = 'lowpass';
      hFilter.frequency.value = 1280;
      const hGain = ctx.createGain();
      hGain.gain.value = 0;
      hA.connect(hFilter);
      hB.connect(hFilter);
      hFilter.connect(hGain);
      hGain.connect(master);
      hA.start();
      hB.start();
      this.hornOscA = hA;
      this.hornOscB = hB;
      this.hornGain = hGain;

      this.unlocked = true;
    } catch {
      // Blocked or unsupported
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.78, this.ctx.currentTime, 0.05);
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
  ): void {
    if (
      !this.ctx ||
      !this.engineOsc ||
      !this.engineSubOsc ||
      !this.engineHarmOsc ||
      !this.engineLfo ||
      !this.engineLfoGain ||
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
      if (this.rainGain) this.rainGain.gain.setTargetAtTime(rainIntensity * (isPlaying ? 0.16 : 0.05), t, 0.3);
      if (this.hornGain && !isPlaying) this.hornGain.gain.setTargetAtTime(0, t, 0.05);
      this.turboBoost = 0;
      this.lastThrottle = false;
      return;
    }

    // Tire rolling / wet asphalt sizzle scales smoothly with speed & rain
    if (this.tireGain && this.tireFilter) {
      const tireLevel = Math.min(0.085, absSpd * 0.0026) * (1 + Math.min(0.85, rainIntensity * 0.65));
      this.tireGain.gain.setTargetAtTime(absSpd > 0.8 ? tireLevel : 0, t, 0.12);
      this.tireFilter.frequency.setTargetAtTime(rainIntensity > 0.2 ? 920 + absSpd * 24 : 380 + absSpd * 18, t, 0.14);
    }

    if (fuelType === 'electric') {
      this.engineSubOsc.type = 'sine';
      this.engineOsc.type = 'sine';
      this.engineHarmOsc.type = 'triangle';
      const baseFreq = 92 + absSpd * 15 + (isRegen ? 28 : 0);
      this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, t, 0.1);
      this.engineOsc.frequency.setTargetAtTime(baseFreq, t, 0.1);
      this.engineHarmOsc.frequency.setTargetAtTime(baseFreq * 2.0, t, 0.1);
      this.engineLfoGain.gain.setTargetAtTime(0.01, t, 0.1);
      this.engineFilterMid.gain.setTargetAtTime(0, t, 0.1);
      this.engineFilterLow.frequency.setTargetAtTime(980 + absSpd * 35, t, 0.12);
      const level = absSpd < 0.3 && !throttle ? 0.006 : 0.025 + Math.min(0.042, absSpd * 0.0018) + (throttle ? 0.022 : 0);
      this.engineGain.gain.setTargetAtTime(level, t, 0.1);
      this.turboGain?.gain.setTargetAtTime(isRegen ? 0.012 : 0, t, 0.12);
      this.turboOsc?.frequency.setTargetAtTime(620 + absSpd * 28, t, 0.12);
    } else {
      // Heavy inline-6 turbocharged diesel bus (deep warm bark, subtle chug, soft turbo whistle)
      this.engineSubOsc.type = 'triangle';
      this.engineOsc.type = 'sawtooth';
      this.engineHarmOsc.type = 'triangle';

      const rpm = Math.max(0.14, Math.min(1.0, rpmRatio));
      const base = 33 + rpm * 62 + (throttle ? 4.5 : 0);
      this.engineSubOsc.frequency.setTargetAtTime(base * 0.52, t, 0.08);
      this.engineOsc.frequency.setTargetAtTime(base, t, 0.08);
      this.engineHarmOsc.frequency.setTargetAtTime(base * 1.498, t, 0.08);

      // Authentic cylinder chug pulsation stronger at low idle, smooths out at highway RPM
      this.engineLfo.frequency.setTargetAtTime(6.8 + rpm * 15.5, t, 0.08);
      this.engineLfoGain.gain.setTargetAtTime(throttle ? 0.11 : 0.22 * (1 - rpm * 0.5), t, 0.1);

      this.engineFilterMid.frequency.setTargetAtTime(110 + rpm * 135, t, 0.09);
      this.engineFilterMid.gain.setTargetAtTime(throttle ? 7.5 : 4.5, t, 0.1);
      this.engineFilterLow.frequency.setTargetAtTime(throttle ? 240 + rpm * 260 : 148 + rpm * 100, t, 0.1);

      const level = throttle ? 0.125 + rpm * 0.045 : 0.068 + rpm * 0.022;
      this.engineGain.gain.setTargetAtTime(level, t, 0.09);

      // Subtle turbo spool when accelerating, blow-off hiss on lift-off
      const targetBoost = throttle ? Math.min(1, 0.35 + rpm * 0.72) : 0;
      this.turboBoost += (targetBoost - this.turboBoost) * Math.min(1, dt * (throttle ? 1.8 : 2.6));
      if (this.lastThrottle && !throttle && this.turboBoost > 0.48) {
        this.playGearShiftPuff(0.032);
      }
      this.lastThrottle = throttle;

      if (this.turboOsc && this.turboGain) {
        this.turboOsc.frequency.setTargetAtTime(920 + this.turboBoost * 1550, t, 0.08);
        this.turboGain.gain.setTargetAtTime(this.turboBoost * 0.011, t, 0.12);
      }
    }

    if (this.rainGain && this.rainFilter) {
      this.rainGain.gain.setTargetAtTime(Math.min(0.26, rainIntensity * 0.18), t, 0.25);
      this.rainFilter.frequency.setTargetAtTime(rainIntensity > 1.0 ? 1280 : 1750, t, 0.3);
    }

    // Dynamic Horn Synthesis (Standard / Air Horn / Indonesian Telolet Basuri!)
    if (this.hornOscA && this.hornOscB && this.hornGain) {
      if (hornActive) {
        if (hornMode === 'telolet') {
          this.teloletTimer += dt;
          const melody = [523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 659.25];
          const step = Math.floor(this.teloletTimer * 7.5) % melody.length;
          const f = melody[step];
          this.hornOscA.frequency.setTargetAtTime(f, t, 0.012);
          this.hornOscB.frequency.setTargetAtTime(f * 1.25, t, 0.012);
          this.hornGain.gain.setTargetAtTime(0.14, t, 0.015);
        } else if (hornMode === 'air') {
          this.hornOscA.frequency.setTargetAtTime(340, t, 0.02);
          this.hornOscB.frequency.setTargetAtTime(426, t, 0.02);
          this.hornGain.gain.setTargetAtTime(0.14, t, 0.02);
        } else {
          this.hornOscA.frequency.setTargetAtTime(415, t, 0.02);
          this.hornOscB.frequency.setTargetAtTime(495, t, 0.02);
          this.hornGain.gain.setTargetAtTime(0.1, t, 0.02);
        }
      } else {
        this.teloletTimer = 0;
        this.hornGain.gain.setTargetAtTime(0, t, 0.04);
      }
    }
  }

  public playGearShiftPuff(volume = 0.055): void {
    if (!this.ctx || !this.masterGain || !this.hissBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.hissBuffer;
    src.playbackRate.value = 1.6;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1900;
    filter.Q.value = 1.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(t);
    src.stop(t + 0.18);
  }

  public playAirHiss(volume = 0.13): void {
    if (!this.ctx || !this.masterGain || !this.hissBuffer || this.muted) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.hissBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2400;
    filter.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.value = volume;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start();
  }

  public playDoorChime(opening: boolean): void {
    this.playAirHiss(0.11);
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = opening ? [587.3, 783.99] : [783.99, 523.25];
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0, t + i * 0.12);
      g.gain.linearRampToValueAtTime(0.08, t + i * 0.12 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.12 + 0.22);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t + i * 0.12);
      osc.stop(t + i * 0.12 + 0.25);
    });
  }

  public playBlinkerClick(on: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = on ? 920 : 680;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.032, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.028);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.032);
  }

  public playFareChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    [659.25, 880, 1046.5].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0, t + i * 0.08);
      g.gain.linearRampToValueAtTime(0.09, t + i * 0.08 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.08 + 0.28);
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
      osc.type = 'square';
      osc.frequency.value = freq;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.05, t + i * 0.075);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.075 + 0.06);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t + i * 0.075);
      osc.stop(t + i * 0.075 + 0.07);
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
      g.gain.setValueAtTime(0, t + i * 0.16);
      g.gain.linearRampToValueAtTime(0.09, t + i * 0.16 + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.16 + 0.55);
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
        g.gain.setValueAtTime(0, t + i * 0.085);
        g.gain.linearRampToValueAtTime(0.075, t + i * 0.085 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.085 + 0.3);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(t + i * 0.085);
        osc.stop(t + i * 0.085 + 0.32);
      });
      return;
    }

    // 1. Solenoid click
    const click = this.ctx.createOscillator();
    click.type = 'square';
    click.frequency.setValueAtTime(260, t);
    click.frequency.exponentialRampToValueAtTime(90, t + 0.04);
    const cg0 = this.ctx.createGain();
    cg0.gain.setValueAtTime(0.09, t);
    cg0.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    click.connect(cg0);
    cg0.connect(this.masterGain);
    click.start(t);
    click.stop(t + 0.05);

    // 2. Deep heavy 24V compression cranking pulses (low filtered thump!)
    for (let i = 0; i < 4; i++) {
      const st = t + 0.06 + i * 0.165;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(34 + i * 3, st);
      osc.frequency.linearRampToValueAtTime(52 + i * 5, st + 0.09);
      const sub = this.ctx.createOscillator();
      sub.type = 'sawtooth';
      sub.frequency.setValueAtTime(68 + i * 5, st);
      sub.frequency.linearRampToValueAtTime(92 + i * 6, st + 0.09);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 185;
      filter.Q.value = 1.8;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.005, st);
      g.gain.linearRampToValueAtTime(0.16, st + 0.04);
      g.gain.exponentialRampToValueAtTime(0.008, st + 0.145);
      osc.connect(filter);
      sub.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      osc.start(st);
      sub.start(st);
      osc.stop(st + 0.155);
      sub.stop(st + 0.155);
    }

    // 3. Diesel ignition catch roar -> smooth settle into idle
    const catchStart = t + 0.72;
    const catchSub = this.ctx.createOscillator();
    catchSub.type = 'triangle';
    catchSub.frequency.setValueAtTime(54, catchStart);
    catchSub.frequency.exponentialRampToValueAtTime(28, catchStart + 0.48);
    const catchGrowl = this.ctx.createOscillator();
    catchGrowl.type = 'sawtooth';
    catchGrowl.frequency.setValueAtTime(106, catchStart);
    catchGrowl.frequency.exponentialRampToValueAtTime(42, catchStart + 0.48);
    const cf = this.ctx.createBiquadFilter();
    cf.type = 'lowpass';
    cf.frequency.setValueAtTime(420, catchStart);
    cf.frequency.exponentialRampToValueAtTime(160, catchStart + 0.48);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.01, catchStart);
    cg.gain.linearRampToValueAtTime(0.18, catchStart + 0.06);
    cg.gain.exponentialRampToValueAtTime(0.001, catchStart + 0.52);
    catchSub.connect(cf);
    catchGrowl.connect(cf);
    cf.connect(cg);
    cg.connect(this.masterGain);
    catchSub.start(catchStart);
    catchGrowl.start(catchStart);
    catchSub.stop(catchStart + 0.54);
    catchGrowl.stop(catchStart + 0.54);
    this.playGearShiftPuff(0.045);
  }

  public playFineAlert(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.linearRampToValueAtTime(165, t + 0.25);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 600;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  public playWiperSwish(): void {
    if (!this.ctx || !this.masterGain || !this.hissBuffer || this.muted) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.hissBuffer;
    src.playbackRate.value = 1.4;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 760;
    filter.Q.value = 1.8;
    const g = this.ctx.createGain();
    g.gain.value = 0.028;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start();
  }

  public playCrash(): void {
    if (!this.ctx || !this.masterGain || !this.hissBuffer || this.muted) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.hissBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const g = this.ctx.createGain();
    g.gain.value = 0.26;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start();
  }

  public playThunder(): void {
    if (!this.ctx || !this.masterGain || !this.hissBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.hissBuffer;
    src.playbackRate.value = 0.24 + Math.random() * 0.08;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(280, t);
    filter.frequency.exponentialRampToValueAtTime(75, t + 1.8);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.32, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, t + 2.1);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(t);
    src.stop(t + 2.2);

    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(58, t);
    sub.frequency.exponentialRampToValueAtTime(32, t + 1.4);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.001, t);
    sg.gain.linearRampToValueAtTime(0.18, t + 0.06);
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
    g.gain.linearRampToValueAtTime(0.09, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc1.connect(g);
    osc2.connect(g);
    g.connect(this.masterGain);
    osc1.start(t);
    osc1.stop(t + 0.14);
    osc2.start(t + 0.09);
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
