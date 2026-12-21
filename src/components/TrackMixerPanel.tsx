import React, { useState } from 'react';
import * as alphaTab from '@coderline/alphatab';
import { Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import {
  formatTuningLabel,
  getProgramName,
  INSTRUMENT_PRESETS,
  InstrumentPreset,
} from '../music/guitarTheory';

export interface TrackMixState {
  mute: boolean;
  solo: boolean;
  volume: number; // 0..1.5
}

export interface TrackMixerPanelProps {
  score: alphaTab.model.Score;
  activeTrackIndex: number;
  visibleTrackIndexes: number[];
  activeBarIndex: number;
  loopRange: { start: number; end: number } | null;
  mixState: Record<number, TrackMixState>;
  onSelectTrack: (trackIndex: number) => void;
  onToggleTrackVisible: (trackIndex: number) => void;
  onJumpToTrackBar: (trackIndex: number, barIndex: number) => void;
  onToggleMute: (trackIndex: number) => void;
  onToggleSolo: (trackIndex: number) => void;
  onChangeVolume: (trackIndex: number, volume: number) => void;
  onAddTrack: (preset: InstrumentPreset) => void;
  onRemoveTrack: (trackIndex: number) => void;
}

function trackColorHex(track: alphaTab.model.Track): string {
  const c = track.color;
  if (!c) return '#e5a00d';
  return `rgb(${c.r}, ${c.g}, ${c.b})`;
}

export const TrackMixerPanel: React.FC<TrackMixerPanelProps> = (props) => {
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const { score, activeTrackIndex, visibleTrackIndexes, activeBarIndex, loopRange } = props;
  const barCount = score.masterBars.length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 130 }}>
      {/* Sub-header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '4px 10px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--bg-surface)',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 11, color: 'var(--text-secondary)' }}>
          <span>共 {score.tracks.length} 条音轨 · {barCount} 小节</span>
          <span style={{ color: 'var(--text-muted)' }}>点击右侧小节格可快速跳转，点眼睛图标可多轨同屏显示</span>
        </div>

        <div className="menu-anchor">
          <button
            className="tb-btn primary"
            style={{ height: 24, padding: '0 8px', fontSize: 11 }}
            onClick={() => setAddMenuOpen((v) => !v)}
          >
            <Plus size={13} />
            <span>添加音轨</span>
          </button>
          {addMenuOpen && (
            <div
              className="dropdown-menu"
              style={{ right: 0, left: 'auto', bottom: 'calc(100% + 4px)', top: 'auto', width: 240 }}
            >
              {INSTRUMENT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  className="dropdown-item"
                  onClick={() => {
                    setAddMenuOpen(false);
                    props.onAddTrack(preset);
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: preset.color,
                        display: 'inline-block',
                      }}
                    />
                    {preset.name}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Scrollable track + global bar matrix */}
      <div style={{ flex: 1, overflow: 'auto' }}>
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            tableLayout: 'fixed',
            fontSize: 11,
          }}
        >
          <thead>
            <tr style={{ background: '#191c22', borderBottom: '1px solid var(--border-subtle)' }}>
              <th style={{ width: 320, textAlign: 'left', padding: '3px 10px', color: 'var(--text-muted)', fontWeight: 600 }}>
                音轨 / 混音控制
              </th>
              <th style={{ textAlign: 'left', padding: '3px 8px', color: 'var(--text-muted)', fontWeight: 600 }}>
                全局小节总览 (Global View)
              </th>
            </tr>
          </thead>
          <tbody>
            {score.tracks.map((track, tIdx) => {
              const isSelected = tIdx === activeTrackIndex;
              const isVisible = visibleTrackIndexes.includes(tIdx);
              const staff = track.staves[0];
              const mix = props.mixState[tIdx] ?? { mute: false, solo: false, volume: 1 };
              const color = trackColorHex(track);

              return (
                <tr
                  key={tIdx}
                  style={{
                    background: isSelected ? 'rgba(229, 160, 13, 0.08)' : 'transparent',
                    borderBottom: '1px solid var(--border-subtle)',
                  }}
                >
                  {/* Left: Track Controls */}
                  <td style={{ padding: '4px 8px', verticalAlign: 'middle' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <div
                        style={{
                          width: 4,
                          height: 26,
                          borderRadius: 2,
                          background: color,
                          flexShrink: 0,
                        }}
                      />
                      <button
                        className="tb-btn icon-only"
                        style={{ width: 22, height: 22 }}
                        title={isVisible ? '当前在谱面显示（点击隐藏/单显切换）' : '点击同时显示此音轨'}
                        onClick={() => props.onToggleTrackVisible(tIdx)}
                      >
                        {isVisible ? <Eye size={13} color="#e5a00d" /> : <EyeOff size={13} />}
                      </button>

                      <div
                        style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}
                        onClick={() => props.onSelectTrack(tIdx)}
                      >
                        <div
                          style={{
                            fontWeight: 600,
                            color: isSelected ? 'var(--accent-hover)' : 'var(--text-primary)',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {tIdx + 1}. {track.name || `Track ${tIdx + 1}`}
                        </div>
                        <div
                          style={{
                            fontSize: 10,
                            color: 'var(--text-muted)',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {getProgramName(track.playbackInfo.program, staff?.isPercussion)}
                          {!staff?.isPercussion && staff?.tuning.length
                            ? ` · ${formatTuningLabel(staff.tuning)}`
                            : ''}
                        </div>
                      </div>

                      {/* Solo / Mute */}
                      <button
                        style={{
                          width: 22,
                          height: 22,
                          fontSize: 10,
                          fontWeight: 700,
                          background: mix.solo ? 'var(--blue)' : 'var(--bg-elevated)',
                          color: mix.solo ? '#fff' : 'var(--text-secondary)',
                          borderColor: mix.solo ? 'var(--blue)' : 'var(--border-subtle)',
                        }}
                        title="独奏 (Solo)"
                        onClick={() => props.onToggleSolo(tIdx)}
                      >
                        S
                      </button>
                      <button
                        style={{
                          width: 22,
                          height: 22,
                          fontSize: 10,
                          fontWeight: 700,
                          background: mix.mute ? 'var(--red)' : 'var(--bg-elevated)',
                          color: mix.mute ? '#fff' : 'var(--text-secondary)',
                          borderColor: mix.mute ? 'var(--red)' : 'var(--border-subtle)',
                        }}
                        title="静音 (Mute)"
                        onClick={() => props.onToggleMute(tIdx)}
                      >
                        M
                      </button>

                      {/* Volume slider */}
                      <input
                        type="range"
                        min={0}
                        max={150}
                        value={Math.round(mix.volume * 100)}
                        onChange={(e) => props.onChangeVolume(tIdx, Number(e.target.value) / 100)}
                        style={{ width: 52, padding: 0, accentColor: '#e5a00d' }}
                        title={`音轨音量 ${Math.round(mix.volume * 100)}%`}
                      />

                      {score.tracks.length > 1 && (
                        <button
                          className="tb-btn icon-only"
                          style={{ width: 22, height: 22 }}
                          title="删除此音轨"
                          onClick={() => props.onRemoveTrack(tIdx)}
                        >
                          <Trash2 size={12} color="#9ca3af" />
                        </button>
                      )}
                    </div>
                  </td>

                  {/* Right: Global Bar Grid */}
                  <td style={{ padding: '4px 8px', verticalAlign: 'middle' }}>
                    <div style={{ display: 'flex', gap: 3, overflowX: 'auto', paddingBottom: 2 }}>
                      {Array.from({ length: barCount }, (_, bIdx) => {
                        const bar = staff?.bars[bIdx];
                        const hasNotes = Boolean(
                          bar?.voices[0]?.beats.some((bt) => !bt.isRest && bt.notes.length > 0)
                        );
                        const isCurBar = bIdx === activeBarIndex;
                        const inLoop =
                          loopRange !== null && bIdx >= loopRange.start && bIdx <= loopRange.end;

                        return (
                          <button
                            key={bIdx}
                            onClick={() => props.onJumpToTrackBar(tIdx, bIdx)}
                            title={`音轨 ${tIdx + 1} · 第 ${bIdx + 1} 小节${hasNotes ? '（含音符）' : '（休止）'}`}
                            className="tabular-nums"
                            style={{
                              minWidth: 26,
                              height: 22,
                              padding: 0,
                              fontSize: 10,
                              fontFamily: 'var(--font-mono)',
                              borderRadius: 3,
                              background: hasNotes
                                ? isCurBar && isSelected
                                  ? '#e5a00d'
                                  : `${color}55`
                                : '#1b1f27',
                              color:
                                hasNotes && isCurBar && isSelected
                                  ? '#111318'
                                  : hasNotes
                                    ? '#f3f4f6'
                                    : '#64748b',
                              border: isCurBar
                                ? '1.5px solid #f5b427'
                                : inLoop
                                  ? '1.5px solid #3b82f6'
                                  : '1px solid #2e3442',
                            }}
                          >
                            {bIdx + 1}
                          </button>
                        );
                      })}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
