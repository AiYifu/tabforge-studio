/**
 * YIN fundamental frequency estimator (de Cheveigne & Kawahara, 2002).
 * Robust against guitar harmonic/octave errors and suitable for both
 * real-time chromatic tuning and offline audio-to-tab pitch tracking.
 */
export interface PitchEstimate {
  frequency: number;
  confidence: number; // 0..1 (1 - cmndf minimum)
  rms: number;
}

export interface YinOptions {
  sampleRate: number;
  minFreq?: number;
  maxFreq?: number;
  threshold?: number;
  rmsGate?: number;
}

export function estimatePitchYin(
  frame: Float32Array,
  options: YinOptions
): PitchEstimate | null {
  const {
    sampleRate,
    minFreq = 65, // ~C2 (covers Drop C / 7-string guitar)
    maxFreq = 1400, // ~F6 (covers 24th fret high E)
    threshold = 0.15,
    rmsGate = 0.008,
  } = options;

  const n = frame.length;
  if (n < 64) return null;

  // Compute RMS & remove DC offset
  let mean = 0;
  for (let i = 0; i < n; i++) mean += frame[i];
  mean /= n;

  let energy = 0;
  const centered = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = frame[i] - mean;
    centered[i] = v;
    energy += v * v;
  }
  const rms = Math.sqrt(energy / n);
  if (rms < rmsGate) return null;

  const halfLen = Math.floor(n / 2);
  const minTau = Math.max(2, Math.floor(sampleRate / maxFreq));
  const maxTau = Math.min(halfLen - 1, Math.ceil(sampleRate / minFreq));
  if (minTau >= maxTau) return null;

  // Step 1 & 2: Difference function d(tau)
  const diff = new Float32Array(maxTau + 1);
  for (let tau = 1; tau <= maxTau; tau++) {
    let sum = 0;
    const limit = n - tau;
    for (let j = 0; j < limit; j++) {
      const delta = centered[j] - centered[j + tau];
      sum += delta * delta;
    }
    diff[tau] = sum;
  }

  // Step 3: Cumulative mean normalized difference function (CMNDF)
  const cmndf = new Float32Array(maxTau + 1);
  cmndf[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    runningSum += diff[tau];
    cmndf[tau] = runningSum > 1e-12 ? (diff[tau] * tau) / runningSum : 1;
  }

  // Step 4: Absolute threshold search in [minTau, maxTau]
  let tauEstimate = -1;
  for (let tau = minTau; tau <= maxTau; tau++) {
    if (cmndf[tau] < threshold) {
      // Walk down to local minimum
      while (tau + 1 <= maxTau && cmndf[tau + 1] < cmndf[tau]) {
        tau++;
      }
      tauEstimate = tau;
      break;
    }
  }

  // Fallback to global minimum if slightly above threshold
  if (tauEstimate === -1) {
    let bestVal = Infinity;
    for (let tau = minTau; tau <= maxTau; tau++) {
      if (cmndf[tau] < bestVal) {
        bestVal = cmndf[tau];
        tauEstimate = tau;
      }
    }
    if (bestVal > 0.35 || tauEstimate <= 0) {
      return null;
    }
  }

  // Step 5: Parabolic interpolation around tauEstimate for sub-sample accuracy
  let refinedTau = tauEstimate;
  if (tauEstimate > 1 && tauEstimate < maxTau) {
    const s0 = cmndf[tauEstimate - 1];
    const s1 = cmndf[tauEstimate];
    const s2 = cmndf[tauEstimate + 1];
    const denom = 2 * s1 - s2 - s0;
    if (Math.abs(denom) > 1e-12) {
      const shift = (s2 - s0) / (2 * denom);
      if (Math.abs(shift) <= 1) {
        refinedTau = tauEstimate + shift;
      }
    }
  }

  const frequency = sampleRate / refinedTau;
  if (!Number.isFinite(frequency) || frequency < minFreq || frequency > maxFreq) {
    return null;
  }

  const confidence = Math.max(0, Math.min(1, 1 - cmndf[tauEstimate]));
  return { frequency, confidence, rms };
}
