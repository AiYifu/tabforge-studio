import * as alphaTab from '@coderline/alphatab';

const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const NOTE_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

// Flat-preferring keys (F, Bb, Eb, Ab, Db, Gb major; D, G, C, F, Bb, Eb minor)
const FLAT_MAJOR_ROOTS = new Set([5, 10, 3, 8, 1, 6]);
const FLAT_MINOR_ROOTS = new Set([2, 7, 0, 5, 10, 3]);

export function pcToName(pc: number, useFlats = false): string {
  const idx = ((pc % 12) + 12) % 12;
  return useFlats ? NOTE_NAMES_FLAT[idx] : NOTE_NAMES_SHARP[idx];
}

// Krumhansl-Schmuckler / Temperley tonal hierarchy weights
const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

export interface ScaleDefinition {
  id: string;
  nameZh: string;
  nameEn: string;
  intervals: number[];
  degrees: string[];
  category: 'diatonic' | 'pentatonic' | 'mode' | 'harmonic';
}

export const SCALE_DEFINITIONS: ScaleDefinition[] = [
  {
    id: 'major',
    nameZh: '自然大调',
    nameEn: 'Major (Ionian)',
    intervals: [0, 2, 4, 5, 7, 9, 11],
    degrees: ['1', '2', '3', '4', '5', '6', '7'],
    category: 'diatonic',
  },
  {
    id: 'minor',
    nameZh: '自然小调',
    nameEn: 'Natural Minor (Aeolian)',
    intervals: [0, 2, 3, 5, 7, 8, 10],
    degrees: ['1', '2', 'b3', '4', '5', 'b6', 'b7'],
    category: 'diatonic',
  },
  {
    id: 'minor-pentatonic',
    nameZh: '小调五声音阶',
    nameEn: 'Minor Pentatonic',
    intervals: [0, 3, 5, 7, 10],
    degrees: ['1', 'b3', '4', '5', 'b7'],
    category: 'pentatonic',
  },
  {
    id: 'major-pentatonic',
    nameZh: '大调五声音阶',
    nameEn: 'Major Pentatonic',
    intervals: [0, 2, 4, 7, 9],
    degrees: ['1', '2', '3', '5', '6'],
    category: 'pentatonic',
  },
  {
    id: 'blues',
    nameZh: '布鲁斯音阶',
    nameEn: 'Blues Scale',
    intervals: [0, 3, 5, 6, 7, 10],
    degrees: ['1', 'b3', '4', 'b5', '5', 'b7'],
    category: 'pentatonic',
  },
  {
    id: 'dorian',
    nameZh: '多利亚调式',
    nameEn: 'Dorian',
    intervals: [0, 2, 3, 5, 7, 9, 10],
    degrees: ['1', '2', 'b3', '4', '5', '6', 'b7'],
    category: 'mode',
  },
  {
    id: 'mixolydian',
    nameZh: '混合利底亚调式',
    nameEn: 'Mixolydian',
    intervals: [0, 2, 4, 5, 7, 9, 10],
    degrees: ['1', '2', '3', '4', '5', '6', 'b7'],
    category: 'mode',
  },
  {
    id: 'phrygian',
    nameZh: '弗里吉亚调式',
    nameEn: 'Phrygian',
    intervals: [0, 1, 3, 5, 7, 8, 10],
    degrees: ['1', 'b2', 'b3', '4', '5', 'b6', 'b7'],
    category: 'mode',
  },
  {
    id: 'lydian',
    nameZh: '利底亚调式',
    nameEn: 'Lydian',
    intervals: [0, 2, 4, 6, 7, 9, 11],
    degrees: ['1', '2', '3', '#4', '5', '6', '7'],
    category: 'mode',
  },
  {
    id: 'harmonic-minor',
    nameZh: '和声小调',
    nameEn: 'Harmonic Minor',
    intervals: [0, 2, 3, 5, 7, 8, 11],
    degrees: ['1', '2', 'b3', '4', '5', 'b6', '7'],
    category: 'harmonic',
  },
  {
    id: 'melodic-minor',
    nameZh: '旋律小调',
    nameEn: 'Melodic Minor',
    intervals: [0, 2, 3, 5, 7, 9, 11],
    degrees: ['1', '2', 'b3', '4', '5', '6', '7'],
    category: 'harmonic',
  },
];

interface ChordTemplate {
  quality: string; // suffix: '', 'm', '5', '7', 'maj7', 'm7', 'dim', 'aug', 'sus2', 'sus4', 'm7b5', 'add9'
  intervals: number[];
  isMinor: boolean;
  isDiminished?: boolean;
  isPower?: boolean;
  priority: number; // small tie-breaker favoring common triads over exotic chords when equal
}

const CHORD_TEMPLATES: ChordTemplate[] = [
  { quality: '', intervals: [0, 4, 7], isMinor: false, priority: 0.22 },
  { quality: 'm', intervals: [0, 3, 7], isMinor: true, priority: 0.22 },
  { quality: '5', intervals: [0, 7], isMinor: false, isPower: true, priority: 0.08 },
  { quality: '7', intervals: [0, 4, 7, 10], isMinor: false, priority: 0.09 },
  { quality: 'maj7', intervals: [0, 4, 7, 11], isMinor: false, priority: 0.06 },
  { quality: 'm7', intervals: [0, 3, 7, 10], isMinor: true, priority: 0.09 },
  { quality: 'sus4', intervals: [0, 5, 7], isMinor: false, priority: 0.06 },
  { quality: 'sus2', intervals: [0, 2, 7], isMinor: false, priority: 0.06 },
  { quality: 'dim', intervals: [0, 3, 6], isMinor: true, isDiminished: true, priority: 0.05 },
  { quality: 'aug', intervals: [0, 4, 8], isMinor: false, priority: 0.04 },
  { quality: 'm7b5', intervals: [0, 3, 6, 10], isMinor: true, isDiminished: true, priority: 0.04 },
  { quality: 'add9', intervals: [0, 2, 4, 7], isMinor: false, priority: 0.04 },
];

export interface KeyCandidate {
  rootPc: number;
  mode: 'major' | 'minor';
  label: string;
  labelZh: string;
  relativeLabel: string;
  confidence: number; // 0..100
  useFlats: boolean;
}

export interface ChordSegment {
  barIndex: number;
  /** 0 = full bar or first half, 1 = second half */
  halfIndex: number;
  isHalfBar: boolean;
  symbol: string;
  rootPc: number;
  quality: string;
  bassPc: number;
  roman: string;
  harmonicFunction: 'Tonic' | 'Subdominant' | 'Dominant' | 'Borrowed' | 'N/A';
  functionZh: string;
  confidence: number;
  pitchClasses: number[];
  source: 'annotated' | 'detected';
}

export interface ScaleMatch {
  rootPc: number;
  scale: ScaleDefinition;
  label: string;
  labelZh: string;
  coveragePct: number; // weighted % of melody notes inside scale
  distinctHitCount: number;
  score: number;
  noteNames: string[];
  pitchClasses: number[]; // absolute 0..11 pitch classes in this scale
  outOfScaleNotes: Array<{ pc: number; name: string; bars: number[] }>;
}

export interface PatternInsight {
  name: string;
  romanPattern: string;
  description: string;
  bars: number[];
}

export interface ScoreHarmonyAnalysis {
  key: KeyCandidate;
  alternativeKeys: KeyCandidate[];
  chords: ChordSegment[];
  melodyTrackIndex: number;
  melodyTrackName: string;
  melodyScales: ScaleMatch[];
  allTrackScales: ScaleMatch[];
  usedPitchClasses: number[];
  patterns: PatternInsight[];
  summaryText: string;
  totalAnalyzedNotes: number;
}

function beatWeightQuarters(beat: alphaTab.model.Beat): number {
  let w = beat.duration > 0 ? 4 / beat.duration : 1;
  if (beat.dots === 1) w *= 1.5;
  if (beat.dots === 2) w *= 1.75;
  if (beat.hasTuplet && beat.tupletNumerator > 0 && beat.tupletDenominator > 0) {
    w *= beat.tupletDenominator / beat.tupletNumerator;
  }
  return Math.max(0.0625, w);
}

function pearsonCorrelation(a: number[], b: number[]): number {
  const n = a.length;
  let meanA = 0;
  let meanB = 0;
  for (let i = 0; i < n; i++) {
    meanA += a[i];
    meanB += b[i];
  }
  meanA /= n;
  meanB /= n;
  let num = 0;
  let denA = 0;
  let denB = 0;
  for (let i = 0; i < n; i++) {
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    num += da * db;
    denA += da * da;
    denB += db * db;
  }
  if (denA < 1e-9 || denB < 1e-9) return 0;
  return num / Math.sqrt(denA * denB);
}

function rotateProfile(profile: number[], rootPc: number): number[] {
  const out = new Array<number>(12);
  for (let pc = 0; pc < 12; pc++) {
    const interval = ((pc - rootPc) % 12 + 12) % 12;
    out[pc] = profile[interval];
  }
  return out;
}

function chordToRomanNumeral(
  chordRootPc: number,
  quality: string,
  keyRootPc: number,
  keyMode: 'major' | 'minor'
): {
  roman: string;
  fn: ChordSegment['harmonicFunction'];
  fnZh: string;
} {
  const interval = ((chordRootPc - keyRootPc) % 12 + 12) % 12;
  const isMinorChord = quality === 'm' || quality === 'm7' || quality === 'dim' || quality === 'm7b5';
  const isDim = quality === 'dim' || quality === 'm7b5';
  const suffix =
    quality === '7'
      ? '7'
      : quality === 'maj7'
        ? 'maj7'
        : quality === 'm7'
          ? '7'
          : quality === '5'
            ? '5'
            : isDim
              ? '°'
              : '';

  const majorMap: Record<number, { deg: string; fn: ChordSegment['harmonicFunction']; fnZh: string }> = {
    0: { deg: 'I', fn: 'Tonic', fnZh: '主和弦' },
    1: { deg: 'bII', fn: 'Borrowed', fnZh: '那不勒斯/借用' },
    2: { deg: 'II', fn: 'Subdominant', fnZh: '下属功能' },
    3: { deg: 'bIII', fn: 'Borrowed', fnZh: '调式借用' },
    4: { deg: 'III', fn: 'Tonic', fnZh: '中音/主功能' },
    5: { deg: 'IV', fn: 'Subdominant', fnZh: '下属和弦' },
    6: { deg: '#IV', fn: 'Borrowed', fnZh: '副属/离调' },
    7: { deg: 'V', fn: 'Dominant', fnZh: '属和弦' },
    8: { deg: 'bVI', fn: 'Borrowed', fnZh: '小调借用' },
    9: { deg: 'VI', fn: 'Tonic', fnZh: '关系小主' },
    10: { deg: 'bVII', fn: 'Borrowed', fnZh: '摇滚借用 bVII' },
    11: { deg: 'VII', fn: 'Dominant', fnZh: '导音属功能' },
  };

  const minorMap: Record<number, { deg: string; fn: ChordSegment['harmonicFunction']; fnZh: string }> = {
    0: { deg: 'I', fn: 'Tonic', fnZh: '主和弦' },
    1: { deg: 'bII', fn: 'Borrowed', fnZh: '弗里吉亚借用' },
    2: { deg: 'II', fn: 'Subdominant', fnZh: '下属功能' },
    3: { deg: 'III', fn: 'Tonic', fnZh: '关系大主' },
    4: { deg: '#III', fn: 'Borrowed', fnZh: '离调' },
    5: { deg: 'IV', fn: 'Subdominant', fnZh: '下属和弦' },
    6: { deg: '#IV', fn: 'Borrowed', fnZh: '离调' },
    7: { deg: 'V', fn: 'Dominant', fnZh: '属和弦' },
    8: { deg: 'VI', fn: 'Subdominant', fnZh: '下属代理 VI' },
    9: { deg: '#VI', fn: 'Borrowed', fnZh: '多利亚借用' },
    10: { deg: 'VII', fn: 'Dominant', fnZh: '自然小调下主 VII' },
    11: { deg: '#VII', fn: 'Dominant', fnZh: '和声小调导音' },
  };

  const info = (keyMode === 'major' ? majorMap : minorMap)[interval] ?? {
    deg: '?',
    fn: 'Borrowed' as const,
    fnZh: '离调',
  };

  const baseRoman = isMinorChord ? info.deg.toLowerCase() : info.deg;
  return {
    roman: `${baseRoman}${suffix}`,
    fn: info.fn,
    fnZh: info.fnZh,
  };
}

interface RawNoteOccurrence {
  midi: number;
  pc: number;
  weight: number;
  isDownbeat: boolean;
  trackIndex: number;
  barIndex: number;
  posInBarRatio: number;
}

function matchBestChordFromWeights(
  pcWeights: number[],
  lowestMidi: number,
  useFlats: boolean,
  keyRootPc: number,
  keyMode: 'major' | 'minor'
): {
  symbol: string;
  rootPc: number;
  quality: string;
  bassPc: number;
  confidence: number;
  roman: string;
  fn: ChordSegment['harmonicFunction'];
  fnZh: string;
  pitchClasses: number[];
} | null {
  const totalWeight = pcWeights.reduce((a, b) => a + b, 0);
  if (totalWeight <= 1e-6) return null;

  const activePcs: number[] = [];
  for (let pc = 0; pc < 12; pc++) {
    if (pcWeights[pc] > totalWeight * 0.04) activePcs.push(pc);
  }
  const bassPc = lowestMidi >= 0 ? ((lowestMidi % 12) + 12) % 12 : activePcs[0] ?? 0;

  // Single pitch class -> assume power/root chord
  if (activePcs.length === 1) {
    const r = activePcs[0];
    const rn = chordToRomanNumeral(r, '5', keyRootPc, keyMode);
    return {
      symbol: `${pcToName(r, useFlats)}5`,
      rootPc: r,
      quality: '5',
      bassPc: r,
      confidence: 62,
      roman: rn.roman,
      fn: rn.fn,
      fnZh: rn.fnZh,
      pitchClasses: activePcs,
    };
  }

  const keyDiatonic = new Set(
    (keyMode === 'major' ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10]).map(
      (i) => (keyRootPc + i) % 12
    )
  );

  let bestScore = -Infinity;
  let bestRoot = bassPc;
  let bestTpl = CHORD_TEMPLATES[0];

  for (let root = 0; root < 12; root++) {
    for (const tpl of CHORD_TEMPLATES) {
      const chordSet = new Set(tpl.intervals.map((i) => (root + i) % 12));
      let inChordWeight = 0;
      let outChordWeight = 0;
      let matchedTones = 0;

      for (let pc = 0; pc < 12; pc++) {
        if (chordSet.has(pc)) {
          inChordWeight += pcWeights[pc];
          if (pcWeights[pc] > totalWeight * 0.04) matchedTones++;
        } else {
          outChordWeight += pcWeights[pc];
        }
      }

      // Must contain the root note itself
      if (pcWeights[root] < totalWeight * 0.06) continue;

      // Require 4-note extended chords (maj7/add9/7/m7) to have meaningful presence on their extension tone
      // so passing melody notes don't turn plain triads into spurious add9/maj7 chords
      if (tpl.intervals.length >= 4) {
        const extInterval = tpl.intervals[3];
        const extPc = (root + extInterval) % 12;
        if (pcWeights[extPc] < totalWeight * 0.14) continue;
      }

      const coverage = inChordWeight / totalWeight;
      const completeness = matchedTones / tpl.intervals.length;
      const bassBonus = root === bassPc ? 0.28 : chordSet.has(bassPc) ? 0.04 : -0.14;
      const outPenalty = (outChordWeight / totalWeight) * 0.58;
      const diatonicBonus =
        [...chordSet].every((pc) => keyDiatonic.has(pc)) ? 0.09 : 0;

      // Avoid matching a 2-note power chord when a clear 3rd is present
      const powerPenalty = tpl.isPower && activePcs.length >= 3 ? -0.18 : 0;

      const score =
        coverage * 0.9 +
        completeness * 0.42 +
        bassBonus +
        diatonicBonus +
        tpl.priority +
        powerPenalty -
        outPenalty;

      if (score > bestScore) {
        bestScore = score;
        bestRoot = root;
        bestTpl = tpl;
      }
    }
  }

  const rootName = pcToName(bestRoot, useFlats);
  const chordToneSet = new Set(bestTpl.intervals.map((i) => (bestRoot + i) % 12));
  const slashSuffix =
    bassPc !== bestRoot && chordToneSet.has(bassPc)
      ? `/${pcToName(bassPc, useFlats)}`
      : '';
  const symbol = `${rootName}${bestTpl.quality}${slashSuffix}`;
  const rn = chordToRomanNumeral(bestRoot, bestTpl.quality, keyRootPc, keyMode);
  const confidence = Math.max(35, Math.min(99, Math.round(bestScore * 64)));

  return {
    symbol,
    rootPc: bestRoot,
    quality: bestTpl.quality,
    bassPc,
    confidence,
    roman: rn.roman,
    fn: rn.fn,
    fnZh: rn.fnZh,
    pitchClasses: activePcs,
  };
}

function rankScalesForPitchWeights(
  pcWeights: number[],
  barPresenceByPc: Map<number, Set<number>>,
  key: KeyCandidate
): ScaleMatch[] {
  const totalWeight = pcWeights.reduce((a, b) => a + b, 0);
  if (totalWeight <= 1e-6) return [];

  const activePcs: number[] = [];
  for (let pc = 0; pc < 12; pc++) {
    if (pcWeights[pc] > 0) activePcs.push(pc);
  }

  const matches: ScaleMatch[] = [];

  for (let rootPc = 0; rootPc < 12; rootPc++) {
    for (const scale of SCALE_DEFINITIONS) {
      const scalePcs = scale.intervals.map((i) => (rootPc + i) % 12);
      const scaleSet = new Set(scalePcs);

      let inWeight = 0;
      let distinctHits = 0;
      const outNotes: Array<{ pc: number; name: string; bars: number[] }> = [];

      for (let pc = 0; pc < 12; pc++) {
        if (pcWeights[pc] <= 0) continue;
        if (scaleSet.has(pc)) {
          inWeight += pcWeights[pc];
          distinctHits++;
        } else {
          outNotes.push({
            pc,
            name: pcToName(pc, key.useFlats),
            bars: Array.from(barPresenceByPc.get(pc) ?? []).sort((a, b) => a - b),
          });
        }
      }

      const coverage = inWeight / totalWeight;
      if (coverage < 0.72) continue;

      const rootPresence = pcWeights[rootPc] / totalWeight;
      // Favor scales rooted on the detected song key tonic (or its relative major/minor)
      const relRoot =
        key.mode === 'major' ? (key.rootPc + 9) % 12 : (key.rootPc + 3) % 12;
      const tonicAlignment =
        rootPc === key.rootPc
          ? 0.28
          : rootPc === relRoot
            ? 0.12
            : 0;
      const modeAlignment =
        rootPc === key.rootPc &&
        ((key.mode === 'major' && (scale.id === 'major' || scale.id === 'major-pentatonic')) ||
          (key.mode === 'minor' &&
            (scale.id === 'minor' ||
              scale.id === 'minor-pentatonic' ||
              scale.id === 'blues' ||
              scale.id === 'dorian' ||
              scale.id === 'harmonic-minor')))
          ? 0.14
          : 0;

      // Parsimony bonus: if a 5-note pentatonic covers ~100% of notes, rank it strongly;
      // if 6-7 distinct pitches are used, favor 7-note diatonic/modal scales
      const completeness = distinctHits / scale.intervals.length;
      const sizeFit =
        activePcs.length <= 5 && scale.intervals.length === 5
          ? 0.08
          : activePcs.length >= 6 && scale.intervals.length === 7
            ? 0.08
            : 0;

      const score =
        coverage * 1.15 +
        completeness * 0.25 +
        rootPresence * 0.25 +
        tonicAlignment +
        modeAlignment +
        sizeFit;

      const rootName = pcToName(rootPc, key.useFlats);
      matches.push({
        rootPc,
        scale,
        label: `${rootName} ${scale.nameEn}`,
        labelZh: `${rootName} ${scale.nameZh}`,
        coveragePct: Math.round(coverage * 100),
        distinctHitCount: distinctHits,
        score,
        noteNames: scalePcs.map((pc) => pcToName(pc, key.useFlats)),
        pitchClasses: scalePcs,
        outOfScaleNotes: outNotes,
      });
    }
  }

  matches.sort((a, b) => b.score - a.score);

  // Deduplicate identical scale types / keep top 6 diverse recommendations
  const deduped: ScaleMatch[] = [];
  const seen = new Set<string>();
  for (const m of matches) {
    const k = `${m.rootPc}:${m.scale.id}`;
    if (seen.has(k)) continue;
    seen.add(k);
    deduped.push(m);
    if (deduped.length >= 6) break;
  }
  return deduped;
}

function detectCommonPatterns(chords: ChordSegment[]): PatternInsight[] {
  const cleanRomans = chords
    .filter((c) => c.roman && c.roman !== '?')
    .map((c) => ({
      bar: c.barIndex + 1,
      norm: c.roman.replace(/(maj7|7|5|°)$/g, ''),
    }));

  const signatures: Array<{
    seq: string[];
    name: string;
    romanPattern: string;
    description: string;
  }> = [
    {
      seq: ['i', 'VI', 'III', 'VII'],
      name: '经典小调流行/摇滚四和弦 (Andalusian / Epic Minor)',
      romanPattern: 'i – VI – III – VII',
      description: '极具叙事感与史诗感的小调循环（如 Em–C–G–D），吉他指弹与摇滚最常用框架。',
    },
    {
      seq: ['I', 'V', 'vi', 'IV'],
      name: '黄金四和弦 (Axis Pop Progression)',
      romanPattern: 'I – V – vi – IV',
      description: '流行与民谣吉他最核心的大调和声套路，流畅稳定。',
    },
    {
      seq: ['vi', 'IV', 'I', 'V'],
      name: '小调起手流行进行 (Sensitive Progression)',
      romanPattern: 'vi – IV – I – V',
      description: '以关系小调起手再走向大调主和弦，抒情张力强。',
    },
    {
      seq: ['I', 'vi', 'IV', 'V'],
      name: '50s 经典进行 (Doo-Wop)',
      romanPattern: 'I – vi – IV – V',
      description: '经典大调回旋进行，适合扫弦与分解和弦伴奏。',
    },
    {
      seq: ['ii', 'V', 'I'],
      name: '二五一终止式 (ii–V–I)',
      romanPattern: 'ii – V – I',
      description: '爵士与流行最经典的下属→属→主解决路径。',
    },
    {
      seq: ['i', 'VII', 'VI', 'VII'],
      name: '重摇滚/金属驱动进行 (Aeolian Cadence)',
      romanPattern: 'i – VII – VI – VII',
      description: '强烈推动力的自然小调下行再回升进行（如 Iron Maiden / 经典摇滚 Riff）。',
    },
    {
      seq: ['i', 'iv', 'v'],
      name: '经典小调正三和弦 (Minor Primary)',
      romanPattern: 'i – iv – v',
      description: '最纯粹的自然小调主—下属—属骨架。',
    },
  ];

  const found: PatternInsight[] = [];
  for (const sig of signatures) {
    for (let i = 0; i <= cleanRomans.length - sig.seq.length; i++) {
      let ok = true;
      for (let j = 0; j < sig.seq.length; j++) {
        if (cleanRomans[i + j].norm !== sig.seq[j]) {
          ok = false;
          break;
        }
      }
      if (ok) {
        found.push({
          name: sig.name,
          romanPattern: sig.romanPattern,
          description: sig.description,
          bars: cleanRomans.slice(i, i + sig.seq.length).map((x) => x.bar),
        });
        break;
      }
    }
  }
  return found;
}

/**
 * Automatically chooses the most melodic track (e.g., Lead Guitar / highest mean pitch
 * monophonic line) when user hasn't explicitly targeted a track, or uses targetTrackIndex.
 */
function pickMelodyTrackIndex(score: alphaTab.model.Score, preferredTrackIndex?: number): number {
  if (
    preferredTrackIndex !== undefined &&
    preferredTrackIndex >= 0 &&
    preferredTrackIndex < score.tracks.length &&
    !score.tracks[preferredTrackIndex].staves[0]?.isPercussion
  ) {
    return preferredTrackIndex;
  }

  let bestIdx = 0;
  let bestScore = -Infinity;

  score.tracks.forEach((track, tIdx) => {
    const staff = track.staves[0];
    if (!staff || staff.isPercussion) return;

    let noteCount = 0;
    let pitchSum = 0;
    let singleNoteBeats = 0;
    let totalActiveBeats = 0;

    for (const bar of staff.bars) {
      for (const voice of bar.voices) {
        for (const beat of voice.beats) {
          if (beat.isRest || beat.notes.length === 0) continue;
          totalActiveBeats++;
          if (beat.notes.length === 1) singleNoteBeats++;
          for (const n of beat.notes) {
            if (!n.isDead && Number.isFinite(n.realValue)) {
              noteCount++;
              pitchSum += n.realValue;
            }
          }
        }
      }
    }
    if (noteCount === 0) return;

    const avgPitch = pitchSum / noteCount;
    const monoRatio = totalActiveBeats > 0 ? singleNoteBeats / totalActiveBeats : 0;
    const nameBoost = /lead|melody|solo|vocal|主旋律|主音/i.test(track.name || '') ? 18 : 0;
    const bassPenalty = /bass|贝斯/i.test(track.name || '') || staff.tuning.length <= 4 ? -25 : 0;
    const rank = avgPitch + monoRatio * 14 + nameBoost + bassPenalty;

    if (rank > bestScore) {
      bestScore = rank;
      bestIdx = tIdx;
    }
  });

  return bestIdx;
}

/**
 * Full music theory analyzer: runs automatically on any imported or edited score.
 */
export function analyzeScoreHarmonyAndScales(
  score: alphaTab.model.Score,
  melodyTrackOverride?: number
): ScoreHarmonyAnalysis {
  const allNotes: RawNoteOccurrence[] = [];
  const globalPcWeights = new Array<number>(12).fill(0);
  const globalBarPresence = new Map<number, Set<number>>();
  const firstBarBassWeights = new Array<number>(12).fill(0);
  const lastBarBassWeights = new Array<number>(12).fill(0);

  const barCount = Math.max(1, score.masterBars.length);
  const notesByBar: RawNoteOccurrence[][] = Array.from({ length: barCount }, () => []);
  const annotatedChordByBar = new Map<number, string>();

  score.tracks.forEach((track, tIdx) => {
    const staff = track.staves[0];
    if (!staff || staff.isPercussion) return;

    staff.bars.forEach((bar, bIdx) => {
      if (bIdx >= barCount) return;
      const mb = score.masterBars[bIdx];
      const expectedQ = mb ? (mb.timeSignatureNumerator * 4) / mb.timeSignatureDenominator : 4;

      for (const voice of bar.voices) {
        let accQ = 0;
        for (const beat of voice.beats) {
          const w = beatWeightQuarters(beat);
          const posRatio = expectedQ > 0 ? Math.min(0.999, accQ / expectedQ) : 0;
          if (beat.hasChord && beat.chord?.name && !annotatedChordByBar.has(bIdx)) {
            annotatedChordByBar.set(bIdx, beat.chord.name);
          }

          if (!beat.isRest && !beat.isEmpty) {
            const isDownbeat = accQ < 0.05;
            for (const note of beat.notes) {
              if (note.isDead || !Number.isFinite(note.realValue)) continue;
              const midi = Math.round(note.realValue);
              const pc = ((midi % 12) + 12) % 12;
              const occ: RawNoteOccurrence = {
                midi,
                pc,
                weight: w * (isDownbeat ? 1.25 : 1.0),
                isDownbeat,
                trackIndex: tIdx,
                barIndex: bIdx,
                posInBarRatio: posRatio,
              };
              allNotes.push(occ);
              notesByBar[bIdx].push(occ);
              globalPcWeights[pc] += occ.weight;

              if (!globalBarPresence.has(pc)) globalBarPresence.set(pc, new Set());
              globalBarPresence.get(pc)!.add(bIdx + 1);
            }
          }
          accQ += w;
        }
      }
    });
  });

  // Find lowest bass pitch in first and last non-empty bars for tonic anchoring
  const firstNonEmpty = notesByBar.find((arr) => arr.length > 0);
  const lastNonEmpty = [...notesByBar].reverse().find((arr) => arr.length > 0);
  if (firstNonEmpty) {
    const minMidi = Math.min(...firstNonEmpty.map((n) => n.midi));
    firstBarBassWeights[((minMidi % 12) + 12) % 12] += 1;
    const downbeatNotes = firstNonEmpty.filter((n) => n.isDownbeat);
    if (downbeatNotes.length > 0) {
      const dbMin = Math.min(...downbeatNotes.map((n) => n.midi));
      firstBarBassWeights[((dbMin % 12) + 12) % 12] += 1.5;
    }
  }
  if (lastNonEmpty) {
    const minMidi = Math.min(...lastNonEmpty.map((n) => n.midi));
    lastBarBassWeights[((minMidi % 12) + 12) % 12] += 1;
  }

  // 1. Key Detection (24 major/minor candidates)
  const keyScores: Array<KeyCandidate & { rawScore: number }> = [];
  for (let root = 0; root < 12; root++) {
    for (const mode of ['major', 'minor'] as const) {
      const profile = rotateProfile(mode === 'major' ? MAJOR_PROFILE : MINOR_PROFILE, root);
      const corr = pearsonCorrelation(globalPcWeights, profile);
      const firstAnchor = firstBarBassWeights[root] > 0 ? 0.14 : 0;
      const lastAnchor = lastBarBassWeights[root] > 0 ? 0.1 : 0;
      const thirdPc = (root + (mode === 'major' ? 4 : 3)) % 12;
      const hasThirdInFirst = firstNonEmpty?.some((n) => n.pc === thirdPc) ? 0.05 : 0;

      const rawScore = corr + firstAnchor + lastAnchor + hasThirdInFirst;
      const useFlats =
        mode === 'major' ? FLAT_MAJOR_ROOTS.has(root) : FLAT_MINOR_ROOTS.has(root);
      const rootName = pcToName(root, useFlats);
      const relRoot = mode === 'major' ? (root + 9) % 12 : (root + 3) % 12;
      const relName =
        mode === 'major'
          ? `${pcToName(relRoot, useFlats)}m`
          : `${pcToName(relRoot, useFlats)} 大调`;

      keyScores.push({
        rootPc: root,
        mode,
        label: mode === 'major' ? `${rootName} Major` : `${rootName} Minor`,
        labelZh: mode === 'major' ? `${rootName} 大调` : `${rootName} 小调`,
        relativeLabel: relName,
        confidence: Math.max(20, Math.min(99, Math.round(((corr + 1) / 2) * 85 + (firstAnchor + lastAnchor) * 60))),
        useFlats,
        rawScore,
      });
    }
  }

  keyScores.sort((a, b) => b.rawScore - a.rawScore);
  const topKey: KeyCandidate =
    allNotes.length > 0
      ? keyScores[0]
      : {
          rootPc: 0,
          mode: 'major',
          label: 'C Major',
          labelZh: 'C 大调',
          relativeLabel: 'Am',
          confidence: 0,
          useFlats: false,
        };
  const alternativeKeys = keyScores.slice(1, 4);

  // 2. Bar-by-Bar Harmony / Chord Progression Detection
  const chords: ChordSegment[] = [];
  for (let bIdx = 0; bIdx < barCount; bIdx++) {
    const barNotes = notesByBar[bIdx];
    if (barNotes.length === 0) {
      chords.push({
        barIndex: bIdx,
        halfIndex: 0,
        isHalfBar: false,
        symbol: 'N.C.',
        rootPc: -1,
        quality: '',
        bassPc: -1,
        roman: '-',
        harmonicFunction: 'N/A',
        functionZh: '休止',
        confidence: 0,
        pitchClasses: [],
        source: 'detected',
      });
      continue;
    }

    // Check if splitting bar into 2 halves yields two clearly distinct stronger chords
    const firstHalf = barNotes.filter((n) => n.posInBarRatio < 0.48);
    const secondHalf = barNotes.filter((n) => n.posInBarRatio >= 0.48);

    const buildVec = (arr: RawNoteOccurrence[], melodyIdx: number, hasAccompaniment: boolean) => {
      const vec = new Array<number>(12).fill(0);
      // Anchor bass on downbeat / first-third of the segment so passing bass at beat 4 doesn't override the root
      const earlyNotes = arr.filter((n) => n.isDownbeat);
      const bassPool = earlyNotes.length > 0 ? earlyNotes : arr;
      let minM = Infinity;
      for (const n of bassPool) {
        if (n.midi < minM) minM = n.midi;
      }
      for (const n of arr) {
        // When accompaniment tracks exist, de-weight monophonic high lead passing tones slightly
        const roleScale =
          hasAccompaniment && n.trackIndex === melodyIdx && !n.isDownbeat ? 0.42 : 1.0;
        vec[n.pc] += n.weight * roleScale;
      }
      return { vec, minM: Number.isFinite(minM) ? minM : -1 };
    };

    const melodyIdx = pickMelodyTrackIndex(score, melodyTrackOverride);
    const hasAccomp = barNotes.some((n) => n.trackIndex !== melodyIdx);
    const full = buildVec(barNotes, melodyIdx, hasAccomp);
    const fullMatch = matchBestChordFromWeights(
      full.vec,
      full.minM,
      topKey.useFlats,
      topKey.rootPc,
      topKey.mode
    );

    const h1 = firstHalf.length > 0 ? buildVec(firstHalf, melodyIdx, hasAccomp) : null;
    const h2 = secondHalf.length > 0 ? buildVec(secondHalf, melodyIdx, hasAccomp) : null;
    const m1 =
      h1 && firstHalf.length >= 2
        ? matchBestChordFromWeights(h1.vec, h1.minM, topKey.useFlats, topKey.rootPc, topKey.mode)
        : null;
    const m2 =
      h2 && secondHalf.length >= 2
        ? matchBestChordFromWeights(h2.vec, h2.minM, topKey.useFlats, topKey.rootPc, topKey.mode)
        : null;

    // Split bar into two chord changes only when both halves are confident, have distinct roots,
    // and improve clarity significantly over a single bar chord
    const shouldSplit =
      !annotatedChordByBar.has(bIdx) &&
      m1 !== null &&
      m2 !== null &&
      fullMatch !== null &&
      m1.rootPc !== m2.rootPc &&
      m1.confidence >= 66 &&
      m2.confidence >= 66 &&
      (m1.confidence + m2.confidence) / 2 > fullMatch.confidence + 7;

    if (shouldSplit && m1 && m2) {
      chords.push({
        barIndex: bIdx,
        halfIndex: 0,
        isHalfBar: true,
        symbol: m1.symbol,
        rootPc: m1.rootPc,
        quality: m1.quality,
        bassPc: m1.bassPc,
        roman: m1.roman,
        harmonicFunction: m1.fn,
        functionZh: m1.fnZh,
        confidence: m1.confidence,
        pitchClasses: m1.pitchClasses,
        source: 'detected',
      });
      chords.push({
        barIndex: bIdx,
        halfIndex: 1,
        isHalfBar: true,
        symbol: m2.symbol,
        rootPc: m2.rootPc,
        quality: m2.quality,
        bassPc: m2.bassPc,
        roman: m2.roman,
        harmonicFunction: m2.fn,
        functionZh: m2.fnZh,
        confidence: m2.confidence,
        pitchClasses: m2.pitchClasses,
        source: 'detected',
      });
    } else if (fullMatch) {
      const annotated = annotatedChordByBar.get(bIdx);
      chords.push({
        barIndex: bIdx,
        halfIndex: 0,
        isHalfBar: false,
        symbol: annotated || fullMatch.symbol,
        rootPc: fullMatch.rootPc,
        quality: fullMatch.quality,
        bassPc: fullMatch.bassPc,
        roman: fullMatch.roman,
        harmonicFunction: fullMatch.fn,
        functionZh: fullMatch.fnZh,
        confidence: annotated ? 100 : fullMatch.confidence,
        pitchClasses: fullMatch.pitchClasses,
        source: annotated ? 'annotated' : 'detected',
      });
    }
  }

  // 3. Melody Track Scale Analysis + Full-Song Scale Analysis
  const melodyTrackIndex = pickMelodyTrackIndex(score, melodyTrackOverride);
  const melodyTrackName = score.tracks[melodyTrackIndex]?.name || `Track ${melodyTrackIndex + 1}`;

  const melodyPcWeights = new Array<number>(12).fill(0);
  const melodyBarPresence = new Map<number, Set<number>>();
  for (const n of allNotes) {
    if (n.trackIndex !== melodyTrackIndex) continue;
    melodyPcWeights[n.pc] += n.weight;
    if (!melodyBarPresence.has(n.pc)) melodyBarPresence.set(n.pc, new Set());
    melodyBarPresence.get(n.pc)!.add(n.barIndex + 1);
  }

  const allTrackScales = rankScalesForPitchWeights(globalPcWeights, globalBarPresence, topKey);
  const melodyScales =
    melodyPcWeights.some((w) => w > 0)
      ? rankScalesForPitchWeights(melodyPcWeights, melodyBarPresence, topKey)
      : allTrackScales;

  const usedPitchClasses: number[] = [];
  for (let pc = 0; pc < 12; pc++) {
    if (globalPcWeights[pc] > 0) usedPitchClasses.push(pc);
  }

  const patterns = detectCommonPatterns(chords);

  // Build concise human-readable Chinese music theory summary
  const topScale = melodyScales[0] ?? allTrackScales[0];
  const uniqueProgression = chords
    .filter((c) => c.symbol !== 'N.C.')
    .slice(0, 8)
    .map((c) => c.symbol)
    .join(' → ');

  const summaryText =
    allNotes.length === 0
      ? '当前曲谱暂无音符，录入音符或导入吉他谱后将自动分析和声与音阶。'
      : `判定主调为 ${topKey.labelZh}（关系调 ${topKey.relativeLabel}，置信度 ${topKey.confidence}%）。` +
        (topScale
          ? `「${melodyTrackName}」旋律最贴合 ${topScale.labelZh}（音阶内覆盖率 ${topScale.coveragePct}%）。`
          : '') +
        (uniqueProgression ? ` 核心和声走向：${uniqueProgression}。` : '');

  return {
    key: topKey,
    alternativeKeys,
    chords,
    melodyTrackIndex,
    melodyTrackName,
    melodyScales,
    allTrackScales,
    usedPitchClasses,
    patterns,
    summaryText,
    totalAnalyzedNotes: allNotes.length,
  };
}

export interface ScoreTheoryOverlayOptions {
  showChords: boolean;
  showRoman: boolean;
  showScales: boolean;
  perBarChordScales?: boolean;
}

/**
 * Determine the recommended guitar chord-scale label for a single chord segment within the song key.
 */
function inferChordScaleLabel(
  seg: ChordSegment,
  key: KeyCandidate,
  topMelodyScale: ScaleMatch | undefined
): string {
  if (seg.rootPc < 0) return '';
  const rootName = pcToName(seg.rootPc, key.useFlats);
  // If chord is diatonic to the song key, prefer the main melody/key scale on tonic or modal mode name
  if (seg.harmonicFunction !== 'Borrowed') {
    if (topMelodyScale) return topMelodyScale.labelZh;
    return `${pcToName(key.rootPc, key.useFlats)} ${key.mode === 'major' ? '自然大调' : '自然小调'}`;
  }
  // Borrowed / out-of-key chord -> suggest chord-specific guitar scale
  if (seg.quality === '7') return `${rootName} 混合利底亚`;
  if (seg.quality === 'm' || seg.quality === 'm7') return `${rootName} 多利亚`;
  if (seg.quality === 'dim' || seg.quality === 'm7b5') return `${rootName} 洛克里亚`;
  return `${rootName} 利底亚`;
}

/**
 * Non-destructively annotates a cloned Score with detected chord symbols and scale markings
 * directly onto the sheet music beats so they render natively in alphaTab and export to PDF.
 */
export function applyTheoryAnnotationsToScore(
  sourceScore: alphaTab.model.Score,
  analysis: ScoreHarmonyAnalysis,
  options: ScoreTheoryOverlayOptions,
  cloneFn: (s: alphaTab.model.Score) => alphaTab.model.Score,
  finishFn: (s: alphaTab.model.Score) => alphaTab.model.Score
): alphaTab.model.Score {
  if (
    (!options.showChords && !options.showScales) ||
    analysis.totalAnalyzedNotes === 0
  ) {
    return sourceScore;
  }

  const annotated = cloneFn(sourceScore);
  const topScale = analysis.melodyScales[0] ?? analysis.allTrackScales[0];
  const secondaryScale = analysis.melodyScales.find(
    (s) => topScale && s.scale.id !== topScale.scale.id && s.coveragePct >= 90
  );

  // Group chord segments by bar index
  const segsByBar = new Map<number, ChordSegment[]>();
  for (const seg of analysis.chords) {
    if (seg.symbol === 'N.C.') continue;
    const arr = segsByBar.get(seg.barIndex) ?? [];
    arr.push(seg);
    segsByBar.set(seg.barIndex, arr);
  }

  // Apply to every pitched track so whichever track the user views shows chords & scales on the sheet
  for (const track of annotated.tracks) {
    const staff = track.staves[0];
    if (!staff || staff.isPercussion) continue;

    let lastChordLabel = '';
    let lastScaleText = '';

    staff.bars.forEach((bar, barIdx) => {
      const voice = bar.voices[0];
      if (!voice || voice.beats.length === 0) return;

      const mb = annotated.masterBars[barIdx];
      const isSectionBoundary = barIdx === 0 || Boolean(mb?.section?.text);
      const barSegs = segsByBar.get(barIdx) ?? [];

      // 1. Place Chord Symbols above exact beats
      if (options.showChords && barSegs.length > 0) {
        for (const seg of barSegs) {
          let targetBeatIdx = 0;
          if (seg.isHalfBar && seg.halfIndex === 1 && voice.beats.length > 1) {
            targetBeatIdx = Math.floor(voice.beats.length / 2);
          }
          const beat = voice.beats[targetBeatIdx];
          if (!beat) continue;

          // Respect existing author chord annotation
          if (beat.hasChord && beat.chord?.name) {
            lastChordLabel = beat.chord.name;
            continue;
          }

          const chordLabel =
            options.showRoman && seg.roman && seg.roman !== '-'
              ? `${seg.symbol} (${seg.roman})`
              : seg.symbol;

          // Show on chord change or section start (clean published-tab feel)
          if (chordLabel !== lastChordLabel || isSectionBoundary || seg.isHalfBar) {
            const chordId = `tf_auto_${seg.symbol}_${seg.roman}`.replace(/[^a-zA-Z0-9_]/g, '_');
            if (!staff.hasChord(chordId)) {
              const chord = new alphaTab.model.Chord();
              chord.name = chordLabel;
              chord.showName = true;
              chord.showDiagram = false;
              chord.showFingering = false;
              staff.addChord(chordId, chord);
            }
            beat.chordId = chordId;
            lastChordLabel = chordLabel;
          }
        }
      }

      // 2. Place Scale Markings directly above corresponding bar/section positions
      if (options.showScales && topScale) {
        const firstBeat = voice.beats[0];
        if (!firstBeat) return;

        // Avoid overwriting user custom lyrics/text
        if (firstBeat.text && firstBeat.text.trim().length > 0) return;

        const mainSeg = barSegs[0];
        if (barIdx === 0) {
          firstBeat.text = `音阶: ${topScale.labelZh} (${topScale.noteNames.join(' ')})`;
          lastScaleText = topScale.labelZh;
        } else if (mainSeg && mainSeg.harmonicFunction === 'Borrowed') {
          const borrowedScale = inferChordScaleLabel(mainSeg, analysis.key, topScale);
          if (borrowedScale && borrowedScale !== lastScaleText) {
            firstBeat.text = `↳ ${borrowedScale}`;
            lastScaleText = borrowedScale;
          }
        } else if (isSectionBoundary) {
          firstBeat.text = `音阶: ${topScale.labelZh}`;
          lastScaleText = topScale.labelZh;
        } else if (options.perBarChordScales && mainSeg) {
          const barScale = inferChordScaleLabel(mainSeg, analysis.key, topScale);
          if (barScale && barScale !== lastScaleText) {
            firstBeat.text = `↳ ${barScale}`;
            lastScaleText = barScale;
          }
        }
      }
    });
  }

  return finishFn(annotated);
}
