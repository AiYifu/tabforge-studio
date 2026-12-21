import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as alphaTab from '@coderline/alphatab';
import {
  addTrackToScore,
  applyChordPreset,
  clampCursor,
  cloneScore,
  computeBarCapacity,
  CopiedBeatData,
  createBlankScore,
  createDemoScore,
  cycleAccent,
  cycleBeatDots,
  cycleBend,
  cycleBrush,
  cycleHarmonic,
  cycleRepeatEnd,
  cycleSlide,
  deleteBarAt,
  deleteBeatAt,
  deleteNoteAtCursor,
  EditorCursor,
  exportScoreToAlphaTex,
  exportScoreToGp,
  exportScoreToGp5Bytes,
  exportScoreToMidi,
  extractBeatData,
  finishScore,
  getBeatAtCursor,
  getNoteAtCursor,
  getTrackStringCount,
  insertBarAfter,
  insertBeatAfter,
  loadScoreFromBytes,
  moveCursorHorizontal,
  pasteBeatData,
  removeTrackFromScore,
  ScoreMetadataPatch,
  setBarSection,
  setBeatDuration,
  setBeatDynamic,
  setMasterBarTempo,
  setMasterBarTimeSignature,
  setNoteFret,
  stepBeatDuration,
  toggleDeadNote,
  toggleGhostNote,
  toggleHammerPull,
  toggleLetRing,
  togglePalmMute,
  toggleRepeatStart,
  toggleRestAtCursor,
  toggleTie,
  toggleTriplet,
  toggleVibrato,
  updateScoreMetadata,
  updateTrackProperties,
} from './score/scoreEngine';
import { ChordPreset, InstrumentPreset, midiToNoteName } from './music/guitarTheory';
import {
  analyzeScoreHarmonyAndScales,
  applyTheoryAnnotationsToScore,
  ScaleMatch,
  ScoreTheoryOverlayOptions,
} from './music/harmonyAnalyzer';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Moon,
  Music,
  Sparkles,
  Sun,
  Upload,
} from 'lucide-react';
import { TopTransportBar } from './components/TopTransportBar';
import { ActiveBeatInspector, EditionPalette } from './components/EditionPalette';
import { ScoreViewport, ScoreViewportHandle } from './components/ScoreViewport';
import { FretboardPanel } from './components/FretboardPanel';
import {
  TrackMixerPanel,
  TrackMixState,
  TrackSoundingActivity,
} from './components/TrackMixerPanel';
import { InspectorPanel } from './components/InspectorPanel';
import { PracticeConfig, PracticeModePanel } from './components/PracticeModePanel';
import {
  FretboardScaleOverlay,
  HarmonyAnalysisPanel,
} from './components/HarmonyAnalysisPanel';
import { AudioTranscribeModal } from './components/AudioTranscribeModal';
import { ShortcutsModal } from './components/ShortcutsModal';

const MAX_UNDO = 40;
const PREFS_KEY = 'tabforge.prefs.v1';

interface SavedUserPrefs {
  layoutMode: 'page' | 'horizontal';
  staveMode: 'both' | 'tabOnly';
  zoom: number;
  fontScale: number;
  darkPaper: boolean;
  showLeftPalette: boolean;
  showFretboard: boolean;
  showMixer: boolean;
  showBottomDock: boolean;
  bottomTab: 'fretboard' | 'mixer' | 'both';
  rightDrawer: 'none' | 'practice' | 'harmony' | 'inspector';
  leftWidth: number;
  rightWidth: number;
  bottomHeight: number;
  metronomeEnabled: boolean;
  countInEnabled: boolean;
  loopEnabled: boolean;
  playbackSpeed: number;
  theoryOverlay: ScoreTheoryOverlayOptions;
  soundFontPreset: 'generaluser' | 'sonivox' | 'custom';
  soundFontLabel: string;
  customSoundFontPath: string | null;
  practiceDefaults: {
    startSpeedPct: number;
    targetSpeedPct: number;
    stepPct: number;
    loopsPerStep: number;
    focusView: boolean;
  };
}

function loadSavedPrefs(): Partial<SavedUserPrefs> {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<SavedUserPrefs>;
  } catch {
    return {};
  }
}

function downloadBytesInBrowser(bytes: Uint8Array, fileName: string, mime = 'application/octet-stream'): void {
  const blob = new Blob([bytes as unknown as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const App: React.FC = () => {
  // Core score & history state
  const [score, setScore] = useState<alphaTab.model.Score>(() => createDemoScore());
  const [scoreVersion, setScoreVersion] = useState<number>(1);
  const [filePath, setFilePath] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('Sunset Arpeggio.gp');
  const [isDirty, setIsDirty] = useState<boolean>(false);

  const undoStackRef = useRef<Uint8Array[]>([]);
  const redoStackRef = useRef<Uint8Array[]>([]);
  const [historyCounts, setHistoryCounts] = useState({ undo: 0, redo: 0 });

  // Cursor & multi-digit fret buffer
  const [cursor, setCursor] = useState<EditorCursor>({
    trackIndex: 0,
    barIndex: 0,
    voiceIndex: 0,
    beatIndex: 0,
    guitarString: 6,
  });
  const [pendingDigit, setPendingDigit] = useState<string>('');
  const digitTimerRef = useRef<number | null>(null);
  const digitBufferRef = useRef<{ digit: string; cursorKey: string } | null>(null);
  const clipboardBeatRef = useRef<CopiedBeatData | null>(null);

  // Load persisted preferences once on startup
  const initialPrefs = useMemo(() => loadSavedPrefs(), []);

  // Playback & alphaTab state
  const viewportRef = useRef<ScoreViewportHandle | null>(null);
  const [soundFontReady, setSoundFontReady] = useState(false);
  const [soundFontPreset, setSoundFontPreset] = useState<'generaluser' | 'sonivox' | 'custom'>(
    initialPrefs.soundFontPreset ?? 'generaluser'
  );
  const [soundFontLabel, setSoundFontLabel] = useState<string>(
    initialPrefs.soundFontLabel ?? 'GeneralUser GS 高保真'
  );
  const [customSoundFontPath, setCustomSoundFontPath] = useState<string | null>(
    initialPrefs.customSoundFontPath ?? null
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [timeInfo, setTimeInfo] = useState({ currentTime: 0, endTime: 0, currentTick: 0, endTick: 0 });
  const [playedBeat, setPlayedBeat] = useState<alphaTab.model.Beat | null>(null);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(
    typeof initialPrefs.playbackSpeed === 'number' ? initialPrefs.playbackSpeed : 1.0
  );
  const [metronomeEnabled, setMetronomeEnabled] = useState<boolean>(
    Boolean(initialPrefs.metronomeEnabled)
  );
  const [countInEnabled, setCountInEnabled] = useState<boolean>(
    Boolean(initialPrefs.countInEnabled)
  );
  const [loopEnabled, setLoopEnabled] = useState<boolean>(Boolean(initialPrefs.loopEnabled));

  // Track visibility & live mixer state
  const [visibleTrackIndexes, setVisibleTrackIndexes] = useState<number[]>([0]);
  const [mixState, setMixState] = useState<Record<number, TrackMixState>>({});

  // Layout & panels (all persisted across restarts)
  const [layoutMode, setLayoutMode] = useState<'page' | 'horizontal'>(
    initialPrefs.layoutMode ?? 'page'
  );
  const [staveMode, setStaveMode] = useState<'both' | 'tabOnly'>(
    initialPrefs.staveMode ?? 'both'
  );
  const [zoom, setZoom] = useState<number>(
    typeof initialPrefs.zoom === 'number' && initialPrefs.zoom >= 0.6 && initialPrefs.zoom <= 1.6
      ? initialPrefs.zoom
      : 1.0
  );
  const [fontScale, setFontScale] = useState<number>(() => {
    if (
      typeof initialPrefs.fontScale === 'number' &&
      initialPrefs.fontScale >= 0.85 &&
      initialPrefs.fontScale <= 1.45
    ) {
      return initialPrefs.fontScale;
    }
    try {
      const saved = Number(localStorage.getItem('tabforge.fontScale'));
      if (Number.isFinite(saved) && saved >= 0.85 && saved <= 1.45) return saved;
    } catch {
      // ignore
    }
    return 1.0;
  });
  const [darkPaper, setDarkPaper] = useState<boolean>(Boolean(initialPrefs.darkPaper));
  const [showLeftPalette, setShowLeftPalette] = useState<boolean>(
    initialPrefs.showLeftPalette ?? true
  );
  const [showFretboard, setShowFretboard] = useState<boolean>(initialPrefs.showFretboard ?? true);
  const [showMixer, setShowMixer] = useState<boolean>(initialPrefs.showMixer ?? true);
  const [showBottomDock, setShowBottomDock] = useState<boolean>(
    initialPrefs.showBottomDock ?? true
  );
  const [bottomTab, setBottomTab] = useState<'fretboard' | 'mixer' | 'both'>(
    initialPrefs.bottomTab ?? 'fretboard'
  );
  const [rightDrawer, setRightDrawer] = useState<'none' | 'practice' | 'harmony' | 'inspector'>(
    initialPrefs.rightDrawer ?? 'harmony'
  );

  // Draggable resizable panel dimensions (persisted in preferences)
  const readNumPref = (
    prefVal: number | undefined,
    legacyKey: string,
    fallback: number,
    min: number,
    max: number
  ) => {
    if (typeof prefVal === 'number' && Number.isFinite(prefVal) && prefVal >= min && prefVal <= max) {
      return prefVal;
    }
    try {
      const v = Number(localStorage.getItem(legacyKey));
      if (Number.isFinite(v) && v >= min && v <= max) return v;
    } catch {
      // ignore
    }
    return fallback;
  };
  const [leftWidth, setLeftWidth] = useState<number>(() =>
    readNumPref(initialPrefs.leftWidth, 'tabforge.leftWidth', 192, 148, 360)
  );
  const [rightWidth, setRightWidth] = useState<number>(() =>
    readNumPref(initialPrefs.rightWidth, 'tabforge.rightWidth', 324, 240, 560)
  );
  const [bottomHeight, setBottomHeight] = useState<number>(() =>
    readNumPref(initialPrefs.bottomHeight, 'tabforge.bottomHeight', 210, 120, 440)
  );
  const [activeDragEdge, setActiveDragEdge] = useState<'left' | 'right' | 'bottom' | null>(null);

  // Automatic Music Theory (Harmony & Melody Scale) & On-Sheet Annotation Controls
  const [melodyTrackOverride, setMelodyTrackOverride] = useState<number | 'auto'>('auto');
  const [scaleOverlay, setScaleOverlay] = useState<FretboardScaleOverlay | null>(null);
  const [theoryOverlay, setTheoryOverlay] = useState<ScoreTheoryOverlayOptions>(
    initialPrefs.theoryOverlay ?? {
      showChords: true,
      showRoman: true,
      showScales: true,
    }
  );
  const sfFileInputRef = useRef<HTMLInputElement>(null);

  // Modals, drag-and-drop & toast
  const [audioModalOpen, setAudioModalOpen] = useState(false);
  const [droppedAudio, setDroppedAudio] = useState<{ name: string; buffer: ArrayBuffer } | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const dragCounterRef = useRef(0);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const browserFileInputRef = useRef<HTMLInputElement>(null);
  const sessionRestoredRef = useRef<boolean>(false);
  const externalFileOpenedRef = useRef<boolean>(false);

  // Practice mode state
  const [practice, setPractice] = useState<PracticeConfig>({
    enabled: false,
    startBar: 4,
    endBar: 7,
    startSpeedPct: initialPrefs.practiceDefaults?.startSpeedPct ?? 65,
    targetSpeedPct: initialPrefs.practiceDefaults?.targetSpeedPct ?? 100,
    stepPct: initialPrefs.practiceDefaults?.stepPct ?? 5,
    loopsPerStep: initialPrefs.practiceDefaults?.loopsPerStep ?? 2,
    currentSpeedPct: initialPrefs.practiceDefaults?.startSpeedPct ?? 65,
    completedLoops: 0,
    muteActiveTrack: false,
    focusView: initialPrefs.practiceDefaults?.focusView ?? false,
  });
  const practiceRef = useRef(practice);
  practiceRef.current = practice;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Persist ALL user settings & layout dimensions automatically
  useEffect(() => {
    try {
      const payload: SavedUserPrefs = {
        layoutMode,
        staveMode,
        zoom,
        fontScale,
        darkPaper,
        showLeftPalette,
        showFretboard,
        showMixer,
        showBottomDock,
        bottomTab,
        rightDrawer,
        leftWidth: Math.round(leftWidth),
        rightWidth: Math.round(rightWidth),
        bottomHeight: Math.round(bottomHeight),
        metronomeEnabled,
        countInEnabled,
        loopEnabled,
        playbackSpeed,
        theoryOverlay,
        soundFontPreset,
        soundFontLabel,
        customSoundFontPath,
        practiceDefaults: {
          startSpeedPct: practice.startSpeedPct,
          targetSpeedPct: practice.targetSpeedPct,
          stepPct: practice.stepPct,
          loopsPerStep: practice.loopsPerStep,
          focusView: practice.focusView,
        },
      };
      localStorage.setItem(PREFS_KEY, JSON.stringify(payload));
      localStorage.setItem('tabforge.fontScale', String(fontScale));
      localStorage.setItem('tabforge.leftWidth', String(Math.round(leftWidth)));
      localStorage.setItem('tabforge.rightWidth', String(Math.round(rightWidth)));
      localStorage.setItem('tabforge.bottomHeight', String(Math.round(bottomHeight)));
    } catch {
      // ignore
    }
  }, [
    layoutMode,
    staveMode,
    zoom,
    fontScale,
    darkPaper,
    showLeftPalette,
    showFretboard,
    showMixer,
    showBottomDock,
    bottomTab,
    rightDrawer,
    leftWidth,
    rightWidth,
    bottomHeight,
    metronomeEnabled,
    countInEnabled,
    loopEnabled,
    playbackSpeed,
    theoryOverlay,
    soundFontPreset,
    soundFontLabel,
    customSoundFontPath,
    practice.startSpeedPct,
    practice.targetSpeedPct,
    practice.stepPct,
    practice.loopsPerStep,
    practice.focusView,
  ]);

  // Smooth pointer drag resize handler for left, right, and bottom docks
  const startPanelResize = useCallback(
    (edge: 'left' | 'right' | 'bottom', e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      const startX = e.clientX;
      const startY = e.clientY;
      const origLeft = leftWidth;
      const origRight = rightWidth;
      const origBottom = bottomHeight;

      setActiveDragEdge(edge);
      document.body.style.cursor = edge === 'bottom' ? 'row-resize' : 'col-resize';

      const onMove = (ev: PointerEvent) => {
        if (edge === 'left') {
          const next = Math.max(148, Math.min(360, origLeft + (ev.clientX - startX)));
          setLeftWidth(next);
        } else if (edge === 'right') {
          const next = Math.max(240, Math.min(560, origRight - (ev.clientX - startX)));
          setRightWidth(next);
        } else {
          const next = Math.max(120, Math.min(440, origBottom - (ev.clientY - startY)));
          setBottomHeight(next);
        }
      };

      const onUp = () => {
        setActiveDragEdge(null);
        document.body.style.cursor = '';
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        // Trigger alphaTab responsive relayout cleanly once drag completes
        window.dispatchEvent(new Event('resize'));
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [leftWidth, rightWidth, bottomHeight]
  );

  // Persist & apply global UI font scale CSS variable
  useEffect(() => {
    document.documentElement.style.setProperty('--ui-font-scale', String(fontScale));
    try {
      localStorage.setItem('tabforge.fontScale', String(fontScale));
    } catch {
      // ignore
    }
  }, [fontScale]);

  const persistSessionNow = useCallback(
    (
      targetScore: alphaTab.model.Score,
      meta: {
        filePath: string | null;
        fileName: string;
        trackIndex: number;
        barIndex: number;
        beatIndex?: number;
        guitarString?: number;
        visibleTrackIndexes?: number[];
        isDirty: boolean;
      }
    ) => {
      if (!window.tabforge?.saveLastSession) return;
      try {
        const gpBytes = exportScoreToGp(targetScore);
        const scroll = viewportRef.current?.getScrollPosition() ?? { top: 0, left: 0 };
        void window.tabforge.saveLastSession({
          filePath: meta.filePath,
          fileName: meta.fileName,
          gpBytes,
          trackIndex: meta.trackIndex,
          barIndex: meta.barIndex,
          beatIndex: meta.beatIndex ?? 0,
          guitarString: meta.guitarString ?? 6,
          visibleTrackIndexes: meta.visibleTrackIndexes ?? [meta.trackIndex],
          scrollTop: Math.round(scroll.top),
          scrollLeft: Math.round(scroll.left),
          isDirty: meta.isDirty,
        });
      } catch {
        // ignore serialization error
      }
    },
    []
  );

  // Auto-restore last opened/edited score, cursor, track visibility, and exact scroll position on startup
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        if (!window.tabforge?.loadLastSession) {
          sessionRestoredRef.current = true;
          return;
        }
        const last = await window.tabforge.loadLastSession();
        if (cancelled || externalFileOpenedRef.current) {
          sessionRestoredRef.current = true;
          return;
        }
        if (last && last.data && last.data.length > 0) {
          const loadName = last.sourceExt === '.gp' ? 'session.gp' : last.fileName;
          const restored = loadScoreFromBytes(last.data, loadName);
          const analysis = loadNewScoreInstance(restored, last.fileName, last.filePath, true);
          setIsDirty(last.isDirty);

          const safeTrack = Math.max(0, Math.min(restored.tracks.length - 1, last.trackIndex || 0));
          const safeBar = Math.max(0, Math.min(restored.masterBars.length - 1, last.barIndex || 0));
          const safeVisible =
            Array.isArray(last.visibleTrackIndexes) && last.visibleTrackIndexes.length > 0
              ? last.visibleTrackIndexes.filter((i) => i >= 0 && i < restored.tracks.length)
              : [safeTrack];
          setVisibleTrackIndexes(safeVisible.length > 0 ? safeVisible : [safeTrack]);
          setCursor(
            clampCursor(restored, {
              trackIndex: safeTrack,
              barIndex: safeBar,
              voiceIndex: 0,
              beatIndex: last.beatIndex || 0,
              guitarString: last.guitarString || getTrackStringCount(restored, safeTrack),
            })
          );
          if ((last.scrollTop || 0) > 0 || (last.scrollLeft || 0) > 0) {
            viewportRef.current?.setScrollPosition(last.scrollTop || 0, last.scrollLeft || 0);
          }
          showToast(
            `已恢复上次曲谱「${restored.title || last.fileName}」(${analysis.key.labelZh})`
          );
        }
      } catch {
        // Fallback silently to demo score
      } finally {
        sessionRestoredRef.current = true;
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced auto-save of current score session so reopening always resumes where you left off
  useEffect(() => {
    if (!sessionRestoredRef.current || !window.tabforge?.saveLastSession) return;
    const timer = window.setTimeout(() => {
      persistSessionNow(score, {
        filePath,
        fileName,
        trackIndex: cursor.trackIndex,
        barIndex: cursor.barIndex,
        beatIndex: cursor.beatIndex,
        guitarString: cursor.guitarString,
        visibleTrackIndexes,
        isDirty,
      });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [
    score,
    scoreVersion,
    filePath,
    fileName,
    isDirty,
    cursor.trackIndex,
    cursor.barIndex,
    cursor.beatIndex,
    cursor.guitarString,
    visibleTrackIndexes,
    persistSessionNow,
  ]);

  // Also flush exact score, cursor, and scroll position right before window closes
  useEffect(() => {
    const onBeforeUnload = () => {
      if (!sessionRestoredRef.current) return;
      persistSessionNow(score, {
        filePath,
        fileName,
        trackIndex: cursor.trackIndex,
        barIndex: cursor.barIndex,
        beatIndex: cursor.beatIndex,
        guitarString: cursor.guitarString,
        visibleTrackIndexes,
        isDirty,
      });
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [
    score,
    filePath,
    fileName,
    isDirty,
    cursor.trackIndex,
    cursor.barIndex,
    cursor.beatIndex,
    cursor.guitarString,
    visibleTrackIndexes,
    persistSessionNow,
  ]);

  // Automatic Harmony & Melody Scale Analysis whenever score changes or melody track selector changes
  const harmonyAnalysis = useMemo(() => {
    void scoreVersion;
    return analyzeScoreHarmonyAndScales(
      score,
      melodyTrackOverride === 'auto' ? undefined : melodyTrackOverride
    );
  }, [score, scoreVersion, melodyTrackOverride]);

  // Non-destructive annotated score for direct on-sheet chord & scale rendering
  const displayScore = useMemo(() => {
    void scoreVersion;
    try {
      return applyTheoryAnnotationsToScore(
        score,
        harmonyAnalysis,
        theoryOverlay,
        cloneScore,
        finishScore
      );
    } catch {
      return score;
    }
  }, [score, scoreVersion, harmonyAnalysis, theoryOverlay]);

  // Monotonic render trigger combining score edits + on-sheet overlay toggles
  const renderRevision = useMemo(
    () =>
      scoreVersion * 10 +
      (theoryOverlay.showChords ? 1 : 0) +
      (theoryOverlay.showRoman ? 2 : 0) +
      (theoryOverlay.showScales ? 4 : 0),
    [scoreVersion, theoryOverlay]
  );

  const handleSwitchSoundFont = useCallback(
    async (choice: 'generaluser' | 'sonivox' | 'custom') => {
      if (choice === 'custom') {
        if (window.tabforge?.openSoundFont) {
          const res = await window.tabforge.openSoundFont();
          if (res) {
            setSoundFontReady(false);
            viewportRef.current?.loadSoundFontBytes(res.data);
            setSoundFontPreset('custom');
            setSoundFontLabel(res.fileName);
            setCustomSoundFontPath(res.filePath);
            showToast(`已载入自定义音源：${res.fileName}`);
          }
        } else {
          sfFileInputRef.current?.click();
        }
        return;
      }
      const url =
        choice === 'generaluser'
          ? './soundfonts/GeneralUser-GS.sf2'
          : './alphatab/soundfont/sonivox.sf2';
      setSoundFontReady(false);
      const ok = await viewportRef.current?.loadSoundFontUrl(url);
      if (ok) {
        setSoundFontPreset(choice);
        setSoundFontLabel(
          choice === 'generaluser' ? 'GeneralUser GS 高保真' : 'Sonivox 轻量'
        );
        showToast(
          choice === 'generaluser'
            ? '已切换至 GeneralUser GS 高保真音源 (32MB)'
            : '已切换至 Sonivox 轻量音源'
        );
      } else {
        showToast('未找到 GeneralUser-GS.sf2，已保持内置音源');
        setSoundFontReady(true);
      }
    },
    [showToast]
  );

  // Sync window title in Electron
  useEffect(() => {
    const label = `${isDirty ? '* ' : ''}${score.title || fileName} — TabForge Studio`;
    document.title = label;
    if (window.tabforge) {
      void window.tabforge.setTitle(label);
    }
  }, [score.title, fileName, isDirty]);

  // Apply score mutation with automatic lossless undo snapshot
  const commitScoreChange = useCallback(
    (
      nextScore: alphaTab.model.Score,
      options?: {
        nextCursor?: EditorCursor;
        skipHistory?: boolean;
        markDirty?: boolean;
      }
    ) => {
      if (!options?.skipHistory) {
        try {
          const snap = exportScoreToGp(score);
          undoStackRef.current.push(snap);
          if (undoStackRef.current.length > MAX_UNDO) {
            undoStackRef.current.shift();
          }
          redoStackRef.current = [];
          setHistoryCounts({
            undo: undoStackRef.current.length,
            redo: 0,
          });
        } catch {
          // ignore snapshot error
        }
      }
      setScore(nextScore);
      setScoreVersion((v) => v + 1);
      if (options?.markDirty !== false) setIsDirty(true);
      setCursor((prev) => clampCursor(nextScore, options?.nextCursor ?? prev));
    },
    [score]
  );

  const loadNewScoreInstance = useCallback(
    (
      newScore: alphaTab.model.Score,
      name: string,
      path: string | null,
      skipPersist = false
    ) => {
      viewportRef.current?.stop();
      undoStackRef.current = [];
      redoStackRef.current = [];
      setHistoryCounts({ undo: 0, redo: 0 });
      setScore(newScore);
      setScoreVersion((v) => v + 1);
      setFileName(name);
      setFilePath(path);
      setIsDirty(false);
      setVisibleTrackIndexes([0]);
      setMixState({});
      const strCount = getTrackStringCount(newScore, 0);
      setCursor({
        trackIndex: 0,
        barIndex: 0,
        voiceIndex: 0,
        beatIndex: 0,
        guitarString: strCount,
      });
      const maxBar = Math.max(0, newScore.masterBars.length - 1);
      setPractice((p) => ({
        ...p,
        startBar: 0,
        endBar: Math.min(3, maxBar),
        completedLoops: 0,
        currentSpeedPct: p.startSpeedPct,
      }));
      setMelodyTrackOverride('auto');
      // Immediately run music theory analysis and project top detected scale on fretboard if notes exist
      const autoAnalysis = analyzeScoreHarmonyAndScales(newScore);
      const topScale = autoAnalysis.melodyScales[0] ?? autoAnalysis.allTrackScales[0];
      if (autoAnalysis.totalAnalyzedNotes > 0 && topScale) {
        setScaleOverlay({
          label: topScale.labelZh,
          rootPc: topScale.rootPc,
          pitchClasses: topScale.pitchClasses,
        });
      } else {
        setScaleOverlay(null);
      }
      if (!skipPersist) {
        persistSessionNow(newScore, {
          filePath: path,
          fileName: name,
          trackIndex: 0,
          barIndex: 0,
          isDirty: false,
        });
      }
      return autoAnalysis;
    },
    [persistSessionNow]
  );

  // Undo / Redo handlers
  const handleUndo = useCallback(() => {
    const snap = undoStackRef.current.pop();
    if (!snap) return;
    try {
      const curSnap = exportScoreToGp(score);
      redoStackRef.current.push(curSnap);
      const restored = loadScoreFromBytes(snap, 'undo.gp');
      setScore(restored);
      setScoreVersion((v) => v + 1);
      setCursor((prev) => clampCursor(restored, prev));
      setHistoryCounts({ undo: undoStackRef.current.length, redo: redoStackRef.current.length });
    } catch {
      showToast('撤销还原失败');
    }
  }, [score, showToast]);

  const handleRedo = useCallback(() => {
    const snap = redoStackRef.current.pop();
    if (!snap) return;
    try {
      const curSnap = exportScoreToGp(score);
      undoStackRef.current.push(curSnap);
      const restored = loadScoreFromBytes(snap, 'redo.gp');
      setScore(restored);
      setScoreVersion((v) => v + 1);
      setCursor((prev) => clampCursor(restored, prev));
      setHistoryCounts({ undo: undoStackRef.current.length, redo: redoStackRef.current.length });
    } catch {
      showToast('重做还原失败');
    }
  }, [score, showToast]);

  // File Operations
  const handleNewScore = useCallback(() => {
    const blank = createBlankScore({ title: '未命名吉他谱', tempo: 120, barCount: 4 });
    loadNewScoreInstance(blank, '未命名吉他谱.gp', null);
    showToast('已新建空白 4 小节六线谱');
  }, [loadNewScoreInstance, showToast]);

  const openFromBytes = useCallback(
    (bytes: Uint8Array, name: string, path: string | null) => {
      try {
        const loaded = loadScoreFromBytes(bytes, name);
        const analysis = loadNewScoreInstance(loaded, name, path);
        setRightDrawer('harmony');
        const topScale = analysis.melodyScales[0] ?? analysis.allTrackScales[0];
        const firstChords = analysis.chords
          .filter((c) => c.symbol !== 'N.C.')
          .slice(0, 4)
          .map((c) => c.symbol)
          .join('→');
        showToast(
          `已导入「${loaded.title || name}」｜自动分析：${analysis.key.labelZh}` +
            (firstChords ? ` · 和声 ${firstChords}` : '') +
            (topScale ? ` · 音阶 ${topScale.labelZh}` : '')
        );
      } catch (err) {
        showToast(
          `无法解析文件 ${name}：${err instanceof Error ? err.message : '格式不支持或文件损坏'}`
        );
      }
    },
    [loadNewScoreInstance, showToast]
  );

  const handleOpenScore = useCallback(async () => {
    if (window.tabforge) {
      const opened = await window.tabforge.openScore();
      if (opened) {
        openFromBytes(opened.data, opened.fileName, opened.filePath);
      }
    } else {
      browserFileInputRef.current?.click();
    }
  }, [openFromBytes]);

  const handleExport = useCallback(
    async (format: 'gp' | 'gp5' | 'midi' | 'tex' | 'pdf', directPath?: string | null) => {
      const baseName = (score.title || fileName.replace(/\.[^.]+$/, '') || 'Untitled').replace(
        /[\\/:*?"<>|]/g,
        '_'
      );
      try {
        if (format === 'pdf') {
          if (window.tabforge) {
            const res = await window.tabforge.exportPdf(`${baseName}.pdf`);
            if (res.saved) showToast(`已导出高清乐谱 PDF：${res.fileName}`);
          } else {
            window.print();
          }
          return;
        }

        let bytes: Uint8Array;
        let ext: string;
        let filterName: string;
        if (format === 'gp') {
          bytes = exportScoreToGp(score);
          ext = 'gp';
          filterName = 'Guitar Pro 7/8 (.gp)';
        } else if (format === 'gp5') {
          bytes = exportScoreToGp5Bytes(score);
          ext = 'gp5';
          filterName = 'Guitar Pro 5 (.gp5)';
        } else if (format === 'midi') {
          bytes = exportScoreToMidi(score);
          ext = 'mid';
          filterName = '标准 MIDI 文件 (.mid)';
        } else {
          const text = exportScoreToAlphaTex(score);
          bytes = new TextEncoder().encode(text);
          ext = 'tex';
          filterName = 'alphaTex 文本谱 (.tex)';
        }

        if (window.tabforge) {
          const res = await window.tabforge.saveBytes({
            data: bytes,
            filePath: directPath ?? null,
            defaultName: `${baseName}.${ext}`,
            title: `导出 ${filterName}`,
            filters: [{ name: filterName, extensions: [ext] }],
          });
          if (res.saved) {
            if (format === 'gp' || format === 'gp5') {
              setFilePath(res.filePath ?? null);
              setFileName(res.fileName ?? `${baseName}.${ext}`);
              setIsDirty(false);
            }
            showToast(`已保存：${res.fileName}`);
          }
        } else {
          downloadBytesInBrowser(bytes, `${baseName}.${ext}`);
          if (format === 'gp' || format === 'gp5') setIsDirty(false);
          showToast(`已导出：${baseName}.${ext}`);
        }
      } catch (err) {
        showToast(`导出失败：${err instanceof Error ? err.message : '未知错误'}`);
      }
    },
    [score, fileName, showToast]
  );

  const handleSaveScore = useCallback(async () => {
    if (filePath && filePath.toLowerCase().endsWith('.gp5')) {
      await handleExport('gp5', filePath);
    } else if (filePath && filePath.toLowerCase().endsWith('.gp')) {
      await handleExport('gp', filePath);
    } else {
      await handleExport('gp', null);
    }
  }, [filePath, handleExport]);

  // Playback & Practice Controls
  const applyPlaybackSpeed = useCallback((speed: number) => {
    const clamped = Math.max(0.25, Math.min(1.5, speed));
    setPlaybackSpeed(clamped);
    viewportRef.current?.setPlaybackSpeed(clamped);
  }, []);

  const handleToggleMetronome = useCallback(() => {
    setMetronomeEnabled((prev) => {
      const next = !prev;
      viewportRef.current?.setMetronomeVolume(next ? 1.5 : 0);
      return next;
    });
  }, []);

  const handleToggleCountIn = useCallback(() => {
    setCountInEnabled((prev) => {
      const next = !prev;
      viewportRef.current?.setCountInVolume(next ? 1.5 : 0);
      return next;
    });
  }, []);

  const handleToggleLoop = useCallback(() => {
    setLoopEnabled((prev) => {
      const next = !prev;
      viewportRef.current?.setLooping(next);
      if (next && rightDrawer === 'practice') {
        viewportRef.current?.setPlaybackRangeByBars(practiceRef.current.startBar, practiceRef.current.endBar);
      } else if (!next && !practiceRef.current.enabled) {
        viewportRef.current?.clearPlaybackRange();
      }
      return next;
    });
  }, [rightDrawer]);

  const handleChangePracticeConfig = useCallback(
    (patch: Partial<PracticeConfig>) => {
      setPractice((prev) => {
        const next = { ...prev, ...patch };
        if (patch.enabled !== undefined || patch.startBar !== undefined || patch.endBar !== undefined) {
          if (next.enabled) {
            setLoopEnabled(true);
            viewportRef.current?.setLooping(true);
            viewportRef.current?.setPlaybackRangeByBars(next.startBar, next.endBar);
          } else if (patch.enabled === false) {
            viewportRef.current?.clearPlaybackRange();
          }
        }
        if (patch.currentSpeedPct !== undefined) {
          applyPlaybackSpeed(patch.currentSpeedPct / 100);
        }
        if (patch.muteActiveTrack !== undefined) {
          viewportRef.current?.changeTrackMute(cursor.trackIndex, patch.muteActiveTrack);
          setMixState((m) => ({
            ...m,
            [cursor.trackIndex]: {
              mute: patch.muteActiveTrack!,
              solo: m[cursor.trackIndex]?.solo ?? false,
              volume: m[cursor.trackIndex]?.volume ?? 1,
            },
          }));
        }
        return next;
      });
    },
    [applyPlaybackSpeed, cursor.trackIndex]
  );

  const handleStartPractice = useCallback(() => {
    const p = practiceRef.current;
    const startSpeed = p.startSpeedPct;
    setPractice((prev) => ({
      ...prev,
      enabled: true,
      currentSpeedPct: startSpeed,
      completedLoops: 0,
    }));
    setLoopEnabled(true);
    viewportRef.current?.setLooping(true);
    viewportRef.current?.setPlaybackRangeByBars(p.startBar, p.endBar);
    applyPlaybackSpeed(startSpeed / 100);
    viewportRef.current?.jumpToBar(p.startBar);
    viewportRef.current?.play();
    showToast(`练习模式已启动：Bar ${p.startBar + 1}-${p.endBar + 1} · 起始速度 ${startSpeed}%`);
  }, [applyPlaybackSpeed, showToast]);

  const handlePlaybackLoopWrap = useCallback(() => {
    const p = practiceRef.current;
    if (!p.enabled) return;
    const nextLoops = p.completedLoops + 1;
    let nextSpeed = p.currentSpeedPct;
    if (nextLoops % p.loopsPerStep === 0 && p.currentSpeedPct < p.targetSpeedPct) {
      nextSpeed = Math.min(p.targetSpeedPct, p.currentSpeedPct + p.stepPct);
      applyPlaybackSpeed(nextSpeed / 100);
      const effBpm = Math.round(((score.tempo || 120) * nextSpeed) / 100);
      showToast(`练习提速：${nextSpeed}% (${effBpm} BPM)`);
    }
    setPractice((prev) => ({
      ...prev,
      completedLoops: nextLoops,
      currentSpeedPct: nextSpeed,
    }));
  }, [applyPlaybackSpeed, score.tempo, showToast]);

  // Multi-digit Guitar Pro fret entry (e.g. pressing 1 then 2 within 350ms enters fret 12)
  const handleFretDigitInput = useCallback(
    (digitChar: string) => {
      const cKey = `${cursor.trackIndex}:${cursor.barIndex}:${cursor.voiceIndex}:${cursor.beatIndex}:${cursor.guitarString}`;
      const existing = digitBufferRef.current;

      if (digitTimerRef.current) {
        window.clearTimeout(digitTimerRef.current);
        digitTimerRef.current = null;
      }

      let fretNum = Number(digitChar);
      let isSecondDigit = false;

      if (existing && existing.cursorKey === cKey) {
        const combined = Number(existing.digit + digitChar);
        if (combined <= 24) {
          fretNum = combined;
          isSecondDigit = true;
          digitBufferRef.current = null;
          setPendingDigit('');
        } else {
          // Exceeds 24 frets -> start fresh single digit
          digitBufferRef.current = digitChar === '1' || digitChar === '2' ? { digit: digitChar, cursorKey: cKey } : null;
          setPendingDigit(digitBufferRef.current ? digitChar : '');
        }
      } else if (digitChar === '1' || digitChar === '2') {
        digitBufferRef.current = { digit: digitChar, cursorKey: cKey };
        setPendingDigit(digitChar);
        digitTimerRef.current = window.setTimeout(() => {
          digitBufferRef.current = null;
          setPendingDigit('');
        }, 420);
      } else {
        digitBufferRef.current = null;
        setPendingDigit('');
      }

      const nextScore = setNoteFret(score, cursor, fretNum);
      commitScoreChange(nextScore, { skipHistory: isSecondDigit });
    },
    [score, cursor, commitScoreChange]
  );

  // Full Guitar Pro Keyboard Workflow
  const handleCanvasKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (audioModalOpen || shortcutsOpen) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }

      const key = e.key;
      const ctrl = e.ctrlKey || e.metaKey;

      // Clipboard & history
      if (ctrl && key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (ctrl && key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (ctrl && key.toLowerCase() === 'c') {
        e.preventDefault();
        const data = extractBeatData(score, cursor);
        if (data) {
          clipboardBeatRef.current = data;
          showToast('已复制当前拍');
        }
        return;
      }
      if (ctrl && key.toLowerCase() === 'v') {
        e.preventDefault();
        if (clipboardBeatRef.current) {
          commitScoreChange(pasteBeatData(score, cursor, clipboardBeatRef.current));
        }
        return;
      }

      // Digits 0..9 -> Fret Input
      if (!ctrl && !e.altKey && /^[0-9]$/.test(key)) {
        e.preventDefault();
        handleFretDigitInput(key);
        return;
      }

      const strCount = getTrackStringCount(score, cursor.trackIndex);

      switch (key) {
        case 'ArrowUp':
          e.preventDefault();
          digitBufferRef.current = null;
          setPendingDigit('');
          setCursor((c) => ({ ...c, guitarString: Math.max(1, c.guitarString - 1) }));
          return;
        case 'ArrowDown':
          e.preventDefault();
          digitBufferRef.current = null;
          setPendingDigit('');
          setCursor((c) => ({ ...c, guitarString: Math.min(strCount, c.guitarString + 1) }));
          return;
        case 'ArrowLeft': {
          e.preventDefault();
          digitBufferRef.current = null;
          setPendingDigit('');
          const res = moveCursorHorizontal(score, cursor, -1, false);
          setCursor(res.cursor);
          return;
        }
        case 'ArrowRight': {
          e.preventDefault();
          digitBufferRef.current = null;
          setPendingDigit('');
          const res = moveCursorHorizontal(score, cursor, 1, true);
          if (res.score !== score) {
            commitScoreChange(res.score, { nextCursor: res.cursor });
          } else {
            setCursor(res.cursor);
          }
          return;
        }
        case 'Tab': {
          e.preventDefault();
          const delta = e.shiftKey ? -1 : 1;
          const nextBar = Math.max(0, Math.min(score.masterBars.length - 1, cursor.barIndex + delta));
          setCursor((c) => clampCursor(score, { ...c, barIndex: nextBar, beatIndex: 0 }));
          return;
        }
        case 'Delete':
          e.preventDefault();
          commitScoreChange(deleteNoteAtCursor(score, cursor));
          return;
        case 'Backspace': {
          e.preventDefault();
          const curNote = getNoteAtCursor(score, cursor);
          if (curNote) {
            commitScoreChange(deleteNoteAtCursor(score, cursor));
          } else {
            const res = deleteBeatAt(score, cursor);
            commitScoreChange(res.score, { nextCursor: res.cursor });
          }
          return;
        }
        case 'Insert': {
          e.preventDefault();
          const res = insertBeatAfter(score, cursor);
          commitScoreChange(res.score, { nextCursor: res.cursor });
          return;
        }
        case '+':
        case '=':
          e.preventDefault();
          commitScoreChange(stepBeatDuration(score, cursor, 'shorter'));
          return;
        case '-':
        case '_':
          e.preventDefault();
          commitScoreChange(stepBeatDuration(score, cursor, 'longer'));
          return;
        case '.':
          e.preventDefault();
          commitScoreChange(cycleBeatDots(score, cursor));
          return;
      }

      if (!ctrl && !e.altKey) {
        const lower = key.toLowerCase();
        if (lower === 'r') {
          e.preventDefault();
          commitScoreChange(toggleRestAtCursor(score, cursor));
        } else if (lower === 'l') {
          e.preventDefault();
          commitScoreChange(toggleTie(score, cursor));
        } else if (lower === 't') {
          e.preventDefault();
          commitScoreChange(toggleTriplet(score, cursor));
        } else if (lower === 'h') {
          e.preventDefault();
          commitScoreChange(toggleHammerPull(score, cursor));
        } else if (lower === 's') {
          e.preventDefault();
          commitScoreChange(cycleSlide(score, cursor));
        } else if (lower === 'b') {
          e.preventDefault();
          commitScoreChange(cycleBend(score, cursor));
        } else if (lower === 'p') {
          e.preventDefault();
          commitScoreChange(togglePalmMute(score, cursor));
        } else if (lower === 'i') {
          e.preventDefault();
          commitScoreChange(toggleLetRing(score, cursor));
        } else if (lower === 'x') {
          e.preventDefault();
          commitScoreChange(toggleDeadNote(score, cursor));
        } else if (lower === 'g') {
          e.preventDefault();
          commitScoreChange(toggleGhostNote(score, cursor));
        } else if (lower === 'v') {
          e.preventDefault();
          commitScoreChange(toggleVibrato(score, cursor));
        } else if (lower === 'n') {
          e.preventDefault();
          commitScoreChange(cycleHarmonic(score, cursor));
        } else if (lower === 'a') {
          e.preventDefault();
          commitScoreChange(cycleBrush(score, cursor));
        }
      }
    },
    [
      audioModalOpen,
      shortcutsOpen,
      score,
      cursor,
      handleUndo,
      handleRedo,
      handleFretDigitInput,
      commitScoreChange,
      showToast,
    ]
  );

  const handleDroppedFile = useCallback(
    async (file: File) => {
      const lower = file.name.toLowerCase();
      if (/\.(sf2|sf3)$/i.test(lower)) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const resolvedSfPath = window.tabforge?.getPathForFile?.(file) || null;
        setSoundFontReady(false);
        viewportRef.current?.loadSoundFontBytes(bytes);
        setSoundFontPreset('custom');
        setSoundFontLabel(file.name);
        setCustomSoundFontPath(resolvedSfPath);
        showToast(`已切换自定义高保真音源：${file.name}`);
        return;
      }
      const isAudio = /\.(wav|mp3|ogg|flac|m4a|aac|webm)$/i.test(lower);
      if (isAudio) {
        const buffer = await file.arrayBuffer();
        setDroppedAudio({ name: file.name, buffer });
        setAudioModalOpen(true);
        showToast(`已载入音频「${file.name}」，可点击「开始自动扒谱」`);
        return;
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      const resolvedPath = window.tabforge?.getPathForFile?.(file) || null;
      openFromBytes(bytes, file.name, resolvedPath || null);
    },
    [openFromBytes, showToast]
  );

  // Whole-window Drag & Drop listener (works anywhere in the window, flicker-free)
  useEffect(() => {
    const onDragEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
      dragCounterRef.current += 1;
      setIsDraggingFile(true);
    };
    const onDragOver = (e: DragEvent) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    };
    const onDragLeave = (e: DragEvent) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
      dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
      if (dragCounterRef.current === 0) {
        setIsDraggingFile(false);
      }
    };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current = 0;
      setIsDraggingFile(false);
      const file = e.dataTransfer?.files?.[0];
      if (file) {
        void handleDroppedFile(file);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [handleDroppedFile]);

  // Global hotkeys (Space = always Play/Pause outside text fields, F-keys, Ctrl+O/S/N)
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ') {
        if (audioModalOpen || shortcutsOpen) return;
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName;
        const isTypingField =
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target?.isContentEditable ||
          (tag === 'INPUT' &&
            !['checkbox', 'radio', 'range', 'button', 'submit'].includes(
              ((target as HTMLInputElement).type || 'text').toLowerCase()
            ));
        if (!isTypingField) {
          e.preventDefault();
          e.stopPropagation();
          viewportRef.current?.playPause();
        }
        return;
      }

      if (e.key === 'F4') {
        e.preventDefault();
        setRightDrawer((d) => (d === 'harmony' ? 'none' : 'harmony'));
      } else if (e.key === 'F5') {
        e.preventDefault();
        setShowFretboard((v) => !v);
        setShowBottomDock(true);
      } else if (e.key === 'F6') {
        e.preventDefault();
        setRightDrawer((d) => (d === 'practice' ? 'none' : 'practice'));
      } else if (e.key === 'F7') {
        e.preventDefault();
        setShowMixer((v) => !v);
        setShowBottomDock(true);
      } else if (e.key === 'F8') {
        e.preventDefault();
        handleToggleLoop();
      } else if (e.key === 'F9') {
        e.preventDefault();
        handleToggleMetronome();
      } else if (e.key === 'F10') {
        e.preventDefault();
        handleToggleCountIn();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSaveScore();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        void handleOpenScore();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleNewScore();
      }
    };
    window.addEventListener('keydown', onGlobalKey, { capture: true });
    return () => window.removeEventListener('keydown', onGlobalKey, { capture: true });
  }, [
    audioModalOpen,
    shortcutsOpen,
    handleToggleLoop,
    handleToggleMetronome,
    handleToggleCountIn,
    handleSaveScore,
    handleOpenScore,
    handleNewScore,
  ]);

  // Electron native menu & external file open listener
  useEffect(() => {
    if (!window.tabforge) return;
    const unsubMenu = window.tabforge.onMenuAction((action) => {
      switch (action) {
        case 'file:new':
          handleNewScore();
          break;
        case 'file:open':
          void handleOpenScore();
          break;
        case 'audio:transcribe':
          setAudioModalOpen(true);
          break;
        case 'file:save':
          void handleSaveScore();
          break;
        case 'file:export-gp':
          void handleExport('gp');
          break;
        case 'file:export-gp5':
          void handleExport('gp5');
          break;
        case 'file:export-midi':
          void handleExport('midi');
          break;
        case 'file:export-tex':
          void handleExport('tex');
          break;
        case 'file:export-pdf':
          void handleExport('pdf');
          break;
        case 'edit:undo':
          handleUndo();
          break;
        case 'edit:redo':
          handleRedo();
          break;
        case 'edit:insert-bar': {
          const res = insertBarAfter(score, cursor.barIndex);
          commitScoreChange(res.score, {
            nextCursor: { ...cursor, barIndex: res.newBarIndex, beatIndex: 0 },
          });
          break;
        }
        case 'edit:delete-bar': {
          const res = deleteBarAt(score, cursor.barIndex);
          commitScoreChange(res.score, {
            nextCursor: { ...cursor, barIndex: res.nextBarIndex, beatIndex: 0 },
          });
          break;
        }
        case 'play:toggle':
          viewportRef.current?.playPause();
          break;
        case 'play:stop':
          viewportRef.current?.stop();
          break;
        case 'play:metronome':
          handleToggleMetronome();
          break;
        case 'play:countin':
          handleToggleCountIn();
          break;
        case 'play:loop':
          handleToggleLoop();
          break;
        case 'view:practice':
          setRightDrawer((d) => (d === 'practice' ? 'none' : 'practice'));
          break;
        case 'view:harmony':
          setRightDrawer((d) => (d === 'harmony' ? 'none' : 'harmony'));
          break;
        case 'view:inspector':
          setRightDrawer((d) => (d === 'inspector' ? 'none' : 'inspector'));
          break;
        case 'view:font-in':
          setFontScale((s) => Math.min(1.45, Number((s + 0.1).toFixed(2))));
          break;
        case 'view:font-out':
          setFontScale((s) => Math.max(0.85, Number((s - 0.1).toFixed(2))));
          break;
        case 'view:font-reset':
          setFontScale(1.0);
          break;
        case 'view:fretboard':
          setShowFretboard((v) => !v);
          break;
        case 'view:tracks':
          setShowMixer((v) => !v);
          break;
        case 'view:layout-page':
          setLayoutMode('page');
          break;
        case 'view:layout-horizontal':
          setLayoutMode('horizontal');
          break;
        case 'view:zoom-in':
          setZoom((z) => Math.min(1.6, Number((z + 0.1).toFixed(2))));
          break;
        case 'view:zoom-out':
          setZoom((z) => Math.max(0.6, Number((z - 0.1).toFixed(2))));
          break;
        case 'view:zoom-reset':
          setZoom(1.0);
          break;
      }
    });

    const unsubExt = window.tabforge.onExternalOpen(async (extPath) => {
      try {
        externalFileOpenedRef.current = true;
        const res = await window.tabforge!.readPath(extPath);
        openFromBytes(res.data, res.fileName, res.filePath);
      } catch {
        showToast('无法打开外部文件');
      }
    });

    return () => {
      unsubMenu();
      unsubExt();
    };
  }, [
    score,
    cursor,
    handleNewScore,
    handleOpenScore,
    handleSaveScore,
    handleExport,
    handleUndo,
    handleRedo,
    commitScoreChange,
    handleToggleMetronome,
    handleToggleCountIn,
    handleToggleLoop,
    openFromBytes,
    showToast,
  ]);

  // Derived active beat & inspector metadata
  const currentBeat = useMemo(() => getBeatAtCursor(score, cursor), [score, cursor]);
  const currentNote = useMemo(() => getNoteAtCursor(score, cursor), [score, cursor]);
  const currentTrack = score.tracks[cursor.trackIndex] ?? score.tracks[0];
  const currentStaff = currentTrack?.staves[0];
  const currentMasterBar = score.masterBars[cursor.barIndex] ?? score.masterBars[0];
  const barCapacity = useMemo(
    () => computeBarCapacity(score, cursor.trackIndex, cursor.barIndex, cursor.voiceIndex),
    [score, cursor.trackIndex, cursor.barIndex, cursor.voiceIndex]
  );

  const activeInspector: ActiveBeatInspector = useMemo(
    () => ({
      duration: currentBeat?.duration ?? alphaTab.model.Duration.Quarter,
      dots: currentBeat?.dots ?? 0,
      isTriplet: currentBeat?.tupletNumerator === 3 && currentBeat?.tupletDenominator === 2,
      isRest: currentBeat?.isRest ?? true,
      isTie: Boolean(currentNote?.isTieDestination),
      isDead: Boolean(currentNote?.isDead),
      isGhost: Boolean(currentNote?.isGhost),
      isHammerPull: Boolean(currentNote?.isHammerPullOrigin),
      slideOut: currentNote?.slideOutType ?? alphaTab.model.SlideOutType.None,
      hasBend: Boolean(currentNote?.hasBend),
      isPalmMute: Boolean(currentBeat?.notes.some((n) => n.isPalmMute)),
      isLetRing: Boolean(currentBeat?.notes.some((n) => n.isLetRing)),
      vibrato: currentNote?.vibrato ?? alphaTab.model.VibratoType.None,
      harmonic: currentNote?.harmonicType ?? alphaTab.model.HarmonicType.None,
      accent: currentNote?.accentuated ?? alphaTab.model.AccentuationType.None,
      brush: currentBeat?.brushType ?? alphaTab.model.BrushType.None,
      dynamic: currentBeat?.dynamics ?? alphaTab.model.DynamicValue.F,
      isRepeatStart: Boolean(currentMasterBar?.isRepeatStart),
      repeatCount: currentMasterBar?.repeatCount ?? 0,
      timeSigNum: currentMasterBar?.timeSignatureNumerator ?? 4,
      timeSigDen: currentMasterBar?.timeSignatureDenominator ?? 4,
      sectionText: currentMasterBar?.section?.text ?? '',
    }),
    [currentBeat, currentNote, currentMasterBar]
  );

  // Track selection & mixer callbacks
  const handleSelectTrack = useCallback(
    (trackIndex: number) => {
      setVisibleTrackIndexes((prev) => (prev.includes(trackIndex) ? prev : [trackIndex]));
      const strCount = getTrackStringCount(score, trackIndex);
      setCursor((c) =>
        clampCursor(score, {
          ...c,
          trackIndex,
          guitarString: Math.min(strCount, c.guitarString),
        })
      );
    },
    [score]
  );

  const handleToggleTrackVisible = useCallback((trackIndex: number) => {
    setVisibleTrackIndexes((prev) => {
      if (prev.includes(trackIndex)) {
        if (prev.length === 1) return prev; // Keep at least one track visible
        return prev.filter((i) => i !== trackIndex);
      }
      return [...prev, trackIndex].sort((a, b) => a - b);
    });
  }, []);

  const handleToggleMute = useCallback((trackIndex: number) => {
    setMixState((prev) => {
      const cur = prev[trackIndex] ?? { mute: false, solo: false, volume: 1 };
      const nextMute = !cur.mute;
      viewportRef.current?.changeTrackMute(trackIndex, nextMute);
      return { ...prev, [trackIndex]: { ...cur, mute: nextMute } };
    });
  }, []);

  const handleToggleSolo = useCallback((trackIndex: number) => {
    setMixState((prev) => {
      const cur = prev[trackIndex] ?? { mute: false, solo: false, volume: 1 };
      const nextSolo = !cur.solo;
      viewportRef.current?.changeTrackSolo(trackIndex, nextSolo);
      return { ...prev, [trackIndex]: { ...cur, solo: nextSolo } };
    });
  }, []);

  const handleChangeVolume = useCallback((trackIndex: number, volume: number) => {
    setMixState((prev) => {
      const cur = prev[trackIndex] ?? { mute: false, solo: false, volume: 1 };
      viewportRef.current?.changeTrackVolume(trackIndex, volume);
      return { ...prev, [trackIndex]: { ...cur, volume } };
    });
  }, []);

  const handleAddTrack = useCallback(
    (preset: InstrumentPreset) => {
      const res = addTrackToScore(score, preset);
      commitScoreChange(res.score, {
        nextCursor: {
          trackIndex: res.trackIndex,
          barIndex: cursor.barIndex,
          voiceIndex: 0,
          beatIndex: 0,
          guitarString: 1,
        },
      });
      setVisibleTrackIndexes((prev) => [...prev, res.trackIndex]);
      showToast(`已添加音轨：${preset.name.split(' (')[0]}`);
    },
    [score, cursor.barIndex, commitScoreChange, showToast]
  );

  const handleRemoveTrack = useCallback(
    (trackIndex: number) => {
      if (score.tracks.length <= 1) return;
      const next = removeTrackFromScore(score, trackIndex);
      commitScoreChange(next, {
        nextCursor: { ...cursor, trackIndex: Math.max(0, trackIndex - 1) },
      });
      setVisibleTrackIndexes([0]);
      showToast('已删除音轨');
    },
    [score, cursor, commitScoreChange, showToast]
  );

  const displayBarNumber =
    isPlaying && playedBeat ? playedBeat.voice.bar.index + 1 : cursor.barIndex + 1;
  const activeBottomDockVisible = showBottomDock && (showFretboard || showMixer);

  // Compute exact real-time sounding state & VU level for EVERY track during playback
  const soundingTracks = useMemo<Record<number, TrackSoundingActivity>>(() => {
    const map: Record<number, TrackSoundingActivity> = {};
    if (!isPlaying || !playedBeat) return map;

    const barIdx = playedBeat.voice.bar.index;
    const inBarTick = playedBeat.playbackStart;
    const anySolo = Object.values(mixState).some((m) => m.solo);

    score.tracks.forEach((track, tIdx) => {
      const mix = mixState[tIdx] ?? { mute: false, solo: false, volume: 1 };
      const audible = !mix.mute && (!anySolo || mix.solo) && mix.volume > 0.01;
      if (!audible) {
        map[tIdx] = { isSounding: false, level: 0, noteLabel: '' };
        return;
      }

      const staff = track.staves[0];
      const bar = staff?.bars[barIdx];
      if (!bar) {
        map[tIdx] = { isSounding: false, level: 0, noteLabel: '' };
        return;
      }

      // Locate beat active at this exact in-bar playback tick
      let activeBeat: alphaTab.model.Beat | null = null;
      for (const voice of bar.voices) {
        for (const b of voice.beats) {
          if (b.isRest || b.isEmpty || b.notes.length === 0) continue;
          const start = b.playbackStart;
          const end = start + Math.max(1, b.playbackDuration);
          if (inBarTick >= start && inBarTick < end) {
            activeBeat = b;
            break;
          }
        }
        if (activeBeat) break;
      }

      if (!activeBeat) {
        map[tIdx] = { isSounding: false, level: 0, noteLabel: '' };
        return;
      }

      // Compute VU level from dynamics (0..7), note density, and fader volume
      const dynNorm = Math.min(1, Math.max(0.35, (Number(activeBeat.dynamics) + 2) / 9));
      const densityBoost = Math.min(0.25, (activeBeat.notes.length - 1) * 0.07);
      const level = Math.max(0.22, Math.min(1, (dynNorm + densityBoost) * Math.min(1.2, mix.volume)));

      let noteLabel = '发声中';
      if (staff?.isPercussion) {
        noteLabel = '鼓点';
      } else {
        const names = activeBeat.notes
          .filter((n) => !n.isDead && Number.isFinite(n.realValue))
          .slice(0, 3)
          .map((n) => midiToNoteName(n.realValue, false));
        if (names.length > 0) noteLabel = names.join(' ');
      }

      map[tIdx] = { isSounding: true, level, noteLabel };
    });

    return map;
  }, [isPlaying, playedBeat, score, mixState]);

  const activeSoundingTrackList = useMemo(
    () =>
      score.tracks
        .map((t, idx) => ({
          idx,
          name: t.shortName || t.name || `Track ${idx + 1}`,
          activity: soundingTracks[idx],
        }))
        .filter((item) => item.activity?.isSounding),
    [score.tracks, soundingTracks]
  );

  return (
    <div className="app-shell">
      {/* Hidden browser file fallbacks */}
      <input
        ref={browserFileInputRef}
        type="file"
        accept=".gp,.gp3,.gp4,.gp5,.gpx,.xml,.musicxml,.mxl,.cap,.tex"
        style={{ display: 'none' }}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) {
            const bytes = new Uint8Array(await f.arrayBuffer());
            openFromBytes(bytes, f.name, null);
          }
          e.target.value = '';
        }}
      />
      <input
        ref={sfFileInputRef}
        type="file"
        accept=".sf2,.sf3"
        style={{ display: 'none' }}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) {
            const bytes = new Uint8Array(await f.arrayBuffer());
            setSoundFontReady(false);
            viewportRef.current?.loadSoundFontBytes(bytes);
            setSoundFontPreset('custom');
            setSoundFontLabel(f.name);
            showToast(`已载入自定义音源：${f.name}`);
          }
          e.target.value = '';
        }}
      />

      {/* Top Transport & Action Bar (Decluttered 3-Zone Header) */}
      <TopTransportBar
        canUndo={historyCounts.undo > 0}
        canRedo={historyCounts.redo > 0}
        isPlaying={isPlaying}
        soundFontReady={soundFontReady}
        currentBar={displayBarNumber}
        totalBars={score.masterBars.length}
        timeSignature={`${activeInspector.timeSigNum}/${activeInspector.timeSigDen}`}
        currentTimeMs={timeInfo.currentTime}
        endTimeMs={timeInfo.endTime}
        bpm={Math.round(score.tempo || 120)}
        playbackSpeed={playbackSpeed}
        metronomeEnabled={metronomeEnabled}
        countInEnabled={countInEnabled}
        loopEnabled={loopEnabled}
        zoom={zoom}
        fontScale={fontScale}
        showLeftPalette={showLeftPalette && !practice.focusView}
        showRightDrawer={rightDrawer !== 'none'}
        showBottomDock={activeBottomDockVisible}
        onNewScore={handleNewScore}
        onOpenScore={() => void handleOpenScore()}
        onSaveScore={() => void handleSaveScore()}
        onExport={(fmt) => void handleExport(fmt)}
        onOpenAudioTranscribe={() => setAudioModalOpen(true)}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onTogglePlay={() => viewportRef.current?.playPause()}
        onStop={() => viewportRef.current?.stop()}
        onPrevBar={() => {
          const prev = Math.max(0, cursor.barIndex - 1);
          setCursor((c) => clampCursor(score, { ...c, barIndex: prev, beatIndex: 0 }));
          if (isPlaying) viewportRef.current?.jumpToBar(prev);
        }}
        onNextBar={() => {
          const next = Math.min(score.masterBars.length - 1, cursor.barIndex + 1);
          setCursor((c) => clampCursor(score, { ...c, barIndex: next, beatIndex: 0 }));
          if (isPlaying) viewportRef.current?.jumpToBar(next);
        }}
        onChangeBpm={(bpm) => commitScoreChange(setMasterBarTempo(score, 0, bpm))}
        onChangeSpeed={(spd) => {
          applyPlaybackSpeed(spd);
          setPractice((p) => ({ ...p, currentSpeedPct: Math.round(spd * 100) }));
        }}
        onToggleMetronome={handleToggleMetronome}
        onToggleCountIn={handleToggleCountIn}
        onToggleLoop={handleToggleLoop}
        onChangeZoom={(d) => {
          setZoom((prev) =>
            d === 'reset'
              ? 1.0
              : Math.max(0.6, Math.min(1.6, Number((prev + d).toFixed(2))))
          );
        }}
        onChangeFontScale={(d) => {
          setFontScale((prev) => {
            const next =
              d === 'reset'
                ? 1.0
                : Math.max(0.85, Math.min(1.45, Number((prev + d).toFixed(2))));
            showToast(`界面字体缩放：${Math.round(next * 100)}%`);
            return next;
          });
        }}
        onToggleLeftPalette={() => {
          if (practice.focusView) {
            handleChangePracticeConfig({ focusView: false });
            setShowLeftPalette(true);
          } else {
            setShowLeftPalette((v) => !v);
          }
        }}
        onToggleRightDrawer={() =>
          setRightDrawer((d) => (d === 'none' ? 'harmony' : 'none'))
        }
        onToggleBottomDock={() => setShowBottomDock((v) => !v)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />

      {/* Main 3-Column Workstation Body */}
      <div className="workspace-body">
        {/* Left: Decluttered Collapsible Guitar Pro Palette (Resizable) */}
        {showLeftPalette && !practice.focusView && (
          <>
            <div style={{ width: leftWidth, flexShrink: 0, display: 'flex', minHeight: 0 }}>
              <EditionPalette
                active={activeInspector}
                onSetDuration={(d) => {
                  commitScoreChange(setBeatDuration(score, cursor, d));
                  viewportRef.current?.focusCanvas();
                }}
                onCycleDots={() => commitScoreChange(cycleBeatDots(score, cursor))}
                onToggleTriplet={() => commitScoreChange(toggleTriplet(score, cursor))}
                onToggleRest={() => commitScoreChange(toggleRestAtCursor(score, cursor))}
                onToggleTie={() => commitScoreChange(toggleTie(score, cursor))}
                onToggleHammerPull={() => commitScoreChange(toggleHammerPull(score, cursor))}
                onCycleSlide={() => commitScoreChange(cycleSlide(score, cursor))}
                onCycleBend={() => commitScoreChange(cycleBend(score, cursor))}
                onTogglePalmMute={() => commitScoreChange(togglePalmMute(score, cursor))}
                onToggleLetRing={() => commitScoreChange(toggleLetRing(score, cursor))}
                onToggleDeadNote={() => commitScoreChange(toggleDeadNote(score, cursor))}
                onToggleGhostNote={() => commitScoreChange(toggleGhostNote(score, cursor))}
                onToggleVibrato={() => commitScoreChange(toggleVibrato(score, cursor))}
                onCycleHarmonic={() => commitScoreChange(cycleHarmonic(score, cursor))}
                onCycleAccent={() => commitScoreChange(cycleAccent(score, cursor))}
                onCycleBrush={() => commitScoreChange(cycleBrush(score, cursor))}
                onSetDynamic={(d) => commitScoreChange(setBeatDynamic(score, cursor, d))}
                onApplyChord={(ch: ChordPreset) => commitScoreChange(applyChordPreset(score, cursor, ch))}
                onInsertBeat={() => {
                  const res = insertBeatAfter(score, cursor);
                  commitScoreChange(res.score, { nextCursor: res.cursor });
                }}
                onDeleteBeat={() => {
                  const res = deleteBeatAt(score, cursor);
                  commitScoreChange(res.score, { nextCursor: res.cursor });
                }}
                onInsertBar={() => {
                  const res = insertBarAfter(score, cursor.barIndex);
                  commitScoreChange(res.score, {
                    nextCursor: { ...cursor, barIndex: res.newBarIndex, beatIndex: 0 },
                  });
                }}
                onDeleteBar={() => {
                  const res = deleteBarAt(score, cursor.barIndex);
                  commitScoreChange(res.score, {
                    nextCursor: { ...cursor, barIndex: res.nextBarIndex, beatIndex: 0 },
                  });
                }}
                onToggleRepeatStart={() =>
                  commitScoreChange(toggleRepeatStart(score, cursor.barIndex))
                }
                onCycleRepeatEnd={() =>
                  commitScoreChange(cycleRepeatEnd(score, cursor.barIndex))
                }
                onSetTimeSig={(n, d) =>
                  commitScoreChange(setMasterBarTimeSignature(score, cursor.barIndex, n, d))
                }
                onSetSection={(text) =>
                  commitScoreChange(setBarSection(score, cursor.barIndex, text))
                }
              />
            </div>
            <div
              className={`resize-sash-v ${activeDragEdge === 'left' ? 'dragging' : ''}`}
              title="拖拽调整左侧栏宽度（双击恢复默认）"
              onPointerDown={(e) => startPanelResize('left', e)}
              onDoubleClick={() => {
                setLeftWidth(192);
                setTimeout(() => window.dispatchEvent(new Event('resize')), 40);
              }}
            >
              <button
                className="sash-toggle-v"
                title="隐藏左侧制谱栏"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setShowLeftPalette(false);
                  setTimeout(() => window.dispatchEvent(new Event('resize')), 40);
                }}
              >
                <ChevronLeft size={13} />
              </button>
            </div>
          </>
        )}
        {(!showLeftPalette || practice.focusView) && (
          <div className="collapsed-rail-v">
            <button
              title="展开左侧制谱工具栏"
              onClick={() => {
                if (practice.focusView) handleChangePracticeConfig({ focusView: false });
                setShowLeftPalette(true);
                setTimeout(() => window.dispatchEvent(new Event('resize')), 40);
              }}
            >
              <ChevronRight size={13} />
            </button>
          </div>
        )}

        {/* Center: Clean Ribbon + Score Canvas + Bottom Dock */}
        <main className="center-column">
          {/* Focused Context Ribbon: On-Sheet Chords/Scales + HD SoundFont Switcher */}
          <div className="score-ribbon">
            <div className="ribbon-group">
              <button
                className={`ribbon-chip ${theoryOverlay.showChords ? 'active' : ''}`}
                title="直接在乐谱对应小节上方标注识别出的和弦"
                onClick={() =>
                  setTheoryOverlay((o) => ({ ...o, showChords: !o.showChords }))
                }
              >
                {theoryOverlay.showChords ? '✓ ' : ''}谱面和弦
              </button>
              {theoryOverlay.showChords && (
                <button
                  className={`ribbon-chip ${theoryOverlay.showRoman ? 'active' : ''}`}
                  title="在谱面和弦名旁显示罗马级数，例如 Em (i)"
                  onClick={() =>
                    setTheoryOverlay((o) => ({ ...o, showRoman: !o.showRoman }))
                  }
                >
                  {theoryOverlay.showRoman ? '✓ ' : ''}级数
                </button>
              )}
              <button
                className={`ribbon-chip ${theoryOverlay.showScales ? 'scale-active' : ''}`}
                title="直接在乐谱对应位置标注主调与旋律音阶"
                onClick={() =>
                  setTheoryOverlay((o) => ({ ...o, showScales: !o.showScales }))
                }
              >
                {theoryOverlay.showScales ? '✓ ' : ''}谱面音阶
              </button>

              {isPlaying && activeSoundingTrackList.length > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  {activeSoundingTrackList.map((item) => (
                    <button
                      key={item.idx}
                      className="ribbon-sounding-pill"
                      title={`「${item.name}」正在发声 (${item.activity.noteLabel}) — 点击切换查看该轨谱面`}
                      onClick={() => handleSelectTrack(item.idx)}
                    >
                      <span className="sounding-dot" style={{ width: 6, height: 6 }} />
                      <span>{item.name}</span>
                    </button>
                  ))}
                </div>
              )}

              {!isPlaying && harmonyAnalysis.totalAnalyzedNotes > 0 && (
                <button
                  className="ribbon-chip"
                  style={{ borderStyle: 'dashed', color: 'var(--text-primary)' }}
                  title="点击打开右侧完整和声与音阶分析报告"
                  onClick={() => setRightDrawer('harmony')}
                >
                  <Sparkles size={12} color="#e5a00d" />
                  <span>
                    {harmonyAnalysis.key.labelZh}
                    {harmonyAnalysis.melodyScales[0]
                      ? ` · ${harmonyAnalysis.melodyScales[0].labelZh}`
                      : ''}
                  </span>
                </button>
              )}
            </div>

            <div className="ribbon-group">
              <Music size={12} color="#9ca3af" />
              <select
                value={soundFontPreset}
                onChange={(e) =>
                  void handleSwitchSoundFont(
                    e.target.value as 'generaluser' | 'sonivox' | 'custom'
                  )
                }
                style={{ height: 24, padding: '0 6px', fontSize: 'var(--fs-xs)' }}
                title="切换播放音色库（默认 GeneralUser GS 32MB 高保真采样）"
              >
                <option value="generaluser">音源：GeneralUser GS 高保真 (32MB)</option>
                <option value="sonivox">音源：Sonivox 内置轻量 (1.3MB)</option>
                {soundFontPreset === 'custom' && (
                  <option value="custom">自定义：{soundFontLabel}</option>
                )}
              </select>
              <button
                className="ribbon-chip"
                title="导入你电脑里的任意 .sf2 / .sf3 高清吉他音色库"
                onClick={() => void handleSwitchSoundFont('custom')}
              >
                <Upload size={11} />
                <span>导入音色</span>
              </button>
              <button
                className={`ribbon-chip ${staveMode === 'tabOnly' ? 'active' : ''}`}
                title="切换五线+六线 / 仅六线谱"
                onClick={() => setStaveMode((m) => (m === 'both' ? 'tabOnly' : 'both'))}
              >
                {staveMode === 'both' ? '五+六线' : '仅六线'}
              </button>
              <button
                className={`ribbon-chip ${darkPaper ? 'active' : ''}`}
                title="切换护眼暗色乐谱 / 经典纸面"
                onClick={() => setDarkPaper((d) => !d)}
              >
                {darkPaper ? <Sun size={12} /> : <Moon size={12} />}
              </button>
            </div>
          </div>

          <ScoreViewport
            score={displayScore}
            scoreVersion={renderRevision}
            visibleTrackIndexes={visibleTrackIndexes}
            cursor={cursor}
            pendingDigit={pendingDigit}
            layoutMode={layoutMode}
            staveMode={staveMode}
            zoom={zoom}
            darkPaper={darkPaper}
            initialSoundFontUrl={
              soundFontPreset === 'sonivox'
                ? './alphatab/soundfont/sonivox.sf2'
                : './soundfonts/GeneralUser-GS.sf2'
            }
            loopBars={
              practice.enabled || (loopEnabled && rightDrawer === 'practice')
                ? { start: practice.startBar, end: practice.endBar }
                : null
            }
            onApiReady={(handle) => {
              viewportRef.current = handle;
              // Apply restored playback preferences immediately to the alphaTab synth engine
              handle.setPlaybackSpeed(playbackSpeed);
              handle.setMetronomeVolume(metronomeEnabled ? 1.5 : 0);
              handle.setCountInVolume(countInEnabled ? 1.5 : 0);
              handle.setLooping(loopEnabled);
              // If user previously imported a custom .sf2/.sf3 file, auto-reload it from disk
              if (soundFontPreset === 'custom' && customSoundFontPath && window.tabforge?.readPath) {
                void window.tabforge
                  .readPath(customSoundFontPath)
                  .then((sf) => {
                    handle.loadSoundFontBytes(sf.data);
                  })
                  .catch(() => {
                    setSoundFontPreset('generaluser');
                    setSoundFontLabel('GeneralUser GS 高保真');
                  });
              }
            }}
            onSoundFontReady={(fallbackLabel) => {
              setSoundFontReady(true);
              if (fallbackLabel) {
                setSoundFontPreset('sonivox');
                setSoundFontLabel(fallbackLabel);
              }
            }}
            onPlayerStateChanged={setIsPlaying}
            onPlayerPositionChanged={setTimeInfo}
            onPlayedBeatChanged={setPlayedBeat}
            onPlaybackLoopWrap={handlePlaybackLoopWrap}
            onCursorSelect={(nextCursor) => setCursor(clampCursor(score, nextCursor))}
            onKeyCommand={handleCanvasKeyDown}
          />

          {/* Bottom Dock: Fretboard & Multi-Track Global Mixer (Resizable + Collapse Arrow) */}
          {activeBottomDockVisible ? (
            <>
              <div
                className={`resize-sash-h ${activeDragEdge === 'bottom' ? 'dragging' : ''}`}
                title="上下拖拽调整指板与混音台高度（双击恢复默认）"
                onPointerDown={(e) => startPanelResize('bottom', e)}
                onDoubleClick={() => setBottomHeight(210)}
              >
                <button
                  className="sash-toggle-h"
                  title="隐藏底部指板与混音台"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowBottomDock(false);
                  }}
                >
                  <ChevronDown size={13} />
                </button>
              </div>
              <section
                className="bottom-dock"
                style={{ height: bottomHeight }}
                aria-label="指板与多音轨工作台"
              >
                <div className="dock-header">
                  <div className="dock-tabs">
                    {showFretboard && showMixer && (
                      <button
                        className={`dock-tab ${bottomTab === 'both' ? 'active' : ''}`}
                        onClick={() => {
                          setBottomTab('both');
                          if (bottomHeight < 320) setBottomHeight(340);
                        }}
                      >
                        指板 + 音轨双显
                      </button>
                    )}
                    {showFretboard && (
                      <button
                        className={`dock-tab ${bottomTab === 'fretboard' || !showMixer ? 'active' : ''}`}
                        onClick={() => setBottomTab('fretboard')}
                      >
                        交互式指板 (F5)
                      </button>
                    )}
                    {showMixer && (
                      <button
                        className={`dock-tab ${bottomTab === 'mixer' || !showFretboard ? 'active' : ''}`}
                        onClick={() => setBottomTab('mixer')}
                      >
                        多音轨混音台 & 小节总览 (F7)
                      </button>
                    )}
                  </div>
                  <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                    当前编辑轨：{currentTrack?.name || 'Track 1'}
                  </span>
                </div>

                <div className="bottom-dock-body">
                  {showFretboard && (bottomTab === 'both' || bottomTab === 'fretboard' || !showMixer) && (
                    <FretboardPanel
                      tuning={currentStaff?.tuning ?? [64, 59, 55, 50, 45, 40]}
                      capo={currentStaff?.capo ?? 0}
                      isPercussion={Boolean(currentStaff?.isPercussion)}
                      activeBeat={isPlaying && playedBeat ? playedBeat : currentBeat}
                      cursorGuitarString={cursor.guitarString}
                      isPlaying={isPlaying}
                      scaleOverlay={scaleOverlay}
                      onClearScaleOverlay={() => setScaleOverlay(null)}
                      onSelectFret={(gStr, fret) => {
                        const targetCursor = { ...cursor, guitarString: gStr };
                        setCursor(targetCursor);
                        commitScoreChange(setNoteFret(score, targetCursor, fret), {
                          nextCursor: targetCursor,
                        });
                        viewportRef.current?.focusCanvas();
                      }}
                    />
                  )}

                  {showMixer && (bottomTab === 'both' || bottomTab === 'mixer' || !showFretboard) && (
                    <TrackMixerPanel
                      score={score}
                      activeTrackIndex={cursor.trackIndex}
                      visibleTrackIndexes={visibleTrackIndexes}
                      activeBarIndex={displayBarNumber - 1}
                      isPlaying={isPlaying}
                      soundingTracks={soundingTracks}
                      loopRange={
                        practice.enabled || loopEnabled
                          ? { start: practice.startBar, end: practice.endBar }
                          : null
                      }
                      mixState={mixState}
                      onSelectTrack={handleSelectTrack}
                      onToggleTrackVisible={handleToggleTrackVisible}
                      onJumpToTrackBar={(tIdx, bIdx) => {
                        if (!visibleTrackIndexes.includes(tIdx)) {
                          setVisibleTrackIndexes([tIdx]);
                        }
                        const nextC = clampCursor(score, {
                          ...cursor,
                          trackIndex: tIdx,
                          barIndex: bIdx,
                          beatIndex: 0,
                        });
                        setCursor(nextC);
                        if (isPlaying) viewportRef.current?.jumpToBar(bIdx);
                        viewportRef.current?.focusCanvas();
                      }}
                      onToggleMute={handleToggleMute}
                      onToggleSolo={handleToggleSolo}
                      onChangeVolume={handleChangeVolume}
                      onAddTrack={handleAddTrack}
                      onRemoveTrack={handleRemoveTrack}
                    />
                  )}
                </div>
              </section>
            </>
          ) : (
            <div className="collapsed-rail-h">
              <button
                title="展开底部指板与多音轨混音台 (F5/F7)"
                onClick={() => {
                  setShowBottomDock(true);
                  if (!showFretboard && !showMixer) setShowFretboard(true);
                }}
              >
                <ChevronUp size={13} />
              </button>
            </div>
          )}
        </main>

        {/* Right Drawer: Harmony Analysis / Practice Mode / Inspector (Resizable + Collapse Arrow) */}
        {rightDrawer !== 'none' ? (
          <>
            <div
              className={`resize-sash-v ${activeDragEdge === 'right' ? 'dragging' : ''}`}
              title="拖拽调整右侧栏宽度（双击恢复默认）"
              onPointerDown={(e) => startPanelResize('right', e)}
              onDoubleClick={() => {
                setRightWidth(324);
                setTimeout(() => window.dispatchEvent(new Event('resize')), 40);
              }}
            >
              <button
                className="sash-toggle-v"
                title="隐藏右侧乐理与练习栏"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setRightDrawer('none');
                  setTimeout(() => window.dispatchEvent(new Event('resize')), 40);
                }}
              >
                <ChevronRight size={13} />
              </button>
            </div>
            <aside className="right-drawer" style={{ width: rightWidth }}>
            <div className="drawer-tabs">
              <button
                className={`drawer-tab ${rightDrawer === 'harmony' ? 'active' : ''}`}
                onClick={() => setRightDrawer('harmony')}
              >
                乐理分析 (F4)
              </button>
              <button
                className={`drawer-tab ${rightDrawer === 'practice' ? 'active' : ''}`}
                onClick={() => setRightDrawer('practice')}
              >
                练习 (F6)
              </button>
              <button
                className={`drawer-tab ${rightDrawer === 'inspector' ? 'active' : ''}`}
                onClick={() => setRightDrawer('inspector')}
              >
                检视
              </button>
            </div>

            {rightDrawer === 'harmony' ? (
              <HarmonyAnalysisPanel
                score={score}
                analysis={harmonyAnalysis}
                selectedTrackOverride={melodyTrackOverride}
                currentBarIndex={displayBarNumber - 1}
                activeScaleOverlay={scaleOverlay}
                onChangeMelodyTrack={setMelodyTrackOverride}
                onJumpToBar={(barIdx) => {
                  const nextC = clampCursor(score, { ...cursor, barIndex: barIdx, beatIndex: 0 });
                  setCursor(nextC);
                  if (isPlaying) viewportRef.current?.jumpToBar(barIdx);
                  viewportRef.current?.focusCanvas();
                }}
                onToggleScaleOverlay={(sm: ScaleMatch) => {
                  setScaleOverlay((prev) =>
                    prev && prev.label === sm.labelZh
                      ? null
                      : {
                          label: sm.labelZh,
                          rootPc: sm.rootPc,
                          pitchClasses: sm.pitchClasses,
                        }
                  );
                  if (!showFretboard) setShowFretboard(true);
                  if (bottomTab === 'mixer') setBottomTab('fretboard');
                }}
                onClearScaleOverlay={() => setScaleOverlay(null)}
              />
            ) : rightDrawer === 'practice' ? (
              <PracticeModePanel
                totalBars={score.masterBars.length}
                baseBpm={score.tempo || 120}
                currentBarIndex={cursor.barIndex}
                isPlaying={isPlaying}
                metronomeEnabled={metronomeEnabled}
                countInEnabled={countInEnabled}
                activeTrackName={currentTrack?.name || 'Track 1'}
                playedBeat={isPlaying ? playedBeat : currentBeat}
                config={practice}
                onChangeConfig={handleChangePracticeConfig}
                onStartPractice={handleStartPractice}
                onResetTrainer={() => {
                  setPractice((p) => ({
                    ...p,
                    currentSpeedPct: p.startSpeedPct,
                    completedLoops: 0,
                  }));
                  applyPlaybackSpeed(practice.startSpeedPct / 100);
                }}
                onToggleMetronome={handleToggleMetronome}
                onToggleCountIn={handleToggleCountIn}
                onUseCurrentBarAsStart={() =>
                  handleChangePracticeConfig({
                    startBar: cursor.barIndex,
                    endBar: Math.max(cursor.barIndex, practice.endBar),
                  })
                }
                onUseCurrentBarAsEnd={() =>
                  handleChangePracticeConfig({
                    endBar: cursor.barIndex,
                    startBar: Math.min(practice.startBar, cursor.barIndex),
                  })
                }
              />
            ) : (
              <InspectorPanel
                score={score}
                activeTrackIndex={cursor.trackIndex}
                activeBarIndex={cursor.barIndex}
                onUpdateMetadata={(patch: ScoreMetadataPatch) =>
                  commitScoreChange(updateScoreMetadata(score, patch))
                }
                onUpdateTrack={(patch) =>
                  commitScoreChange(updateTrackProperties(score, cursor.trackIndex, patch))
                }
                onSetSection={(text) =>
                  commitScoreChange(setBarSection(score, cursor.barIndex, text))
                }
              />
            )}
            </aside>
          </>
        ) : (
          <div className="collapsed-rail-v right">
            <button
              title="展开右侧乐理分析与练习面板 (F4/F6)"
              onClick={() => {
                setRightDrawer('harmony');
                setTimeout(() => window.dispatchEvent(new Event('resize')), 40);
              }}
            >
              <ChevronLeft size={13} />
            </button>
          </div>
        )}
      </div>

      {/* Bottom Status Bar */}
      <footer className="status-bar">
        <div className="status-group tabular-nums">
          <span>
            音轨 {cursor.trackIndex + 1} · 第 {cursor.barIndex + 1} 小节 · 第 {cursor.beatIndex + 1} 拍 · 第{' '}
            {cursor.guitarString} 弦
          </span>
          <span>
            {currentNote
              ? `音符：${currentNote.fret} 品 (${midiToNoteName(currentNote.realValue)})`
              : currentBeat?.isRest
                ? '当前：休止符'
                : '当前弦空'}
          </span>
          <span
            className={`status-pill ${
              barCapacity.status === 'exact'
                ? 'ok'
                : barCapacity.status === 'under'
                  ? 'warn'
                  : 'error'
            }`}
            title="当前小节实际时值 / 拍号规定时值（以四分音符为 1 拍）"
          >
            小节拍数 {barCapacity.filledQuarters}/{barCapacity.expectedQuarters}{' '}
            {barCapacity.status === 'exact'
              ? '完整'
              : barCapacity.status === 'under'
                ? '不足'
                : '超拍'}
          </span>
        </div>

        <div className="status-group">
          <span>{fileName}{isDirty ? ' · 未保存' : ''}</span>
          <span style={{ color: soundFontReady ? '#22c55e' : '#f5b427' }}>
            ● {soundFontReady ? `音源就绪 (${soundFontLabel})` : '正在加载高保真音源...'}
          </span>
        </div>
      </footer>

      {/* Audio-to-Tab Modal */}
      {audioModalOpen && (
        <AudioTranscribeModal
          defaultBpm={score.tempo || 120}
          initialAudio={droppedAudio}
          onClose={() => {
            setAudioModalOpen(false);
            setDroppedAudio(null);
          }}
          onApplyAsNewScore={(newScore, name) => {
            const analysis = loadNewScoreInstance(newScore, `${name}.gp`, null);
            setRightDrawer('harmony');
            setIsDirty(true);
            setDroppedAudio(null);
            showToast(
              `音频扒谱已生成「${name}」｜自动分析：${analysis.key.labelZh}`
            );
          }}
        />
      )}

      {/* Whole-Window Drag & Drop Overlay */}
      {isDraggingFile && (
        <div className="window-drop-overlay">
          <div>松开鼠标以导入文件</div>
          <div className="window-drop-sub">
            支持吉他谱 (.gp / .gp3 / .gp4 / .gp5 / .gpx / .xml / .tex) 或音频自动扒谱 (.wav / .mp3 / .flac / .m4a)
          </div>
        </div>
      )}

      {/* Shortcuts Help Modal */}
      {shortcutsOpen && <ShortcutsModal onClose={() => setShortcutsOpen(false)} />}

      {/* Non-intrusive Toast */}
      {toast && <div className="toast-banner">{toast}</div>}
    </div>
  );
};
