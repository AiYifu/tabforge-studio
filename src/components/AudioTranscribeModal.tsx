import React, { useEffect, useRef, useState } from 'react';
import {
  AudioWaveform,
  FileAudio,
  Mic,
  Play,
  Square,
  Wand2,
  X,
} from 'lucide-react';
import {
  computeWaveformPeaks,
  mixToMono,
  PositionPreference,
  transcribeAudioSamples,
  TranscriptionResult,
} from '../audio/audioToTab';
import { midiToNoteName, TUNING_PRESETS } from '../music/guitarTheory';
import { buildScoreFromTranscription } from '../score/scoreEngine';
import * as alphaTab from '@coderline/alphatab';

export interface AudioTranscribeModalProps {
  defaultBpm: number;
  initialAudio?: { name: string; buffer: ArrayBuffer } | null;
  onClose: () => void;
  onApplyAsNewScore: (score: alphaTab.model.Score, sourceName: string) => void;
}

export const AudioTranscribeModal: React.FC<AudioTranscribeModalProps> = ({
  defaultBpm,
  initialAudio,
  onClose,
  onApplyAsNewScore,
}) => {
  const [fileName, setFileName] = useState<string>('');
  const [samples, setSamples] = useState<Float32Array | null>(null);
  const [sampleRate, setSampleRate] = useState<number>(44100);
  const [durationSec, setDurationSec] = useState<number>(0);
  const [waveform, setWaveform] = useState<number[]>([]);

  // Parameters
  const [bpm, setBpm] = useState<number>(Math.round(defaultBpm || 120));
  const [timeSigNum, setTimeSigNum] = useState<number>(4);
  const [timeSigDen, setTimeSigDen] = useState<number>(4);
  const [gridDiv, setGridDiv] = useState<8 | 16>(8);
  const [tuningId, setTuningId] = useState<string>('standard-e');
  const [posPref, setPosPref] = useState<PositionPreference>('low');
  const [sensitivity, setSensitivity] = useState<number>(0.6);
  const [startSec, setStartSec] = useState<number>(0);
  const [endSec, setEndSec] = useState<number>(0);

  // Recording / Playback / Status
  const [isRecording, setIsRecording] = useState(false);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TranscriptionResult | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const tapTimesRef = useRef<number[]>([]);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const previewCtxRef = useRef<AudioContext | null>(null);
  const previewSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const rawBufferRef = useRef<AudioBuffer | null>(null);

  useEffect(() => {
    if (initialAudio) {
      void decodeAudioBytes(initialAudio.buffer, initialAudio.name);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialAudio]);

  useEffect(() => {
    return () => {
      stopPreview();
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    };
  }, []);

  const stopPreview = () => {
    if (previewSourceRef.current) {
      try {
        previewSourceRef.current.stop();
      } catch {
        // ignore
      }
      previewSourceRef.current = null;
    }
    if (previewCtxRef.current) {
      void previewCtxRef.current.close();
      previewCtxRef.current = null;
    }
    setIsPreviewPlaying(false);
  };

  const decodeAudioBytes = async (arrayBuffer: ArrayBuffer, name: string) => {
    stopPreview();
    setError(null);
    setResult(null);
    const ctx = new AudioContext();
    try {
      const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
      rawBufferRef.current = audioBuffer;
      const mono = mixToMono(audioBuffer);
      setSamples(mono);
      setSampleRate(audioBuffer.sampleRate);
      setDurationSec(audioBuffer.duration);
      setStartSec(0);
      setEndSec(Number(audioBuffer.duration.toFixed(2)));
      setWaveform(computeWaveformPeaks(mono, 200));
      setFileName(name);
    } catch {
      setError('音频解码失败，请确认文件为常见格式 (WAV / MP3 / OGG / FLAC / M4A)。');
    } finally {
      void ctx.close();
    }
  };

  const handlePickAudioFile = async () => {
    if (window.tabforge) {
      const opened = await window.tabforge.openAudio();
      if (opened) {
        const ab = opened.data.buffer.slice(
          opened.data.byteOffset,
          opened.data.byteOffset + opened.data.byteLength
        ) as ArrayBuffer;
        await decodeAudioBytes(ab, opened.fileName);
      }
    } else {
      fileInputRef.current?.click();
    }
  };

  const handleToggleRecord = async () => {
    if (isRecording) {
      recorderRef.current?.stop();
      setIsRecording(false);
      return;
    }
    try {
      setError(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      recChunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) recChunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recChunksRef.current, { type: rec.mimeType || 'audio/webm' });
        const ab = await blob.arrayBuffer();
        await decodeAudioBytes(ab, `麦克风录音_${new Date().toLocaleTimeString()}.webm`);
      };
      recorderRef.current = rec;
      rec.start();
      setIsRecording(true);
    } catch {
      setError('无法启动麦克风录音，请检查系统麦克风权限。');
    }
  };

  const handleTogglePreview = () => {
    if (isPreviewPlaying) {
      stopPreview();
      return;
    }
    const buf = rawBufferRef.current;
    if (!buf) return;
    const ctx = new AudioContext();
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    const offset = Math.max(0, startSec);
    const dur = Math.max(0.1, endSec - startSec);
    src.onended = () => setIsPreviewPlaying(false);
    src.start(0, offset, dur);
    previewCtxRef.current = ctx;
    previewSourceRef.current = src;
    setIsPreviewPlaying(true);
  };

  const handleTapTempo = () => {
    const now = performance.now();
    const arr = tapTimesRef.current;
    if (arr.length > 0 && now - arr[arr.length - 1] > 2000) {
      arr.length = 0;
    }
    arr.push(now);
    if (arr.length > 6) arr.shift();
    if (arr.length >= 2) {
      let sumDiff = 0;
      for (let i = 1; i < arr.length; i++) sumDiff += arr[i] - arr[i - 1];
      const avgMs = sumDiff / (arr.length - 1);
      const est = Math.round(60000 / avgMs);
      if (est >= 40 && est <= 260) setBpm(est);
    }
  };

  const handleAnalyze = () => {
    if (!samples) return;
    setIsAnalyzing(true);
    setError(null);
    const tuning =
      TUNING_PRESETS.find((t) => t.id === tuningId)?.strings ?? [64, 59, 55, 50, 45, 40];

    // Run in microtask so UI shows analyzing indicator cleanly
    setTimeout(() => {
      try {
        const res = transcribeAudioSamples(samples, sampleRate, {
          bpm,
          timeSigNumerator: timeSigNum,
          timeSigDenominator: timeSigDen,
          gridDivision: gridDiv,
          tuning,
          positionPreference: posPref,
          sensitivity,
          startSec,
          endSec: endSec > startSec ? endSec : durationSec,
        });
        setResult(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : '音频分析出错');
      } finally {
        setIsAnalyzing(false);
      }
    }, 20);
  };

  const handleImportResult = () => {
    if (!result || result.bars.length === 0) return;
    const tuning =
      TUNING_PRESETS.find((t) => t.id === tuningId)?.strings ?? [64, 59, 55, 50, 45, 40];
    const cleanTitle = fileName.replace(/\.[^.]+$/, '') || '音频扒谱';
    const score = buildScoreFromTranscription(result.bars, {
      title: cleanTitle,
      bpm,
      timeSigNumerator: timeSigNum,
      timeSigDenominator: timeSigDen,
      tuning,
      program: 25,
    });
    stopPreview();
    onApplyAsNewScore(score, cleanTitle);
    onClose();
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal-card" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <AudioWaveform size={17} color="#e5a00d" />
            <span>音频自动扒谱实验室 (Audio-to-Tab)</span>
          </div>
          <button className="tb-btn icon-only" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          {/* Source picker */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button className="tb-btn primary" onClick={handlePickAudioFile}>
              <FileAudio size={14} />
              <span>选择本地音频 (WAV / MP3 / FLAC...)</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              style={{ display: 'none' }}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) await decodeAudioBytes(await f.arrayBuffer(), f.name);
              }}
            />
            <button
              className={`tb-btn ${isRecording ? 'active' : ''}`}
              style={{
                borderColor: isRecording ? 'var(--red)' : 'var(--border-strong)',
                color: isRecording ? '#f87171' : 'var(--text-primary)',
              }}
              onClick={handleToggleRecord}
            >
              {isRecording ? <Square size={13} /> : <Mic size={14} />}
              <span>{isRecording ? '停止录音并加载' : '麦克风直录吉他'}</span>
            </button>

            {samples && (
              <button className="tb-btn" onClick={handleTogglePreview}>
                {isPreviewPlaying ? <Square size={13} /> : <Play size={13} />}
                <span>{isPreviewPlaying ? '停止试听' : '试听所选区间'}</span>
              </button>
            )}

            {fileName && (
              <span style={{ fontSize: 12, color: 'var(--text-secondary)', marginLeft: 'auto' }}>
                {fileName} ({durationSec.toFixed(1)}s)
              </span>
            )}
          </div>

          {/* Waveform Preview */}
          <div
            style={{
              height: 82,
              background: '#11141a',
              border: '1px solid var(--border-subtle)',
              borderRadius: 6,
              padding: '6px 8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            {waveform.length === 0 ? (
              <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                请先导入一段音频文件，或点击“麦克风直录吉他”录制一段旋律 / Riff
              </span>
            ) : (
              <svg viewBox="0 0 200 60" preserveAspectRatio="none" style={{ width: '100%', height: '100%' }}>
                {/* Selected window highlight */}
                {durationSec > 0 && (
                  <rect
                    x={(startSec / durationSec) * 200}
                    y={0}
                    width={Math.max(1, ((endSec - startSec) / durationSec) * 200)}
                    height={60}
                    fill="rgba(229, 160, 13, 0.12)"
                  />
                )}
                {waveform.map((amp, i) => {
                  const h = Math.max(1.5, amp * 54);
                  return (
                    <rect
                      key={i}
                      x={i}
                      y={30 - h / 2}
                      width={0.7}
                      height={h}
                      fill="#e5a00d"
                      opacity={0.85}
                    />
                  );
                })}
              </svg>
            )}
          </div>

          {/* Parameters Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 10,
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 6,
              padding: 12,
            }}
          >
            <div className="field-col">
              <label>曲谱速度 (BPM)</label>
              <div style={{ display: 'flex', gap: 4 }}>
                <input
                  type="number"
                  min={40}
                  max={260}
                  value={bpm}
                  onChange={(e) => setBpm(Number(e.target.value) || 120)}
                  style={{ flex: 1 }}
                />
                <button className="pal-btn" style={{ padding: '0 8px', height: 26 }} onClick={handleTapTempo}>
                  Tap
                </button>
              </div>
            </div>

            <div className="field-col">
              <label>节奏量化精度</label>
              <select
                value={gridDiv}
                onChange={(e) => setGridDiv(Number(e.target.value) as 8 | 16)}
              >
                <option value={8}>八分音符网格 (适合慢/中速旋律)</option>
                <option value={16}>十六分音符网格 (适合快速 Solo/Riff)</option>
              </select>
            </div>

            <div className="field-col">
              <label>拍号</label>
              <select
                value={`${timeSigNum}/${timeSigDen}`}
                onChange={(e) => {
                  const [n, d] = e.target.value.split('/').map(Number);
                  setTimeSigNum(n);
                  setTimeSigDen(d);
                }}
              >
                <option value="4/4">4/4 拍</option>
                <option value="3/4">3/4 拍</option>
                <option value="6/8">6/8 拍</option>
              </select>
            </div>

            <div className="field-col">
              <label>目标调弦</label>
              <select value={tuningId} onChange={(e) => setTuningId(e.target.value)}>
                {TUNING_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.shortName}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-col">
              <label>动态规划指法把位偏好</label>
              <select
                value={posPref}
                onChange={(e) => setPosPref(e.target.value as PositionPreference)}
              >
                <option value="low">低把位优先 (0-5 品 / 开放弦)</option>
                <option value="mid">中把位优先 (5-12 品)</option>
                <option value="high">高把位 Solo (12+ 品)</option>
                <option value="auto">自动最小换把距离</option>
              </select>
            </div>

            <div className="field-col">
              <label>起振灵敏度 ({Math.round(sensitivity * 100)}%)</label>
              <input
                type="range"
                min={20}
                max={95}
                value={Math.round(sensitivity * 100)}
                onChange={(e) => setSensitivity(Number(e.target.value) / 100)}
                style={{ padding: 0, accentColor: '#e5a00d' }}
              />
            </div>

            {durationSec > 0 && (
              <>
                <div className="field-col">
                  <label>裁剪起点 (秒)</label>
                  <input
                    type="number"
                    min={0}
                    max={Math.max(0, endSec - 0.2)}
                    step={0.1}
                    value={startSec}
                    onChange={(e) => setStartSec(Math.max(0, Number(e.target.value)))}
                  />
                </div>
                <div className="field-col">
                  <label>裁剪终点 (秒)</label>
                  <input
                    type="number"
                    min={startSec + 0.2}
                    max={Number(durationSec.toFixed(2))}
                    step={0.1}
                    value={endSec}
                    onChange={(e) => setEndSec(Math.min(durationSec, Number(e.target.value)))}
                  />
                </div>
                <div className="field-col" style={{ justifyContent: 'flex-end' }}>
                  <button
                    className="tb-btn primary"
                    style={{ height: 30 }}
                    disabled={!samples || isAnalyzing}
                    onClick={handleAnalyze}
                  >
                    <Wand2 size={14} />
                    <span>{isAnalyzing ? '分析音高与指法中...' : '开始自动扒谱'}</span>
                  </button>
                </div>
              </>
            )}
          </div>

          {error && <div style={{ color: '#f87171', fontSize: 12 }}>{error}</div>}

          {/* Result Preview */}
          {result && (
            <div className="panel-block">
              <div className="panel-block-title">
                <span>
                  识别完成：共检测 <strong>{result.notes.length}</strong> 个音符 · 量化为{' '}
                  <strong>{result.bars.length}</strong> 小节
                </span>
              </div>
              {result.warnings.map((w, i) => (
                <div key={i} style={{ fontSize: 11, color: '#f5b427' }}>
                  {w}
                </div>
              ))}
              {result.notes.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, maxHeight: 92, overflowY: 'auto' }}>
                  {result.notes.slice(0, 32).map((n, i) => (
                    <span
                      key={i}
                      className="tabular-nums"
                      style={{
                        fontSize: 11,
                        fontFamily: 'var(--font-mono)',
                        padding: '2px 6px',
                        background: '#151820',
                        border: '1px solid #2e3442',
                        borderRadius: 4,
                      }}
                    >
                      {midiToNoteName(n.midi)} → {n.stringNumber}弦{n.fret}品
                    </span>
                  ))}
                  {result.notes.length > 32 && (
                    <span style={{ fontSize: 11, color: 'var(--text-muted)', alignSelf: 'center' }}>
                      ...共 {result.notes.length} 音符
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.5 }}>
            说明：当前内置的是离线本地 DSP 引擎（YIN 音高追踪 + Viterbi 动态规划指法优化），无需联网、秒级出谱，适合{' '}
            <strong style={{ color: 'var(--text-secondary)' }}>干净的单音吉他旋律、Solo 与分解和弦</strong>
            ；对于多乐器复杂混音或重失真复音扫弦，生成后可在编辑器里快速微调，后续也可按需扩展接入本地深度学习分轨/多音轨模型。
          </div>
        </div>

        <div className="modal-footer">
          <button className="tb-btn" onClick={onClose}>
            取消
          </button>
          <button
            className="tb-btn primary"
            disabled={!result || result.bars.length === 0}
            onClick={handleImportResult}
          >
            生成六线谱并打开编辑
          </button>
        </div>
      </div>
    </div>
  );
};
