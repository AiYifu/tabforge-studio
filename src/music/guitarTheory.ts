export interface TuningPreset {
  id: string;
  name: string;
  shortName: string;
  /** MIDI pitches from highest string (string 1) to lowest string (string N) */
  strings: number[];
  category: 'guitar6' | 'guitar7' | 'bass4' | 'bass5';
}

export interface InstrumentPreset {
  id: string;
  name: string;
  program: number; // General MIDI program 0-127
  isPercussion?: boolean;
  defaultTuningId: string;
  color: string;
}

export interface ChordPreset {
  name: string;
  /** Frets from string 1 (high E) to string 6 (low E). -1 means muted. */
  frets: number[];
  category: 'major' | 'minor' | 'seventh' | 'power';
}

const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function midiToNoteName(midi: number, includeOctave = true): string {
  const clamped = Math.max(0, Math.min(127, Math.round(midi)));
  const note = NOTE_NAMES_SHARP[clamped % 12];
  const octave = Math.floor(clamped / 12) - 1;
  return includeOctave ? `${note}${octave}` : note;
}

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function frequencyToMidiFloat(freq: number): number {
  return 69 + 12 * Math.log2(freq / 440);
}

export function frequencyToPitchInfo(freq: number): {
  midi: number;
  noteName: string;
  noteOnly: string;
  octave: number;
  cents: number;
} {
  const midiFloat = frequencyToMidiFloat(freq);
  const midi = Math.round(midiFloat);
  const cents = Math.round((midiFloat - midi) * 100);
  const noteOnly = NOTE_NAMES_SHARP[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return {
    midi,
    noteName: `${noteOnly}${octave}`,
    noteOnly,
    octave,
    cents,
  };
}

export const TUNING_PRESETS: TuningPreset[] = [
  {
    id: 'standard-e',
    name: '标准调弦 Standard (E A D G B E)',
    shortName: 'Standard E',
    strings: [64, 59, 55, 50, 45, 40],
    category: 'guitar6',
  },
  {
    id: 'drop-d',
    name: 'Drop D (D A D G B E)',
    shortName: 'Drop D',
    strings: [64, 59, 55, 50, 45, 38],
    category: 'guitar6',
  },
  {
    id: 'half-step-down',
    name: '降半音 Eb (Eb Ab Db Gb Bb Eb)',
    shortName: 'Eb Standard',
    strings: [63, 58, 54, 49, 44, 39],
    category: 'guitar6',
  },
  {
    id: 'full-step-down',
    name: '降全音 D (D G C F A D)',
    shortName: 'D Standard',
    strings: [62, 57, 53, 48, 43, 38],
    category: 'guitar6',
  },
  {
    id: 'drop-c',
    name: 'Drop C (C G C F A D)',
    shortName: 'Drop C',
    strings: [62, 57, 53, 48, 43, 36],
    category: 'guitar6',
  },
  {
    id: 'dadgad',
    name: 'DADGAD 指弹调弦',
    shortName: 'DADGAD',
    strings: [62, 57, 55, 50, 45, 38],
    category: 'guitar6',
  },
  {
    id: 'open-g',
    name: 'Open G (D G D G B D)',
    shortName: 'Open G',
    strings: [62, 59, 55, 50, 43, 38],
    category: 'guitar6',
  },
  {
    id: 'open-d',
    name: 'Open D (D A D F# A D)',
    shortName: 'Open D',
    strings: [62, 57, 54, 50, 45, 38],
    category: 'guitar6',
  },
  {
    id: 'guitar7-standard',
    name: '7弦标准 (B E A D G B E)',
    shortName: '7-Str Std',
    strings: [64, 59, 55, 50, 45, 40, 35],
    category: 'guitar7',
  },
  {
    id: 'bass4-standard',
    name: '4弦贝斯标准 (E A D G)',
    shortName: 'Bass 4 Std',
    strings: [43, 38, 33, 28],
    category: 'bass4',
  },
  {
    id: 'bass4-drop-d',
    name: '4弦贝斯 Drop D (D A D G)',
    shortName: 'Bass Drop D',
    strings: [43, 38, 33, 26],
    category: 'bass4',
  },
  {
    id: 'bass5-standard',
    name: '5弦贝斯标准 (B E A D G)',
    shortName: 'Bass 5 Std',
    strings: [43, 38, 33, 28, 23],
    category: 'bass5',
  },
];

export const INSTRUMENT_PRESETS: InstrumentPreset[] = [
  {
    id: 'steel-guitar',
    name: '钢弦木吉他 (Steel Guitar)',
    program: 25,
    defaultTuningId: 'standard-e',
    color: '#d97706',
  },
  {
    id: 'nylon-guitar',
    name: '尼龙弦古典吉他 (Nylon Guitar)',
    program: 24,
    defaultTuningId: 'standard-e',
    color: '#ca8a04',
  },
  {
    id: 'clean-electric',
    name: '清音电吉他 (Electric Clean)',
    program: 27,
    defaultTuningId: 'standard-e',
    color: '#2563eb',
  },
  {
    id: 'jazz-electric',
    name: '爵士电吉他 (Electric Jazz)',
    program: 26,
    defaultTuningId: 'standard-e',
    color: '#0284c7',
  },
  {
    id: 'overdrive-guitar',
    name: '过载电吉他 (Overdriven Guitar)',
    program: 29,
    defaultTuningId: 'standard-e',
    color: '#ea580c',
  },
  {
    id: 'distortion-guitar',
    name: '失真电吉他 (Distortion Guitar)',
    program: 30,
    defaultTuningId: 'standard-e',
    color: '#dc2626',
  },
  {
    id: 'finger-bass',
    name: '指弹电贝斯 (Electric Bass Finger)',
    program: 33,
    defaultTuningId: 'bass4-standard',
    color: '#0d9488',
  },
  {
    id: 'pick-bass',
    name: '拨片电贝斯 (Electric Bass Pick)',
    program: 34,
    defaultTuningId: 'bass4-standard',
    color: '#059669',
  },
  {
    id: 'piano',
    name: '原声大钢琴 (Acoustic Piano)',
    program: 0,
    defaultTuningId: 'standard-e',
    color: '#6366f1',
  },
  {
    id: 'drums',
    name: '标准架子鼓 (Drum Kit)',
    program: 0,
    isPercussion: true,
    defaultTuningId: 'standard-e',
    color: '#7c3aed',
  },
];

export const CHORD_PRESETS: ChordPreset[] = [
  // Major (frets ordered string 1 high E -> string 6 low E)
  { name: 'C', frets: [0, 1, 0, 2, 3, -1], category: 'major' },
  { name: 'D', frets: [2, 3, 2, 0, -1, -1], category: 'major' },
  { name: 'E', frets: [0, 0, 1, 2, 2, 0], category: 'major' },
  { name: 'F', frets: [1, 1, 2, 3, 3, 1], category: 'major' },
  { name: 'G', frets: [3, 0, 0, 0, 2, 3], category: 'major' },
  { name: 'A', frets: [0, 2, 2, 2, 0, -1], category: 'major' },
  { name: 'B', frets: [2, 4, 4, 4, 2, -1], category: 'major' },
  // Minor
  { name: 'Am', frets: [0, 1, 2, 2, 0, -1], category: 'minor' },
  { name: 'Bm', frets: [2, 3, 4, 4, 2, -1], category: 'minor' },
  { name: 'Cm', frets: [3, 4, 5, 5, 3, -1], category: 'minor' },
  { name: 'Dm', frets: [1, 3, 2, 0, -1, -1], category: 'minor' },
  { name: 'Em', frets: [0, 0, 0, 2, 2, 0], category: 'minor' },
  { name: 'Fm', frets: [1, 1, 1, 3, 3, 1], category: 'minor' },
  { name: 'Gm', frets: [3, 3, 3, 5, 5, 3], category: 'minor' },
  // Seventh
  { name: 'C7', frets: [0, 1, 3, 2, 3, -1], category: 'seventh' },
  { name: 'Cmaj7', frets: [0, 0, 0, 2, 3, -1], category: 'seventh' },
  { name: 'D7', frets: [2, 1, 2, 0, -1, -1], category: 'seventh' },
  { name: 'E7', frets: [0, 0, 1, 0, 2, 0], category: 'seventh' },
  { name: 'G7', frets: [1, 0, 0, 0, 2, 3], category: 'seventh' },
  { name: 'A7', frets: [0, 2, 0, 2, 0, -1], category: 'seventh' },
  { name: 'Am7', frets: [0, 1, 0, 2, 0, -1], category: 'seventh' },
  { name: 'Em7', frets: [0, 3, 0, 2, 2, 0], category: 'seventh' },
  // Power chords
  { name: 'E5', frets: [-1, -1, -1, 2, 2, 0], category: 'power' },
  { name: 'G5', frets: [-1, -1, -1, 5, 5, 3], category: 'power' },
  { name: 'A5', frets: [-1, -1, 2, 2, 0, -1], category: 'power' },
  { name: 'C5', frets: [-1, -1, 5, 5, 3, -1], category: 'power' },
  { name: 'D5', frets: [-1, -1, 7, 7, 5, -1], category: 'power' },
];

export function formatTuningLabel(strings: number[]): string {
  // Display low-to-high like guitarists read tuning (e.g. E2 A2 D3 G3 B3 E4 -> E A D G B E)
  return [...strings]
    .reverse()
    .map((m) => midiToNoteName(m, false))
    .join(' ');
}

export function getProgramName(program: number, isPercussion = false): string {
  if (isPercussion) return '架子鼓 (Drums)';
  const found = INSTRUMENT_PRESETS.find((p) => !p.isPercussion && p.program === program);
  if (found) return found.name;
  const gmNames: Record<number, string> = {
    0: 'Acoustic Grand Piano',
    24: 'Nylon Guitar',
    25: 'Steel Guitar',
    26: 'Jazz Guitar',
    27: 'Clean Electric Guitar',
    28: 'Muted Electric Guitar',
    29: 'Overdriven Guitar',
    30: 'Distortion Guitar',
    31: 'Guitar Harmonics',
    32: 'Acoustic Bass',
    33: 'Electric Bass (Finger)',
    34: 'Electric Bass (Pick)',
    35: 'Fretless Bass',
    36: 'Slap Bass 1',
    48: 'String Ensemble',
  };
  return gmNames[program] || `GM Instrument #${program + 1}`;
}
