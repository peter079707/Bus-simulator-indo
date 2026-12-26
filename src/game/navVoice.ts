/**
 * Indonesian voice navigation assistant using browser Web Speech API (speechSynthesis).
 * Works seamlessly offline on Android Chrome, iOS Safari, and desktop browsers.
 */
export class NavVoiceAssistant {
  private enabled = true;
  private lastSpokenAt = 0;
  private lastText = '';
  private selectedVoice: SpeechSynthesisVoice | null = null;
  private initialized = false;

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
    if (!this.enabled || !text) return;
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
      utter.rate = 1.04;
      utter.pitch = 1.0;
      utter.volume = 0.92;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore speech errors if browser blocks autoplay TTS
    }
  }
}
