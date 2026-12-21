import React from 'react';
import * as alphaTab from '@coderline/alphatab';
import {
  formatTuningLabel,
  INSTRUMENT_PRESETS,
  TUNING_PRESETS,
} from '../music/guitarTheory';
import { ScoreMetadataPatch } from '../score/scoreEngine';

export interface InspectorPanelProps {
  score: alphaTab.model.Score;
  activeTrackIndex: number;
  activeBarIndex: number;
  onUpdateMetadata: (patch: ScoreMetadataPatch) => void;
  onUpdateTrack: (patch: {
    name?: string;
    program?: number;
    tuning?: number[];
    capo?: number;
    showStandardNotation?: boolean;
    showTablature?: boolean;
  }) => void;
  onSetSection: (text: string) => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  score,
  activeTrackIndex,
  activeBarIndex,
  onUpdateMetadata,
  onUpdateTrack,
  onSetSection,
}) => {
  const track = score.tracks[activeTrackIndex];
  const staff = track?.staves[0];
  const masterBar = score.masterBars[activeBarIndex];

  const currentTuningKey = staff?.tuning.join(',') ?? '';
  const matchedTuningPreset = TUNING_PRESETS.find(
    (p) => p.strings.join(',') === currentTuningKey
  );

  return (
    <div className="drawer-content">
      {/* Song Info */}
      <div className="panel-block">
        <div className="panel-block-title">曲谱信息 (Song)</div>
        <div className="field-col">
          <label>曲名 Title</label>
          <input
            value={score.title || ''}
            onChange={(e) => onUpdateMetadata({ title: e.target.value })}
            placeholder="输入曲名"
          />
        </div>
        <div className="field-col">
          <label>副标题 Subtitle</label>
          <input
            value={score.subTitle || ''}
            onChange={(e) => onUpdateMetadata({ subtitle: e.target.value })}
            placeholder="副标题 / 版本备注"
          />
        </div>
        <div className="field-col">
          <label>艺人 / 乐队 Artist</label>
          <input
            value={score.artist || ''}
            onChange={(e) => onUpdateMetadata({ artist: e.target.value })}
            placeholder="输入演奏者或乐队名"
          />
        </div>
        <div className="field-row">
          <label>初始速度 BPM</label>
          <input
            type="number"
            min={30}
            max={300}
            value={Math.round(score.tempo || 120)}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v) && v >= 30 && v <= 300) {
                onUpdateMetadata({ tempo: v });
              }
            }}
            style={{ width: 78 }}
          />
        </div>
        <div className="field-col">
          <label>第 {activeBarIndex + 1} 小节段落标记 (Section)</label>
          <input
            value={masterBar?.section?.text || ''}
            onChange={(e) => onSetSection(e.target.value)}
            placeholder="例如 Intro / Verse / Chorus / Solo"
          />
        </div>
      </div>

      {/* Track Settings */}
      {track && staff && (
        <div className="panel-block">
          <div className="panel-block-title">
            <span>音轨设置 (Track {activeTrackIndex + 1})</span>
          </div>

          <div className="field-col">
            <label>音轨名称</label>
            <input
              value={track.name || ''}
              onChange={(e) => onUpdateTrack({ name: e.target.value })}
            />
          </div>

          {!staff.isPercussion && (
            <>
              <div className="field-col">
                <label>乐器音色 (GM SoundFont)</label>
                <select
                  value={track.playbackInfo.program}
                  onChange={(e) => onUpdateTrack({ program: Number(e.target.value) })}
                >
                  {INSTRUMENT_PRESETS.filter((p) => !p.isPercussion).map((p) => (
                    <option key={p.id} value={p.program}>
                      {p.name}
                    </option>
                  ))}
                  {!INSTRUMENT_PRESETS.some(
                    (p) => !p.isPercussion && p.program === track.playbackInfo.program
                  ) && (
                    <option value={track.playbackInfo.program}>
                      当前 GM 音色 #{track.playbackInfo.program + 1}
                    </option>
                  )}
                </select>
              </div>

              <div className="field-col">
                <label>
                  调弦预设 ({staff.tuning.length} 弦：
                  <span style={{ fontFamily: 'var(--font-mono)' }}>
                    {formatTuningLabel(staff.tuning)}
                  </span>
                  )
                </label>
                <select
                  value={matchedTuningPreset?.id ?? 'custom'}
                  onChange={(e) => {
                    const preset = TUNING_PRESETS.find((p) => p.id === e.target.value);
                    if (preset) onUpdateTrack({ tuning: preset.strings });
                  }}
                >
                  {!matchedTuningPreset && <option value="custom">当前自定义调弦</option>}
                  {TUNING_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-row">
                <label>变调夹 Capo</label>
                <select
                  value={staff.capo}
                  onChange={(e) => onUpdateTrack({ capo: Number(e.target.value) })}
                  style={{ width: 92 }}
                >
                  <option value={0}>无 (0 品)</option>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((fret) => (
                    <option key={fret} value={fret}>
                      第 {fret} 品
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-row">
                <label>显示五线谱</label>
                <input
                  type="checkbox"
                  checked={staff.showStandardNotation}
                  onChange={(e) =>
                    onUpdateTrack({ showStandardNotation: e.target.checked })
                  }
                />
              </div>
              <div className="field-row">
                <label>显示六线谱 (TAB)</label>
                <input
                  type="checkbox"
                  checked={staff.showTablature}
                  onChange={(e) => onUpdateTrack({ showTablature: e.target.checked })}
                />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
