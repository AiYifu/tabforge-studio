import React, { useEffect, useRef, useState } from 'react';
import {
  AudioWaveform,
  ChevronDown,
  Download,
  FilePlus2,
  FolderOpen,
  Guitar,
  HelpCircle,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  Redo2,
  Repeat,
  Save,
  SkipBack,
  SkipForward,
  Square,
  Timer,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export interface TopTransportBarProps {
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
  zoom: number;
  fontScale: number;
  showLeftPalette: boolean;
  showRightDrawer: boolean;
  showBottomDock: boolean;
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
  onChangeZoom: (deltaOrReset: number | 'reset') => void;
  onChangeFontScale: (deltaOrReset: number | 'reset') => void;
  onToggleLeftPalette: () => void;
  onToggleRightDrawer: () => void;
  onToggleBottomDock: () => void;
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [bpmDraft, setBpmDraft] = useState(String(props.bpm));
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setBpmDraft(String(props.bpm));
  }, [props.bpm]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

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
      {/* Left: File Menu & Undo/Redo */}
      <div className="top-group">
        <button
          className="tb-btn"
          title="打开吉他谱（也支持直接拖入窗口）(Ctrl+O)"
          onClick={props.onOpenScore}
        >
          <FolderOpen size={14} />
          <span>打开</span>
        </button>
        <button className="tb-btn icon-only" title="保存 (Ctrl+S)" onClick={props.onSaveScore}>
          <Save size={14} />
        </button>

        <div className="menu-anchor" ref={menuRef}>
          <button
            className={`tb-btn ${menuOpen ? 'active' : ''}`}
            title="新建、导出、音频扒谱与帮助"
            onClick={() => setMenuOpen((v) => !v)}
          >
            <span>文件与工具</span>
            <ChevronDown size={12} />
          </button>
          {menuOpen && (
            <div className="dropdown-menu">
              <button
                className="dropdown-item"
                onClick={() => {
                  setMenuOpen(false);
                  props.onNewScore();
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <FilePlus2 size={13} /> 新建空白吉他谱
                </span>
                <span style={{ color: 'var(--text-muted)' }}>Ctrl+N</span>
              </button>
              <button
                className="dropdown-item"
                onClick={() => {
                  setMenuOpen(false);
                  props.onOpenAudioTranscribe();
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <AudioWaveform size={13} color="#e5a00d" /> 音频自动扒谱
                </span>
                <span style={{ color: 'var(--text-muted)' }}>Audio</span>
              </button>
              <div className="dropdown-sep" />
              <button
                className="dropdown-item"
                onClick={() => {
                  setMenuOpen(false);
                  props.onExport('gp');
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Download size={13} /> 导出 Guitar Pro (.gp)
                </span>
                <span style={{ color: 'var(--text-muted)' }}>GP7/8</span>
              </button>
              <button
                className="dropdown-item"
                onClick={() => {
                  setMenuOpen(false);
                  props.onExport('gp5');
                }}
              >
                <span>导出 Guitar Pro 5 (.gp5)</span>
                <span style={{ color: 'var(--text-muted)' }}>兼容</span>
              </button>
              <button
                className="dropdown-item"
                onClick={() => {
                  setMenuOpen(false);
                  props.onExport('midi');
                }}
              >
                <span>导出 MIDI (.mid)</span>
                <span style={{ color: 'var(--text-muted)' }}>DAW</span>
              </button>
              <button
                className="dropdown-item"
                onClick={() => {
                  setMenuOpen(false);
                  props.onExport('tex');
                }}
              >
                <span>导出 alphaTex (.tex)</span>
                <span style={{ color: 'var(--text-muted)' }}>文本</span>
              </button>
              <button
                className="dropdown-item"
                onClick={() => {
                  setMenuOpen(false);
                  props.onExport('pdf');
                }}
              >
                <span>导出高清乐谱 PDF（含和弦与音阶）</span>
                <span style={{ color: 'var(--text-muted)' }}>打印</span>
              </button>
              <div className="dropdown-sep" />
              <button
                className="dropdown-item"
                onClick={() => {
                  setMenuOpen(false);
                  props.onOpenShortcuts();
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <HelpCircle size={13} /> 键盘写谱快捷键指南
                </span>
              </button>
            </div>
          )}
        </div>

        <div className="top-divider" />

        <button
          className="tb-btn icon-only"
          title="撤销 (Ctrl+Z)"
          disabled={!props.canUndo}
          onClick={props.onUndo}
        >
          <Undo2 size={14} />
        </button>
        <button
          className="tb-btn icon-only"
          title="重做 (Ctrl+Y)"
          disabled={!props.canRedo}
          onClick={props.onRedo}
        >
          <Redo2 size={14} />
        </button>
      </div>

      {/* Center: Clean Guitar Pro LCD Transport */}
      <div className="transport-console">
        <button className="tb-btn icon-only" title="上一小节 (Shift+Tab)" onClick={props.onPrevBar}>
          <SkipBack size={14} />
        </button>
        <button
          className={`transport-play-btn ${props.isPlaying ? 'playing' : ''}`}
          title={props.soundFontReady ? '播放 / 暂停 (Space)' : '正在加载高保真音源...'}
          onClick={props.onTogglePlay}
        >
          {props.isPlaying ? <Pause size={15} /> : <Play size={15} />}
        </button>
        <button className="tb-btn icon-only" title="停止并回到开头" onClick={props.onStop}>
          <Square size={13} />
        </button>
        <button className="tb-btn icon-only" title="下一小节 (Tab)" onClick={props.onNextBar}>
          <SkipForward size={14} />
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
          <div className="lcd-cell" style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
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
              title="曲谱速度 (BPM)"
            />
          </div>
          <select
            className="speed-select tabular-nums"
            value={Math.round(props.playbackSpeed * 100)}
            onChange={(e) => props.onChangeSpeed(Number(e.target.value) / 100)}
            title="播放倍速"
          >
            {[25, 40, 50, 60, 70, 75, 80, 85, 90, 95, 100, 110, 125, 150].map((pct) => (
              <option key={pct} value={pct}>
                {pct}%
              </option>
            ))}
          </select>
        </div>

        {/* Prominent Metronome Click & Count-In Toggles */}
        <button
          className={`tb-btn ${props.metronomeEnabled ? 'active' : ''}`}
          style={{ padding: '0 8px', fontWeight: 700, fontFamily: 'var(--font-mono)', fontSize: 11.5 }}
          title="节拍器开关 Metronome Click (F9)"
          onClick={props.onToggleMetronome}
        >
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M4.2 14L7 2.5H9L11.8 14H4.2Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
            <path d="M8 11.5L12.5 4.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="11.4" cy="6" r="1.4" fill="currentColor" />
          </svg>
          <span>Click</span>
        </button>
        <button
          className={`tb-btn ${props.countInEnabled ? 'active' : ''}`}
          style={{ padding: '0 6px', fontSize: 11, fontFamily: 'var(--font-mono)', fontWeight: 600 }}
          title="预备拍倒数 Count-In 1-2-3-4 (F10)"
          onClick={props.onToggleCountIn}
        >
          <Timer size={12} />
          <span>1234</span>
        </button>
        <button
          className={`tb-btn icon-only ${props.loopEnabled ? 'active' : ''}`}
          title="区间循环 (F8)"
          onClick={props.onToggleLoop}
        >
          <Repeat size={14} />
        </button>
      </div>

      {/* Right: Scale & Clean Panel Toggles */}
      <div className="top-group">
        <button
          className="tb-btn icon-only"
          title="缩小乐谱"
          onClick={() => props.onChangeZoom(-0.1)}
        >
          <ZoomOut size={14} />
        </button>
        <button
          className="tb-btn tabular-nums"
          style={{ padding: '0 4px', fontSize: 11 }}
          title="乐谱缩放（点击重置 100%）"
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
          title={`放大界面字体（当前 ${Math.round(props.fontScale * 100)}%，右键还原 100%）`}
          disabled={props.fontScale >= 1.45}
          onClick={() => props.onChangeFontScale(0.1)}
          onContextMenu={(e) => {
            e.preventDefault();
            props.onChangeFontScale('reset');
          }}
        >
          A+
        </button>

        <div className="top-divider" />

        <button
          className={`tb-btn icon-only ${props.showLeftPalette ? 'active' : ''}`}
          title="显示 / 隐藏左侧制谱工具栏"
          onClick={props.onToggleLeftPalette}
        >
          <PanelLeft size={14} />
        </button>
        <button
          className={`tb-btn icon-only ${props.showBottomDock ? 'active' : ''}`}
          title="显示 / 隐藏底部指板与音轨台 (F5/F7)"
          onClick={props.onToggleBottomDock}
        >
          <Guitar size={14} />
        </button>
        <button
          className={`tb-btn icon-only ${props.showRightDrawer ? 'active' : ''}`}
          title="显示 / 隐藏右侧乐理分析与练习面板 (F4/F6)"
          onClick={props.onToggleRightDrawer}
        >
          <PanelRight size={14} />
        </button>
      </div>
    </header>
  );
};
