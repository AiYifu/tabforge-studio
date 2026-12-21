import React, { useState } from 'react';
import * as alphaTab from '@coderline/alphatab';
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
  const [showChords, setShowChords] = useState(false);

  return (
    <aside className="left-palette" aria-label="制谱工具面板">
      {/* 1. Note Durations */}
      <div className="palette-section">
        <div className="palette-heading">
          <span>音符时值</span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10 }}>+ / -</span>
        </div>
        <div className="palette-grid">
          {DURATIONS.map((d) => (
            <button
              key={d.value}
              className={`pal-btn ${active.duration === d.value ? 'active' : ''}`}
              title={d.label}
              onClick={() => props.onSetDuration(d.value)}
              style={{ fontSize: d.symbol.length > 2 ? 11 : 15 }}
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
            <span className="kbd-hint">.</span>
          </button>
          <button
            className={`pal-btn ${active.isTriplet ? 'active' : ''}`}
            title="三连音 3:2 (T)"
            onClick={props.onToggleTriplet}
          >
            3:2
            <span className="kbd-hint">T</span>
          </button>
          <button
            className={`pal-btn ${active.isRest ? 'active' : ''}`}
            title="休止符 (R)"
            onClick={props.onToggleRest}
          >
            休止
            <span className="kbd-hint">R</span>
          </button>
          <button
            className={`pal-btn ${active.isTie ? 'active' : ''}`}
            title="延音线 Tie (L)"
            onClick={props.onToggleTie}
          >
            连音
            <span className="kbd-hint">L</span>
          </button>
        </div>
      </div>

      {/* 2. Guitar Techniques */}
      <div className="palette-section">
        <div className="palette-heading">
          <span>吉他演奏技巧</span>
        </div>
        <div className="palette-grid cols-2">
          <button
            className={`pal-btn ${active.isHammerPull ? 'active' : ''}`}
            title="击弦 / 勾弦 Hammer-On / Pull-Off (H)"
            onClick={props.onToggleHammerPull}
          >
            击勾 H/P
            <span className="kbd-hint">H</span>
          </button>
          <button
            className={`pal-btn ${active.slideOut !== alphaTab.model.SlideOutType.None ? 'active' : ''}`}
            title="滑音循环切换：连滑 / 移滑 / 上滑 / 下滑 (S)"
            onClick={props.onCycleSlide}
          >
            滑音 Slide
            <span className="kbd-hint">S</span>
          </button>
          <button
            className={`pal-btn ${active.hasBend ? 'active' : ''}`}
            title="推弦循环：半音 / 全音 / 推放 / 取消 (B)"
            onClick={props.onCycleBend}
          >
            推弦 Bend
            <span className="kbd-hint">B</span>
          </button>
          <button
            className={`pal-btn ${active.isPalmMute ? 'active' : ''}`}
            title="右手制音 / 闷音 Palm Mute (P)"
            onClick={props.onTogglePalmMute}
          >
            闷音 P.M.
            <span className="kbd-hint">P</span>
          </button>
          <button
            className={`pal-btn ${active.vibrato !== alphaTab.model.VibratoType.None ? 'active' : ''}`}
            title="揉弦 / 颤音 Vibrato (V)"
            onClick={props.onToggleVibrato}
          >
            颤音 Vib
            <span className="kbd-hint">V</span>
          </button>
          <button
            className={`pal-btn ${active.harmonic !== alphaTab.model.HarmonicType.None ? 'active' : ''}`}
            title="泛音循环：自然 / 人工 / 捏泛音 (N)"
            onClick={props.onCycleHarmonic}
          >
            泛音 Harm
            <span className="kbd-hint">N</span>
          </button>
          <button
            className={`pal-btn ${active.isDead ? 'active' : ''}`}
            title="闷击死音 Dead Note X (X)"
            onClick={props.onToggleDeadNote}
          >
            死音 X
            <span className="kbd-hint">X</span>
          </button>
          <button
            className={`pal-btn ${active.isLetRing ? 'active' : ''}`}
            title="保持余音 Let Ring (I)"
            onClick={props.onToggleLetRing}
          >
            余音 Ring
            <span className="kbd-hint">I</span>
          </button>
          <button
            className={`pal-btn ${active.brush !== alphaTab.model.BrushType.None ? 'active' : ''}`}
            title="扫弦 / 琶音循环 (A)"
            onClick={props.onCycleBrush}
          >
            扫弦/琶音
            <span className="kbd-hint">A</span>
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
            幽灵音 (n)
            <span className="kbd-hint">G</span>
          </button>
          <button
            className={`pal-btn ${showChords ? 'active' : ''}`}
            title="快速插入常用和弦指法与和弦图"
            onClick={() => setShowChords((v) => !v)}
          >
            和弦库 {showChords ? '▴' : '▾'}
          </button>
        </div>

        {showChords && (
          <div className="panel-block" style={{ padding: 6, gap: 6 }}>
            <div style={{ display: 'flex', gap: 3 }}>
              {(['major', 'minor', 'seventh', 'power'] as const).map((cat) => (
                <button
                  key={cat}
                  className={`pal-btn ${chordCat === cat ? 'active' : ''}`}
                  style={{ flex: 1, height: 22, fontSize: 10 }}
                  onClick={() => setChordCat(cat)}
                >
                  {cat === 'major' ? '大' : cat === 'minor' ? '小' : cat === 'seventh' ? '七' : '强力'}
                </button>
              ))}
            </div>
            <div className="palette-grid cols-4">
              {CHORD_PRESETS.filter((c) => c.category === chordCat).map((ch) => (
                <button
                  key={ch.name}
                  className="pal-btn"
                  style={{ height: 24, fontSize: 11 }}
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

      {/* 3. Dynamics */}
      <div className="palette-section">
        <div className="palette-heading">
          <span>力度 Dynamics</span>
        </div>
        <div className="palette-grid cols-4">
          {DYNAMICS.map((dyn) => (
            <button
              key={dyn.value}
              className={`pal-btn ${active.dynamic === dyn.value ? 'active' : ''}`}
              style={{ height: 24, fontStyle: 'italic', fontFamily: 'Georgia, serif' }}
              onClick={() => props.onSetDynamic(dyn.value)}
            >
              {dyn.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4. Measure & Structure */}
      <div className="palette-section">
        <div className="palette-heading">
          <span>小节与结构</span>
        </div>
        <div className="palette-grid cols-2">
          <button className="pal-btn" title="在当前拍后插入新拍 (Insert)" onClick={props.onInsertBeat}>
            + 插入拍
          </button>
          <button className="pal-btn" title="删除当前拍" onClick={props.onDeleteBeat}>
            - 删除拍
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
            title="反复记号终点（循环切换 2x/3x/4x/关）"
            onClick={props.onCycleRepeatEnd}
          >
            {active.repeatCount > 1 ? `:| ${active.repeatCount}x` : '反复 :|'}
          </button>
        </div>

        {/* Quick Time Signatures */}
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
                style={{ height: 24 }}
                title={`将当前小节设为 ${n}/${d} 拍`}
                onClick={() => props.onSetTimeSig(n, d)}
              >
                {n}/{d}
              </button>
            );
          })}
        </div>

        {/* Quick Section Labels */}
        <div className="palette-grid cols-2" style={{ marginTop: 2 }}>
          {['Intro', 'Verse', 'Chorus', 'Solo'].map((sec) => (
            <button
              key={sec}
              className={`pal-btn ${active.sectionText === sec ? 'active' : ''}`}
              style={{ height: 24, fontSize: 11 }}
              title={`切换段落标记 ${sec}`}
              onClick={() => props.onSetSection(active.sectionText === sec ? '' : sec)}
            >
              {sec}
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
};
