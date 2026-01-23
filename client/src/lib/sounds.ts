class SoundManager {
  private ctx: AudioContext | null = null;
  private unlocked = false;

  constructor() {
    // Set up unlock listeners for first user interaction
    const unlock = () => {
      if (this.unlocked) return;
      this.unlocked = true;
      
      if (!this.ctx) {
        this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      
      if (this.ctx.state === "suspended") {
        this.ctx.resume();
      }
      
      // Remove listeners after unlock
      document.removeEventListener("pointerdown", unlock);
      document.removeEventListener("keydown", unlock);
    };
    
    document.addEventListener("pointerdown", unlock);
    document.addEventListener("keydown", unlock);
  }

  private init() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  }

  private playTone(freq: number, type: OscillatorType, duration: number, volume: number = 0.1) {
    this.init();
    if (!this.ctx) return;
    
    // If still suspended, try to play after resume
    if (this.ctx.state === "suspended") {
      this.ctx.resume().then(() => {
        this.playToneInternal(freq, type, duration, volume);
      });
    } else {
      this.playToneInternal(freq, type, duration, volume);
    }
  }

  private playToneInternal(freq: number, type: OscillatorType, duration: number, volume: number) {
    if (!this.ctx || this.ctx.state !== "running") return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);

    gain.gain.setValueAtTime(volume, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  success() {
    this.playTone(523.25, "sine", 0.3); // C5
    setTimeout(() => this.playTone(659.25, "sine", 0.3, 0.08), 100); // E5
  }

  failure() {
    this.playTone(196.00, "sawtooth", 0.4, 0.05); // G3
    setTimeout(() => this.playTone(146.83, "sawtooth", 0.4, 0.05), 150); // D3
  }

  click() {
    this.playTone(880, "square", 0.05, 0.02); // A5
  }

  transition() {
    this.playTone(440, "sine", 0.1, 0.05);
  }
}

export const sounds = new SoundManager();
