import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as alphaTab from '@coderline/alphatab';
import {
  EditorCursor,
  getTrackStringCount,
  guitarStringToAlphaTabString,
} from '../score/scoreEngine';

export interface ScoreViewportHandle {
  playPause: () => void;
  stop: () => void;
  play: () => void;
  pause: () => void;
  setPlaybackSpeed: (speed: number) => void;
  setMetronomeVolume: (vol: number) => void;
  setCountInVolume: (vol: number) => void;
  setLooping: (loop: boolean) => void;
  setPlaybackRangeByBars: (startBar: number, endBar: number) => void;
  clearPlaybackRange: () => void;
  jumpToBar: (barIndex: number) => void;
  changeTrackMute: (trackIndex: number, mute: boolean) => void;
  changeTrackSolo: (trackIndex: number, solo: boolean) => void;
  changeTrackVolume: (trackIndex: number, volumeRatio: number) => void;
  loadSoundFontUrl: (url: string) => Promise<boolean>;
  loadSoundFontBytes: (bytes: Uint8Array) => void;
  getScrollPosition: () => { top: number; left: number };
  setScrollPosition: (top: number, left: number) => void;
  focusCanvas: () => void;
}

export interface ScoreViewportProps {
  score: alphaTab.model.Score;
  scoreVersion: number;
  visibleTrackIndexes: number[];
  cursor: EditorCursor;
  pendingDigit: string;
  layoutMode: 'page' | 'horizontal';
  staveMode: 'both' | 'tabOnly';
  zoom: number;
  darkPaper: boolean;
  loopBars: { start: number; end: number } | null;
  initialSoundFontUrl: string;
  onApiReady: (handle: ScoreViewportHandle) => void;
  onSoundFontReady: (label?: string) => void;
  onPlayerStateChanged: (playing: boolean) => void;
  onPlayerPositionChanged: (info: {
    currentTime: number;
    endTime: number;
    currentTick: number;
    endTick: number;
  }) => void;
  onPlayedBeatChanged: (beat: alphaTab.model.Beat | null) => void;
  onPlaybackLoopWrap: () => void;
  onCursorSelect: (cursor: EditorCursor) => void;
  onKeyCommand: (e: React.KeyboardEvent<HTMLDivElement>) => void;
}

interface CaretRect {
  bandLeft: number;
  bandTop: number;
  bandWidth: number;
  bandHeight: number;
  boxLeft: number;
  boxTop: number;
  boxWidth: number;
  boxHeight: number;
}

export const ScoreViewport: React.FC<ScoreViewportProps> = (props) => {
  const scrollHostRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<alphaTab.AlphaTabApi | null>(null);
  const prevTickRef = useRef<number>(0);
  const pendingScrollRef = useRef<{ top: number; left: number } | null>(null);
  const loopBarsRef = useRef<{ start: number; end: number } | null>(props.loopBars);
  const scoreRef = useRef<alphaTab.model.Score>(props.score);
  const cursorRef = useRef<EditorCursor>(props.cursor);

  const [caretRect, setCaretRect] = useState<CaretRect | null>(null);

  loopBarsRef.current = props.loopBars;
  scoreRef.current = props.score;
  cursorRef.current = props.cursor;

  /**
   * Compute exact pixel rectangle for Guitar Pro amber editing caret
   * using alphaTab's boundsLookup + stave geometry.
   */
  const computeCaretRect = useCallback(() => {
    const api = apiRef.current;
    const score = scoreRef.current;
    const cursor = cursorRef.current;
    if (!api || !api.boundsLookup || !mountRef.current || !paperRef.current) {
      setCaretRect(null);
      return;
    }

    const bar =
      score.tracks[cursor.trackIndex]?.staves[0]?.bars[cursor.barIndex];
    const beat = bar?.voices[cursor.voiceIndex]?.beats[cursor.beatIndex];
    if (!beat) {
      setCaretRect(null);
      return;
    }

    // A beat appears in multiple staves when Score + Tab are both shown;
    // pick the lowest BeatBounds (largest visualBounds.y), which is the TAB stave!
    const allBeatBounds =
      typeof api.boundsLookup.findBeats === 'function'
        ? api.boundsLookup.findBeats(beat)
        : null;
    let beatBounds: alphaTab.rendering.BeatBounds | null = null;
    if (allBeatBounds && allBeatBounds.length > 0) {
      beatBounds = allBeatBounds.reduce((best, cur) =>
        cur.barBounds.visualBounds.y >= best.barBounds.visualBounds.y ? cur : best
      );
    } else {
      beatBounds = api.boundsLookup.findBeat(beat);
    }
    if (!beatBounds) {
      setCaretRect(null);
      return;
    }

    const mountOffsetX = mountRef.current.offsetLeft;
    const mountOffsetY = mountRef.current.offsetTop;

    const barBounds = beatBounds.barBounds;
    const vb = beatBounds.visualBounds;
    const barVb = barBounds.visualBounds;

    const strCount = getTrackStringCount(score, cursor.trackIndex);
    const alphaStr = guitarStringToAlphaTabString(cursor.guitarString, strCount);
    const tabLineSpacing = 11 * props.zoom;

    // For a TAB-only BeatBounds, its barBounds covers just the TAB stave!
    const isSeparateTabStave = Boolean(allBeatBounds && allBeatBounds.length > 1);
    const tabTop = isSeparateTabStave
      ? barVb.y + barVb.h * 0.14
      : props.staveMode === 'both'
        ? barVb.y + barVb.h * 0.62
        : barVb.y + barVb.h * 0.14;
    const tabHeight = isSeparateTabStave
      ? Math.max(44, barVb.h * 0.72)
      : props.staveMode === 'both'
        ? Math.max(44, barVb.h * 0.33)
        : Math.max(44, barVb.h * 0.72);

    let exactNoteY: number | null = null;
    const getTabNoteBounds = (bb: alphaTab.rendering.BeatBounds) => {
      if (!bb.notes || bb.notes.length === 0) return [];
      const lowestByNote = new Map<number, alphaTab.rendering.NoteBounds>();
      for (const nb of bb.notes) {
        const prev = lowestByNote.get(nb.note.id);
        if (!prev || nb.noteHeadBounds.y > prev.noteHeadBounds.y) {
          lowestByNote.set(nb.note.id, nb);
        }
      }
      return Array.from(lowestByNote.values());
    };

    const curTabNotes = getTabNoteBounds(beatBounds);
    const matched = curTabNotes.find((nb) => nb.note.string === alphaStr);
    if (matched) {
      exactNoteY = matched.noteHeadBounds.y + matched.noteHeadBounds.h / 2;
    } else {
      let anchor = curTabNotes[0];
      if (!anchor) {
        for (const sib of barBounds.beats) {
          const sibNotes = getTabNoteBounds(sib);
          if (sibNotes.length > 0) {
            anchor = sibNotes[0];
            break;
          }
        }
      }
      if (anchor) {
        const anchorGuitarStr = strCount - anchor.note.string + 1;
        const anchorCenterY = anchor.noteHeadBounds.y + anchor.noteHeadBounds.h / 2;
        exactNoteY = anchorCenterY + (cursor.guitarString - anchorGuitarStr) * tabLineSpacing;
      }
    }

    const stringFrac = strCount > 1 ? (cursor.guitarString - 1) / (strCount - 1) : 0.5;
    const stringCenterY =
      exactNoteY !== null ? exactNoteY : tabTop + stringFrac * tabHeight;

    const boxW = Math.max(18, Math.min(26, vb.w + 4));
    const boxH = 17;
    const centerX = beatBounds.onNotesX || vb.x + vb.w / 2;

    setCaretRect({
      bandLeft: mountOffsetX + vb.x - 2,
      bandTop: mountOffsetY + barVb.y,
      bandWidth: Math.max(18, vb.w + 4),
      bandHeight: Math.max(24, barVb.h),
      boxLeft: mountOffsetX + centerX - boxW / 2,
      boxTop: mountOffsetY + stringCenterY - boxH / 2,
      boxWidth: boxW,
      boxHeight: boxH,
    });
  }, [props.staveMode, props.zoom]);

  // Helper to resolve bar tick ranges using tickCache
  const getBarTickRange = useCallback((startBar: number, endBar: number) => {
    const api = apiRef.current;
    const score = scoreRef.current;
    if (!api || !api.tickCache || score.masterBars.length === 0) return null;

    const sIdx = Math.max(0, Math.min(score.masterBars.length - 1, startBar));
    const eIdx = Math.max(sIdx, Math.min(score.masterBars.length - 1, endBar));
    const startLookup = api.tickCache.masterBars.find((m) => m.masterBar.index === sIdx);
    const endLookup = api.tickCache.masterBars.find((m) => m.masterBar.index === eIdx);
    if (!startLookup || !endLookup) return null;

    return {
      startTick: startLookup.start,
      endTick: endLookup.end,
    };
  }, []);

  // Initialize alphaTab once
  useEffect(() => {
    const el = mountRef.current;
    const scrollEl = scrollHostRef.current;
    if (!el || !scrollEl) return;

    const settings = new alphaTab.Settings();
    settings.core.fontDirectory = './alphatab/font/';
    settings.core.scriptFile = './alphatab/alphaTab.min.js';
    settings.core.useWorkers = true;
    settings.core.includeNoteBounds = true;
    settings.display.scale = props.zoom;
    settings.display.layoutMode =
      props.layoutMode === 'horizontal'
        ? alphaTab.LayoutMode.Horizontal
        : alphaTab.LayoutMode.Page;
    settings.display.staveProfile =
      props.staveMode === 'tabOnly'
        ? alphaTab.StaveProfile.Tab
        : alphaTab.StaveProfile.ScoreTab;
    settings.player.enablePlayer = true;
    settings.player.enableCursor = true;
    settings.player.enableAnimatedBeatCursor = true;
    settings.player.enableUserInteraction = true;
    settings.player.soundFont = null; // Loaded asynchronously below with automatic HD -> fallback
    settings.player.scrollElement = scrollEl;
    settings.player.scrollMode = alphaTab.ScrollMode.Continuous;
    settings.player.scrollOffsetY = -20;

    const api = new alphaTab.AlphaTabApi(el, settings);
    apiRef.current = api;

    api.soundFontLoaded.on(() => {
      props.onSoundFontReady();
    });

    const loadSfFromUrl = async (url: string): Promise<boolean> => {
      try {
        const res = await fetch(url);
        if (!res.ok) return false;
        const buf = await res.arrayBuffer();
        if (buf.byteLength < 1024) return false;
        api.loadSoundFont(new Uint8Array(buf), false);
        return true;
      } catch {
        return false;
      }
    };

    // Load preferred HD GeneralUser-GS SoundFont first; fall back to bundled sonivox.sf2 if missing
    void (async () => {
      const ok = await loadSfFromUrl(props.initialSoundFontUrl);
      if (!ok) {
        const fallbackOk = await loadSfFromUrl('./alphatab/soundfont/sonivox.sf2');
        if (fallbackOk) {
          props.onSoundFontReady('Sonivox (内置轻量)');
        }
      }
    })();

    api.playerStateChanged.on((e) => {
      props.onPlayerStateChanged(e.state === alphaTab.synth.PlayerState.Playing);
    });

    api.playerPositionChanged.on((e) => {
      // Detect loop wrap-around for Practice Mode Speed Trainer
      if (
        prevTickRef.current > 0 &&
        e.currentTick + 960 < prevTickRef.current &&
        api.isLooping
      ) {
        props.onPlaybackLoopWrap();
      }
      prevTickRef.current = e.currentTick;
      props.onPlayerPositionChanged({
        currentTime: e.currentTime,
        endTime: e.endTime,
        currentTick: e.currentTick,
        endTick: e.endTick,
      });
    });

    api.playedBeatChanged.on((beat) => {
      props.onPlayedBeatChanged(beat);
    });

    api.postRenderFinished.on(() => {
      computeCaretRect();
      if (pendingScrollRef.current && scrollHostRef.current) {
        const target = pendingScrollRef.current;
        pendingScrollRef.current = null;
        requestAnimationFrame(() => {
          if (scrollHostRef.current) {
            scrollHostRef.current.scrollTop = target.top;
            scrollHostRef.current.scrollLeft = target.left;
          }
        });
      }
      // Re-apply active loop range after re-render
      if (loopBarsRef.current) {
        const rng = getBarTickRange(loopBarsRef.current.start, loopBarsRef.current.end);
        if (rng) {
          api.playbackRange = rng;
        }
      }
    });

    const handle: ScoreViewportHandle = {
      playPause: () => api.playPause(),
      stop: () => api.stop(),
      play: () => api.play(),
      pause: () => api.pause(),
      setPlaybackSpeed: (speed) => {
        api.playbackSpeed = Math.max(0.25, Math.min(2.0, speed));
      },
      setMetronomeVolume: (vol) => {
        api.metronomeVolume = vol;
      },
      setCountInVolume: (vol) => {
        api.countInVolume = vol;
      },
      setLooping: (loop) => {
        api.isLooping = loop;
      },
      setPlaybackRangeByBars: (startBar, endBar) => {
        const rng = getBarTickRange(startBar, endBar);
        if (rng) {
          api.playbackRange = rng;
        }
      },
      clearPlaybackRange: () => {
        api.playbackRange = null;
      },
      jumpToBar: (barIndex) => {
        const rng = getBarTickRange(barIndex, barIndex);
        if (rng) {
          api.tickPosition = rng.startTick;
        }
      },
      changeTrackMute: (trackIndex, mute) => {
        const t = api.score?.tracks[trackIndex];
        if (t) api.changeTrackMute([t], mute);
      },
      changeTrackSolo: (trackIndex, solo) => {
        const t = api.score?.tracks[trackIndex];
        if (t) api.changeTrackSolo([t], solo);
      },
      changeTrackVolume: (trackIndex, volumeRatio) => {
        const t = api.score?.tracks[trackIndex];
        if (t) api.changeTrackVolume([t], volumeRatio);
      },
      loadSoundFontUrl: async (url: string) => loadSfFromUrl(url),
      loadSoundFontBytes: (bytes: Uint8Array) => {
        api.loadSoundFont(bytes, false);
      },
      getScrollPosition: () => ({
        top: scrollHostRef.current?.scrollTop ?? 0,
        left: scrollHostRef.current?.scrollLeft ?? 0,
      }),
      setScrollPosition: (top: number, left: number) => {
        pendingScrollRef.current = { top, left };
        if (scrollHostRef.current) {
          scrollHostRef.current.scrollTop = top;
          scrollHostRef.current.scrollLeft = left;
        }
      },
      focusCanvas: () => {
        scrollHostRef.current?.focus();
      },
    };

    props.onApiReady(handle);

    return () => {
      api.destroy();
      apiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-render score whenever scoreVersion or visibleTrackIndexes change
  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;
    const scrollTop = scrollHostRef.current?.scrollTop ?? 0;
    const scrollLeft = scrollHostRef.current?.scrollLeft ?? 0;

    api.renderScore(props.score, props.visibleTrackIndexes);

    requestAnimationFrame(() => {
      if (scrollHostRef.current) {
        scrollHostRef.current.scrollTop = scrollTop;
        scrollHostRef.current.scrollLeft = scrollLeft;
      }
      computeCaretRect();
    });
  }, [props.score, props.scoreVersion, props.visibleTrackIndexes, computeCaretRect]);

  // Update display settings (layoutMode, staveMode, zoom)
  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;
    api.settings.display.scale = props.zoom;
    api.settings.display.layoutMode =
      props.layoutMode === 'horizontal'
        ? alphaTab.LayoutMode.Horizontal
        : alphaTab.LayoutMode.Page;
    api.settings.display.staveProfile =
      props.staveMode === 'tabOnly'
        ? alphaTab.StaveProfile.Tab
        : alphaTab.StaveProfile.ScoreTab;
    api.updateSettings();
    api.render();
  }, [props.zoom, props.layoutMode, props.staveMode]);

  // Recompute caret whenever cursor moves
  useEffect(() => {
    computeCaretRect();
  }, [props.cursor, computeCaretRect]);

  // Click-to-place cursor directly on any beat & string on the music sheet
  const handlePaperClick = (e: React.MouseEvent<HTMLDivElement>) => {
    scrollHostRef.current?.focus();
    const api = apiRef.current;
    const mount = mountRef.current;
    if (!api || !api.boundsLookup || !mount) return;

    const rect = mount.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const beat = api.boundsLookup.getBeatAtPos(x, y);
    if (!beat) return;

    const bar = beat.voice.bar;
    const trackIndex = bar.staff.track.index;
    const barIndex = bar.index;
    const voiceIndex = beat.voice.index;
    const beatIndex = beat.index;

    // Infer closest string from vertical click coordinate inside the bar
    const beatBounds = api.boundsLookup.findBeat(beat);
    const strCount = getTrackStringCount(props.score, trackIndex);
    let guitarString = props.cursor.guitarString;

    if (beatBounds) {
      // If user clicked directly on an existing note head, snap to that string
      if (beatBounds.notes && beatBounds.notes.length > 0) {
        let bestNoteDist = Infinity;
        let bestStr = -1;
        for (const nb of beatBounds.notes) {
          const cy = nb.noteHeadBounds.y + nb.noteHeadBounds.h / 2;
          const dist = Math.abs(y - cy);
          if (dist < bestNoteDist) {
            bestNoteDist = dist;
            bestStr = strCount - nb.note.string + 1;
          }
        }
        if (bestStr >= 1 && bestNoteDist <= 14) {
          guitarString = bestStr;
        } else {
          const barVb = beatBounds.barBounds.visualBounds;
          const showBoth = props.staveMode === 'both';
          const tabTop = showBoth ? barVb.y + barVb.h * 0.50 : barVb.y + barVb.h * 0.14;
          const tabH = showBoth ? barVb.h * 0.44 : barVb.h * 0.72;
          const frac = Math.max(0, Math.min(1, (y - tabTop) / Math.max(1, tabH)));
          guitarString = Math.max(1, Math.min(strCount, Math.round(frac * (strCount - 1)) + 1));
        }
      } else {
        const barVb = beatBounds.barBounds.visualBounds;
        const showBoth = props.staveMode === 'both';
        const tabTop = showBoth ? barVb.y + barVb.h * 0.50 : barVb.y + barVb.h * 0.14;
        const tabH = showBoth ? barVb.h * 0.44 : barVb.h * 0.72;
        const frac = Math.max(0, Math.min(1, (y - tabTop) / Math.max(1, tabH)));
        guitarString = Math.max(1, Math.min(strCount, Math.round(frac * (strCount - 1)) + 1));
      }
    }

    props.onCursorSelect({
      trackIndex,
      barIndex,
      voiceIndex,
      beatIndex,
      guitarString,
    });
  };

  return (
    <div
      ref={scrollHostRef}
      className="score-scroll-host"
      tabIndex={0}
      onKeyDown={props.onKeyCommand}
    >
      <div
        ref={paperRef}
        className={`score-paper ${props.layoutMode === 'horizontal' ? 'horizontal-mode' : ''} ${
          props.darkPaper ? 'dark-paper' : ''
        }`}
        onClick={handlePaperClick}
      >
        <div ref={mountRef} className="at-mount-root" />

        {/* Interactive Guitar Pro Amber Editing Caret */}
        {caretRect && (
          <>
            <div
              className="gp-caret-beat-band"
              style={{
                left: caretRect.bandLeft,
                top: caretRect.bandTop,
                width: caretRect.bandWidth,
                height: caretRect.bandHeight,
              }}
            />
            <div
              className="gp-caret-string-box"
              style={{
                left: caretRect.boxLeft,
                top: caretRect.boxTop,
                width: caretRect.boxWidth,
                height: caretRect.boxHeight,
              }}
            >
              {props.pendingDigit}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
