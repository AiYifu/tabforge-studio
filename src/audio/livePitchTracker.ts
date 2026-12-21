import { estimatePitchYin } from './yinPitch';
import { frequencyToPitchInfo } from '../music/guitarTheory';

export interface LivePitchReading {
  frequency: number;
  midi: number;
  noteName: string;
  noteOnly: string;
  octave: number;
  cents: number;
  confidence: number;
  rms: number;
  timestamp: number;
}

export class LivePitchTracker {
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private stream: MediaStream | null = null;
  private rafId: number | null = null;
  private buffer: Float32Array<ArrayBuffer> | null = null;
  private onReading: ((reading: LivePitchReading | null) => void) | null = null;

  async start(onReading: (reading: LivePitchReading | null) => void): Promise<void> {
    this.stop();
    this.onReading = onReading;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('当前环境不支持麦克风输入权限。');
    }

    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });

    this.audioCtx = new AudioContext();
    const source = this.audioCtx.createMediaStreamSource(this.stream);
    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 4096;
    source.connect(this.analyser);
    this.buffer = new Float32Array(new ArrayBuffer(this.analyser.fftSize * 4));

    const loop = () => {
      if (!this.analyser || !this.buffer || !this.audioCtx) return;
      this.analyser.getFloatTimeDomainData(this.buffer);
      const est = estimatePitchYin(this.buffer, {
        sampleRate: this.audioCtx.sampleRate,
        minFreq: 65,
        maxFreq: 1200,
        threshold: 0.14,
        rmsGate: 0.012,
      });

      if (est && est.confidence >= 0.72) {
        const info = frequencyToPitchInfo(est.frequency);
        this.onReading?.({
          frequency: est.frequency,
          ...info,
          confidence: est.confidence,
          rms: est.rms,
          timestamp: performance.now(),
        });
      } else {
        this.onReading?.(null);
      }
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.audioCtx) {
      void this.audioCtx.close();
      this.audioCtx = null;
    }
    this.analyser = null;
    this.buffer = null;
    this.onReading = null;
  }

  isRunning(): boolean {
    return this.audioCtx !== null;
  }
}
