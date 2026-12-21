import * as alphaTab from '@coderline/alphatab';
import {
  ChordPreset,
  InstrumentPreset,
  TUNING_PRESETS,
} from '../music/guitarTheory';
import { QuantizedBar } from '../audio/audioToTab';
import { exportScoreToGp5 } from './gp5Exporter';

export interface EditorCursor {
  trackIndex: number;
  barIndex: number;
  voiceIndex: number;
  beatIndex: number;
  /** 1 = thinnest/highest string (top tab line), N = thickest/lowest string (bottom tab line) */
  guitarString: number;
}

export interface ScoreMetadataPatch {
  title?: string;
  subtitle?: string;
  artist?: string;
  album?: string;
  words?: string;
  music?: string;
  tempo?: number;
}

export interface BarCapacityInfo {
  filledQuarters: number;
  expectedQuarters: number;
  status: 'exact' | 'under' | 'over';
}

export interface CopiedBeatData {
  duration: alphaTab.model.Duration;
  dots: number;
  tupletNumerator: number;
  tupletDenominator: number;
  isRest: boolean;
  isPalmMute: boolean;
  isLetRing: boolean;
  brushType: alphaTab.model.BrushType;
  notes: Array<{
    string: number;
    fret: number;
    isDead: boolean;
    isGhost: boolean;
    isTieDestination: boolean;
    isHammerPullOrigin: boolean;
    slideOutType: alphaTab.model.SlideOutType;
    harmonicType: alphaTab.model.HarmonicType;
    vibrato: alphaTab.model.VibratoType;
    accentuated: alphaTab.model.AccentuationType;
    dynamics: alphaTab.model.DynamicValue;
    bendPoints: Array<{ offset: number; value: number }>;
  }>;
}

const DEFAULT_SETTINGS = new alphaTab.Settings();

/** Convert guitarist string number (1 = top/highest) to alphaTab Note.string (1 = bottom/lowest). */
export function guitarStringToAlphaTabString(
  guitarString: number,
  stringCount: number
): number {
  const clamped = Math.max(1, Math.min(stringCount, guitarString));
  return stringCount - clamped + 1;
}

/** Convert alphaTab Note.string (1 = bottom/lowest) to guitarist string number (1 = top/highest). */
export function alphaTabStringToGuitarString(
  alphaTabString: number,
  stringCount: number
): number {
  const clamped = Math.max(1, Math.min(stringCount, alphaTabString));
  return stringCount - clamped + 1;
}

export function getTrackStringCount(
  score: alphaTab.model.Score,
  trackIndex: number
): number {
  const staff = score.tracks[trackIndex]?.staves[0];
  if (!staff || staff.tuning.length === 0) return 6;
  return staff.tuning.length;
}

export function reindexScoreGraph(score: alphaTab.model.Score): void {
  for (let i = 0; i < score.masterBars.length; i++) {
    const mb = score.masterBars[i];
    mb.score = score;
    mb.index = i;
    mb.previousMasterBar = i > 0 ? score.masterBars[i - 1] : null;
    mb.nextMasterBar = i + 1 < score.masterBars.length ? score.masterBars[i + 1] : null;
  }
  score.rebuildRepeatGroups();

  for (let t = 0; t < score.tracks.length; t++) {
    const track = score.tracks[t];
    track.score = score;
    track.index = t;
    for (let s = 0; s < track.staves.length; s++) {
      const staff = track.staves[s];
      staff.track = track;
      staff.index = s;
      for (let b = 0; b < staff.bars.length; b++) {
        const bar = staff.bars[b];
        bar.staff = staff;
        bar.index = b;
        bar.previousBar = b > 0 ? staff.bars[b - 1] : null;
        bar.nextBar = b + 1 < staff.bars.length ? staff.bars[b + 1] : null;
        for (let v = 0; v < bar.voices.length; v++) {
          const voice = bar.voices[v];
          voice.bar = bar;
          voice.index = v;
          for (let bt = 0; bt < voice.beats.length; bt++) {
            const beat = voice.beats[bt];
            beat.voice = voice;
            beat.index = bt;
          }
        }
      }
    }
  }
}

export function finishScore(score: alphaTab.model.Score): alphaTab.model.Score {
  reindexScoreGraph(score);
  score.finish(DEFAULT_SETTINGS);
  return score;
}

/**
 * Lossless binary snapshot via alphaTab's native GP7 serializer.
 * Used both for Undo/Redo history snapshots and native .gp file saving.
 */
export function exportScoreToGp(score: alphaTab.model.Score): Uint8Array {
  const exporter = new alphaTab.exporter.Gp7Exporter();
  return exporter.export(score, DEFAULT_SETTINGS);
}

export function exportScoreToGp5Bytes(score: alphaTab.model.Score): Uint8Array {
  return exportScoreToGp5(score);
}

export function exportScoreToMidi(score: alphaTab.model.Score): Uint8Array {
  const midiFile = new alphaTab.midi.MidiFile();
  const handler = new alphaTab.midi.AlphaSynthMidiFileHandler(midiFile, true);
  const generator = new alphaTab.midi.MidiFileGenerator(score, DEFAULT_SETTINGS, handler);
  generator.generate();
  return midiFile.toBinary();
}

export function exportScoreToAlphaTex(score: alphaTab.model.Score): string {
  const exporter = new alphaTab.exporter.AlphaTexExporter();
  return exporter.exportToString(score, DEFAULT_SETTINGS);
}

export function cloneScore(score: alphaTab.model.Score): alphaTab.model.Score {
  const bytes = exportScoreToGp(score);
  return alphaTab.importer.ScoreLoader.loadScoreFromBytes(bytes, DEFAULT_SETTINGS);
}

/**
 * Loads any supported guitar score format:
 * .gp (GP7/GP8), .gpx (GP6), .gp5, .gp4, .gp3, .xml / .musicxml / .mxl, .cap, .tex
 */
export function loadScoreFromBytes(
  bytes: Uint8Array,
  fileName?: string
): alphaTab.model.Score {
  const lower = (fileName || '').toLowerCase();
  if (lower.endsWith('.tex') || lower.endsWith('.alphatex')) {
    const text = new TextDecoder('utf-8').decode(bytes);
    return alphaTab.importer.ScoreLoader.loadAlphaTex(text, DEFAULT_SETTINGS);
  }
  return alphaTab.importer.ScoreLoader.loadScoreFromBytes(bytes, DEFAULT_SETTINGS);
}

/**
 * Creates a clean blank 4-bar Guitar Pro score ready for immediate keyboard tabbing.
 */
export function createBlankScore(options?: {
  title?: string;
  artist?: string;
  tempo?: number;
  timeSigNumerator?: number;
  timeSigDenominator?: number;
  barCount?: number;
}): alphaTab.model.Score {
  const title = options?.title || '未命名曲谱';
  const artist = options?.artist || 'TabForge Studio';
  const tempo = options?.tempo || 120;
  const num = options?.timeSigNumerator || 4;
  const den = options?.timeSigDenominator || 4;
  const bars = options?.barCount || 4;

  const barParts: string[] = [];
  for (let i = 0; i < bars; i++) {
    const rests = Array.from({ length: num }, () => `r.${den}`).join(' ');
    barParts.push(rests);
  }

  const tex = [
    `\\title "${title.replace(/"/g, "'")}"`,
    `\\artist "${artist.replace(/"/g, "'")}"`,
    `\\tempo ${tempo}`,
    `\\track "钢弦吉他" "Gtr"`,
    `\\instrument acousticguitarsteel`,
    `\\tuning E4 B3 G3 D3 A2 E2`,
    `\\ts ${num} ${den}`,
    `.`,
    barParts.join(' | '),
  ].join('\n');

  return alphaTab.importer.ScoreLoader.loadAlphaTex(tex, DEFAULT_SETTINGS);
}

/**
 * Built-in starter demo song (multi-track: Acoustic Guitar + Electric Lead + Bass)
 * so the user can immediately test playback, practice mode, fretboard sync, and editing.
 */
export function createDemoScore(): alphaTab.model.Score {
  const tex = `
\\title "Sunset Arpeggio"
\\subtitle "TabForge Studio 示范曲谱 — 点击任意音符或按数字键立即编辑"
\\artist "TabForge Studio"
\\tempo 108

\\track ("Acoustic Rhythm" "Ac.Gtr")
\\instrument acousticguitarsteel
\\tuning (E4 B3 G3 D3 A2 E2)
\\ts (4 4)
\\section "Intro"
0.6.8 2.5.8 2.4.8 0.3.8 0.2.8 0.3.8 2.4.8 2.5.8 |
3.5.8 2.4.8 0.3.8 1.2.8 0.1.8 1.2.8 0.3.8 2.4.8 |
3.6.8 2.5.8 0.4.8 0.3.8 0.2.8 3.1.8 0.2.8 0.3.8 |
0.4.8 2.3.8 3.2.8 2.1.8 3.2.8 2.3.8 0.4.8 2.3.8 |
\\section "Main Riff"
\\ro
(0.6 2.5 2.4).4 0.6{pm}.8 0.6{pm}.8 (3.6 5.5 5.4).4 (2.6 4.5 4.4).4 |
(0.5 2.4 2.3).4 0.5{pm}.8 0.5{pm}.8 (3.5 5.4 5.3).4 (2.5 4.4 4.3).4 |
(3.6 2.5 0.4).4 0.3.8 0.2.8 (0.4 2.3 3.2).4 2.1.8 3.1.8 |
\\rc 2 (0.6 2.5 2.4).2 7.4{nh}.8 12.3{nh}.8 12.2{nh}.4

\\track ("Lead Guitar" "Lead")
\\instrument electricguitarclean
\\tuning (E4 B3 G3 D3 A2 E2)
r.1 |
r.1 |
r.1 |
r.2 7.3.8 9.3.8 7.2.8 8.2.8 |
12.1.4 10.1{h}.8 12.1.8 8.2{v}.4 7.2.4 |
8.2{sl}.8 10.2.8 8.2.8 7.2.8 9.3{v}.4 7.3.4 |
7.2.8 8.2.8 10.2{b (0 4 4)}.4 8.2.8 7.2.8 9.3.4 |
7.3{v}.2 9.4{v}.2

\\track ("Finger Bass" "Bass")
\\instrument electricbassfinger
\\tuning (G2 D2 A1 E1)
0.4.2 0.4.4 2.4.4 |
3.3.2 3.3.4 2.3.4 |
3.4.2 3.4.4 2.4.4 |
0.3.2 0.3.4 2.3.4 |
0.4.4 0.4.8 0.4.8 3.4.4 2.4.4 |
0.3.4 0.3.8 0.3.8 3.3.4 2.3.4 |
3.4.2 0.3.2 |
0.4.1
`;
  return alphaTab.importer.ScoreLoader.loadAlphaTex(tex, DEFAULT_SETTINGS);
}

export function clampCursor(
  score: alphaTab.model.Score,
  cursor: EditorCursor
): EditorCursor {
  const trackIndex = Math.max(0, Math.min(score.tracks.length - 1, cursor.trackIndex));
  const staff = score.tracks[trackIndex]?.staves[0];
  const barCount = staff?.bars.length ?? 1;
  const barIndex = Math.max(0, Math.min(barCount - 1, cursor.barIndex));
  const bar = staff?.bars[barIndex];
  const voiceIndex = Math.max(0, Math.min((bar?.voices.length ?? 1) - 1, cursor.voiceIndex));
  const voice = bar?.voices[voiceIndex];
  const beatCount = Math.max(1, voice?.beats.length ?? 1);
  const beatIndex = Math.max(0, Math.min(beatCount - 1, cursor.beatIndex));
  const stringCount = getTrackStringCount(score, trackIndex);
  const guitarString = Math.max(1, Math.min(stringCount, cursor.guitarString));
  return { trackIndex, barIndex, voiceIndex, beatIndex, guitarString };
}

export function getBeatAtCursor(
  score: alphaTab.model.Score,
  cursor: EditorCursor
): alphaTab.model.Beat | null {
  const c = clampCursor(score, cursor);
  const bar = score.tracks[c.trackIndex]?.staves[0]?.bars[c.barIndex];
  const voice = bar?.voices[c.voiceIndex];
  return voice?.beats[c.beatIndex] ?? null;
}

export function getNoteAtCursor(
  score: alphaTab.model.Score,
  cursor: EditorCursor
): alphaTab.model.Note | null {
  const beat = getBeatAtCursor(score, cursor);
  if (!beat) return null;
  const strCount = getTrackStringCount(score, cursor.trackIndex);
  const alphaStr = guitarStringToAlphaTabString(cursor.guitarString, strCount);
  return beat.notes.find((n) => n.string === alphaStr) ?? null;
}

export function computeBarCapacity(
  score: alphaTab.model.Score,
  trackIndex: number,
  barIndex: number,
  voiceIndex = 0
): BarCapacityInfo {
  const mb = score.masterBars[barIndex];
  const expectedQuarters = mb
    ? (mb.timeSignatureNumerator * 4) / mb.timeSignatureDenominator
    : 4;
  const bar = score.tracks[trackIndex]?.staves[0]?.bars[barIndex];
  const voice = bar?.voices[voiceIndex];
  if (!voice) {
    return { filledQuarters: 0, expectedQuarters, status: 'under' };
  }
  let filled = 0;
  for (const beat of voice.beats) {
    if (beat.isEmpty) continue;
    let base = beat.duration > 0 ? 4 / beat.duration : 4;
    if (beat.dots === 1) base *= 1.5;
    if (beat.dots === 2) base *= 1.75;
    if (beat.hasTuplet && beat.tupletNumerator > 0 && beat.tupletDenominator > 0) {
      base *= beat.tupletDenominator / beat.tupletNumerator;
    }
    filled += base;
  }
  const eps = 0.01;
  const status =
    Math.abs(filled - expectedQuarters) <= eps
      ? 'exact'
      : filled < expectedQuarters
        ? 'under'
        : 'over';
  return {
    filledQuarters: Number(filled.toFixed(3)),
    expectedQuarters: Number(expectedQuarters.toFixed(3)),
    status,
  };
}

function createEmptyRestBeat(
  duration: alphaTab.model.Duration = alphaTab.model.Duration.Quarter
): alphaTab.model.Beat {
  const beat = new alphaTab.model.Beat();
  beat.duration = duration;
  beat.isEmpty = false;
  return beat;
}

/**
 * Set or update the fret number on the current cursor string & beat.
 */
export function setNoteFret(
  score: alphaTab.model.Score,
  cursor: EditorCursor,
  fret: number
): alphaTab.model.Score {
  const next = cloneScore(score);
  const c = clampCursor(next, cursor);
  const beat = getBeatAtCursor(next, c);
  if (!beat) return next;

  const strCount = getTrackStringCount(next, c.trackIndex);
  const alphaStr = guitarStringToAlphaTabString(c.guitarString, strCount);
  const clampedFret = Math.max(0, Math.min(24, fret));

  beat.isEmpty = false;
  let note = beat.notes.find((n) => n.string === alphaStr);
  if (!note) {
    note = new alphaTab.model.Note();
    note.string = alphaStr;
    note.fret = clampedFret;
    note.dynamics = alphaTab.model.DynamicValue.F;
    beat.addNote(note);
  } else {
    note.fret = clampedFret;
    note.isDead = false;
  }

  return finishScore(next);
}

export function deleteNoteAtCursor(
  score: alphaTab.model.Score,
  cursor: EditorCursor
): alphaTab.model.Score {
  const next = cloneScore(score);
  const c = clampCursor(next, cursor);
  const beat = getBeatAtCursor(next, c);
  if (!beat) return next;

  const strCount = getTrackStringCount(next, c.trackIndex);
  const alphaStr = guitarStringToAlphaTabString(c.guitarString, strCount);
  const note = beat.notes.find((n) => n.string === alphaStr);
  if (note) {
    beat.removeNote(note);
  }
  return finishScore(next);
}

export function toggleRestAtCursor(
  score: alphaTab.model.Score,
  cursor: EditorCursor
): alphaTab.model.Score {
  const next = cloneScore(score);
  const beat = getBeatAtCursor(next, cursor);
  if (!beat) return next;
  for (const n of [...beat.notes]) {
    beat.removeNote(n);
  }
  beat.isEmpty = false;
  return finishScore(next);
}

export function setBeatDuration(
  score: alphaTab.model.Score,
  cursor: EditorCursor,
  duration: alphaTab.model.Duration
): alphaTab.model.Score {
  const next = cloneScore(score);
  const beat = getBeatAtCursor(next, cursor);
  if (!beat) return next;
  beat.duration = duration;
  return finishScore(next);
}

export function stepBeatDuration(
  score: alphaTab.model.Score,
  cursor: EditorCursor,
  direction: 'shorter' | 'longer'
): alphaTab.model.Score {
  const order = [
    alphaTab.model.Duration.Whole,
    alphaTab.model.Duration.Half,
    alphaTab.model.Duration.Quarter,
    alphaTab.model.Duration.Eighth,
    alphaTab.model.Duration.Sixteenth,
    alphaTab.model.Duration.ThirtySecond,
  ];
  const beat = getBeatAtCursor(score, cursor);
  if (!beat) return score;
  const idx = order.indexOf(beat.duration);
  const safeIdx = idx < 0 ? 2 : idx;
  const targetIdx =
    direction === 'shorter'
      ? Math.min(order.length - 1, safeIdx + 1)
      : Math.max(0, safeIdx - 1);
  if (targetIdx === safeIdx) return score;
  return setBeatDuration(score, cursor, order[targetIdx]);
}

export function cycleBeatDots(
  score: alphaTab.model.Score,
  cursor: EditorCursor
): alphaTab.model.Score {
  const next = cloneScore(score);
  const beat = getBeatAtCursor(next, cursor);
  if (!beat) return next;
  beat.dots = (beat.dots + 1) % 3;
  return finishScore(next);
}

export function toggleTriplet(
  score: alphaTab.model.Score,
  cursor: EditorCursor
): alphaTab.model.Score {
  const next = cloneScore(score);
  const beat = getBeatAtCursor(next, cursor);
  if (!beat) return next;
  if (beat.tupletNumerator === 3 && beat.tupletDenominator === 2) {
    beat.tupletNumerator = 1;
    beat.tupletDenominator = 1;
  } else {
    beat.tupletNumerator = 3;
    beat.tupletDenominator = 2;
  }
  return finishScore(next);
}

export function mutateNoteAtCursor(
  score: alphaTab.model.Score,
  cursor: EditorCursor,
  mutator: (note: alphaTab.model.Note, beat: alphaTab.model.Beat) => void,
  createIfMissing = false
): alphaTab.model.Score {
  const next = cloneScore(score);
  const c = clampCursor(next, cursor);
  const beat = getBeatAtCursor(next, c);
  if (!beat) return next;
  const strCount = getTrackStringCount(next, c.trackIndex);
  const alphaStr = guitarStringToAlphaTabString(c.guitarString, strCount);
  let note = beat.notes.find((n) => n.string === alphaStr);
  if (!note) {
    if (!createIfMissing) {
      // If cursor string has no note, try mutating the first note in the beat for convenience
      note = beat.notes[0];
      if (!note) return next;
    } else {
      note = new alphaTab.model.Note();
      note.string = alphaStr;
      note.fret = 0;
      beat.addNote(note);
    }
  }
  mutator(note, beat);
  return finishScore(next);
}

export function toggleTie(score: alphaTab.model.Score, cursor: EditorCursor): alphaTab.model.Score {
  return mutateNoteAtCursor(score, cursor, (note) => {
    note.isTieDestination = !note.isTieDestination;
  });
}

export function toggleDeadNote(
  score: alphaTab.model.Score,
  cursor: EditorCursor
): alphaTab.model.Score {
  return mutateNoteAtCursor(
    score,
    cursor,
    (note) => {
      note.isDead = !note.isDead;
    },
    true
  );
}

export function toggleGhostNote(
  score: alphaTab.model.Score,
  cursor: EditorCursor
): alphaTab.model.Score {
  return mutateNoteAtCursor(score, cursor, (note) => {
    note.isGhost = !note.isGhost;
  });
}

export function toggleHammerPull(
  score: alphaTab.model.Score,
  cursor: EditorCursor
): alphaTab.model.Score {
  return mutateNoteAtCursor(score, cursor, (note) => {
    note.isHammerPullOrigin = !note.isHammerPullOrigin;
  });
}

export function cycleSlide(
  score: alphaTab.model.Score,
  cursor: EditorCursor
): alphaTab.model.Score {
  const order = [
    alphaTab.model.SlideOutType.None,
    alphaTab.model.SlideOutType.Legato,
    alphaTab.model.SlideOutType.Shift,
    alphaTab.model.SlideOutType.OutUp,
    alphaTab.model.SlideOutType.OutDown,
  ];
  return mutateNoteAtCursor(score, cursor, (note) => {
    const idx = order.indexOf(note.slideOutType);
    note.slideOutType = order[(idx + 1) % order.length];
  });
}

export function cycleBend(
  score: alphaTab.model.Score,
  cursor: EditorCursor
): alphaTab.model.Score {
  return mutateNoteAtCursor(score, cursor, (note) => {
    const curVal = note.maxBendPoint?.value ?? 0;
    const pts = note.bendPoints ?? [];
    // Cycle: None -> Half (2) -> Full (4) -> Full Bend & Release -> None
    if (!note.hasBend || curVal === 0) {
      note.bendType = alphaTab.model.BendType.Bend;
      note.bendPoints = [
        new alphaTab.model.BendPoint(0, 0),
        new alphaTab.model.BendPoint(30, 2),
        new alphaTab.model.BendPoint(60, 2),
      ];
    } else if (curVal <= 2) {
      note.bendType = alphaTab.model.BendType.Bend;
      note.bendPoints = [
        new alphaTab.model.BendPoint(0, 0),
        new alphaTab.model.BendPoint(30, 4),
        new alphaTab.model.BendPoint(60, 4),
      ];
    } else if (pts.length <= 3 && note.bendType !== alphaTab.model.BendType.BendRelease) {
      note.bendType = alphaTab.model.BendType.BendRelease;
      note.bendPoints = [
        new alphaTab.model.BendPoint(0, 0),
        new alphaTab.model.BendPoint(20, 4),
        new alphaTab.model.BendPoint(40, 4),
        new alphaTab.model.BendPoint(60, 0),
      ];
    } else {
      note.bendType = alphaTab.model.BendType.None;
      note.bendPoints = [];
    }
  });
}

export function togglePalmMute(
  score: alphaTab.model.Score,
  cursor: EditorCursor
): alphaTab.model.Score {
  const next = cloneScore(score);
  const beat = getBeatAtCursor(next, cursor);
  if (!beat || beat.notes.length === 0) return next;
  const anyPm = beat.notes.some((n) => n.isPalmMute);
  for (const n of beat.notes) {
    n.isPalmMute = !anyPm;
  }
  return finishScore(next);
}

export function toggleLetRing(
  score: alphaTab.model.Score,
  cursor: EditorCursor
): alphaTab.model.Score {
  const next = cloneScore(score);
  const beat = getBeatAtCursor(next, cursor);
  if (!beat || beat.notes.length === 0) return next;
  const anyLr = beat.notes.some((n) => n.isLetRing);
  for (const n of beat.notes) {
    n.isLetRing = !anyLr;
  }
  return finishScore(next);
}

export function toggleVibrato(
  score: alphaTab.model.Score,
  cursor: EditorCursor
): alphaTab.model.Score {
  return mutateNoteAtCursor(score, cursor, (note) => {
    note.vibrato =
      note.vibrato === alphaTab.model.VibratoType.None
        ? alphaTab.model.VibratoType.Slight
        : note.vibrato === alphaTab.model.VibratoType.Slight
          ? alphaTab.model.VibratoType.Wide
          : alphaTab.model.VibratoType.None;
  });
}

export function cycleHarmonic(
  score: alphaTab.model.Score,
  cursor: EditorCursor
): alphaTab.model.Score {
  const order = [
    alphaTab.model.HarmonicType.None,
    alphaTab.model.HarmonicType.Natural,
    alphaTab.model.HarmonicType.Artificial,
    alphaTab.model.HarmonicType.Pinch,
  ];
  return mutateNoteAtCursor(score, cursor, (note) => {
    const idx = order.indexOf(note.harmonicType);
    note.harmonicType = order[(idx + 1) % order.length];
  });
}

export function cycleAccent(
  score: alphaTab.model.Score,
  cursor: EditorCursor
): alphaTab.model.Score {
  const order = [
    alphaTab.model.AccentuationType.None,
    alphaTab.model.AccentuationType.Normal,
    alphaTab.model.AccentuationType.Heavy,
  ];
  return mutateNoteAtCursor(score, cursor, (note) => {
    const idx = order.indexOf(note.accentuated);
    note.accentuated = order[(idx + 1) % order.length];
  });
}

export function cycleBrush(
  score: alphaTab.model.Score,
  cursor: EditorCursor
): alphaTab.model.Score {
  const order = [
    alphaTab.model.BrushType.None,
    alphaTab.model.BrushType.BrushDown,
    alphaTab.model.BrushType.BrushUp,
    alphaTab.model.BrushType.ArpeggioDown,
    alphaTab.model.BrushType.ArpeggioUp,
  ];
  const next = cloneScore(score);
  const beat = getBeatAtCursor(next, cursor);
  if (!beat) return next;
  const idx = order.indexOf(beat.brushType);
  beat.brushType = order[(idx + 1) % order.length];
  return finishScore(next);
}

export function setBeatDynamic(
  score: alphaTab.model.Score,
  cursor: EditorCursor,
  dyn: alphaTab.model.DynamicValue
): alphaTab.model.Score {
  const next = cloneScore(score);
  const beat = getBeatAtCursor(next, cursor);
  if (!beat) return next;
  beat.dynamics = dyn;
  for (const n of beat.notes) {
    n.dynamics = dyn;
  }
  return finishScore(next);
}

export function applyChordPreset(
  score: alphaTab.model.Score,
  cursor: EditorCursor,
  preset: ChordPreset
): alphaTab.model.Score {
  const next = cloneScore(score);
  const c = clampCursor(next, cursor);
  const staff = next.tracks[c.trackIndex]?.staves[0];
  const beat = getBeatAtCursor(next, c);
  if (!staff || !beat) return next;

  const strCount = Math.max(1, staff.tuning.length || 6);
  for (const n of [...beat.notes]) {
    beat.removeNote(n);
  }
  beat.isEmpty = false;

  preset.frets.forEach((fret, idx) => {
    const gStr = idx + 1; // 1 = high E
    if (fret >= 0 && gStr <= strCount) {
      const note = new alphaTab.model.Note();
      note.string = guitarStringToAlphaTabString(gStr, strCount);
      note.fret = fret;
      note.dynamics = beat.dynamics;
      beat.addNote(note);
    }
  });

  // Register chord diagram on staff
  const chordId = `chord_${preset.name}`;
  if (!staff.hasChord(chordId)) {
    const chord = new alphaTab.model.Chord();
    chord.name = preset.name;
    chord.strings = [...preset.frets];
    chord.firstFret = 1;
    chord.showDiagram = true;
    chord.showName = true;
    staff.addChord(chordId, chord);
  }
  beat.chordId = chordId;

  return finishScore(next);
}

export function insertBeatAfter(
  score: alphaTab.model.Score,
  cursor: EditorCursor
): { score: alphaTab.model.Score; cursor: EditorCursor } {
  const next = cloneScore(score);
  const c = clampCursor(next, cursor);
  const voice = next.tracks[c.trackIndex]?.staves[0]?.bars[c.barIndex]?.voices[c.voiceIndex];
  if (!voice) return { score: next, cursor: c };

  const curBeat = voice.beats[c.beatIndex];
  const newBeat = createEmptyRestBeat(curBeat?.duration ?? alphaTab.model.Duration.Quarter);
  newBeat.voice = voice;
  voice.beats.splice(c.beatIndex + 1, 0, newBeat);
  finishScore(next);
  return {
    score: next,
    cursor: { ...c, beatIndex: c.beatIndex + 1 },
  };
}

export function deleteBeatAt(
  score: alphaTab.model.Score,
  cursor: EditorCursor
): { score: alphaTab.model.Score; cursor: EditorCursor } {
  const next = cloneScore(score);
  const c = clampCursor(next, cursor);
  const voice = next.tracks[c.trackIndex]?.staves[0]?.bars[c.barIndex]?.voices[c.voiceIndex];
  if (!voice) return { score: next, cursor: c };

  if (voice.beats.length <= 1) {
    // Keep at least one rest beat in a bar
    const b = voice.beats[0];
    if (b) {
      for (const n of [...b.notes]) b.removeNote(n);
    }
    finishScore(next);
    return { score: next, cursor: c };
  }

  voice.beats.splice(c.beatIndex, 1);
  finishScore(next);
  return {
    score: next,
    cursor: { ...c, beatIndex: Math.max(0, Math.min(voice.beats.length - 1, c.beatIndex)) },
  };
}

export function insertBarAfter(
  score: alphaTab.model.Score,
  barIndex: number
): { score: alphaTab.model.Score; newBarIndex: number } {
  const next = cloneScore(score);
  const insertAt = Math.max(0, Math.min(next.masterBars.length, barIndex + 1));
  const refMb = next.masterBars[Math.min(barIndex, next.masterBars.length - 1)];

  const newMb = new alphaTab.model.MasterBar();
  newMb.score = next;
  newMb.timeSignatureNumerator = refMb?.timeSignatureNumerator ?? 4;
  newMb.timeSignatureDenominator = refMb?.timeSignatureDenominator ?? 4;
  next.masterBars.splice(insertAt, 0, newMb);

  const beatCount = newMb.timeSignatureNumerator;
  const dur =
    newMb.timeSignatureDenominator === 8
      ? alphaTab.model.Duration.Eighth
      : newMb.timeSignatureDenominator === 2
        ? alphaTab.model.Duration.Half
        : alphaTab.model.Duration.Quarter;

  for (const track of next.tracks) {
    for (const staff of track.staves) {
      const refBar = staff.bars[Math.min(barIndex, staff.bars.length - 1)];
      const bar = new alphaTab.model.Bar();
      bar.clef = refBar?.clef ?? alphaTab.model.Clef.G2;
      bar.staff = staff;

      const v1 = new alphaTab.model.Voice();
      v1.bar = bar;
      for (let i = 0; i < beatCount; i++) {
        const beat = createEmptyRestBeat(dur);
        v1.addBeat(beat);
      }
      bar.addVoice(v1);
      staff.bars.splice(insertAt, 0, bar);
    }
  }

  finishScore(next);
  return { score: next, newBarIndex: insertAt };
}

export function deleteBarAt(
  score: alphaTab.model.Score,
  barIndex: number
): { score: alphaTab.model.Score; nextBarIndex: number } {
  if (score.masterBars.length <= 1) {
    return { score, nextBarIndex: 0 };
  }
  const next = cloneScore(score);
  const idx = Math.max(0, Math.min(next.masterBars.length - 1, barIndex));
  next.masterBars.splice(idx, 1);
  for (const track of next.tracks) {
    for (const staff of track.staves) {
      if (idx < staff.bars.length) {
        staff.bars.splice(idx, 1);
      }
    }
  }
  finishScore(next);
  return { score: next, nextBarIndex: Math.min(idx, next.masterBars.length - 1) };
}

export function extractBeatData(
  score: alphaTab.model.Score,
  cursor: EditorCursor
): CopiedBeatData | null {
  const beat = getBeatAtCursor(score, cursor);
  if (!beat) return null;
  return {
    duration: beat.duration,
    dots: beat.dots,
    tupletNumerator: beat.tupletNumerator,
    tupletDenominator: beat.tupletDenominator,
    isRest: beat.isRest,
    isPalmMute: beat.notes.some((n) => n.isPalmMute),
    isLetRing: beat.notes.some((n) => n.isLetRing),
    brushType: beat.brushType,
    notes: beat.notes.map((n) => ({
      string: n.string,
      fret: n.fret,
      isDead: n.isDead,
      isGhost: n.isGhost,
      isTieDestination: n.isTieDestination,
      isHammerPullOrigin: n.isHammerPullOrigin,
      slideOutType: n.slideOutType,
      harmonicType: n.harmonicType,
      vibrato: n.vibrato,
      accentuated: n.accentuated,
      dynamics: n.dynamics,
      bendPoints: (n.bendPoints ?? []).map((p) => ({ offset: p.offset, value: p.value })),
    })),
  };
}

export function pasteBeatData(
  score: alphaTab.model.Score,
  cursor: EditorCursor,
  data: CopiedBeatData
): alphaTab.model.Score {
  const next = cloneScore(score);
  const beat = getBeatAtCursor(next, cursor);
  if (!beat) return next;

  beat.duration = data.duration;
  beat.dots = data.dots;
  beat.tupletNumerator = data.tupletNumerator;
  beat.tupletDenominator = data.tupletDenominator;
  beat.brushType = data.brushType;
  beat.isEmpty = false;

  for (const n of [...beat.notes]) {
    beat.removeNote(n);
  }
  const strCount = getTrackStringCount(next, cursor.trackIndex);
  for (const src of data.notes) {
    if (src.string < 1 || src.string > strCount) continue;
    const n = new alphaTab.model.Note();
    n.string = src.string;
    n.fret = src.fret;
    n.isDead = src.isDead;
    n.isGhost = src.isGhost;
    n.isTieDestination = src.isTieDestination;
    n.isHammerPullOrigin = src.isHammerPullOrigin;
    n.slideOutType = src.slideOutType;
    n.harmonicType = src.harmonicType;
    n.vibrato = src.vibrato;
    n.accentuated = src.accentuated;
    n.dynamics = src.dynamics;
    n.isPalmMute = data.isPalmMute;
    n.isLetRing = data.isLetRing;
    if (src.bendPoints.length > 0) {
      n.bendType = alphaTab.model.BendType.Bend;
      n.bendPoints = src.bendPoints.map((p) => new alphaTab.model.BendPoint(p.offset, p.value));
    }
    beat.addNote(n);
  }
  return finishScore(next);
}

export function setMasterBarTempo(
  score: alphaTab.model.Score,
  barIndex: number,
  bpm: number
): alphaTab.model.Score {
  const next = cloneScore(score);
  const clamped = Math.max(30, Math.min(300, Math.round(bpm)));
  const mb = next.masterBars[Math.max(0, Math.min(next.masterBars.length - 1, barIndex))];
  if (!mb) return next;

  const existing = mb.tempoAutomations.find((a) => a.ratioPosition === 0);
  if (existing) {
    existing.value = clamped;
  } else {
    const auto = new alphaTab.model.Automation();
    auto.type = alphaTab.model.AutomationType.Tempo;
    auto.value = clamped;
    auto.ratioPosition = 0;
    auto.isLinear = false;
    mb.tempoAutomations.push(auto);
  }

  return finishScore(next);
}

export function setMasterBarTimeSignature(
  score: alphaTab.model.Score,
  barIndex: number,
  numerator: number,
  denominator: number
): alphaTab.model.Score {
  const next = cloneScore(score);
  const mb = next.masterBars[Math.max(0, Math.min(next.masterBars.length - 1, barIndex))];
  if (!mb) return next;
  mb.timeSignatureNumerator = Math.max(1, Math.min(16, numerator));
  mb.timeSignatureDenominator = [2, 4, 8, 16].includes(denominator) ? denominator : 4;
  return finishScore(next);
}

export function toggleRepeatStart(
  score: alphaTab.model.Score,
  barIndex: number
): alphaTab.model.Score {
  const next = cloneScore(score);
  const mb = next.masterBars[barIndex];
  if (!mb) return next;
  mb.isRepeatStart = !mb.isRepeatStart;
  return finishScore(next);
}

export function cycleRepeatEnd(
  score: alphaTab.model.Score,
  barIndex: number
): alphaTab.model.Score {
  const next = cloneScore(score);
  const mb = next.masterBars[barIndex];
  if (!mb) return next;
  // Cycle 0 (no repeat) -> 2 -> 3 -> 4 -> 0
  if (mb.repeatCount <= 1) mb.repeatCount = 2;
  else if (mb.repeatCount < 4) mb.repeatCount += 1;
  else mb.repeatCount = 0;
  return finishScore(next);
}

export function setBarSection(
  score: alphaTab.model.Score,
  barIndex: number,
  text: string
): alphaTab.model.Score {
  const next = cloneScore(score);
  const mb = next.masterBars[barIndex];
  if (!mb) return next;
  const trimmed = text.trim();
  if (!trimmed) {
    mb.section = null;
  } else {
    const sec = new alphaTab.model.Section();
    sec.text = trimmed;
    sec.marker = '';
    mb.section = sec;
  }
  return finishScore(next);
}

export function updateScoreMetadata(
  score: alphaTab.model.Score,
  patch: ScoreMetadataPatch
): alphaTab.model.Score {
  let next = cloneScore(score);
  if (patch.title !== undefined) next.title = patch.title;
  if (patch.subtitle !== undefined) next.subTitle = patch.subtitle;
  if (patch.artist !== undefined) next.artist = patch.artist;
  if (patch.album !== undefined) next.album = patch.album;
  if (patch.words !== undefined) next.words = patch.words;
  if (patch.music !== undefined) next.music = patch.music;
  if (patch.tempo !== undefined) {
    next = setMasterBarTempo(next, 0, patch.tempo);
    return next;
  }
  return finishScore(next);
}

function hexToAlphaTabColor(hex: string): alphaTab.model.Color {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 217;
  const g = parseInt(clean.slice(2, 4), 16) || 119;
  const b = parseInt(clean.slice(4, 6), 16) || 6;
  return new alphaTab.model.Color(r, g, b, 255);
}

export function addTrackToScore(
  score: alphaTab.model.Score,
  preset: InstrumentPreset,
  customName?: string
): { score: alphaTab.model.Score; trackIndex: number } {
  const next = cloneScore(score);
  const tuningPreset =
    TUNING_PRESETS.find((p) => p.id === preset.defaultTuningId) ?? TUNING_PRESETS[0];

  const track = new alphaTab.model.Track();
  track.name = customName || preset.name.split(' (')[0];
  track.shortName = track.name.slice(0, 6);
  track.color = hexToAlphaTabColor(preset.color);

  // Pick free MIDI channel (channel 9 is percussion)
  const usedChannels = new Set(next.tracks.map((t) => t.playbackInfo.primaryChannel));
  let ch = preset.isPercussion ? 9 : 0;
  if (!preset.isPercussion) {
    while (usedChannels.has(ch) || ch === 9) {
      ch++;
    }
  }
  track.playbackInfo.primaryChannel = ch;
  track.playbackInfo.secondaryChannel = ch;
  track.playbackInfo.program = preset.program;
  track.playbackInfo.volume = 14;
  track.playbackInfo.balance = 8;

  const staff = new alphaTab.model.Staff();
  staff.isPercussion = Boolean(preset.isPercussion);
  staff.showStandardNotation = true;
  staff.showTablature = !preset.isPercussion;
  staff.stringTuning.tunings = preset.isPercussion ? [] : [...tuningPreset.strings];
  staff.capo = 0;

  for (const mb of next.masterBars) {
    const bar = new alphaTab.model.Bar();
    bar.clef = preset.isPercussion
      ? alphaTab.model.Clef.Neutral
      : tuningPreset.category.startsWith('bass')
        ? alphaTab.model.Clef.F4
        : alphaTab.model.Clef.G2;
    const voice = new alphaTab.model.Voice();
    const beatCount = mb.timeSignatureNumerator || 4;
    const dur =
      mb.timeSignatureDenominator === 8
        ? alphaTab.model.Duration.Eighth
        : alphaTab.model.Duration.Quarter;
    for (let i = 0; i < beatCount; i++) {
      voice.addBeat(createEmptyRestBeat(dur));
    }
    bar.addVoice(voice);
    staff.addBar(bar);
  }

  track.addStaff(staff);
  next.addTrack(track);
  finishScore(next);

  return { score: next, trackIndex: next.tracks.length - 1 };
}

export function removeTrackFromScore(
  score: alphaTab.model.Score,
  trackIndex: number
): alphaTab.model.Score {
  if (score.tracks.length <= 1) return score;
  const next = cloneScore(score);
  const idx = Math.max(0, Math.min(next.tracks.length - 1, trackIndex));
  next.tracks.splice(idx, 1);
  next.tracks.forEach((t, i) => {
    t.index = i;
  });
  return finishScore(next);
}

export function updateTrackProperties(
  score: alphaTab.model.Score,
  trackIndex: number,
  patch: {
    name?: string;
    program?: number;
    tuning?: number[];
    capo?: number;
    showStandardNotation?: boolean;
    showTablature?: boolean;
  }
): alphaTab.model.Score {
  const next = cloneScore(score);
  const track = next.tracks[trackIndex];
  const staff = track?.staves[0];
  if (!track || !staff) return next;

  if (patch.name !== undefined) {
    track.name = patch.name;
    track.shortName = patch.name.slice(0, 8);
  }
  if (patch.program !== undefined) {
    track.playbackInfo.program = patch.program;
  }
  if (patch.tuning !== undefined && patch.tuning.length > 0) {
    staff.stringTuning.tunings = [...patch.tuning];
    // Remove out-of-range string notes safely
    const maxStrings = patch.tuning.length;
    for (const bar of staff.bars) {
      for (const voice of bar.voices) {
        for (const beat of voice.beats) {
          for (const note of [...beat.notes]) {
            if (note.string > maxStrings) {
              beat.removeNote(note);
            }
          }
        }
      }
    }
  }
  if (patch.capo !== undefined) {
    staff.capo = Math.max(0, Math.min(12, patch.capo));
  }
  if (patch.showStandardNotation !== undefined) {
    staff.showStandardNotation = patch.showStandardNotation;
  }
  if (patch.showTablature !== undefined) {
    staff.showTablature = patch.showTablature;
  }

  return finishScore(next);
}

/**
 * Creates a full alphaTab Score from audio-to-tab quantized bars.
 */
export function buildScoreFromTranscription(
  bars: QuantizedBar[],
  options: {
    title: string;
    bpm: number;
    timeSigNumerator: number;
    timeSigDenominator: number;
    tuning: number[];
    capo?: number;
    program?: number;
  }
): alphaTab.model.Score {
  const score = new alphaTab.model.Score();
  score.title = options.title || '音频扒谱结果';
  score.artist = 'TabForge Audio-to-Tab';
  const clampedBpm = Math.max(30, Math.min(300, Math.round(options.bpm)));

  const track = new alphaTab.model.Track();
  track.name = '音频扒谱音轨';
  track.shortName = 'Tab';
  track.color = new alphaTab.model.Color(234, 88, 12, 255);
  track.playbackInfo.primaryChannel = 0;
  track.playbackInfo.secondaryChannel = 1;
  track.playbackInfo.program = options.program ?? 25;
  track.playbackInfo.volume = 15;
  track.playbackInfo.balance = 8;

  const staff = new alphaTab.model.Staff();
  staff.showStandardNotation = true;
  staff.showTablature = true;
  staff.stringTuning.tunings = [...options.tuning];
  staff.capo = options.capo ?? 0;

  const stringCount = options.tuning.length;
  const durMap: Record<1 | 2 | 4 | 8 | 16, alphaTab.model.Duration> = {
    1: alphaTab.model.Duration.Whole,
    2: alphaTab.model.Duration.Half,
    4: alphaTab.model.Duration.Quarter,
    8: alphaTab.model.Duration.Eighth,
    16: alphaTab.model.Duration.Sixteenth,
  };

  const safeBars =
    bars.length > 0
      ? bars
      : [{ beats: [{ duration: 1 as const, isRest: true, notes: [] }] }];

  safeBars.forEach((qBar, barIdx) => {
    const mb = new alphaTab.model.MasterBar();
    mb.timeSignatureNumerator = options.timeSigNumerator;
    mb.timeSignatureDenominator = options.timeSigDenominator;
    if (barIdx === 0) {
      const auto = new alphaTab.model.Automation();
      auto.type = alphaTab.model.AutomationType.Tempo;
      auto.value = clampedBpm;
      auto.ratioPosition = 0;
      mb.tempoAutomations.push(auto);
    }
    score.addMasterBar(mb);

    const bar = new alphaTab.model.Bar();
    bar.clef = alphaTab.model.Clef.G2;
    const voice = new alphaTab.model.Voice();

    for (const qBeat of qBar.beats) {
      const beat = new alphaTab.model.Beat();
      beat.duration = durMap[qBeat.duration] ?? alphaTab.model.Duration.Eighth;
      beat.isEmpty = false;
      if (!qBeat.isRest) {
        for (const qNote of qBeat.notes) {
          const note = new alphaTab.model.Note();
          note.string = guitarStringToAlphaTabString(qNote.stringNumber, stringCount);
          note.fret = Math.max(0, Math.min(24, qNote.fret));
          note.dynamics = alphaTab.model.DynamicValue.F;
          beat.addNote(note);
        }
      }
      voice.addBeat(beat);
    }

    bar.addVoice(voice);
    staff.addBar(bar);
  });

  track.addStaff(staff);
  score.addTrack(track);
  return finishScore(score);
}

/** Move cursor left/right across beats & bars like Guitar Pro. */
export function moveCursorHorizontal(
  score: alphaTab.model.Score,
  cursor: EditorCursor,
  delta: -1 | 1,
  autoCreateBarAtEnd = false
): { score: alphaTab.model.Score; cursor: EditorCursor } {
  const c = clampCursor(score, cursor);
  const staff = score.tracks[c.trackIndex]?.staves[0];
  if (!staff) return { score, cursor: c };

  const curBar = staff.bars[c.barIndex];
  const curVoice = curBar?.voices[c.voiceIndex];
  if (!curVoice) return { score, cursor: c };

  if (delta === 1) {
    if (c.beatIndex + 1 < curVoice.beats.length) {
      return { score, cursor: { ...c, beatIndex: c.beatIndex + 1 } };
    }
    if (c.barIndex + 1 < staff.bars.length) {
      return { score, cursor: { ...c, barIndex: c.barIndex + 1, beatIndex: 0 } };
    }
    if (autoCreateBarAtEnd) {
      const res = insertBarAfter(score, c.barIndex);
      return {
        score: res.score,
        cursor: { ...c, barIndex: res.newBarIndex, beatIndex: 0 },
      };
    }
    return { score, cursor: c };
  } else {
    if (c.beatIndex > 0) {
      return { score, cursor: { ...c, beatIndex: c.beatIndex - 1 } };
    }
    if (c.barIndex > 0) {
      const prevVoice = staff.bars[c.barIndex - 1]?.voices[c.voiceIndex];
      const lastBeat = Math.max(0, (prevVoice?.beats.length ?? 1) - 1);
      return { score, cursor: { ...c, barIndex: c.barIndex - 1, beatIndex: lastBeat } };
    }
    return { score, cursor: c };
  }
}
