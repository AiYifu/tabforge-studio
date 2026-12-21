import React from 'react';
import * as alphaTab from '@coderline/alphatab';
import { Guitar, Music2, Sparkles, X } from 'lucide-react';
import {
  ChordSegment,
  ScaleMatch,
  ScoreHarmonyAnalysis,
} from '../music/harmonyAnalyzer';

export interface FretboardScaleOverlay {
  label: string;
  rootPc: number;
  pitchClasses: number[];
}

export interface HarmonyAnalysisPanelProps {
  score: alphaTab.model.Score;
  analysis: ScoreHarmonyAnalysis;
  selectedTrackOverride: number | 'auto';
  currentBarIndex: number;
  activeScaleOverlay: FretboardScaleOverlay | null;
  onChangeMelodyTrack: (trackIdx: number | 'auto') => void;
  onJumpToBar: (barIndex: number) => void;
  onToggleScaleOverlay: (scale: ScaleMatch) => void;
  onClearScaleOverlay: () => void;
}

function functionBadgeStyle(fn: ChordSegment['harmonicFunction']): {
  bg: string;
  border: string;
  text: string;
} {
  switch (fn) {
    case 'Tonic':
      return {
        bg: 'rgba(229, 160, 13, 0.14)',
        border: 'rgba(229, 160, 13, 0.45)',
        text: '#f5b427',
      };
    case 'Subdominant':
      return {
        bg: 'rgba(59, 130, 246, 0.14)',
        border: 'rgba(59, 130, 246, 0.42)',
        text: '#60a5fa',
      };
    case 'Dominant':
      return {
        bg: 'rgba(239, 68, 68, 0.14)',
        border: 'rgba(239, 68, 68, 0.42)',
        text: '#f87171',
      };
    case 'Borrowed':
      return {
        bg: 'rgba(168, 85, 247, 0.14)',
        border: 'rgba(168, 85, 247, 0.42)',
        text: '#c084fc',
      };
    default:
      return {
        bg: '#1a1e26',
        border: '#2e3442',
        text: '#6e7687',
      };
  }
}

export const HarmonyAnalysisPanel: React.FC<HarmonyAnalysisPanelProps> = ({
  score,
  analysis,
  selectedTrackOverride,
  currentBarIndex,
  activeScaleOverlay,
  onChangeMelodyTrack,
  onJumpToBar,
  onToggleScaleOverlay,
  onClearScaleOverlay,
}) => {
  const { key, alternativeKeys, chords, melodyScales, patterns, summaryText } = analysis;

  return (
    <div className="drawer-content">
      {/* 1. Key & Tonal Center */}
      <div className="panel-block">
        <div className="panel-block-title">
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Sparkles size={14} color="#e5a00d" />
            调性与总览（自动识别）
          </span>
          {key.confidence > 0 && (
            <span className="status-pill ok tabular-nums">置信度 {key.confidence}%</span>
          )}
        </div>

        <div
          style={{
            background: '#12151c',
            border: '1px solid #2a303d',
            borderRadius: 5,
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ fontSize: 'var(--fs-xl)', fontWeight: 700, color: '#f5b427' }}>
              {key.labelZh}
            </span>
            <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
              {key.label} · 关系调 {key.relativeLabel}
            </span>
          </div>

          <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            {summaryText}
          </div>

          {alternativeKeys.length > 0 && analysis.totalAnalyzedNotes > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 2 }}>
              <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>备选调性：</span>
              {alternativeKeys.map((alt) => (
                <span
                  key={`${alt.rootPc}-${alt.mode}`}
                  style={{
                    fontSize: 'var(--fs-xs)',
                    padding: '1px 6px',
                    borderRadius: 3,
                    background: '#1c202a',
                    border: '1px solid #2e3442',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {alt.labelZh} ({alt.confidence}%)
                </span>
              ))}
            </div>
          )}
        </div>

        {patterns.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {patterns.map((p, idx) => (
              <div
                key={idx}
                style={{
                  background: 'rgba(229, 160, 13, 0.08)',
                  border: '1px solid rgba(229, 160, 13, 0.35)',
                  borderRadius: 5,
                  padding: '7px 9px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 3,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <strong style={{ fontSize: 'var(--fs-sm)', color: '#f5b427' }}>{p.romanPattern}</strong>
                  <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                    Bar {p.bars[0]}–{p.bars[p.bars.length - 1]}
                  </span>
                </div>
                <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-primary)', fontWeight: 600 }}>
                  {p.name}
                </div>
                <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                  {p.description}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2. Bar-by-Bar Harmony & Chord Progression */}
      <div className="panel-block">
        <div className="panel-block-title">
          <span>和声进行与级数 (Harmony)</span>
          <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>点击小节跳转</span>
        </div>

        {/* Function Legend */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
          <span style={{ color: '#f5b427' }}>● 主 (T)</span>
          <span style={{ color: '#60a5fa' }}>● 下属 (S)</span>
          <span style={{ color: '#f87171' }}>● 属 (D)</span>
          <span style={{ color: '#c084fc' }}>● 借用/离调</span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 5,
            maxHeight: 220,
            overflowY: 'auto',
            paddingRight: 2,
          }}
        >
          {chords.map((seg, i) => {
            const st = functionBadgeStyle(seg.harmonicFunction);
            const isCur = seg.barIndex === currentBarIndex;
            return (
              <button
                key={`${seg.barIndex}-${seg.halfIndex}-${i}`}
                onClick={() => onJumpToBar(seg.barIndex)}
                title={`第 ${seg.barIndex + 1} 小节${seg.isHalfBar ? (seg.halfIndex === 0 ? '前半' : '后半') : ''} · ${seg.symbol} (${seg.roman}, ${seg.functionZh})`}
                style={{
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  padding: '5px 6px',
                  gap: 1,
                  background: st.bg,
                  border: isCur ? '1.5px solid #f5b427' : `1px solid ${st.border}`,
                  borderRadius: 4,
                  textAlign: 'left',
                  minHeight: 46,
                }}
              >
                <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                  B{seg.barIndex + 1}
                  {seg.isHalfBar ? (seg.halfIndex === 0 ? 'a' : 'b') : ''}
                </span>
                <span
                  style={{
                    fontSize: 'var(--fs-md)',
                    fontWeight: 700,
                    color: 'var(--text-primary)',
                    fontFamily: 'var(--font-mono)',
                    lineHeight: 1.15,
                  }}
                >
                  {seg.symbol}
                </span>
                <span
                  style={{
                    fontSize: 'var(--fs-xs)',
                    fontWeight: 600,
                    color: st.text,
                    fontFamily: 'var(--font-mono)',
                  }}
                >
                  {seg.roman}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Melody Scale Analysis + Fretboard Overlay */}
      <div className="panel-block">
        <div className="panel-block-title">
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <Music2 size={14} color="#38bdf8" />
            旋律音阶分析 (Melody Scales)
          </span>
          {activeScaleOverlay && (
            <button
              className="tb-btn"
              style={{ height: 22, padding: '0 6px', fontSize: 'var(--fs-xs)' }}
              onClick={onClearScaleOverlay}
              title="清除指板音阶叠加"
            >
              <X size={11} />
              <span>清除指板</span>
            </button>
          )}
        </div>

        <div className="field-row">
          <label>分析音轨</label>
          <select
            value={selectedTrackOverride === 'auto' ? 'auto' : String(selectedTrackOverride)}
            onChange={(e) =>
              onChangeMelodyTrack(e.target.value === 'auto' ? 'auto' : Number(e.target.value))
            }
            style={{ flex: 1, maxWidth: 185 }}
          >
            <option value="auto">自动锁定主旋律 ({analysis.melodyTrackName})</option>
            {score.tracks.map((t, idx) =>
              t.staves[0]?.isPercussion ? null : (
                <option key={idx} value={String(idx)}>
                  轨 {idx + 1}: {t.name || `Track ${idx + 1}`}
                </option>
              )
            )}
          </select>
        </div>

        {melodyScales.length === 0 ? (
          <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
            该音轨暂无可分析的旋律音符。
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {melodyScales.slice(0, 5).map((sm) => {
              const isProjected =
                activeScaleOverlay !== null && activeScaleOverlay.label === sm.labelZh;
              return (
                <div
                  key={`${sm.rootPc}:${sm.scale.id}`}
                  style={{
                    background: isProjected ? 'rgba(14, 165, 233, 0.12)' : '#151821',
                    border: isProjected ? '1px solid #38bdf8' : '1px solid #2b3140',
                    borderRadius: 5,
                    padding: '8px 9px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 5,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span style={{ fontSize: 'var(--fs-md)', fontWeight: 700, color: isProjected ? '#7dd3fc' : 'var(--text-primary)' }}>
                        {sm.labelZh}
                      </span>
                      <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                        {sm.label}
                      </span>
                    </div>
                    <button
                      className={`pal-btn ${isProjected ? 'active' : ''}`}
                      style={{
                        padding: '0 8px',
                        height: 24,
                        fontSize: 'var(--fs-xs)',
                        borderColor: isProjected ? '#38bdf8' : undefined,
                        color: isProjected ? '#7dd3fc' : undefined,
                        background: isProjected ? 'rgba(14, 165, 233, 0.2)' : undefined,
                      }}
                      title="在底部 24 品指板上高亮此音阶全部把位与根音"
                      onClick={() => onToggleScaleOverlay(sm)}
                    >
                      <Guitar size={12} />
                      <span>{isProjected ? '指板已显' : '投射指板'}</span>
                    </button>
                  </div>

                  {/* Coverage meter */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ flex: 1, height: 5, background: '#262c3a', borderRadius: 3, overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${sm.coveragePct}%`,
                          height: '100%',
                          background: sm.coveragePct >= 95 ? '#22c55e' : '#38bdf8',
                        }}
                      />
                    </div>
                    <span className="tabular-nums" style={{ fontSize: 'var(--fs-xs)', fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>
                      覆盖 {sm.coveragePct}%
                    </span>
                  </div>

                  {/* Notes & Degrees */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                    {sm.noteNames.map((n, idx) => (
                      <span
                        key={idx}
                        style={{
                          fontSize: 'var(--fs-xs)',
                          fontFamily: 'var(--font-mono)',
                          padding: '1px 5px',
                          borderRadius: 3,
                          background: idx === 0 ? 'rgba(56, 189, 248, 0.22)' : '#1e2330',
                          color: idx === 0 ? '#7dd3fc' : 'var(--text-primary)',
                          border: idx === 0 ? '1px solid rgba(56, 189, 248, 0.5)' : '1px solid #2e3545',
                        }}
                      >
                        {n}
                        <span style={{ color: 'var(--text-muted)', marginLeft: 2 }}>
                          {sm.scale.degrees[idx]}
                        </span>
                      </span>
                    ))}
                  </div>

                  {sm.outOfScaleNotes.length > 0 && (
                    <div style={{ fontSize: 'var(--fs-xs)', color: '#f5b427', lineHeight: 1.4 }}>
                      调外经过音：
                      {sm.outOfScaleNotes
                        .map((o) => `${o.name}(B${o.bars.slice(0, 3).join(',')}${o.bars.length > 3 ? '…' : ''})`)
                        .join('、')}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
