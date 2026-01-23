class SoundManager {
  private ctx: AudioContext | null = null;
  private unlocked = false;
  private pendingUnlock: Promise<void> | null = null;

  constructor() {
    // Set up unlock listeners for first user interaction
    // Use multiple event types to ensure we catch the first interaction
    const events = ["pointerdown", "keydown", "touchstart", "click"];
    
    const unlock = async () => {
      if (this.unlocked) return;
      
      try {
        // Create context during user gesture
        if (!this.ctx) {
          this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
        }
        
        // Resume if suspended
        if (this.ctx.state === "suspended") {
          await this.ctx.resume();
        }
        
        // Play a silent sound to fully unlock on iOS/Safari
        const buffer = this.ctx.createBuffer(1, 1, 22050);
        const source = this.ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(this.ctx.destination);
        source.start(0);
        
        this.unlocked = true;
        
        // Remove all listeners after successful unlock
        events.forEach(event => {
          document.removeEventListener(event, unlock, true);
        });
      } catch (e) {
        console.warn("Audio unlock failed:", e);
      }
    };
    
    // Use capture phase to ensure we get the event first
    events.forEach(event => {
      document.addEventListener(event, unlock, true);
    });
  }

  private async ensureContext(): Promise<boolean> {
    // If already unlocked and running, we're good
    if (this.ctx && this.ctx.state === "running") {
      return true;
    }
    
    // Try to create/resume context
    try {
      if (!this.ctx) {
        this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      
      if (this.ctx.state === "suspended") {
        await this.ctx.resume();
      }
      
      return this.ctx.state === "running";
    } catch (e) {
      return false;
    }
  }

  private async playTone(freq: number, type: OscillatorType, duration: number, volume: number = 0.1) {
    const ready = await this.ensureContext();
    if (!ready || !this.ctx) return;
    
    try {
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
    } catch (e) {
      // Silently fail if audio doesn't work
    }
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
