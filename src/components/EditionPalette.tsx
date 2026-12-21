import React, { useState } from 'react';
import * as alphaTab from '@coderline/alphatab';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { CHORD_PRESETS, ChordPreset } from '../music/guitarTheory';

export interface ActiveBeatInspector {
  duration: alphaTab.model.Duration;
  dots: number;
  isTriplet: boolean;
  isRest: boolean;
  isTie: boolean;
  isDead: boolean;
  isGhost: boolean;
  isHammerPull: boolean;
  slideOut: alphaTab.model.SlideOutType;
  hasBend: boolean;
  isPalmMute: boolean;
  isLetRing: boolean;
  vibrato: alphaTab.model.VibratoType;
  harmonic: alphaTab.model.HarmonicType;
  accent: alphaTab.model.AccentuationType;
  brush: alphaTab.model.BrushType;
  dynamic: alphaTab.model.DynamicValue;
  isRepeatStart: boolean;
  repeatCount: number;
  timeSigNum: number;
  timeSigDen: number;
  sectionText: string;
}

export interface EditionPaletteProps {
  active: ActiveBeatInspector;
  onSetDuration: (d: alphaTab.model.Duration) => void;
  onCycleDots: () => void;
  onToggleTriplet: () => void;
  onToggleRest: () => void;
  onToggleTie: () => void;
  onToggleHammerPull: () => void;
  onCycleSlide: () => void;
  onCycleBend: () => void;
  onTogglePalmMute: () => void;
  onToggleLetRing: () => void;
  onToggleDeadNote: () => void;
  onToggleGhostNote: () => void;
  onToggleVibrato: () => void;
  onCycleHarmonic: () => void;
  onCycleAccent: () => void;
  onCycleBrush: () => void;
  onSetDynamic: (d: alphaTab.model.DynamicValue) => void;
  onApplyChord: (chord: ChordPreset) => void;
  onInsertBeat: () => void;
  onDeleteBeat: () => void;
  onInsertBar: () => void;
  onDeleteBar: () => void;
  onToggleRepeatStart: () => void;
  onCycleRepeatEnd: () => void;
  onSetTimeSig: (num: number, den: number) => void;
  onSetSection: (text: string) => void;
}

const DURATIONS: Array<{ value: alphaTab.model.Duration; label: string; symbol: string }> = [
  { value: alphaTab.model.Duration.Whole, label: '全音符 (1)', symbol: '𝅝' },
  { value: alphaTab.model.Duration.Half, label: '二分音符 (1/2)', symbol: '𝅗𝅥' },
  { value: alphaTab.model.Duration.Quarter, label: '四分音符 (1/4)', symbol: '♩' },
  { value: alphaTab.model.Duration.Eighth, label: '八分音符 (1/8)', symbol: '♪' },
  { value: alphaTab.model.Duration.Sixteenth, label: '十六分音符 (1/16)', symbol: '♬' },
  { value: alphaTab.model.Duration.ThirtySecond, label: '三十二分音符 (1/32)', symbol: '1/32' },
];

const DYNAMICS: Array<{ value: alphaTab.model.DynamicValue; label: string }> = [
  { value: alphaTab.model.DynamicValue.PPP, label: 'ppp' },
  { value: alphaTab.model.DynamicValue.PP, label: 'pp' },
  { value: alphaTab.model.DynamicValue.P, label: 'p' },
  { value: alphaTab.model.DynamicValue.MP, label: 'mp' },
  { value: alphaTab.model.DynamicValue.MF, label: 'mf' },
  { value: alphaTab.model.DynamicValue.F, label: 'f' },
  { value: alphaTab.model.DynamicValue.FF, label: 'ff' },
  { value: alphaTab.model.DynamicValue.FFF, label: 'fff' },
];

export const EditionPalette: React.FC<EditionPaletteProps> = (props) => {
  const { active } = props;
  const [chordCat, setChordCat] = useState<'major' | 'minor' | 'seventh' | 'power'>('major');
  const [openChords, setOpenChords] = useState(false);
  const [openDynamics, setOpenDynamics] = useState(false);
  const [openBars, setOpenBars] = useState(true);

  return (
    <aside className="left-palette" aria-label="制谱工具面板">
      {/* 1. Note Durations (Always visible — highest frequency) */}
      <div className="palette-section">
        <div className="palette-heading">
          <span>音符时值</span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)' }}>+ / -</span>
        </div>
        <div className="palette-grid">
          {DURATIONS.map((d) => (
            <button
              key={d.value}
              className={`pal-btn ${active.duration === d.value ? 'active' : ''}`}
              title={d.label}
              onClick={() => props.onSetDuration(d.value)}
              style={{ fontSize: d.symbol.length > 2 ? 'var(--fs-xs)' : 15 }}
            >
              {d.symbol}
            </button>
          ))}
        </div>
        <div className="palette-grid cols-4">
          <button
            className={`pal-btn ${active.dots > 0 ? 'active' : ''}`}
            title="附点 / 双附点 (.)"
            onClick={props.onCycleDots}
          >
            {active.dots === 2 ? '..' : '•'}
          </button>
          <button
            className={`pal-btn ${active.isTriplet ? 'active' : ''}`}
            title="三连音 3:2 (T)"
            onClick={props.onToggleTriplet}
          >
            3:2
          </button>
          <button
            className={`pal-btn ${active.isRest ? 'active' : ''}`}
            title="休止符 (R)"
            onClick={props.onToggleRest}
          >
            休止
          </button>
          <button
            className={`pal-btn ${active.isTie ? 'active' : ''}`}
            title="延音线 Tie (L)"
            onClick={props.onToggleTie}
          >
            连音
          </button>
        </div>
      </div>

      {/* 2. Core Guitar Techniques */}
      <div className="palette-section">
        <div className="palette-heading">
          <span>常用技巧</span>
        </div>
        <div className="palette-grid cols-2">
          <button
            className={`pal-btn ${active.isHammerPull ? 'active' : ''}`}
            title="击弦 / 勾弦 (H)"
            onClick={props.onToggleHammerPull}
          >
            击勾 H/P
          </button>
          <button
            className={`pal-btn ${active.slideOut !== alphaTab.model.SlideOutType.None ? 'active' : ''}`}
            title="滑音 (S)"
            onClick={props.onCycleSlide}
          >
            滑音
          </button>
          <button
            className={`pal-btn ${active.hasBend ? 'active' : ''}`}
            title="推弦 (B)"
            onClick={props.onCycleBend}
          >
            推弦
          </button>
          <button
            className={`pal-btn ${active.isPalmMute ? 'active' : ''}`}
            title="闷音 Palm Mute (P)"
            onClick={props.onTogglePalmMute}
          >
            闷音 PM
          </button>
          <button
            className={`pal-btn ${active.vibrato !== alphaTab.model.VibratoType.None ? 'active' : ''}`}
            title="颤音 Vibrato (V)"
            onClick={props.onToggleVibrato}
          >
            颤音
          </button>
          <button
            className={`pal-btn ${active.harmonic !== alphaTab.model.HarmonicType.None ? 'active' : ''}`}
            title="泛音 (N)"
            onClick={props.onCycleHarmonic}
          >
            泛音
          </button>
          <button
            className={`pal-btn ${active.isDead ? 'active' : ''}`}
            title="死音 X (X)"
            onClick={props.onToggleDeadNote}
          >
            死音 X
          </button>
          <button
            className={`pal-btn ${active.brush !== alphaTab.model.BrushType.None ? 'active' : ''}`}
            title="扫弦 / 琶音 (A)"
            onClick={props.onCycleBrush}
          >
            扫弦
          </button>
        </div>
      </div>

      {/* 3. Collapsible Bar & Measure Section */}
      <div className="palette-section">
        <button
          className="palette-collapse-btn"
          onClick={() => setOpenBars((v) => !v)}
        >
          <span>小节与反复</span>
          {openBars ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        </button>
        {openBars && (
          <>
            <div className="palette-grid cols-2">
              <button className="pal-btn" title="在当前拍后插入新拍 (Insert)" onClick={props.onInsertBeat}>
                + 插拍
              </button>
              <button className="pal-btn" title="删除当前拍" onClick={props.onDeleteBeat}>
                - 删拍
              </button>
              <button className="pal-btn" title="在当前小节后插入新小节" onClick={props.onInsertBar}>
                + 新小节
              </button>
              <button className="pal-btn" title="删除当前小节" onClick={props.onDeleteBar}>
                - 删小节
              </button>
              <button
                className={`pal-btn ${active.isRepeatStart ? 'active' : ''}`}
                title="反复记号起点"
                onClick={props.onToggleRepeatStart}
              >
                反复 |:
              </button>
              <button
                className={`pal-btn ${active.repeatCount > 1 ? 'active' : ''}`}
                title="反复记号终点"
                onClick={props.onCycleRepeatEnd}
              >
                {active.repeatCount > 1 ? `:| ${active.repeatCount}x` : '反复 :|'}
              </button>
            </div>
            <div className="palette-grid cols-4" style={{ marginTop: 2 }}>
              {[
                [4, 4],
                [3, 4],
                [6, 8],
                [5, 4],
              ].map(([n, d]) => {
                const isCur = active.timeSigNum === n && active.timeSigDen === d;
                return (
                  <button
                    key={`${n}/${d}`}
                    className={`pal-btn tabular-nums ${isCur ? 'active' : ''}`}
                    title={`将当前小节设为 ${n}/${d} 拍`}
                    onClick={() => props.onSetTimeSig(n, d)}
                  >
                    {n}/{d}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* 4. Collapsible Chord Library */}
      <div className="palette-section">
        <button
          className="palette-collapse-btn"
          onClick={() => setOpenChords((v) => !v)}
        >
          <span>快速插入和弦</span>
          {openChords ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        </button>
        {openChords && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div style={{ display: 'flex', gap: 3 }}>
              {(['major', 'minor', 'seventh', 'power'] as const).map((cat) => (
                <button
                  key={cat}
                  className={`pal-btn ${chordCat === cat ? 'active' : ''}`}
                  style={{ flex: 1, minHeight: 22 }}
                  onClick={() => setChordCat(cat)}
                >
                  {cat === 'major' ? '大' : cat === 'minor' ? '小' : cat === 'seventh' ? '七' : '5'}
                </button>
              ))}
            </div>
            <div className="palette-grid cols-4">
              {CHORD_PRESETS.filter((c) => c.category === chordCat).map((ch) => (
                <button
                  key={ch.name}
                  className="pal-btn"
                  style={{ minHeight: 24 }}
                  title={`填入 ${ch.name} 和弦`}
                  onClick={() => props.onApplyChord(ch)}
                >
                  {ch.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 5. Collapsible Dynamics & Extra Articulations */}
      <div className="palette-section">
        <button
          className="palette-collapse-btn"
          onClick={() => setOpenDynamics((v) => !v)}
        >
          <span>力度与进阶记号</span>
          {openDynamics ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        </button>
        {openDynamics && (
          <>
            <div className="palette-grid cols-4">
              {DYNAMICS.map((dyn) => (
                <button
                  key={dyn.value}
                  className={`pal-btn ${active.dynamic === dyn.value ? 'active' : ''}`}
                  style={{ minHeight: 24, fontStyle: 'italic', fontFamily: 'Georgia, serif' }}
                  onClick={() => props.onSetDynamic(dyn.value)}
                >
                  {dyn.label}
                </button>
              ))}
            </div>
            <div className="palette-grid cols-2" style={{ marginTop: 2 }}>
              <button
                className={`pal-btn ${active.isLetRing ? 'active' : ''}`}
                title="保持余音 Let Ring (I)"
                onClick={props.onToggleLetRing}
              >
                余音 Ring
              </button>
              <button
                className={`pal-btn ${active.accent !== alphaTab.model.AccentuationType.None ? 'active' : ''}`}
                title="重音 / 强重音"
                onClick={props.onCycleAccent}
              >
                重音 &gt;
              </button>
              <button
                className={`pal-btn ${active.isGhost ? 'active' : ''}`}
                title="幽灵音 Ghost Note (G)"
                onClick={props.onToggleGhostNote}
              >
                幽灵音
              </button>
              <button
                className={`pal-btn ${active.sectionText ? 'active' : ''}`}
                title="循环切换段落名"
                onClick={() => {
                  const seq = ['', 'Intro', 'Verse', 'Chorus', 'Solo'];
                  const next = seq[(seq.indexOf(active.sectionText) + 1) % seq.length];
                  props.onSetSection(next);
                }}
              >
                {active.sectionText || '段落名'}
              </button>
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
