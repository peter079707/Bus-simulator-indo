import { DEFAULT_AUDIO_MIXER, type AudioMixerSettings, type FuelType, type HornMode } from './types';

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
  private busGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private tvGain: GainNode | null = null;
  private trafficGain: GainNode | null = null;
  private npcGain: GainNode | null = null;

  // Smooth Inline-6 Turbo Diesel / EV synth nodes
  private engineSubOsc: OscillatorNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineHarmOsc: OscillatorNode | null = null;
  private engineExhaustGain: GainNode | null = null;
  private engineExhaustFilter: BiquadFilterNode | null = null;
  private engineFilterLow: BiquadFilterNode | null = null;
  private engineFilterMid: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  // Continuous pneumatic / exhaust brake (Rem Angin ON/OFF)
  private airBrakeRumbleFilter: BiquadFilterNode | null = null;
  private airBrakeRumbleGain: GainNode | null = null;
  private airBrakeChugOsc: OscillatorNode | null = null;
  private airBrakeChugGain: GainNode | null = null;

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

  // Traffic proximity & city/crowd ambience continuous nodes
  private cityFilter: BiquadFilterNode | null = null;
  private cityGain: GainNode | null = null;
  private passCarFilter: BiquadFilterNode | null = null;
  private passCarGain: GainNode | null = null;
  private passMotoOsc: OscillatorNode | null = null;
  private passMotoFilter: BiquadFilterNode | null = null;
  private passMotoGain: GainNode | null = null;
  private passTruckOsc: OscillatorNode | null = null;
  private passTruckGain: GainNode | null = null;
  private crowdFilter: BiquadFilterNode | null = null;
  private crowdGain: GainNode | null = null;
  private distantHornTimer = 6.5;
  private crowdChatterTimer = 1.4;

  // Cabin music & TV ambient playback state
  private musicStep = 0;
  private musicAccum = 0;
  private tvStep = 0;
  private tvAccum = 0;
  private tvOn = false;
  private voiceDucking = false;
  private externalMusicActive = false;
  private mixer: AudioMixerSettings = { ...DEFAULT_AUDIO_MIXER };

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
      master.gain.value = this.muted ? 0 : this.mixer.master;
      master.connect(ctx.destination);
      this.masterGain = master;

      const busGain = ctx.createGain();
      busGain.gain.value = this.mixer.bus;
      busGain.connect(master);
      this.busGain = busGain;

      const musicGain = ctx.createGain();
      musicGain.gain.value = this.mixer.musicOn ? this.mixer.music * 0.42 : 0;
      musicGain.connect(master);
      this.musicGain = musicGain;

      const tvGain = ctx.createGain();
      tvGain.gain.value = this.tvOn ? this.mixer.tv * 0.42 : 0;
      tvGain.connect(master);
      this.tvGain = tvGain;

      const trafficGain = ctx.createGain();
      trafficGain.gain.value = this.mixer.ambience;
      trafficGain.connect(master);
      this.trafficGain = trafficGain;

      const npcGain = ctx.createGain();
      npcGain.gain.value = this.mixer.npc;
      npcGain.connect(master);
      this.npcGain = npcGain;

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
      engineBus.connect(busGain);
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
      tGain.connect(busGain);
      turboSrc.start();
      this.turboFilter = turboF;
      this.turboGain = tGain;

      // --- 2b. Continuous Exhaust / Pneumatic Air Brake (Rem Angin ON/OFF) ---
      const abSrc = ctx.createBufferSource();
      abSrc.buffer = loopBuf;
      abSrc.loop = true;
      const abFilter = ctx.createBiquadFilter();
      abFilter.type = 'bandpass';
      abFilter.frequency.value = 135;
      abFilter.Q.value = 1.6;
      const abGain = ctx.createGain();
      abGain.gain.value = 0;
      abSrc.connect(abFilter);
      abFilter.connect(abGain);
      abGain.connect(busGain);
      abSrc.start();
      this.airBrakeRumbleFilter = abFilter;
      this.airBrakeRumbleGain = abGain;

      const abOsc = ctx.createOscillator();
      abOsc.type = 'sawtooth';
      abOsc.frequency.value = 54;
      const abOscLp = ctx.createBiquadFilter();
      abOscLp.type = 'lowpass';
      abOscLp.frequency.value = 140;
      const abOscGain = ctx.createGain();
      abOscGain.gain.value = 0;
      abOsc.connect(abOscLp);
      abOscLp.connect(abOscGain);
      abOscGain.connect(busGain);
      abOsc.start();
      this.airBrakeChugOsc = abOsc;
      this.airBrakeChugGain = abOscGain;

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
      tireGain.connect(busGain);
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
      rGain.connect(busGain);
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
      hGain.connect(busGain);
      hA.start();
      hB.start();
      hC.start();
      this.hornOscA = hA;
      this.hornOscB = hB;
      this.hornOscC = hC;
      this.hornFilter = hFilter;
      this.hornGain = hGain;

      // --- 6. Riau Street / City Ambience Bed ---
      const citySrc = ctx.createBufferSource();
      citySrc.buffer = loopBuf;
      citySrc.loop = true;
      const cFilter = ctx.createBiquadFilter();
      cFilter.type = 'bandpass';
      cFilter.frequency.value = 380;
      cFilter.Q.value = 0.45;
      const cGain = ctx.createGain();
      cGain.gain.value = 0;
      citySrc.connect(cFilter);
      cFilter.connect(cGain);
      cGain.connect(trafficGain);
      citySrc.start();
      this.cityFilter = cFilter;
      this.cityGain = cGain;

      // --- 7. Passing Car Whoosh / Tire Noise ---
      const carSrc = ctx.createBufferSource();
      carSrc.buffer = loopBuf;
      carSrc.loop = true;
      const carF = ctx.createBiquadFilter();
      carF.type = 'bandpass';
      carF.frequency.value = 520;
      carF.Q.value = 0.85;
      const carG = ctx.createGain();
      carG.gain.value = 0;
      carSrc.connect(carF);
      carF.connect(carG);
      carG.connect(trafficGain);
      carSrc.start();
      this.passCarFilter = carF;
      this.passCarGain = carG;

      // --- 8. Passing Motorcycle Buzz (Indonesian Scooter / Sport Bike) ---
      const mOsc = ctx.createOscillator();
      mOsc.type = 'sawtooth';
      mOsc.frequency.value = 148;
      const mF = ctx.createBiquadFilter();
      mF.type = 'bandpass';
      mF.frequency.value = 420;
      mF.Q.value = 2.0;
      const mG = ctx.createGain();
      mG.gain.value = 0;
      mOsc.connect(mF);
      mF.connect(mG);
      mG.connect(trafficGain);
      mOsc.start();
      this.passMotoOsc = mOsc;
      this.passMotoFilter = mF;
      this.passMotoGain = mG;

      // --- 9. Passing Heavy Truck Low Diesel Rumble ---
      const trOsc = ctx.createOscillator();
      trOsc.type = 'sawtooth';
      trOsc.frequency.value = 48;
      const trF = ctx.createBiquadFilter();
      trF.type = 'lowpass';
      trF.frequency.value = 135;
      const trG = ctx.createGain();
      trG.gain.value = 0;
      trOsc.connect(trF);
      trF.connect(trG);
      trG.connect(trafficGain);
      trOsc.start();
      this.passTruckOsc = trOsc;
      this.passTruckGain = trG;

      // --- 10. Halte / Terminal NPC Crowd Murmur Bed ---
      const crSrc = ctx.createBufferSource();
      crSrc.buffer = loopBuf;
      crSrc.loop = true;
      const crF = ctx.createBiquadFilter();
      crF.type = 'bandpass';
      crF.frequency.value = 760;
      crF.Q.value = 1.1;
      const crG = ctx.createGain();
      crG.gain.value = 0;
      crSrc.connect(crF);
      crF.connect(crG);
      crG.connect(npcGain);
      crSrc.start();
      this.crowdFilter = crF;
      this.crowdGain = crG;

      this.unlocked = true;
    } catch {
      // Blocked or unsupported Web Audio
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyMixerGains();
  }

  public setMixer(mixer: AudioMixerSettings): void {
    this.mixer = { ...mixer };
    this.applyMixerGains();
  }

  public setTvOn(on: boolean): void {
    this.tvOn = on;
    this.applyMixerGains();
  }

  public setVoiceDucking(ducking: boolean): void {
    this.voiceDucking = ducking;
    this.applyMixerGains();
  }

  public setExternalMusicActive(active: boolean): void {
    this.externalMusicActive = active;
    this.applyMixerGains();
  }

  private applyMixerGains(): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const duck = this.voiceDucking ? 0.22 : 1.0;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.mixer.master, t, 0.05);
    if (this.busGain) {
      this.busGain.gain.setTargetAtTime(this.mixer.bus * (this.voiceDucking ? 0.72 : 1.0), t, 0.08);
    }
    if (this.musicGain) {
      const musicActive = this.mixer.musicOn && !this.externalMusicActive;
      this.musicGain.gain.setTargetAtTime(
        musicActive ? this.mixer.music * 0.44 * duck : 0,
        t,
        0.12,
      );
    }
    if (this.tvGain) {
      this.tvGain.gain.setTargetAtTime(
        this.tvOn && !this.externalMusicActive ? this.mixer.tv * 0.42 * duck : 0,
        t,
        0.12,
      );
    }
    if (this.trafficGain) {
      this.trafficGain.gain.setTargetAtTime(this.mixer.ambience * (this.voiceDucking ? 0.65 : 1.0), t, 0.12);
    }
    if (this.npcGain) {
      this.npcGain.gain.setTargetAtTime(this.mixer.npc * (this.voiceDucking ? 0.6 : 1.0), t, 0.1);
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
    airServiceBrakeOn = false,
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

    // Cabin Music & TV ambient synth loops (soft, never drowns out bus or voice assistant!)
    if (isPlaying && !this.muted) {
      this.updateCabinEntertainment(dt);
    }

    if (!isPlaying || !engineOn) {
      this.engineGain.gain.setTargetAtTime(0, t, 0.16);
      this.turboGain?.gain.setTargetAtTime(0, t, 0.14);
      this.tireGain?.gain.setTargetAtTime(0, t, 0.14);
      this.airBrakeRumbleGain?.gain.setTargetAtTime(0, t, 0.1);
      this.airBrakeChugGain?.gain.setTargetAtTime(0, t, 0.1);
      if (this.rainGain) {
        this.rainGain.gain.setTargetAtTime(rainIntensity * (isPlaying ? 0.16 : 0.04), t, 0.3);
      }
      if (this.hornGain && !isPlaying) this.hornGain.gain.setTargetAtTime(0, t, 0.05);
      this.turboBoost = 0;
      this.lastThrottle = false;
      this.reverseBeepTimer = 0;
      return;
    }

    // Continuous authentic exhaust/air-brake rumble while Rem Angin lever is ON and bus is rolling!
    if (this.airBrakeRumbleGain && this.airBrakeRumbleFilter && this.airBrakeChugGain && this.airBrakeChugOsc) {
      const brakingWithAir = airServiceBrakeOn && !throttle && absSpd > 1.2;
      const spdFactor = Math.min(1, absSpd / 12);
      this.airBrakeRumbleGain.gain.setTargetAtTime(brakingWithAir ? 0.19 + spdFactor * 0.17 : 0, t, 0.09);
      this.airBrakeRumbleFilter.frequency.setTargetAtTime(105 + spdFactor * 110, t, 0.12);
      this.airBrakeChugGain.gain.setTargetAtTime(brakingWithAir ? 0.09 + spdFactor * 0.08 : 0, t, 0.09);
      this.airBrakeChugOsc.frequency.setTargetAtTime(42 + spdFactor * 36, t, 0.1);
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
          ? 0.025
          : 0.095 + Math.min(0.115, absSpd * 0.0042) + (throttle ? 0.045 : 0);
      this.engineGain.gain.setTargetAtTime(level, t, 0.11);
      this.turboGain?.gain.setTargetAtTime(isRegen ? 0.028 : 0, t, 0.14);
      this.turboFilter?.frequency.setTargetAtTime(680 + absSpd * 22, t, 0.14);
    } else {
      // Smooth warm inline-6 turbo diesel coach — strong, chesty, clearly audible over music!
      this.engineSubOsc.type = 'sine';
      this.engineOsc.type = 'sawtooth';
      this.engineHarmOsc.type = 'triangle';

      const rpm = Math.max(0.12, Math.min(1.0, rpmRatio));
      // Deep realistic bus frequency range: idle ~38 Hz, redline ~98 Hz
      const base = 38 + rpm * 60 + (throttle ? 3.0 : 0);
      this.engineSubOsc.frequency.setTargetAtTime(base * 0.5, t, 0.08);
      this.engineOsc.frequency.setTargetAtTime(base, t, 0.08);
      this.engineHarmOsc.frequency.setTargetAtTime(base * 2.0, t, 0.08);

      this.engineFilterMid.frequency.setTargetAtTime(100 + rpm * 165, t, 0.1);
      this.engineFilterMid.gain.setTargetAtTime(throttle ? 4.8 : 2.4, t, 0.12);
      this.engineFilterLow.frequency.setTargetAtTime(
        throttle ? 220 + rpm * 330 : 148 + rpm * 140,
        t,
        0.1,
      );

      this.engineExhaustFilter.frequency.setTargetAtTime(
        throttle ? 205 + rpm * 290 : 142 + rpm * 105,
        t,
        0.11,
      );
      this.engineExhaustGain.gain.setTargetAtTime(throttle ? 0.42 + rpm * 0.28 : 0.24, t, 0.11);

      const level = throttle ? 0.30 + rpm * 0.15 : 0.18 + rpm * 0.065;
      this.engineGain.gain.setTargetAtTime(level, t, 0.09);

      // Soft filtered turbo air-rush spool & subtle blow-off on throttle lift
      const targetBoost = throttle ? Math.min(1, 0.25 + rpm * 0.75) : 0;
      this.turboBoost += (targetBoost - this.turboBoost) * Math.min(1, dt * (throttle ? 1.8 : 2.6));
      if (this.lastThrottle && !throttle && this.turboBoost > 0.5) {
        this.playAirHiss(0.065, 0.24, 1850);
      }
      this.lastThrottle = throttle;

      if (this.turboFilter && this.turboGain) {
        this.turboFilter.frequency.setTargetAtTime(1180 + this.turboBoost * 1550, t, 0.12);
        this.turboGain.gain.setTargetAtTime(this.turboBoost * 0.055, t, 0.14);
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
  public playAirHiss(volume = 0.16, duration = 0.32, freq = 2200): void {
    const dest = this.busGain ?? this.masterGain;
    if (!this.ctx || !dest || !this.noiseBuffer || this.muted) return;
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
    g.connect(dest);
    src.start(t, Math.random() * 1.2);
    src.stop(t + duration + 0.03);
  }

  /** Crisp ON/OFF Rem Angin (Exhaust Brake) lever hiss & pneumatic click */
  public playServiceAirBrake(on: boolean): void {
    const dest = this.busGain ?? this.masterGain;
    if (!this.ctx || !dest || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(on ? 280 : 210, t);
    osc.frequency.exponentialRampToValueAtTime(on ? 110 : 75, t + 0.07);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + 0.1);
    if (on) {
      this.playAirHiss(0.28, 0.34, 2400);
    } else {
      this.playAirHiss(0.22, 0.28, 1750);
    }
  }

  /** Authentic heavy coach parking handbrake lever sound (valve clunk + twin puff) */
  public playAirBrakeLever(engaged: boolean): void {
    const dest = this.busGain ?? this.masterGain;
    if (!this.ctx || !dest || this.muted) return;
    const t = this.ctx.currentTime;
    // Tactile valve body clunk
    const clunk = this.ctx.createOscillator();
    clunk.type = 'triangle';
    clunk.frequency.setValueAtTime(engaged ? 190 : 240, t);
    clunk.frequency.exponentialRampToValueAtTime(engaged ? 68 : 95, t + 0.065);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.001, t);
    cg.gain.linearRampToValueAtTime(0.18, t + 0.008);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
    clunk.connect(cg);
    cg.connect(dest);
    clunk.start(t);
    clunk.stop(t + 0.095);

    if (engaged) {
      this.playAirHiss(0.28, 0.42, 2650);
    } else {
      this.playAirHiss(0.18, 0.28, 1950);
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
    g.connect(this.busGain ?? this.masterGain);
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
    g.connect(this.busGain ?? this.masterGain);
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
    g.connect(this.busGain ?? this.masterGain);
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
      g.connect(this.busGain ?? this.masterGain!);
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
      g.connect(this.busGain ?? this.masterGain!);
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
      g.connect(this.busGain ?? this.masterGain!);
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
      g.connect(this.busGain ?? this.masterGain!);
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
        g.connect(this.busGain ?? this.masterGain!);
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
      g.connect(this.busGain ?? this.masterGain);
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
    cg.connect(this.busGain ?? this.masterGain);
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
    g.connect(this.busGain ?? this.masterGain);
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
    g.connect(this.busGain ?? this.masterGain);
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
    tg.connect(this.busGain ?? this.masterGain);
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
    g.connect(this.busGain ?? this.masterGain);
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
    g.connect(this.busGain ?? this.masterGain);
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
    sg.connect(this.busGain ?? this.masterGain);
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
    g.connect(this.busGain ?? this.masterGain);
    osc1.start(t);
    osc2.start(t + 0.09);
    osc1.stop(t + 0.14);
    osc2.stop(t + 0.28);
  }

  /** Proximity traffic vehicles (car, motorcycle, truck) + city ambience + halte crowd murmur */
  public updateWorldAmbience(
    params: {
      isPlaying: boolean;
      trafficDensity: number; // 0.35 sepi, 1 normal, 2 padat
      isNight: boolean;
      carDist: number;
      carSpeed: number;
      motoDist: number;
      motoSpeed: number;
      truckDist: number;
      truckSpeed: number;
      crowdNear: number; // 0..1 proximity/count near halte/pool/passengers onboard
    },
    dt: number,
  ): void {
    if (!this.ctx || !this.trafficGain || !this.npcGain) return;
    const t = this.ctx.currentTime;

    if (!params.isPlaying || this.muted) {
      this.cityGain?.gain.setTargetAtTime(0, t, 0.2);
      this.passCarGain?.gain.setTargetAtTime(0, t, 0.12);
      this.passMotoGain?.gain.setTargetAtTime(0, t, 0.12);
      this.passTruckGain?.gain.setTargetAtTime(0, t, 0.12);
      this.crowdGain?.gain.setTargetAtTime(0, t, 0.2);
      return;
    }

    // 1. Steady bustling city/highway ambience bed
    const densNorm = Math.min(1.4, Math.max(0.25, params.trafficDensity));
    const nightFactor = params.isNight ? 0.55 : 1.0;
    if (this.cityGain && this.cityFilter) {
      this.cityGain.gain.setTargetAtTime(0.055 * densNorm * nightFactor, t, 0.3);
      this.cityFilter.frequency.setTargetAtTime(params.isNight ? 280 : 410, t, 0.4);
    }

    // 2. Nearest passing car whoosh
    if (this.passCarGain && this.passCarFilter) {
      const prox = Math.max(0, 1 - params.carDist / 34);
      const spdFactor = Math.min(1.3, 0.25 + Math.abs(params.carSpeed) / 11);
      this.passCarGain.gain.setTargetAtTime(prox * prox * 0.18 * spdFactor, t, 0.08);
      this.passCarFilter.frequency.setTargetAtTime(340 + prox * 580 + Math.abs(params.carSpeed) * 28, t, 0.08);
    }

    // 3. Nearest passing motorcycle buzz (distinct Indonesian urban sound!)
    if (this.passMotoGain && this.passMotoOsc && this.passMotoFilter) {
      const prox = Math.max(0, 1 - params.motoDist / 30);
      const spdFactor = Math.min(1.3, 0.3 + Math.abs(params.motoSpeed) / 10);
      this.passMotoGain.gain.setTargetAtTime(prox * prox * 0.068 * spdFactor, t, 0.07);
      this.passMotoOsc.frequency.setTargetAtTime(118 + Math.abs(params.motoSpeed) * 10.5 + prox * 16, t, 0.07);
      this.passMotoFilter.frequency.setTargetAtTime(340 + prox * 420, t, 0.08);
    }

    // 4. Nearest passing truck heavy rumble
    if (this.passTruckGain && this.passTruckOsc) {
      const prox = Math.max(0, 1 - params.truckDist / 38);
      const spdFactor = Math.min(1.2, 0.3 + Math.abs(params.truckSpeed) / 9);
      this.passTruckGain.gain.setTargetAtTime(prox * prox * 0.115 * spdFactor, t, 0.1);
      this.passTruckOsc.frequency.setTargetAtTime(42 + Math.abs(params.truckSpeed) * 3.4, t, 0.1);
    }

    // 5. Occasional distant street horn in normal/padat traffic
    if (this.mixer.ambience > 0.05 && densNorm >= 0.8) {
      this.distantHornTimer -= dt;
      if (this.distantHornTimer <= 0) {
        this.distantHornTimer = (params.trafficDensity > 1.4 ? 6.5 : 13.0) + Math.random() * 9.0;
        this.playDistantTrafficHorn();
      }
    }

    // 6. Halte / Terminal / Cabin passenger crowd murmur
    if (this.crowdGain && this.crowdFilter) {
      const level = Math.max(0, Math.min(1, params.crowdNear));
      this.crowdGain.gain.setTargetAtTime(level * 0.095, t, 0.25);
      this.crowdChatterTimer -= dt;
      if (this.crowdChatterTimer <= 0) {
        this.crowdChatterTimer = 0.28 + Math.random() * 0.36;
        // Modulate formant bandpass to evoke warm natural crowd murmur
        this.crowdFilter.frequency.setTargetAtTime(520 + Math.random() * 680, t, 0.18);
      }
    }
  }

  /** Soft distant car/motorcycle horn beep-beep in the background */
  public playDistantTrafficHorn(): void {
    const dest = this.trafficGain ?? this.masterGain;
    if (!this.ctx || !dest || this.muted || this.mixer.ambience <= 0.05) return;
    const t = this.ctx.currentTime;
    const isMoto = Math.random() < 0.55;
    const base = isMoto ? 560 + Math.random() * 110 : 390 + Math.random() * 65;
    const beeps = Math.random() < 0.65 ? [0, 0.16] : [0];
    beeps.forEach((off) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = base;
      const lp = this.ctx!.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = isMoto ? 1300 : 880;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.0008, t + off);
      g.gain.linearRampToValueAtTime(isMoto ? 0.022 : 0.032, t + off + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, t + off + 0.12);
      osc.connect(lp);
      lp.connect(g);
      g.connect(dest);
      osc.start(t + off);
      osc.stop(t + off + 0.14);
    });
  }

  /** Friendly procedural NPC audio cue (footstep/coin/vocal blip) alongside Web Speech voices */
  public playNpcReaction(kind: 'board' | 'alight' | 'honk_cheer' | 'warn'): void {
    const dest = this.npcGain ?? this.masterGain;
    if (!this.ctx || !dest || this.muted || this.mixer.npc <= 0.04) return;
    const t = this.ctx.currentTime;
    if (kind === 'board') {
      // Soft friendly two-note greeting inflection + ticket rustle
      [340, 440].forEach((freq, i) => {
        const osc = this.ctx!.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t + i * 0.09);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.08, t + i * 0.09 + 0.07);
        const g = this.ctx!.createGain();
        g.gain.setValueAtTime(0.001, t + i * 0.09);
        g.gain.linearRampToValueAtTime(0.055, t + i * 0.09 + 0.018);
        g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.09 + 0.11);
        osc.connect(g);
        g.connect(dest);
        osc.start(t + i * 0.09);
        osc.stop(t + i * 0.09 + 0.12);
      });
    } else if (kind === 'alight') {
      // Warm downward thanks inflection
      [480, 360].forEach((freq, i) => {
        const osc = this.ctx!.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t + i * 0.085);
        const g = this.ctx!.createGain();
        g.gain.setValueAtTime(0.001, t + i * 0.085);
        g.gain.linearRampToValueAtTime(0.05, t + i * 0.085 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.085 + 0.12);
        osc.connect(g);
        g.connect(dest);
        osc.start(t + i * 0.085);
        osc.stop(t + i * 0.085 + 0.13);
      });
    } else if (kind === 'honk_cheer') {
      // Playful rising cheer chord (kids / warga cheering Telolet!)
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const osc = this.ctx!.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t + i * 0.055);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.12, t + i * 0.055 + 0.11);
        const g = this.ctx!.createGain();
        g.gain.setValueAtTime(0.001, t + i * 0.055);
        g.gain.linearRampToValueAtTime(0.06, t + i * 0.055 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.055 + 0.16);
        osc.connect(g);
        g.connect(dest);
        osc.start(t + i * 0.055);
        osc.stop(t + i * 0.055 + 0.18);
      });
    } else {
      // Startled warning blip on hard brake
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, t);
      osc.frequency.linearRampToValueAtTime(215, t + 0.14);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 920;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.055, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
      osc.connect(lp);
      lp.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 0.18);
    }
  }

  private playSynthNote(
    dest: AudioNode,
    freq: number,
    type: OscillatorType,
    startTime: number,
    dur: number,
    vol: number,
    cutoff = 2400,
  ): void {
    if (!this.ctx || freq <= 0) return;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = cutoff;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0005, startTime);
    g.gain.linearRampToValueAtTime(vol, startTime + 0.016);
    g.gain.exponentialRampToValueAtTime(0.0005, startTime + dur);
    osc.connect(lp);
    lp.connect(g);
    g.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.02);
  }

  private playDrumKick(dest: AudioNode, startTime: number, vol: number, baseFreq = 128): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(42, startTime + 0.11);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, startTime);
    g.gain.linearRampToValueAtTime(vol, startTime + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0008, startTime + 0.15);
    osc.connect(g);
    g.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + 0.17);
  }

  private playDrumRim(dest: AudioNode, startTime: number, vol: number, freq = 1800, dur = 0.055): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = freq;
    hp.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0008, startTime);
    g.gain.linearRampToValueAtTime(vol, startTime + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, startTime + dur);
    src.connect(hp);
    hp.connect(g);
    g.connect(dest);
    src.start(startTime, Math.random());
    src.stop(startTime + dur + 0.02);
  }

  /** Multi-track procedural backsound soundtrack & Cabin TV broadcast audio */
  private updateCabinEntertainment(dt: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;

    // 1. Rich Multi-Track Backsound Soundtrack (pauses cleanly when YouTube player is active)
    if (this.musicGain && this.mixer.musicOn && !this.externalMusicActive && this.mixer.music > 0.01) {
      const track = this.mixer.musicTrack ?? 'melayu';
      const stepDur =
        track === 'dangdut' ? 0.24 : track === 'melayu' ? 0.27 : track === 'pop_lintas' ? 0.295 : 0.38;
      this.musicAccum += dt;
      while (this.musicAccum >= stepDur) {
        this.musicAccum -= stepDur;
        const step = this.musicStep % 32;
        const bar = Math.floor(step / 8); // 0..3
        const beat = step % 8; // 0..7 eighth notes
        this.musicStep = (this.musicStep + 1) % 32;

        if (track === 'melayu') {
          // Zapin Melayu Riau (D minor harmonic / gambus pluck + kompang rhythm)
          const bassProg = [73.42, 65.41, 58.27, 69.3]; // D2, C2, Bb1, C#2
          const chords = [
            [293.66, 349.23, 440.0], // Dm
            [261.63, 329.63, 392.0], // C
            [233.08, 293.66, 349.23], // Bb
            [277.18, 329.63, 440.0], // A/C#
          ];
          const melody = [
            587.33, 0, 523.25, 440.0, 523.25, 0, 440.0, 349.23,
            392.0, 0, 440.0, 523.25, 440.0, 0, 392.0, 349.23,
            466.16, 0, 440.0, 392.0, 349.23, 0, 440.0, 523.25,
            554.37, 0, 587.33, 0, 440.0, 0, 349.23, 0,
          ];
          if (beat === 0) {
            chords[bar].forEach((f) => this.playSynthNote(this.musicGain!, f, 'sine', t, stepDur * 6.5, 0.085, 1100));
          }
          if (beat === 0 || beat === 3 || beat === 6) {
            this.playSynthNote(this.musicGain, bassProg[bar], 'triangle', t, stepDur * 1.8, 0.22, 420);
          }
          if (beat === 0 || beat === 4) this.playDrumKick(this.musicGain, t, 0.22, 118);
          if (beat === 2 || beat === 5 || beat === 7) this.playDrumRim(this.musicGain, t, 0.075, 1350, 0.06);
          const m = melody[step];
          if (m > 0) this.playSynthNote(this.musicGain, m, 'triangle', t, stepDur * 1.5, 0.145, 1950);
        } else if (track === 'pop_lintas') {
          // Pop Lintas Sumatera (C - G - Am - F upbeat roadtrip groove)
          const bassProg = [65.41, 98.0, 110.0, 87.31];
          const chords = [
            [261.63, 329.63, 392.0],
            [246.94, 293.66, 392.0],
            [220.0, 261.63, 329.63],
            [220.0, 261.63, 349.23],
          ];
          const melody = [
            523.25, 0, 659.25, 587.33, 523.25, 0, 392.0, 0,
            493.88, 0, 587.33, 659.25, 587.33, 0, 493.88, 0,
            523.25, 0, 440.0, 523.25, 659.25, 0, 587.33, 0,
            523.25, 440.0, 0, 392.0, 440.0, 0, 392.0, 0,
          ];
          if (beat === 0 || beat === 4) {
            chords[bar].forEach((f) => this.playSynthNote(this.musicGain!, f, 'triangle', t, stepDur * 3.2, 0.075, 1450));
          }
          if (beat % 2 === 0) {
            this.playSynthNote(this.musicGain, bassProg[bar] * (beat === 6 ? 1.5 : 1), 'triangle', t, stepDur * 1.4, 0.2, 460);
          }
          if (beat === 0 || beat === 4) this.playDrumKick(this.musicGain, t, 0.22, 134);
          if (beat === 2 || beat === 6) this.playDrumRim(this.musicGain, t, 0.085, 1900, 0.07);
          if (beat % 2 === 1) this.playDrumRim(this.musicGain, t, 0.032, 5200, 0.03);
          const m = melody[step];
          if (m > 0) this.playSynthNote(this.musicGain, m, 'sine', t, stepDur * 1.8, 0.145, 2200);
        } else if (track === 'dangdut') {
          // Dangdut Santai (syncopated kendang tak-dut + walking bass + suling lead)
          const bassProg = [82.41, 73.42, 65.41, 82.41]; // Em - D - C - Em
          const chords = [
            [246.94, 329.63, 392.0],
            [220.0, 293.66, 369.99],
            [261.63, 329.63, 392.0],
            [246.94, 329.63, 392.0],
          ];
          const melody = [
            659.25, 659.25, 587.33, 493.88, 587.33, 0, 659.25, 0,
            587.33, 587.33, 493.88, 440.0, 493.88, 0, 587.33, 0,
            523.25, 0, 587.33, 659.25, 587.33, 0, 523.25, 493.88,
            493.88, 0, 587.33, 0, 659.25, 0, 493.88, 0,
          ];
          // Classic syncopated dangdut kick ("dut") & sharp "tak"
          if (beat === 0 || beat === 3 || beat === 4) this.playDrumKick(this.musicGain, t, 0.24, 152);
          if (beat === 2 || beat === 5 || beat === 7) this.playDrumRim(this.musicGain, t, 0.095, 1650, 0.065);
          if (beat === 0 || beat === 3 || beat === 6) {
            this.playSynthNote(this.musicGain, bassProg[bar] * (beat === 6 ? 1.25 : 1), 'sawtooth', t, stepDur * 1.4, 0.14, 360);
          }
          if (beat === 2 || beat === 6) {
            chords[bar].forEach((f) => this.playSynthNote(this.musicGain!, f, 'triangle', t, stepDur * 1.6, 0.065, 1600));
          }
          const m = melody[step];
          if (m > 0) this.playSynthNote(this.musicGain, m, 'sine', t, stepDur * 1.25, 0.15, 2400);
        } else {
          // Lo-Fi Malam Pekanbaru (warm 7th chords, soft dusty beat)
          const bassProg = [87.31, 73.42, 65.41, 73.42]; // Fmaj7 - Dm7 - Cmaj7 - Dm7
          const chords = [
            [220.0, 261.63, 329.63, 349.23],
            [220.0, 261.63, 293.66, 349.23],
            [196.0, 246.94, 261.63, 329.63],
            [220.0, 261.63, 293.66, 349.23],
          ];
          const melody = [
            440.0, 0, 0, 523.25, 0, 0, 392.0, 0,
            349.23, 0, 0, 440.0, 0, 0, 329.63, 0,
            392.0, 0, 0, 493.88, 0, 0, 440.0, 0,
            349.23, 0, 392.0, 0, 440.0, 0, 0, 0,
          ];
          if (beat === 0) {
            chords[bar].forEach((f) => this.playSynthNote(this.musicGain!, f, 'sine', t, stepDur * 7.2, 0.075, 860));
            this.playSynthNote(this.musicGain, bassProg[bar], 'sine', t, stepDur * 4.0, 0.22, 260);
          }
          if (beat === 0 || beat === 5) this.playDrumKick(this.musicGain, t, 0.16, 98);
          if (beat === 2 || beat === 6) this.playDrumRim(this.musicGain, t, 0.055, 1100, 0.075);
          const m = melody[step];
          if (m > 0) this.playSynthNote(this.musicGain, m, 'triangle', t, stepDur * 2.4, 0.11, 1200);
        }
      }
    }

    // 2. Cabin TV Audio (lively soft broadcast chimes + warm synth melody + subtle vocal-formant cadence)
    if (this.tvGain && this.tvOn && !this.externalMusicActive && this.mixer.tv > 0.01) {
      this.tvAccum += dt;
      if (this.tvAccum >= 0.42) {
        this.tvAccum -= 0.42;
        const melody = [
          392.0, 440.0, 523.25, 0,
          493.88, 440.0, 392.0, 329.63,
          349.23, 392.0, 440.0, 0,
          523.25, 493.88, 392.0, 0,
        ];
        const note = melody[this.tvStep % melody.length];
        const isAnchorBeat = this.tvStep % 4 === 0;
        this.tvStep = (this.tvStep + 1) % melody.length;

        if (note > 0) {
          this.playSynthNote(this.tvGain, note, 'triangle', t, 0.36, 0.22, 1450);
        }

        // Subtle warm TV talk/room cadence blip every beat so it sounds unmistakably like a live cabin TV
        if (isAnchorBeat && this.noiseBuffer) {
          const src = this.ctx.createBufferSource();
          src.buffer = this.noiseBuffer;
          src.loop = true;
          const bp = this.ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(620 + Math.random() * 520, t);
          bp.Q.value = 3.2;
          const ng = this.ctx.createGain();
          ng.gain.setValueAtTime(0.0008, t);
          ng.gain.linearRampToValueAtTime(0.11, t + 0.06);
          ng.gain.exponentialRampToValueAtTime(0.0008, t + 0.28);
          src.connect(bp);
          bp.connect(ng);
          ng.connect(this.tvGain);
          src.start(t, Math.random());
          src.stop(t + 0.3);
        }
      }
    }
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.unlocked = false;
  }
}
