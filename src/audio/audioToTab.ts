import { estimatePitchYin } from './yinPitch';
import { frequencyToMidiFloat } from '../music/guitarTheory';

export type PositionPreference = 'auto' | 'low' | 'mid' | 'high';

export interface TranscribeOptions {
  bpm: number;
  timeSigNumerator: number;
  timeSigDenominator: number;
  /** Quantization grid: 8 = eighth notes, 16 = sixteenth notes */
  gridDivision: 8 | 16;
  /** Tuning MIDI pitches from string 1 (high E) to string N (low E) */
  tuning: number[];
  capo?: number;
  maxFret?: number;
  positionPreference?: PositionPreference;
  sensitivity?: number; // 0.1..1.0, higher = detects softer notes
  minNoteMs?: number;
  startSec?: number;
  endSec?: number;
}

export interface DetectedNoteEvent {
  startSec: number;
  durationSec: number;
  midi: number;
  confidence: number;
  rms: number;
}

export interface TabbedNoteEvent extends DetectedNoteEvent {
  /** 1-based string index matching guitar convention: 1 = thinnest/highest string */
  stringNumber: number;
  fret: number;
  gridStart: number;
  gridDuration: number;
}

export interface QuantizedBar {
  beats: Array<{
    duration: 1 | 2 | 4 | 8 | 16;
    isRest: boolean;
    notes: Array<{ stringNumber: number; fret: number; midi: number }>;
  }>;
}

export interface TranscriptionResult {
  notes: TabbedNoteEvent[];
  bars: QuantizedBar[];
  detectedBpm: number;
  waveformPeaks: number[];
  durationSec: number;
  warnings: string[];
}

export function mixToMono(audioBuffer: AudioBuffer): Float32Array {
  const channels = audioBuffer.numberOfChannels;
  const len = audioBuffer.length;
  if (channels === 1) {
    return new Float32Array(audioBuffer.getChannelData(0));
  }
  const mono = new Float32Array(len);
  for (let c = 0; c < channels; c++) {
    const data = audioBuffer.getChannelData(c);
    for (let i = 0; i < len; i++) {
      mono[i] += data[i] / channels;
    }
  }
  return mono;
}

export function computeWaveformPeaks(samples: Float32Array, bins = 240): number[] {
  if (samples.length === 0) return [];
  const step = Math.max(1, Math.floor(samples.length / bins));
  const peaks: number[] = [];
  for (let b = 0; b < bins; b++) {
    const start = b * step;
    const end = Math.min(samples.length, start + step);
    let maxAbs = 0;
    for (let i = start; i < end; i++) {
      const a = Math.abs(samples[i]);
      if (a > maxAbs) maxAbs = a;
    }
    peaks.push(maxAbs);
  }
  return peaks;
}

/**
 * Extract monophonic/melodic note events using frame-wise YIN pitch tracking
 * combined with RMS onset flux detection and median pitch smoothing.
 */
export function detectNotesFromSamples(
  samples: Float32Array,
  sampleRate: number,
  options: {
    sensitivity?: number;
    minNoteMs?: number;
    minFreq?: number;
    maxFreq?: number;
  } = {}
): DetectedNoteEvent[] {
  const sensitivity = Math.max(0.1, Math.min(1.0, options.sensitivity ?? 0.55));
  const minNoteSec = (options.minNoteMs ?? 70) / 1000;
  const frameSize = 2048;
  const hopSize = 512;

  if (samples.length < frameSize) return [];

  // Global peak normalization for consistent gating
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
  }
  if (peak < 1e-5) return [];

  const normalized = new Float32Array(samples.length);
  const invPeak = 1 / peak;
  for (let i = 0; i < samples.length; i++) {
    normalized[i] = samples[i] * invPeak;
  }

  // RMS threshold scales inversely with sensitivity
  const rmsGate = 0.012 + (1 - sensitivity) * 0.055;
  const onsetRatio = 1.45 + (1 - sensitivity) * 0.55;

  interface FrameInfo {
    timeSec: number;
    midi: number | null;
    confidence: number;
    rms: number;
  }

  const frames: FrameInfo[] = [];
  const frameBuf = new Float32Array(frameSize);

  for (let pos = 0; pos + frameSize <= normalized.length; pos += hopSize) {
    frameBuf.set(normalized.subarray(pos, pos + frameSize));
    const est = estimatePitchYin(frameBuf, {
      sampleRate,
      minFreq: options.minFreq ?? 70,
      maxFreq: options.maxFreq ?? 1350,
      threshold: 0.16,
      rmsGate,
    });
    let energy = 0;
    for (let i = 0; i < frameSize; i++) energy += frameBuf[i] * frameBuf[i];
    const rms = Math.sqrt(energy / frameSize);
    frames.push({
      timeSec: pos / sampleRate,
      midi: est ? Math.round(frequencyToMidiFloat(est.frequency)) : null,
      confidence: est ? est.confidence : 0,
      rms,
    });
  }

  // Median-filter isolated 1-frame pitch glitches
  const smoothedMidi: Array<number | null> = frames.map((f) => f.midi);
  for (let i = 1; i < frames.length - 1; i++) {
    const prev = frames[i - 1].midi;
    const curr = frames[i].midi;
    const next = frames[i + 1].midi;
    if (prev !== null && next !== null && prev === next && curr !== prev) {
      smoothedMidi[i] = prev;
    }
  }

  // Segment frames into discrete note events
  const events: DetectedNoteEvent[] = [];
  let activeStart = -1;
  let activeMidi = -1;
  let activeConfSum = 0;
  let activeRmsMax = 0;
  let activeCount = 0;
  let silentFrames = 0;

  const hopSec = hopSize / sampleRate;

  const flushActive = (endTime: number) => {
    if (activeStart >= 0 && activeCount > 0) {
      const durationSec = Math.max(hopSec, endTime - activeStart);
      if (durationSec >= minNoteSec) {
        events.push({
          startSec: activeStart,
          durationSec,
          midi: activeMidi,
          confidence: activeConfSum / activeCount,
          rms: activeRmsMax,
        });
      }
    }
    activeStart = -1;
    activeMidi = -1;
    activeConfSum = 0;
    activeRmsMax = 0;
    activeCount = 0;
    silentFrames = 0;
  };

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const m = smoothedMidi[i];
    const prevRms = i > 0 ? frames[i - 1].rms : 0;
    const isReAttack =
      activeStart >= 0 &&
      m === activeMidi &&
      prevRms > 0.004 &&
      f.rms > prevRms * onsetRatio &&
      f.timeSec - activeStart >= minNoteSec * 1.1;

    if (m === null) {
      silentFrames++;
      if (activeStart >= 0 && silentFrames >= 2) {
        flushActive(f.timeSec);
      }
      continue;
    }

    silentFrames = 0;

    if (activeStart < 0) {
      activeStart = f.timeSec;
      activeMidi = m;
      activeConfSum = f.confidence;
      activeRmsMax = f.rms;
      activeCount = 1;
    } else if (m !== activeMidi || isReAttack) {
      flushActive(f.timeSec);
      activeStart = f.timeSec;
      activeMidi = m;
      activeConfSum = f.confidence;
      activeRmsMax = f.rms;
      activeCount = 1;
    } else {
      activeConfSum += f.confidence;
      if (f.rms > activeRmsMax) activeRmsMax = f.rms;
      activeCount++;
    }
  }

  if (frames.length > 0) {
    flushActive(frames[frames.length - 1].timeSec + hopSec);
  }

  return events;
}

interface CandidateFingering {
  stringNumber: number; // 1 = highest string
  fret: number;
}

/**
 * Dynamic Programming (Viterbi) guitar fingering optimizer.
 * Maps a sequence of MIDI pitches onto playable (string, fret) positions
 * minimizing hand shifts, string skips, and respecting preferred neck zone.
 */
export function optimizeGuitarFingering(
  events: DetectedNoteEvent[],
  tuning: number[],
  options: {
    capo?: number;
    maxFret?: number;
    positionPreference?: PositionPreference;
  } = {}
): Array<{ stringNumber: number; fret: number }> {
  const capo = options.capo ?? 0;
  const maxFret = options.maxFret ?? 22;
  const pref = options.positionPreference ?? 'auto';

  const targetFret =
    pref === 'low' ? 3 : pref === 'mid' ? 8 : pref === 'high' ? 14 : 4;

  const candidatesPerEvent: CandidateFingering[][] = events.map((ev) => {
    const cands: CandidateFingering[] = [];
    for (let sIdx = 0; sIdx < tuning.length; sIdx++) {
      const openMidi = tuning[sIdx] + capo;
      const fret = ev.midi - openMidi;
      if (fret >= 0 && fret <= maxFret) {
        cands.push({ stringNumber: sIdx + 1, fret });
      }
    }
    // If out of range, octave-fold into playable guitar range
    if (cands.length === 0) {
      const minOpen = Math.min(...tuning) + capo;
      const maxPlayable = Math.max(...tuning) + capo + maxFret;
      let folded = ev.midi;
      while (folded < minOpen) folded += 12;
      while (folded > maxPlayable) folded -= 12;
      for (let sIdx = 0; sIdx < tuning.length; sIdx++) {
        const fret = folded - (tuning[sIdx] + capo);
        if (fret >= 0 && fret <= maxFret) {
          cands.push({ stringNumber: sIdx + 1, fret });
        }
      }
    }
    if (cands.length === 0) {
      cands.push({ stringNumber: 1, fret: 0 });
    }
    return cands;
  });

  const n = candidatesPerEvent.length;
  if (n === 0) return [];

  const unaryCost = (c: CandidateFingering): number => {
    if (c.fret === 0 && (pref === 'auto' || pref === 'low')) {
      return 0.6; // Open strings are easy in low positions
    }
    const dist = Math.abs(c.fret - targetFret);
    const highFretPenalty = c.fret > 15 && pref !== 'high' ? (c.fret - 15) * 0.8 : 0;
    return dist * 0.45 + highFretPenalty;
  };

  const transitionCost = (a: CandidateFingering, b: CandidateFingering): number => {
    const stringJump = Math.abs(a.stringNumber - b.stringNumber);
    // Moving to/from open string requires no fretting hand shift
    const fretJump = a.fret === 0 || b.fret === 0 ? 0.5 : Math.abs(a.fret - b.fret);
    const stretchPenalty = fretJump > 4 ? (fretJump - 4) * 1.8 : 0;
    return fretJump * 1.15 + stringJump * 0.75 + stretchPenalty;
  };

  const dp: number[][] = [];
  const back: number[][] = [];

  dp[0] = candidatesPerEvent[0].map((c) => unaryCost(c));
  back[0] = candidatesPerEvent[0].map(() => -1);

  for (let i = 1; i < n; i++) {
    const currCands = candidatesPerEvent[i];
    const prevCands = candidatesPerEvent[i - 1];
    dp[i] = new Array(currCands.length).fill(Infinity);
    back[i] = new Array(currCands.length).fill(0);

    for (let j = 0; j < currCands.length; j++) {
      const u = unaryCost(currCands[j]);
      for (let k = 0; k < prevCands.length; k++) {
        const score = dp[i - 1][k] + transitionCost(prevCands[k], currCands[j]) + u;
        if (score < dp[i][j]) {
          dp[i][j] = score;
          back[i][j] = k;
        }
      }
    }
  }

  // Backtrack optimal path
  let bestIdx = 0;
  let bestScore = Infinity;
  for (let j = 0; j < dp[n - 1].length; j++) {
    if (dp[n - 1][j] < bestScore) {
      bestScore = dp[n - 1][j];
      bestIdx = j;
    }
  }

  const result: Array<{ stringNumber: number; fret: number }> = new Array(n);
  let cur = bestIdx;
  for (let i = n - 1; i >= 0; i--) {
    result[i] = candidatesPerEvent[i][cur];
    cur = back[i][cur];
  }
  return result;
}

/**
 * Split a slot span (in 16th-note units) into valid standard musical durations (16, 8, 4, 2, 1).
 */
function decomposeSpanToDurations(
  slots: number,
  gridDivision: 8 | 16
): Array<1 | 2 | 4 | 8 | 16> {
  // Represent units in grid steps where 1 whole note = gridDivision steps
  const unitMap: Array<{ steps: number; dur: 1 | 2 | 4 | 8 | 16 }> =
    gridDivision === 16
      ? [
          { steps: 16, dur: 1 },
          { steps: 8, dur: 2 },
          { steps: 4, dur: 4 },
          { steps: 2, dur: 8 },
          { steps: 1, dur: 16 },
        ]
      : [
          { steps: 8, dur: 1 },
          { steps: 4, dur: 2 },
          { steps: 2, dur: 4 },
          { steps: 1, dur: 8 },
        ];

  const out: Array<1 | 2 | 4 | 8 | 16> = [];
  let rem = slots;
  while (rem > 0) {
    let matched = false;
    for (const u of unitMap) {
      if (u.steps <= rem) {
        out.push(u.dur);
        rem -= u.steps;
        matched = true;
        break;
      }
    }
    if (!matched) break;
  }
  return out;
}

/**
 * Full pipeline: raw mono audio samples -> quantized guitar tab bars ready for Score injection.
 */
export function transcribeAudioSamples(
  samples: Float32Array,
  sampleRate: number,
  options: TranscribeOptions
): TranscriptionResult {
  const warnings: string[] = [];
  const totalSec = samples.length / sampleRate;
  const startSec = Math.max(0, options.startSec ?? 0);
  const endSec = Math.min(totalSec, options.endSec ?? totalSec);

  const startIdx = Math.floor(startSec * sampleRate);
  const endIdx = Math.max(startIdx, Math.floor(endSec * sampleRate));
  const slice = samples.subarray(startIdx, endIdx);
  const waveformPeaks = computeWaveformPeaks(slice, 240);

  const detected = detectNotesFromSamples(slice, sampleRate, {
    sensitivity: options.sensitivity,
    minNoteMs: options.minNoteMs,
  });

  if (detected.length === 0) {
    warnings.push('未检测到清晰的吉他单音音符，请尝试提高灵敏度或选择音量更清晰的片段。');
    return {
      notes: [],
      bars: [],
      detectedBpm: options.bpm,
      waveformPeaks,
      durationSec: endSec - startSec,
      warnings,
    };
  }

  const fingerings = optimizeGuitarFingering(detected, options.tuning, {
    capo: options.capo,
    maxFret: options.maxFret,
    positionPreference: options.positionPreference,
  });

  // Grid quantization
  const quarterSec = 60 / Math.max(30, Math.min(300, options.bpm));
  const stepSec = quarterSec * (4 / options.gridDivision);
  const stepsPerBar = Math.max(
    1,
    Math.round(options.timeSigNumerator * (options.gridDivision / options.timeSigDenominator))
  );

  // Align earliest note to beat 1 if leading silence is long (> 0.25s)
  const leadingOffset = detected[0].startSec > 0.25 ? detected[0].startSec : 0;

  const tabbedNotes: TabbedNoteEvent[] = detected.map((ev, i) => {
    const relStart = Math.max(0, ev.startSec - leadingOffset);
    const gridStart = Math.round(relStart / stepSec);
    const gridDuration = Math.max(1, Math.round(ev.durationSec / stepSec));
    return {
      ...ev,
      stringNumber: fingerings[i].stringNumber,
      fret: fingerings[i].fret,
      gridStart,
      gridDuration,
    };
  });

  // Group events into grid slots (prevent collisions / merge simultaneous notes into chord)
  const slotMap = new Map<number, TabbedNoteEvent[]>();
  let maxGridEnd = stepsPerBar;
  for (const tn of tabbedNotes) {
    const arr = slotMap.get(tn.gridStart) ?? [];
    if (!arr.some((x) => x.stringNumber === tn.stringNumber)) {
      arr.push(tn);
    }
    slotMap.set(tn.gridStart, arr);
    const endPos = tn.gridStart + tn.gridDuration;
    if (endPos > maxGridEnd) maxGridEnd = endPos;
  }

  const totalBars = Math.max(1, Math.min(64, Math.ceil(maxGridEnd / stepsPerBar)));
  if (Math.ceil(maxGridEnd / stepsPerBar) > 64) {
    warnings.push('音频较长，本次自动截取前 64 小节；可通过起止时间分段扒谱。');
  }

  const bars: QuantizedBar[] = [];
  for (let barIdx = 0; barIdx < totalBars; barIdx++) {
    const barStart = barIdx * stepsPerBar;
    const barEnd = barStart + stepsPerBar;

    const activeSlots: number[] = [];
    for (let s = barStart; s < barEnd; s++) {
      if (slotMap.has(s)) activeSlots.push(s);
    }

    const beats: QuantizedBar['beats'] = [];
    let cursor = barStart;

    if (activeSlots.length === 0) {
      for (const dur of decomposeSpanToDurations(stepsPerBar, options.gridDivision)) {
        beats.push({ duration: dur, isRest: true, notes: [] });
      }
      bars.push({ beats });
      continue;
    }

    // Leading rest inside bar
    if (activeSlots[0] > cursor) {
      for (const dur of decomposeSpanToDurations(activeSlots[0] - cursor, options.gridDivision)) {
        beats.push({ duration: dur, isRest: true, notes: [] });
      }
      cursor = activeSlots[0];
    }

    for (let idx = 0; idx < activeSlots.length; idx++) {
      const slot = activeSlots[idx];
      const nextSlot = idx + 1 < activeSlots.length ? activeSlots[idx + 1] : barEnd;
      const slotNotes = slotMap.get(slot)!;
      const maxDur = Math.max(...slotNotes.map((n) => n.gridDuration));
      const available = nextSlot - slot;
      const noteSpan = Math.min(available, Math.max(1, maxDur));

      const noteDurs = decomposeSpanToDurations(noteSpan, options.gridDivision);
      // Place notes on the first beat segment, tie/rest remainder cleanly
      noteDurs.forEach((dur, k) => {
        beats.push({
          duration: dur,
          isRest: k > 0,
          notes:
            k === 0
              ? slotNotes.map((n) => ({
                  stringNumber: n.stringNumber,
                  fret: n.fret,
                  midi: n.midi,
                }))
              : [],
        });
      });

      const restGap = available - noteSpan;
      if (restGap > 0) {
        for (const dur of decomposeSpanToDurations(restGap, options.gridDivision)) {
          beats.push({ duration: dur, isRest: true, notes: [] });
        }
      }
      cursor = nextSlot;
    }

    bars.push({ beats });
  }

  return {
    notes: tabbedNotes,
    bars,
    detectedBpm: options.bpm,
    waveformPeaks,
    durationSec: endSec - startSec,
    warnings,
  };
}
