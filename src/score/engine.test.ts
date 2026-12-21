import { describe, expect, it } from 'vitest';
import * as alphaTab from '@coderline/alphatab';
import {
  addTrackToScore,
  applyChordPreset,
  buildScoreFromTranscription,
  computeBarCapacity,
  createBlankScore,
  createDemoScore,
  cycleBend,
  cycleSlide,
  deleteBarAt,
  EditorCursor,
  exportScoreToAlphaTex,
  exportScoreToGp,
  exportScoreToGp5Bytes,
  exportScoreToMidi,
  getBeatAtCursor,
  getNoteAtCursor,
  insertBarAfter,
  loadScoreFromBytes,
  setBeatDuration,
  setNoteFret,
  toggleHammerPull,
  togglePalmMute,
} from './scoreEngine';
import { CHORD_PRESETS, INSTRUMENT_PRESETS, midiToFrequency } from '../music/guitarTheory';
import {
  analyzeScoreHarmonyAndScales,
  applyTheoryAnnotationsToScore,
} from '../music/harmonyAnalyzer';
import { estimatePitchYin } from '../audio/yinPitch';
import { optimizeGuitarFingering, transcribeAudioSamples } from '../audio/audioToTab';

describe('Score Engine & Format Roundtrips', () => {
  it('creates blank and demo scores with valid structure', () => {
    const blank = createBlankScore({ title: 'My Riff', tempo: 140, barCount: 4 });
    expect(blank.title).toBe('My Riff');
    expect(blank.tempo).toBe(140);
    expect(blank.masterBars.length).toBe(4);
    expect(blank.tracks.length).toBe(1);

    const demo = createDemoScore();
    expect(demo.tracks.length).toBe(3);
    expect(demo.masterBars.length).toBe(8);
  });

  it('edits frets, techniques, chords, bars, and tracks accurately', () => {
    let score = createBlankScore({ barCount: 2 });
    const cursor: EditorCursor = {
      trackIndex: 0,
      barIndex: 0,
      voiceIndex: 0,
      beatIndex: 0,
      guitarString: 1, // High E (string 1)
    };

    score = setNoteFret(score, cursor, 12);
    score = setNoteFret(score, { ...cursor, beatIndex: 1 }, 14);
    let note = getNoteAtCursor(score, cursor);
    expect(note).not.toBeNull();
    expect(note!.fret).toBe(12);
    expect(note!.string).toBe(6); // alphaTab string 6 = high E
    expect(note!.realValue).toBe(64 + 12);

    score = toggleHammerPull(score, cursor);
    score = cycleBend(score, cursor);
    score = cycleSlide(score, cursor);
    score = togglePalmMute(score, cursor);
    note = getNoteAtCursor(score, cursor);
    expect(note!.isHammerPullOrigin).toBe(true);
    expect(note!.hasBend).toBe(true);
    expect(note!.slideOutType).toBe(alphaTab.model.SlideOutType.Legato);
    expect(note!.isPalmMute).toBe(true);

    // Duration & bar capacity
    score = setBeatDuration(score, cursor, alphaTab.model.Duration.Eighth);
    const cap = computeBarCapacity(score, 0, 0);
    expect(cap.status).toBe('under');

    // Chord preset on beat 2
    const cChord = CHORD_PRESETS.find((c) => c.name === 'C')!;
    const beat2Cursor: EditorCursor = { ...cursor, beatIndex: 2 };
    score = applyChordPreset(score, beat2Cursor, cChord);
    const chordBeat = getBeatAtCursor(score, beat2Cursor);
    expect(chordBeat!.notes.length).toBe(5);
    expect(chordBeat!.chord?.name).toBe('C');

    // Insert & delete bars
    const ins = insertBarAfter(score, 0);
    expect(ins.score.masterBars.length).toBe(3);
    const del = deleteBarAt(ins.score, 1);
    expect(del.score.masterBars.length).toBe(2);

    // Add bass track
    const bassPreset = INSTRUMENT_PRESETS.find((p) => p.id === 'finger-bass')!;
    const added = addTrackToScore(del.score, bassPreset, 'Bass Line');
    expect(added.score.tracks.length).toBe(2);
    expect(added.score.tracks[1].staves[0].tuning.length).toBe(4);
  });

  it('roundtrips GP7 (.gp), MIDI (.mid), and alphaTex (.tex)', () => {
    const demo = createDemoScore();
    const gpBytes = exportScoreToGp(demo);
    expect(gpBytes.length).toBeGreaterThan(500);

    const reloaded = loadScoreFromBytes(gpBytes, 'demo.gp');
    expect(reloaded.title).toBe(demo.title);
    expect(reloaded.tracks.length).toBe(demo.tracks.length);
    expect(reloaded.masterBars.length).toBe(demo.masterBars.length);

    const midiBytes = exportScoreToMidi(demo);
    expect(midiBytes.length).toBeGreaterThan(100);
    // Standard MIDI header magic 'MThd'
    expect(String.fromCharCode(midiBytes[0], midiBytes[1], midiBytes[2], midiBytes[3])).toBe('MThd');

    const atex = exportScoreToAlphaTex(demo);
    expect(atex).toContain('Sunset Arpeggio');
  });

  it('exports valid GP5 (.gp5) binary readable back by alphaTab GP5 importer', () => {
    const demo = createDemoScore();
    const gp5Bytes = exportScoreToGp5Bytes(demo);
    expect(gp5Bytes.length).toBeGreaterThan(400);

    const reloaded = loadScoreFromBytes(gp5Bytes, 'exported.gp5');
    expect(reloaded.title).toBe('Sunset Arpeggio');
    expect(reloaded.tempo).toBe(108);
    expect(reloaded.tracks.length).toBe(3);
    expect(reloaded.masterBars.length).toBe(8);

    // Verify first beat of track 0 matches low E open string (0 on string 6 -> alphaTab string 1)
    const firstBeat = reloaded.tracks[0].staves[0].bars[0].voices[0].beats[0];
    expect(firstBeat.notes.length).toBe(1);
    expect(firstBeat.notes[0].fret).toBe(0);
    expect(firstBeat.notes[0].string).toBe(1);
  });
});

describe('Audio Pitch Tracking & Audio-to-Tab Pipeline', () => {
  function synthesizePluckedNotes(
    notes: Array<{ midi: number; durSec: number }>,
    sampleRate = 44100
  ): Float32Array {
    const totalSamples = Math.ceil(
      notes.reduce((acc, n) => acc + n.durSec, 0) * sampleRate
    );
    const out = new Float32Array(totalSamples);
    let offset = 0;
    for (const n of notes) {
      const len = Math.floor(n.durSec * sampleRate);
      const f0 = midiToFrequency(n.midi);
      for (let i = 0; i < len && offset + i < totalSamples; i++) {
        const t = i / sampleRate;
        const env = Math.min(1, t / 0.008) * Math.exp(-3.2 * t);
        // Guitar-like waveform with 2nd & 3rd harmonics
        const sample =
          0.65 * Math.sin(2 * Math.PI * f0 * t) +
          0.25 * Math.sin(2 * Math.PI * 2 * f0 * t) +
          0.1 * Math.sin(2 * Math.PI * 3 * f0 * t);
        out[offset + i] = sample * env * 0.8;
      }
      offset += len;
    }
    return out;
  }

  it('estimates low E2 and A4 guitar frequencies accurately with YIN', () => {
    const sr = 44100;
    const lowE = synthesizePluckedNotes([{ midi: 40, durSec: 0.25 }], sr);
    const estE = estimatePitchYin(lowE.subarray(1000, 3048), { sampleRate: sr });
    expect(estE).not.toBeNull();
    expect(Math.abs(estE!.frequency - midiToFrequency(40))).toBeLessThan(1.5);

    const highA = synthesizePluckedNotes([{ midi: 69, durSec: 0.25 }], sr);
    const estA = estimatePitchYin(highA.subarray(1000, 3048), { sampleRate: sr });
    expect(estA).not.toBeNull();
    expect(Math.abs(estA!.frequency - 440)).toBeLessThan(2.5);
  });

  it('optimizes guitar fingerings and transcribes synthesized melody into a valid score', () => {
    const sr = 44100;
    // E2 -> G2 -> A2 -> B2 -> D3 (E minor pentatonic)
    const melody = [
      { midi: 40, durSec: 0.5 },
      { midi: 43, durSec: 0.5 },
      { midi: 45, durSec: 0.5 },
      { midi: 47, durSec: 0.5 },
      { midi: 50, durSec: 0.5 },
    ];
    const samples = synthesizePluckedNotes(melody, sr);
    const stdTuning = [64, 59, 55, 50, 45, 40];

    const res = transcribeAudioSamples(samples, sr, {
      bpm: 120,
      timeSigNumerator: 4,
      timeSigDenominator: 4,
      gridDivision: 8,
      tuning: stdTuning,
      positionPreference: 'low',
    });

    expect(res.notes.length).toBeGreaterThanOrEqual(4);
    expect(res.bars.length).toBeGreaterThanOrEqual(1);

    // Ensure low-position optimization picks reasonable frets (<= 7)
    for (const n of res.notes) {
      expect(n.fret).toBeGreaterThanOrEqual(0);
      expect(n.fret).toBeLessThanOrEqual(7);
    }

    // Build real alphaTab score and verify GP7 roundtrip
    const score = buildScoreFromTranscription(res.bars, {
      title: 'Synthesized Riff',
      bpm: 120,
      timeSigNumerator: 4,
      timeSigDenominator: 4,
      tuning: stdTuning,
    });
    const gpBytes = exportScoreToGp(score);
    const reloaded = loadScoreFromBytes(gpBytes, 'synth.gp');
    expect(reloaded.title).toBe('Synthesized Riff');
    expect(reloaded.masterBars.length).toBe(res.bars.length);

    // Also test standalone fingering optimizer directly
    const fings = optimizeGuitarFingering(
      melody.map((m, idx) => ({
        startSec: idx * 0.5,
        durationSec: 0.5,
        midi: m.midi,
        confidence: 0.95,
        rms: 0.4,
      })),
      stdTuning,
      { positionPreference: 'low' }
    );
    expect(fings[0]).toEqual({ stringNumber: 6, fret: 0 }); // Low E open string
  });
});

describe('Music Theory Harmony & Melody Scale Analyzer', () => {
  it('identifies E Minor key, Em-C-G-D chords, i-VI-III-VII pattern, and Lead scales on demo score', () => {
    const demo = createDemoScore();
    const analysis = analyzeScoreHarmonyAndScales(demo);

    expect(analysis.key.rootPc).toBe(4); // E
    expect(analysis.key.mode).toBe('minor');
    expect(analysis.chords[0].symbol).toBe('Em');
    expect(analysis.chords[1].symbol).toBe('C');
    expect(analysis.chords[2].symbol).toBe('G');
    expect(analysis.chords[3].symbol).toBe('D');
    expect(analysis.chords.slice(0, 4).map((c) => c.roman)).toEqual(['i', 'VI', 'III', 'VII']);
    expect(analysis.patterns.some((p) => p.romanPattern === 'i – VI – III – VII')).toBe(true);

    // Auto-picked Lead Guitar track (index 1)
    expect(analysis.melodyTrackIndex).toBe(1);
    expect(analysis.melodyScales.length).toBeGreaterThan(0);
    expect(analysis.melodyScales[0].rootPc).toBe(4); // E
    expect(analysis.melodyScales[0].coveragePct).toBeGreaterThanOrEqual(95);

    // Verify native on-sheet chord & scale annotations directly on score beats
    const annotated = applyTheoryAnnotationsToScore(
      demo,
      analysis,
      { showChords: true, showRoman: true, showScales: true },
      (s) => loadScoreFromBytes(exportScoreToGp(s), 'clone.gp'),
      (s) => {
        s.finish(new alphaTab.Settings());
        return s;
      }
    );
    const bar0Beat0 = annotated.tracks[0].staves[0].bars[0].voices[0].beats[0];
    const bar1Beat0 = annotated.tracks[0].staves[0].bars[1].voices[0].beats[0];
    expect(bar0Beat0.chord?.name).toBe('Em (i)');
    expect(bar1Beat0.chord?.name).toBe('C (VI)');
    expect(bar0Beat0.text).toContain('E 自然小调');
  });

  it('identifies C Major I-V-vi-IV progression and Major Pentatonic melody', () => {
    const tex = `
\\title "Pop Axis"
\\tempo 100
\\track ("Chords" "Chd")
\\instrument acousticguitarsteel
\\tuning (E4 B3 G3 D3 A2 E2)
\\ts (4 4)
(3.5 2.4 0.3 1.2 0.1).1 |
(3.6 2.5 0.4 0.3 0.2 3.1).1 |
(0.5 2.4 2.3 1.2 0.1).1 |
(1.6 3.5 3.4 2.3 1.2 1.1).1

\\track ("Melody" "Mel")
\\instrument electricguitarclean
\\tuning (E4 B3 G3 D3 A2 E2)
5.3.4 7.3.4 5.2.4 8.2.4 |
5.1.4 8.1.4 5.1.4 8.2.4 |
5.2.4 7.3.4 5.3.4 7.3.4 |
5.2.2 5.3.2
`;
    const score = alphaTab.importer.ScoreLoader.loadAlphaTex(tex, new alphaTab.Settings());
    const analysis = analyzeScoreHarmonyAndScales(score);

    expect(analysis.key.rootPc).toBe(0); // C
    expect(analysis.key.mode).toBe('major');
    expect(analysis.chords.map((c) => c.symbol)).toEqual(['C', 'G', 'Am', 'F']);
    expect(analysis.patterns.some((p) => p.romanPattern === 'I – V – vi – IV')).toBe(true);
    expect(
      analysis.melodyScales.some(
        (s) => s.rootPc === 0 && s.scale.id === 'major-pentatonic' && s.coveragePct === 100
      )
    ).toBe(true);
  });
});
