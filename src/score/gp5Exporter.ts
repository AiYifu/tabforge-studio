import * as alphaTab from '@coderline/alphatab';

/**
 * Guitar Pro 5.10 (.gp5) binary writer.
 * Byte-accurate against the GP5.10 binary specification so scores created or edited
 * in TabForge Studio open cleanly in Guitar Pro 5, TuxGuitar, and alphaTab.
 */
class BinaryWriter {
  private buf: Uint8Array;
  private pos = 0;

  constructor(initialCapacity = 16384) {
    this.buf = new Uint8Array(initialCapacity);
  }

  private ensure(extra: number): void {
    if (this.pos + extra <= this.buf.length) return;
    let next = this.buf.length * 2;
    while (next < this.pos + extra) next *= 2;
    const grown = new Uint8Array(next);
    grown.set(this.buf.subarray(0, this.pos));
    this.buf = grown;
  }

  writeByte(v: number): void {
    this.ensure(1);
    this.buf[this.pos++] = v & 0xff;
  }

  writeSByte(v: number): void {
    this.writeByte(v < 0 ? 256 + v : v);
  }

  writeBool(v: boolean): void {
    this.writeByte(v ? 1 : 0);
  }

  writeBytes(bytes: Uint8Array): void {
    this.ensure(bytes.length);
    this.buf.set(bytes, this.pos);
    this.pos += bytes.length;
  }

  writeZeros(count: number): void {
    this.ensure(count);
    this.buf.fill(0, this.pos, this.pos + count);
    this.pos += count;
  }

  writeInt16LE(v: number): void {
    this.ensure(2);
    const dv = new DataView(this.buf.buffer, this.buf.byteOffset + this.pos, 2);
    dv.setInt16(0, v, true);
    this.pos += 2;
  }

  writeInt32LE(v: number): void {
    this.ensure(4);
    const dv = new DataView(this.buf.buffer, this.buf.byteOffset + this.pos, 4);
    dv.setInt32(0, v, true);
    this.pos += 4;
  }

  private encodeStr(str: string): Uint8Array {
    return new TextEncoder().encode(str || '');
  }

  /** Fixed-length string prefixed by 1-byte actual length (GP5 header, track name, chord name). */
  writeByteSizeString(str: string, fixedLength: number): void {
    const raw = this.encodeStr(str);
    const actualLen = Math.min(raw.length, fixedLength);
    this.writeByte(actualLen);
    this.writeBytes(raw.subarray(0, actualLen));
    if (fixedLength > actualLen) {
      this.writeZeros(fixedLength - actualLen);
    }
  }

  /** Int32(len + 1) + Byte(len) + chars (GP5 metadata strings / IntByte strings). */
  writeIntByteSizeString(str: string): void {
    const raw = this.encodeStr(str);
    const len = Math.min(raw.length, 255);
    this.writeInt32LE(len + 1);
    this.writeByte(len);
    this.writeBytes(raw.subarray(0, len));
  }

  /** Int32(len) + chars (GP5 lyrics strings). */
  writeIntSizeString(str: string): void {
    const raw = this.encodeStr(str);
    this.writeInt32LE(raw.length);
    this.writeBytes(raw);
  }

  toUint8Array(): Uint8Array {
    return this.buf.slice(0, this.pos);
  }
}

function durationToGp5Byte(dur: alphaTab.model.Duration): number {
  switch (dur) {
    case alphaTab.model.Duration.Whole:
      return -2;
    case alphaTab.model.Duration.Half:
      return -1;
    case alphaTab.model.Duration.Quarter:
      return 0;
    case alphaTab.model.Duration.Eighth:
      return 1;
    case alphaTab.model.Duration.Sixteenth:
      return 2;
    case alphaTab.model.Duration.ThirtySecond:
      return 3;
    case alphaTab.model.Duration.SixtyFourth:
      return 4;
    default:
      return 0;
  }
}

function dynamicToGp5Velocity(dyn: alphaTab.model.DynamicValue): number {
  switch (dyn) {
    case alphaTab.model.DynamicValue.PPP:
      return 1;
    case alphaTab.model.DynamicValue.PP:
      return 2;
    case alphaTab.model.DynamicValue.P:
      return 3;
    case alphaTab.model.DynamicValue.MP:
      return 4;
    case alphaTab.model.DynamicValue.MF:
      return 5;
    case alphaTab.model.DynamicValue.F:
      return 6;
    case alphaTab.model.DynamicValue.FF:
      return 7;
    case alphaTab.model.DynamicValue.FFF:
      return 8;
    default:
      return 6;
  }
}

function writeBeat(w: BinaryWriter, beat: alphaTab.model.Beat, stringCount: number): void {
  let flags = 0;
  if (beat.dots > 0) flags |= 0x01;
  if (beat.hasChord && beat.chord) flags |= 0x02;
  if (beat.text && beat.text.length > 0) flags |= 0x04;

  const hasBrush = beat.brushType !== alphaTab.model.BrushType.None;
  const hasFade = beat.fade !== alphaTab.model.FadeType.None;
  const hasVibrato = beat.vibrato !== alphaTab.model.VibratoType.None;
  const hasBeatEffects = hasBrush || hasFade || hasVibrato || beat.slap || beat.pop;
  if (hasBeatEffects) flags |= 0x08;

  if (beat.hasTuplet) flags |= 0x20;
  if (beat.isEmpty || beat.isRest) flags |= 0x40;

  w.writeByte(flags);

  if (flags & 0x40) {
    w.writeByte(beat.isEmpty ? 0x00 : 0x02);
  }

  w.writeSByte(durationToGp5Byte(beat.duration));

  if (flags & 0x20) {
    w.writeInt32LE(beat.tupletNumerator || 3);
  }

  // GP5 Chord block (matches Gp3To5Importer.readChord for >= 500)
  if (flags & 0x02) {
    const chord = beat.chord!;
    w.writeZeros(17);
    w.writeByteSizeString(chord.name || '', 21);
    w.writeZeros(4);
    w.writeInt32LE(chord.firstFret || 1);
    for (let i = 0; i < 7; i++) {
      w.writeInt32LE(i < chord.strings.length ? chord.strings[i] : -1);
    }
    const barres = chord.barreFrets ?? [];
    w.writeByte(Math.min(5, barres.length));
    for (let i = 0; i < 5; i++) {
      w.writeByte(i < barres.length ? barres[i] : 0);
    }
    w.writeZeros(26);
  }

  if (flags & 0x04) {
    w.writeIntByteSizeString(beat.text || '');
  }

  if (flags & 0x08) {
    let eff1 = 0;
    const eff2 = 0;
    if (hasVibrato) eff1 |= 0x02;
    if (hasFade) eff1 |= 0x10;
    if (beat.slap || beat.pop) eff1 |= 0x20;
    if (hasBrush) eff1 |= 0x40;

    w.writeByte(eff1);
    w.writeByte(eff2);

    if (eff1 & 0x20) {
      w.writeSByte(beat.slap ? 2 : 3);
    }
    if (eff1 & 0x40) {
      // GP5 order: strokeUp then strokeDown
      const isUp =
        beat.brushType === alphaTab.model.BrushType.BrushUp ||
        beat.brushType === alphaTab.model.BrushType.ArpeggioUp;
      w.writeByte(isUp ? 3 : 0);
      w.writeByte(isUp ? 0 : 3);
    }
  }

  // String bitmask: bit 6 (0x40) = highest string (guitar string 1), down to bit 0
  const notesByGp5Bit = new Map<number, alphaTab.model.Note>();
  if (!beat.isRest && !beat.isEmpty) {
    for (const note of beat.notes) {
      const guitarStringIndex = stringCount - note.string; // 0 = highest string
      if (guitarStringIndex >= 0 && guitarStringIndex < 7) {
        const bit = 6 - guitarStringIndex;
        notesByGp5Bit.set(bit, note);
      }
    }
  }

  let stringMask = 0;
  for (const bit of notesByGp5Bit.keys()) {
    stringMask |= 1 << bit;
  }
  w.writeByte(stringMask);

  for (let bit = 6; bit >= 0; bit--) {
    const note = notesByGp5Bit.get(bit);
    if (!note) continue;

    let noteFlags = 0x20 | 0x10; // has note type/fret + dynamics
    if (note.isGhost) noteFlags |= 0x04;
    if (note.accentuated === alphaTab.model.AccentuationType.Heavy) noteFlags |= 0x02;
    if (note.accentuated === alphaTab.model.AccentuationType.Normal) noteFlags |= 0x40;

    const hasBend = note.hasBend && note.bendPoints && note.bendPoints.length > 0;
    const hasHarmonic = note.harmonicType !== alphaTab.model.HarmonicType.None;
    const hasSlide =
      note.slideOutType !== alphaTab.model.SlideOutType.None ||
      note.slideInType !== alphaTab.model.SlideInType.None;
    const hasNoteEffects =
      hasBend ||
      note.isHammerPullOrigin ||
      note.isLetRing ||
      note.isPalmMute ||
      note.isStaccato ||
      hasHarmonic ||
      hasSlide ||
      note.vibrato !== alphaTab.model.VibratoType.None;

    if (hasNoteEffects) noteFlags |= 0x08;

    w.writeByte(noteFlags);
    const noteType = note.isTieDestination ? 2 : note.isDead ? 3 : 1;
    w.writeByte(noteType);
    w.writeSByte(dynamicToGp5Velocity(note.dynamics));
    w.writeSByte(Math.max(0, Math.min(30, Number.isFinite(note.fret) ? note.fret : 0)));
    w.writeByte(0); // GP5 swapAccidentals flags byte

    if (hasNoteEffects) {
      let ne1 = 0;
      let ne2 = 0;
      if (hasBend) ne1 |= 0x01;
      if (note.isHammerPullOrigin) ne1 |= 0x02;
      if (note.isLetRing) ne1 |= 0x08;

      if (note.isStaccato) ne2 |= 0x01;
      if (note.isPalmMute) ne2 |= 0x02;
      if (hasSlide) ne2 |= 0x08;
      if (hasHarmonic) ne2 |= 0x10;
      if (note.vibrato !== alphaTab.model.VibratoType.None) ne2 |= 0x40;

      w.writeByte(ne1);
      w.writeByte(ne2);

      if (ne1 & 0x01) {
        const pts = note.bendPoints!;
        w.writeByte(1);
        w.writeInt32LE((note.maxBendPoint?.value ?? 4) * 25);
        w.writeInt32LE(pts.length);
        for (const p of pts) {
          w.writeInt32LE(p.offset);
          w.writeInt32LE(p.value * 25);
          w.writeBool(false);
        }
      }

      if (ne2 & 0x08) {
        let slideByte = 0;
        if (note.slideOutType === alphaTab.model.SlideOutType.Shift) slideByte |= 0x01;
        if (note.slideOutType === alphaTab.model.SlideOutType.Legato) slideByte |= 0x02;
        if (note.slideOutType === alphaTab.model.SlideOutType.OutDown) slideByte |= 0x04;
        if (note.slideOutType === alphaTab.model.SlideOutType.OutUp) slideByte |= 0x08;
        if (note.slideInType === alphaTab.model.SlideInType.IntoFromBelow) slideByte |= 0x10;
        if (note.slideInType === alphaTab.model.SlideInType.IntoFromAbove) slideByte |= 0x20;
        w.writeSByte(slideByte || 0x01);
      }

      if (ne2 & 0x10) {
        if (note.harmonicType === alphaTab.model.HarmonicType.Natural) {
          w.writeByte(1);
        } else if (note.harmonicType === alphaTab.model.HarmonicType.Artificial) {
          w.writeByte(2);
          w.writeByte(0);
          w.writeByte(0);
          w.writeByte(0);
        } else if (note.harmonicType === alphaTab.model.HarmonicType.Tap) {
          w.writeByte(3);
          w.writeByte(Math.min(24, (note.fret || 0) + 12));
        } else if (note.harmonicType === alphaTab.model.HarmonicType.Pinch) {
          w.writeByte(4);
        } else {
          w.writeByte(5);
        }
      }
    }
  }

  // GP5 beat flags2
  w.writeInt16LE(0);
}

/**
 * Exports an alphaTab Score instance to a valid Guitar Pro 5.10 (.gp5) binary file.
 */
export function exportScoreToGp5(score: alphaTab.model.Score): Uint8Array {
  const w = new BinaryWriter(32768);

  // 1. Version header
  w.writeByteSizeString('FICHIER GUITAR PRO v5.10', 30);

  // 2. Song info (9 IntByteSize strings + notices)
  w.writeIntByteSizeString(score.title || 'Untitled');
  w.writeIntByteSizeString(score.subTitle || '');
  w.writeIntByteSizeString(score.artist || '');
  w.writeIntByteSizeString(score.album || '');
  w.writeIntByteSizeString(score.words || '');
  w.writeIntByteSizeString(score.music || '');
  w.writeIntByteSizeString(score.copyright || '');
  w.writeIntByteSizeString(score.tab || 'TabForge Studio');
  w.writeIntByteSizeString(score.instructions || '');

  const noticeLines = score.notices ? score.notices.split(/\r?\n/) : [];
  w.writeInt32LE(noticeLines.length);
  for (const line of noticeLines) {
    w.writeIntByteSizeString(line);
  }

  // 3. Lyrics (trackIndex + 5 blocks)
  w.writeInt32LE(1);
  for (let i = 0; i < 5; i++) {
    w.writeInt32LE(1);
    w.writeIntSizeString('');
  }

  // 4. GP5.10 RSE Master Effect (19 bytes)
  w.writeZeros(19);

  // 5. Page setup (28 bytes + Int16 flags + 10 template IntByteSize strings)
  w.writeInt32LE(210);
  w.writeInt32LE(297);
  w.writeInt32LE(10);
  w.writeInt32LE(10);
  w.writeInt32LE(15);
  w.writeInt32LE(10);
  w.writeInt32LE(100);
  w.writeInt16LE(0x01ff);
  const templates = [
    '%TITLE%',
    '%SUBTITLE%',
    '%ARTIST%',
    '%ALBUM%',
    'Words by %WORDS%',
    'Music by %MUSIC%',
    'Words & Music by %WORDSMUSIC%',
    'Copyright %COPYRIGHT%',
    'All Rights Reserved',
    'Page %N%/%P%',
  ];
  for (const t of templates) {
    w.writeIntByteSizeString(t);
  }

  // 6. Tempo & key
  w.writeIntByteSizeString(score.tempoLabel || '');
  w.writeInt32LE(Math.max(30, Math.min(300, Math.round(score.tempo || 120))));
  w.writeBool(false); // hide tempo (GP5.10)
  w.writeInt32LE(score.masterBars[0]?.keySignature ?? 0);
  w.writeByte(0); // octave

  // 7. 64 MIDI channels (4 ports x 16 channels)
  const channelInfo = new Map<number, { program: number; volume: number; balance: number }>();
  for (const track of score.tracks) {
    const port = Math.max(0, Math.min(3, track.playbackInfo.port || 0));
    const ch = Math.max(0, Math.min(15, track.playbackInfo.primaryChannel % 16));
    channelInfo.set(port * 16 + ch, {
      program: track.playbackInfo.program,
      volume: track.playbackInfo.volume,
      balance: track.playbackInfo.balance,
    });
  }

  for (let idx = 0; idx < 64; idx++) {
    const info = channelInfo.get(idx);
    w.writeInt32LE(info ? info.program : 25);
    w.writeByte(info ? Math.min(16, Math.max(0, info.volume)) : 14);
    w.writeByte(info ? Math.min(16, Math.max(0, info.balance)) : 8);
    w.writeByte(0); // chorus
    w.writeByte(0); // reverb
    w.writeByte(0); // phaser
    w.writeByte(0); // tremolo
    w.writeZeros(2);
  }

  // 8. 19 musical directions (Int16 = -1) + 4-byte master reverb
  for (let i = 0; i < 19; i++) {
    w.writeInt16LE(-1);
  }
  w.writeInt32LE(0);

  // 9. Counts
  const barCount = Math.max(1, score.masterBars.length);
  const trackCount = Math.max(1, score.tracks.length);
  w.writeInt32LE(barCount);
  w.writeInt32LE(trackCount);

  // 10. MasterBars (matches Gp3To5Importer.readMasterBar for >= 500)
  let prevNum = -1;
  let prevDen = -1;
  for (let i = 0; i < barCount; i++) {
    const mb = score.masterBars[i];
    let flags = 0;
    const num = mb.timeSignatureNumerator || 4;
    const den = mb.timeSignatureDenominator || 4;
    if (i === 0 || num !== prevNum) flags |= 0x01;
    if (i === 0 || den !== prevDen) flags |= 0x02;
    if (mb.isRepeatStart) flags |= 0x04;
    if (mb.repeatCount > 1) flags |= 0x08;
    if (mb.section && mb.section.text) flags |= 0x20;
    if (mb.isDoubleBar) flags |= 0x80;

    w.writeByte(flags);
    if (flags & 0x01) w.writeByte(num);
    if (flags & 0x02) w.writeByte(den);
    if (flags & 0x08) w.writeByte(Math.min(100, mb.repeatCount));
    if (flags & 0x20) {
      w.writeIntByteSizeString(mb.section!.text);
      w.writeByte(220);
      w.writeByte(80);
      w.writeByte(40);
      w.writeByte(0);
    }
    if ((flags & 0x03) !== 0) {
      w.writeByte(2);
      w.writeByte(2);
      w.writeByte(2);
      w.writeByte(2);
    }
    w.writeByte(mb.alternateEndings & 0xff);
    w.writeByte(0); // triplet feel
    w.writeByte(0); // GP5 bar trailing byte

    prevNum = num;
    prevDen = den;
  }

  // 11. Tracks (matches Gp3To5Importer.readTrack for >= 510)
  for (let t = 0; t < trackCount; t++) {
    const track = score.tracks[t];
    const staff = track.staves[0];
    const isPerc = Boolean(staff?.isPercussion);
    const tuning = staff && staff.tuning.length > 0 ? staff.tuning : [64, 59, 55, 50, 45, 40];

    let flags = 0;
    if (isPerc) flags |= 0x01;
    if (track.playbackInfo.isSolo) flags |= 0x10;
    if (track.playbackInfo.isMute) flags |= 0x20;
    w.writeByte(flags);

    w.writeByteSizeString(track.name || `Track ${t + 1}`, 40);

    const strCount = Math.max(1, Math.min(7, tuning.length));
    w.writeInt32LE(strCount);
    for (let s = 0; s < 7; s++) {
      w.writeInt32LE(s < tuning.length ? tuning[s] : 0);
    }

    const port = Math.max(0, Math.min(3, track.playbackInfo.port || 0)) + 1;
    const ch = Math.max(0, Math.min(15, track.playbackInfo.primaryChannel % 16)) + 1;
    const effCh = Math.max(0, Math.min(15, track.playbackInfo.secondaryChannel % 16)) + 1;
    w.writeInt32LE(port);
    w.writeInt32LE(ch);
    w.writeInt32LE(effCh);
    w.writeInt32LE(24); // fret count
    w.writeInt32LE(staff?.capo ?? 0);

    const col = track.color;
    w.writeByte(col ? col.r : 217);
    w.writeByte(col ? col.g : 119);
    w.writeByte(col ? col.b : 6);
    w.writeByte(0);

    // GP5 staffFlags + display/RSE extension
    let staffFlags = 0;
    if (!staff || staff.showTablature) staffFlags |= 0x01;
    if (!staff || staff.showStandardNotation) staffFlags |= 0x02;
    w.writeByte(staffFlags);
    w.writeByte(0);
    w.writeByte(0);
    w.writeByte(track.playbackInfo.bank || 0);
    w.writeByte(0);
    w.writeInt32LE(0); // clef hint
    w.writeInt32LE(0);
    w.writeInt32LE(0);
    w.writeZeros(10);
    w.writeByte(0);
    w.writeByte(0);
    // _readRseBank (16 bytes)
    w.writeInt32LE(-1);
    w.writeInt32LE(1);
    w.writeInt32LE(0);
    w.writeInt32LE(1);
    // GP5.10 extra: 4 bytes + 2 IntByteSize strings
    w.writeInt32LE(0);
    w.writeIntByteSizeString('');
    w.writeIntByteSizeString('');
  }

  // 12. Bars (for each bar, for each track: 1 header byte + Voice 1 + Voice 2)
  for (let b = 0; b < barCount; b++) {
    for (let t = 0; t < trackCount; t++) {
      const track = score.tracks[t];
      const staff = track.staves[0];
      const bar = staff?.bars[b];
      const stringCount = Math.max(1, staff?.tuning.length || 6);

      w.writeByte(0); // GP5 bar leading byte

      for (let v = 0; v < 2; v++) {
        const voice = bar?.voices[v];
        const beats = voice && voice.beats.length > 0 ? voice.beats : [];
        if (v === 0 && beats.length === 0) {
          w.writeInt32LE(1);
          w.writeByte(0x40);
          w.writeByte(0x02);
          w.writeSByte(-2);
          w.writeByte(0);
          w.writeInt16LE(0);
        } else {
          w.writeInt32LE(beats.length);
          for (const beat of beats) {
            writeBeat(w, beat, stringCount);
          }
        }
      }
    }
  }

  return w.toUint8Array();
}
