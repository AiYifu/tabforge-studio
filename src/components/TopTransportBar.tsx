import React, { useEffect, useRef, useState } from 'react';
import {
  AudioWaveform,
  Columns2,
  Download,
  FilePlus2,
  FolderOpen,
  Gauge,
  Guitar,
  HelpCircle,
  LayoutList,
  Moon,
  Pause,
  Play,
  Redo2,
  Repeat,
  Save,
  SkipBack,
  SkipForward,
  Sparkles,
  Square,
  Sun,
  Timer,
  Undo2,
  Volume2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export interface TopTransportBarProps {
  title: string;
  isDirty: boolean;
  canUndo: boolean;
  canRedo: boolean;
  isPlaying: boolean;
  soundFontReady: boolean;
  currentBar: number;
  totalBars: number;
  timeSignature: string;
  currentTimeMs: number;
  endTimeMs: number;
  bpm: number;
  playbackSpeed: number;
  metronomeEnabled: boolean;
  countInEnabled: boolean;
  loopEnabled: boolean;
  practiceModeOpen: boolean;
  layoutMode: 'page' | 'horizontal';
  staveMode: 'both' | 'tabOnly';
  zoom: number;
  fontScale: number;
  darkPaper: boolean;
  showFretboard: boolean;
  showMixer: boolean;
  showHarmony: boolean;
  showInspector: boolean;
  onNewScore: () => void;
  onOpenScore: () => void;
  onSaveScore: () => void;
  onExport: (format: 'gp' | 'gp5' | 'midi' | 'tex' | 'pdf') => void;
  onOpenAudioTranscribe: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onTogglePlay: () => void;
  onStop: () => void;
  onPrevBar: () => void;
  onNextBar: () => void;
  onChangeBpm: (bpm: number) => void;
  onChangeSpeed: (speed: number) => void;
  onToggleMetronome: () => void;
  onToggleCountIn: () => void;
  onToggleLoop: () => void;
  onTogglePracticeMode: () => void;
  onChangeLayoutMode: (mode: 'page' | 'horizontal') => void;
  onToggleStaveMode: () => void;
  onChangeZoom: (deltaOrReset: number | 'reset') => void;
  onChangeFontScale: (deltaOrReset: number | 'reset') => void;
  onToggleDarkPaper: () => void;
  onToggleFretboard: () => void;
  onToggleMixer: () => void;
  onToggleHarmony: () => void;
  onToggleInspector: () => void;
  onOpenShortcuts: () => void;
}

function formatMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '00:00';
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export const TopTransportBar: React.FC<TopTransportBarProps> = (props) => {
  const [exportOpen, setExportOpen] = useState(false);
  const [bpmDraft, setBpmDraft] = useState(String(props.bpm));
  const exportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setBpmDraft(String(props.bpm));
  }, [props.bpm]);

  useEffect(() => {
    if (!exportOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [exportOpen]);

  const commitBpm = () => {
    const num = Number.parseInt(bpmDraft, 10);
    if (Number.isFinite(num) && num >= 30 && num <= 300) {
      props.onChangeBpm(num);
    } else {
      setBpmDraft(String(props.bpm));
    }
  };

  return (
    <header className="top-bar">
      {/* Left: File & History Actions */}
      <div className="top-group">
        <button className="tb-btn icon-only" title="新建空白吉他谱 (Ctrl+N)" onClick={props.onNewScore}>
          <FilePlus2 size={16} />
        </button>
        <button className="tb-btn" title="导入吉他谱 (GP3/GP4/GP5/GPX/GP/XML/TEX)" onClick={props.onOpenScore}>
          <FolderOpen size={14} />
          <span>打开</span>
        </button>
        <button className="tb-btn icon-only" title="保存 (Ctrl+S)" onClick={props.onSaveScore}>
          <Save size={15} />
        </button>

        <div className="menu-anchor" ref={exportRef}>
        <button className="tb-btn icon-only" title="导出为多种格式 (.gp / .gp5 / .mid / .tex / .pdf)" onClick={() => setExportOpen((v) => !v)}>
            <Download size={14} />
          </button>
          {exportOpen && (
            <div className="dropdown-menu">
              <button
                className="dropdown-item"
                onClick={() => {
                  setExportOpen(false);
                  props.onExport('gp');
                }}
              >
                <span>Guitar Pro 7/8 (.gp)</span>
                <span style={{ color: 'var(--text-muted)' }}>无损</span>
              </button>
              <button
                className="dropdown-item"
                onClick={() => {
                  setExportOpen(false);
                  props.onExport('gp5');
                }}
              >
                <span>Guitar Pro 5 (.gp5)</span>
                <span style={{ color: 'var(--text-muted)' }}>经典兼容</span>
              </button>
              <div className="dropdown-sep" />
              <button
                className="dropdown-item"
                onClick={() => {
                  setExportOpen(false);
                  props.onExport('midi');
                }}
              >
                <span>标准 MIDI (.mid)</span>
                <span style={{ color: 'var(--text-muted)' }}>DAW</span>
              </button>
              <button
                className="dropdown-item"
                onClick={() => {
                  setExportOpen(false);
                  props.onExport('tex');
                }}
              >
                <span>alphaTex 文本谱 (.tex)</span>
                <span style={{ color: 'var(--text-muted)' }}>纯文本</span>
              </button>
              <button
                className="dropdown-item"
                onClick={() => {
                  setExportOpen(false);
                  props.onExport('pdf');
                }}
              >
                <span>高清矢量乐谱 (.pdf)</span>
                <span style={{ color: 'var(--text-muted)' }}>打印</span>
              </button>
            </div>
          )}
        </div>

        <button
          className="tb-btn"
          title="导入音频或录音自动扒谱转六线谱 (Ctrl+Shift+A)"
          onClick={props.onOpenAudioTranscribe}
        >
          <AudioWaveform size={14} color="#f5b427" />
          <span>扒谱</span>
        </button>

        <div className="top-divider" />

        <button
          className="tb-btn icon-only"
          title="撤销 (Ctrl+Z)"
          disabled={!props.canUndo}
          onClick={props.onUndo}
        >
          <Undo2 size={15} />
        </button>
        <button
          className="tb-btn icon-only"
          title="重做 (Ctrl+Y)"
          disabled={!props.canRedo}
          onClick={props.onRedo}
        >
          <Redo2 size={15} />
        </button>
      </div>

      {/* Center: Guitar Pro Style LCD Transport Console */}
      <div className="transport-console">
        <button className="tb-btn icon-only" title="上一小节 (Shift+Tab)" onClick={props.onPrevBar}>
          <SkipBack size={15} />
        </button>
        <button
          className={`transport-play-btn ${props.isPlaying ? 'playing' : ''}`}
          title={props.soundFontReady ? '播放 / 暂停 (Space)' : '音源加载中...'}
          onClick={props.onTogglePlay}
        >
          {props.isPlaying ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <button className="tb-btn icon-only" title="停止并回到开头" onClick={props.onStop}>
          <Square size={14} />
        </button>
        <button className="tb-btn icon-only" title="下一小节 (Tab)" onClick={props.onNextBar}>
          <SkipForward size={15} />
        </button>

        <div className="lcd-screen tabular-nums">
          <div className="lcd-cell">
            <span className="lcd-label">BAR</span>
            <span className="lcd-val accent">
              {props.currentBar}/{props.totalBars}
            </span>
          </div>
          <div className="lcd-cell">
            <span className="lcd-label">拍号</span>
            <span className="lcd-val">{props.timeSignature}</span>
          </div>
          <div className="lcd-cell">
            <span className="lcd-label">TIME</span>
            <span className="lcd-val">
              {formatMs(props.currentTimeMs)}/{formatMs(props.endTimeMs)}
            </span>
          </div>
          <div className="lcd-cell" style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>♩=</span>
            <input
              className="bpm-inline-input tabular-nums"
              value={bpmDraft}
              onChange={(e) => setBpmDraft(e.target.value)}
              onBlur={commitBpm}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  commitBpm();
                  (e.target as HTMLInputElement).blur();
                }
              }}
              title="点击修改曲谱速度 (BPM)"
            />
          </div>
          <select
            className="speed-select tabular-nums"
            value={Math.round(props.playbackSpeed * 100)}
            onChange={(e) => props.onChangeSpeed(Number(e.target.value) / 100)}
            title="播放倍速百分比"
          >
            {[25, 40, 50, 60, 70, 75, 80, 85, 90, 95, 100, 110, 125, 150].map((pct) => (
              <option key={pct} value={pct}>
                {pct}%
              </option>
            ))}
          </select>
        </div>

        <button
          className={`tb-btn icon-only ${props.metronomeEnabled ? 'active' : ''}`}
          title="节拍器 (F9)"
          onClick={props.onToggleMetronome}
        >
          <Volume2 size={15} />
        </button>
        <button
          className={`tb-btn icon-only ${props.countInEnabled ? 'active' : ''}`}
          title="预备拍倒数 Count-In (F10)"
          onClick={props.onToggleCountIn}
        >
          <Timer size={15} />
        </button>
        <button
          className={`tb-btn icon-only ${props.loopEnabled ? 'active' : ''}`}
          title="循环播放 (F8)"
          onClick={props.onToggleLoop}
        >
          <Repeat size={15} />
        </button>
        <button
          className={`tb-btn icon-only ${props.practiceModeOpen ? 'active' : ''}`}
          title="练习模式：渐进提速 / 区间循环 / 伴奏静音 / 调音监测 (F6)"
          onClick={props.onTogglePracticeMode}
        >
          <Gauge size={14} />
        </button>
      </div>

      {/* Right: View & Dock Controls */}
      <div className="top-group">
        <button
          className={`tb-btn icon-only ${props.layoutMode === 'horizontal' ? 'active' : ''}`}
          title={props.layoutMode === 'page' ? '当前：页面排版（点击切水平卷轴）' : '当前：水平卷轴（点击切页面排版）'}
          onClick={() =>
            props.onChangeLayoutMode(props.layoutMode === 'page' ? 'horizontal' : 'page')
          }
        >
          <Columns2 size={14} />
        </button>
        <button
          className={`tb-btn ${props.staveMode === 'tabOnly' ? 'active' : ''}`}
          title="切换五线谱+六线谱 / 仅六线谱"
          onClick={props.onToggleStaveMode}
        >
          <span>{props.staveMode === 'both' ? '五+六' : 'TAB'}</span>
        </button>

        <button
          className="tb-btn icon-only"
          title="缩小乐谱"
          onClick={() => props.onChangeZoom(-0.1)}
        >
          <ZoomOut size={14} />
        </button>
        <button
          className="tb-btn tabular-nums"
          style={{ padding: '0 3px', fontSize: 11 }}
          title="乐谱缩放（点击重置为 100%）"
          onClick={() => props.onChangeZoom('reset')}
        >
          {Math.round(props.zoom * 100)}%
        </button>
        <button
          className="tb-btn icon-only"
          title="放大乐谱"
          onClick={() => props.onChangeZoom(0.1)}
        >
          <ZoomIn size={14} />
        </button>

        <div className="top-divider" />

        {/* UI Font Size A- / A+ */}
        <button
          className="tb-btn"
          style={{ padding: '0 5px', fontWeight: 700, fontSize: 11 }}
          title={`缩小界面字体（当前 ${Math.round(props.fontScale * 100)}%）`}
          disabled={props.fontScale <= 0.85}
          onClick={() => props.onChangeFontScale(-0.1)}
        >
          A-
        </button>
        <button
          className="tb-btn"
          style={{
            padding: '0 5px',
            fontWeight: 700,
            fontSize: 12,
            color: props.fontScale !== 1 ? 'var(--accent-hover)' : undefined,
          }}
          title={`放大界面字体（当前 ${Math.round(props.fontScale * 100)}%，右键重置 100%）`}
          disabled={props.fontScale >= 1.45}
          onClick={() => props.onChangeFontScale(0.1)}
          onContextMenu={(e) => {
            e.preventDefault();
            props.onChangeFontScale('reset');
          }}
        >
          A+
        </button>

        <button
          className={`tb-btn icon-only ${props.darkPaper ? 'active' : ''}`}
          title="切换护眼暗色乐谱 / 经典纸张乐谱"
          onClick={props.onToggleDarkPaper}
        >
          {props.darkPaper ? <Sun size={14} /> : <Moon size={14} />}
        </button>

        <div className="top-divider" />

        <button
          className={`tb-btn icon-only ${props.showFretboard ? 'active' : ''}`}
          title="虚拟吉他指板 (F5)"
          onClick={props.onToggleFretboard}
        >
          <Guitar size={14} />
        </button>
        <button
          className={`tb-btn icon-only ${props.showMixer ? 'active' : ''}`}
          title="多音轨混音台 (F7)"
          onClick={props.onToggleMixer}
        >
          <LayoutList size={14} />
        </button>
        <button
          className={`tb-btn icon-only ${props.showHarmony ? 'active' : ''}`}
          title="和声与旋律音阶乐理分析 (F4)"
          onClick={props.onToggleHarmony}
        >
          <Sparkles size={14} />
        </button>
        <button
          className="tb-btn icon-only"
          title="快捷键指南"
          onClick={props.onOpenShortcuts}
        >
          <HelpCircle size={14} />
        </button>
      </div>
    </header>
  );
};
