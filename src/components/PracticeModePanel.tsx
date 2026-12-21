import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as alphaTab from '@coderline/alphatab';
import {
  CheckCircle2,
  Eye,
  Gauge,
  Mic,
  MicOff,
  Play,
  Repeat,
  RotateCcw,
  VolumeX,
} from 'lucide-react';
import { LivePitchReading, LivePitchTracker } from '../audio/livePitchTracker';
import { midiToNoteName } from '../music/guitarTheory';

export interface PracticeConfig {
  enabled: boolean;
  startBar: number; // 0-based
  endBar: number; // 0-based
  startSpeedPct: number; // e.g. 60
  targetSpeedPct: number; // e.g. 100
  stepPct: number; // e.g. 5
  loopsPerStep: number; // e.g. 2
  currentSpeedPct: number;
  completedLoops: number;
  muteActiveTrack: boolean;
  focusView: boolean;
}

export interface PracticeModePanelProps {
  totalBars: number;
  baseBpm: number;
  currentBarIndex: number;
  isPlaying: boolean;
  metronomeEnabled: boolean;
  countInEnabled: boolean;
  activeTrackName: string;
  playedBeat: alphaTab.model.Beat | null;
  config: PracticeConfig;
  onChangeConfig: (patch: Partial<PracticeConfig>) => void;
  onStartPractice: () => void;
  onResetTrainer: () => void;
  onToggleMetronome: () => void;
  onToggleCountIn: () => void;
  onUseCurrentBarAsStart: () => void;
  onUseCurrentBarAsEnd: () => void;
}

export const PracticeModePanel: React.FC<PracticeModePanelProps> = ({
  totalBars,
  baseBpm,
  currentBarIndex,
  isPlaying,
  metronomeEnabled,
  countInEnabled,
  activeTrackName,
  playedBeat,
  config,
  onChangeConfig,
  onStartPractice,
  onResetTrainer,
  onToggleMetronome,
  onToggleCountIn,
  onUseCurrentBarAsStart,
  onUseCurrentBarAsEnd,
}) => {
  const trackerRef = useRef<LivePitchTracker | null>(null);
  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [pitch, setPitch] = useState<LivePitchReading | null>(null);
  const [hitCount, setHitCount] = useState(0);
  const lastMatchedBeatIdRef = useRef<number>(-1);

  useEffect(() => {
    return () => {
      trackerRef.current?.stop();
    };
  }, []);

  const targetMidis = useMemo(() => {
    if (!playedBeat || playedBeat.isRest) return [];
    return playedBeat.notes
      .map((n) => n.realValue)
      .filter((v) => Number.isFinite(v) && v > 0);
  }, [playedBeat]);

  const isTargetHit = useMemo(() => {
    if (!pitch || targetMidis.length === 0) return false;
    return targetMidis.some(
      (m) => Math.abs(pitch.midi - m) === 0 || Math.abs((pitch.midi % 12) - (m % 12)) === 0
    );
  }, [pitch, targetMidis]);

  useEffect(() => {
    if (isTargetHit && playedBeat && playedBeat.id !== lastMatchedBeatIdRef.current) {
      lastMatchedBeatIdRef.current = playedBeat.id;
      setHitCount((c) => c + 1);
    }
  }, [isTargetHit, playedBeat]);

  const toggleMic = async () => {
    if (micActive) {
      trackerRef.current?.stop();
      setMicActive(false);
      setPitch(null);
      setMicError(null);
      return;
    }
    try {
      setMicError(null);
      if (!trackerRef.current) trackerRef.current = new LivePitchTracker();
      await trackerRef.current.start((reading) => {
        setPitch(reading);
      });
      setMicActive(true);
    } catch (err) {
      setMicError(err instanceof Error ? err.message : '无法打开麦克风，请检查系统录音权限。');
      setMicActive(false);
    }
  };

  const effectiveBpm = Math.round((baseBpm * config.currentSpeedPct) / 100);
  const progressRatio =
    config.targetSpeedPct > config.startSpeedPct
      ? Math.max(
          0,
          Math.min(
            1,
            (config.currentSpeedPct - config.startSpeedPct) /
              (config.targetSpeedPct - config.startSpeedPct)
          )
        )
      : 1;

  const currentBeatIdx = playedBeat?.index ?? 0;

  return (
    <div className="drawer-content">
      {/* 1. Speed Trainer (Guitar Pro Signature Practice Mode) */}
      <div className="panel-block">
        <div className="panel-block-title">
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Gauge size={14} color="#e5a00d" />
            渐进提速训练 (Speed Trainer)
          </span>
          <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--text-secondary)', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={config.enabled}
              onChange={(e) => onChangeConfig({ enabled: e.target.checked })}
            />
            启用
          </label>
        </div>

        {/* Live Trainer Readout */}
        <div
          style={{
            background: '#12151c',
            border: '1px solid #2a303d',
            borderRadius: 5,
            padding: '8px 10px',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span className="tabular-nums" style={{ fontSize: 20, fontWeight: 700, color: '#f5b427', fontFamily: 'var(--font-mono)' }}>
              {config.currentSpeedPct}%
            </span>
            <span className="tabular-nums" style={{ fontSize: 12, color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
              {effectiveBpm} BPM（原速 {Math.round(baseBpm)}）
            </span>
          </div>
          <div style={{ height: 5, background: '#252a36', borderRadius: 3, overflow: 'hidden' }}>
            <div
              style={{
                width: `${Math.round(progressRatio * 100)}%`,
                height: '100%',
                background: progressRatio >= 1 ? '#22c55e' : '#e5a00d',
                transition: 'width 200ms ease',
              }}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)' }}>
            <span>
              区间：Bar {config.startBar + 1} → Bar {config.endBar + 1}
            </span>
            <span className="tabular-nums">
              已循环 {config.completedLoops} 轮
            </span>
          </div>
        </div>

        {/* Loop Bar Range */}
        <div className="field-row">
          <label>练习小节范围</label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <input
              type="number"
              min={1}
              max={totalBars}
              value={config.startBar + 1}
              onChange={(e) => {
                const s = Math.max(0, Math.min(totalBars - 1, Number(e.target.value) - 1));
                onChangeConfig({ startBar: s, endBar: Math.max(s, config.endBar) });
              }}
              style={{ width: 48, textAlign: 'center' }}
            />
            <span style={{ color: 'var(--text-muted)' }}>至</span>
            <input
              type="number"
              min={1}
              max={totalBars}
              value={config.endBar + 1}
              onChange={(e) => {
                const end = Math.max(0, Math.min(totalBars - 1, Number(e.target.value) - 1));
                onChangeConfig({ endBar: end, startBar: Math.min(config.startBar, end) });
              }}
              style={{ width: 48, textAlign: 'center' }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 4 }}>
          <button className="pal-btn" style={{ flex: 1, height: 24 }} onClick={onUseCurrentBarAsStart}>
            设当前为起点 (B{currentBarIndex + 1})
          </button>
          <button className="pal-btn" style={{ flex: 1, height: 24 }} onClick={onUseCurrentBarAsEnd}>
            设当前为终点 (B{currentBarIndex + 1})
          </button>
        </div>

        {/* Speed Progression Settings */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          <div className="field-col">
            <label>起始速度 (%)</label>
            <input
              type="number"
              min={25}
              max={150}
              step={5}
              value={config.startSpeedPct}
              onChange={(e) => {
                const v = Math.max(25, Math.min(150, Number(e.target.value)));
                onChangeConfig({ startSpeedPct: v, currentSpeedPct: v });
              }}
            />
          </div>
          <div className="field-col">
            <label>目标速度 (%)</label>
            <input
              type="number"
              min={25}
              max={150}
              step={5}
              value={config.targetSpeedPct}
              onChange={(e) =>
                onChangeConfig({ targetSpeedPct: Math.max(25, Math.min(150, Number(e.target.value))) })
              }
            />
          </div>
          <div className="field-col">
            <label>每次提速步长 (%)</label>
            <input
              type="number"
              min={1}
              max={25}
              value={config.stepPct}
              onChange={(e) =>
                onChangeConfig({ stepPct: Math.max(1, Math.min(25, Number(e.target.value))) })
              }
            />
          </div>
          <div className="field-col">
            <label>每循环几遍提速</label>
            <input
              type="number"
              min={1}
              max={16}
              value={config.loopsPerStep}
              onChange={(e) =>
                onChangeConfig({ loopsPerStep: Math.max(1, Math.min(16, Number(e.target.value))) })
              }
            />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
          <button className="tb-btn primary" style={{ flex: 1, height: 32 }} onClick={onStartPractice}>
            <Play size={14} />
            <span>{isPlaying ? '重头开始本轮练习' : '开始区间循环练习'}</span>
          </button>
          <button className="pal-btn" style={{ width: 34, height: 32 }} title="重置速度至起点" onClick={onResetTrainer}>
            <RotateCcw size={14} />
          </button>
        </div>
      </div>

      {/* 2. Practice Aids & Beat Visual Indicator */}
      <div className="panel-block">
        <div className="panel-block-title">
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Repeat size={14} color="#3b82f6" />
            练习辅助设置
          </span>
        </div>

        {/* Visual Beat Metronome LEDs */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'center', padding: '4px 0' }}>
          {[0, 1, 2, 3].map((idx) => {
            const lit = isPlaying && currentBeatIdx % 4 === idx;
            return (
              <div
                key={idx}
                style={{
                  width: idx === 0 ? 18 : 13,
                  height: idx === 0 ? 18 : 13,
                  borderRadius: '50%',
                  background: lit ? (idx === 0 ? '#e5a00d' : '#22c55e') : '#2a2f3a',
                  border: '1px solid #3f4654',
                  transition: 'background 80ms ease',
                }}
              />
            );
          })}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          <button
            className={`pal-btn ${metronomeEnabled ? 'active' : ''}`}
            onClick={onToggleMetronome}
          >
            节拍器 {metronomeEnabled ? '开' : '关'}
          </button>
          <button
            className={`pal-btn ${countInEnabled ? 'active' : ''}`}
            onClick={onToggleCountIn}
          >
            预备拍 {countInEnabled ? '开' : '关'}
          </button>
          <button
            className={`pal-btn ${config.muteActiveTrack ? 'active' : ''}`}
            title="静音当前编辑的吉他主轨，保留其他乐器作为伴奏"
            onClick={() => onChangeConfig({ muteActiveTrack: !config.muteActiveTrack })}
          >
            <VolumeX size={13} />
            伴奏模式
          </button>
          <button
            className={`pal-btn ${config.focusView ? 'active' : ''}`}
            title="收起左侧编辑面板，专注放大曲谱与指板跟弹"
            onClick={() => onChangeConfig({ focusView: !config.focusView })}
          >
            <Eye size={13} />
            专注视图
          </button>
        </div>

        {config.muteActiveTrack && (
          <div style={{ fontSize: 11, color: 'var(--accent-hover)' }}>
            已静音主轨「{activeTrackName}」，现在可以跟着其他乐器伴奏弹奏。
          </div>
        )}
      </div>

      {/* 3. Built-in Chromatic Guitar Tuner & Live Pitch Feedback */}
      <div className="panel-block">
        <div className="panel-block-title" style={{ gap: 6 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap' }}>
            <Mic size={14} color={micActive ? '#22c55e' : '#9ca3af'} />
            实时调音器 & 音高监测
          </span>
          <button
            className={`tb-btn ${micActive ? 'active' : ''}`}
            style={{ height: 24, padding: '0 8px', fontSize: 11, whiteSpace: 'nowrap', flexShrink: 0 }}
            onClick={toggleMic}
          >
            {micActive ? <MicOff size={12} /> : <Mic size={12} />}
            <span>{micActive ? '停止监听' : '开启麦克风'}</span>
          </button>
        </div>

        {micError && (
          <div style={{ fontSize: 11, color: '#f87171' }}>{micError}</div>
        )}

        <div
          style={{
            background: '#12151c',
            border: `1px solid ${isTargetHit ? '#22c55e' : '#2a303d'}`,
            borderRadius: 5,
            padding: 10,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <span
              className="tabular-nums"
              style={{
                fontSize: 24,
                fontWeight: 700,
                fontFamily: 'var(--font-mono)',
                color: !pitch
                  ? 'var(--text-muted)'
                  : Math.abs(pitch.cents) <= 6
                    ? '#22c55e'
                    : '#f5b427',
              }}
            >
              {pitch ? pitch.noteName : '--'}
            </span>
            <span className="tabular-nums" style={{ fontSize: 11, color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
              {pitch ? `${pitch.frequency.toFixed(1)} Hz (${pitch.cents >= 0 ? '+' : ''}${pitch.cents}¢)` : '等待拨弦...'}
            </span>
          </div>

          {/* Cents deviation meter (-50 .. 0 .. +50) */}
          <div style={{ position: 'relative', height: 10, background: '#222733', borderRadius: 5 }}>
            <div
              style={{
                position: 'absolute',
                left: '50%',
                top: 0,
                bottom: 0,
                width: 2,
                background: '#22c55e',
                transform: 'translateX(-50%)',
              }}
            />
            {pitch && (
              <div
                style={{
                  position: 'absolute',
                  top: 1,
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: Math.abs(pitch.cents) <= 6 ? '#22c55e' : '#f5b427',
                  left: `${Math.max(4, Math.min(96, 50 + pitch.cents * 0.9))}%`,
                  transform: 'translateX(-50%)',
                  transition: 'left 60ms linear',
                }}
              />
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11 }}>
            <span style={{ color: 'var(--text-muted)' }}>
              当前目标音：
              <strong style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>
                {targetMidis.length > 0
                  ? targetMidis.map((m) => midiToNoteName(m, true)).join(' ')
                  : '休止'}
              </strong>
            </span>
            {micActive && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#22c55e' }}>
                <CheckCircle2 size={12} />
                命中 {hitCount}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
