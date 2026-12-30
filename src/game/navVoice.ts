/**
 * Indonesian voice navigation assistant using browser Web Speech API (speechSynthesis).
 * Works seamlessly offline on Android Chrome, iOS Safari, and desktop browsers.
 */
export class NavVoiceAssistant {
  private enabled = true;
  private volume = 1.0;
  private lastSpokenAt = 0;
  private lastText = '';
  private selectedVoice: SpeechSynthesisVoice | null = null;
  private initialized = false;
  private speaking = false;
  private speakingTimer: number | null = null;
  private onSpeakingChange?: (speaking: boolean) => void;

  public setOnSpeakingChange(cb: (speaking: boolean) => void): void {
    this.onSpeakingChange = cb;
  }

  public isSpeaking(): boolean {
    return this.speaking;
  }

  private setSpeaking(val: boolean): void {
    if (this.speakingTimer !== null) {
      window.clearTimeout(this.speakingTimer);
      this.speakingTimer = null;
    }
    if (this.speaking !== val) {
      this.speaking = val;
      this.onSpeakingChange?.(val);
    }
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
  }

  public getVolume(): number {
    return this.volume;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.stop();
  }

  public toggle(): boolean {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  public stop(): void {
    this.setSpeaking(false);
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cancel errors on restricted webviews
    }
  }

  private resolveVoice(): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;
    const idVoice = voices.find((v) => /^id(-|_)/i.test(v.lang));
    if (idVoice) return idVoice;
    const msVoice = voices.find((v) => /^ms(-|_)/i.test(v.lang));
    if (msVoice) return msVoice;
    return voices.find((v) => v.default) ?? voices[0] ?? null;
  }

  public unlock(): void {
    if (this.initialized || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    this.initialized = true;
    this.selectedVoice = this.resolveVoice();
    try {
      window.speechSynthesis.onvoiceschanged = () => {
        this.selectedVoice = this.resolveVoice();
      };
    } catch {
      // Ignore if event handler unsupported
    }
  }

  public speak(text: string, priority = false): void {
    if (!this.enabled || !text || this.volume <= 0.01) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    const now = performance.now();
    if (!priority && now - this.lastSpokenAt < 3800) return;
    if (text === this.lastText && now - this.lastSpokenAt < 11000) return;

    this.lastSpokenAt = now;
    this.lastText = text;
    this.unlock();

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      const voice = this.selectedVoice ?? this.resolveVoice();
      if (voice) utter.voice = voice;
      utter.lang = voice?.lang && /^(id|ms)/i.test(voice.lang) ? voice.lang : 'id-ID';
      utter.rate = 1.03;
      utter.pitch = 1.0;
      utter.volume = Math.max(0.05, Math.min(1, this.volume));
      utter.onstart = () => this.setSpeaking(true);
      utter.onend = () => this.setSpeaking(false);
      utter.onerror = () => this.setSpeaking(false);
      this.setSpeaking(true);
      // Safety fallback in case browser doesn't fire onend reliably
      const estMs = Math.max(2200, Math.min(8000, text.length * 85));
      this.speakingTimer = window.setTimeout(() => this.setSpeaking(false), estMs);
      window.speechSynthesis.speak(utter);
    } catch {
      this.setSpeaking(false);
    }
  }

  private lastNpcSpokenAt = 0;

  /** Speak lively Indonesian passenger/NPC line without interrupting the navigation assistant */
  public speakNpc(text: string, npcVolume: number, pitch = 1.0, rate = 1.05): void {
    if (!text || npcVolume <= 0.02 || this.speaking) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const now = performance.now();
    if (now - this.lastNpcSpokenAt < 2800) return;
    if (window.speechSynthesis.speaking) return;

    this.lastNpcSpokenAt = now;
    this.unlock();

    try {
      const utter = new SpeechSynthesisUtterance(text);
      const voice = this.selectedVoice ?? this.resolveVoice();
      if (voice) utter.voice = voice;
      utter.lang = voice?.lang && /^(id|ms)/i.test(voice.lang) ? voice.lang : 'id-ID';
      utter.rate = Math.max(0.85, Math.min(1.25, rate));
      utter.pitch = Math.max(0.75, Math.min(1.45, pitch));
      utter.volume = Math.max(0.08, Math.min(1, npcVolume));
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore synthesis errors on restricted webviews
    }
  }
}
