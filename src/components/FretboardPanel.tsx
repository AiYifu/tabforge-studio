import React, { useMemo, useState } from 'react';
import * as alphaTab from '@coderline/alphatab';
import { formatTuningLabel, midiToNoteName } from '../music/guitarTheory';
import { alphaTabStringToGuitarString } from '../score/scoreEngine';

export interface FretboardPanelProps {
  tuning: number[]; // high string (index 0) -> low string (index N-1)
  capo: number;
  isPercussion: boolean;
  activeBeat: alphaTab.model.Beat | null;
  cursorGuitarString: number;
  isPlaying: boolean;
  scaleOverlay?: {
    label: string;
    rootPc: number;
    pitchClasses: number[];
  } | null;
  onClearScaleOverlay?: () => void;
  onSelectFret: (guitarString: number, fret: number) => void;
}

const SINGLE_DOT_FRETS = new Set([3, 5, 7, 9, 15, 17, 19, 21]);
const DOUBLE_DOT_FRETS = new Set([12, 24]);

export const FretboardPanel: React.FC<FretboardPanelProps> = ({
  tuning,
  capo,
  isPercussion,
  activeBeat,
  cursorGuitarString,
  isPlaying,
  scaleOverlay,
  onClearScaleOverlay,
  onSelectFret,
}) => {
  const [labelMode, setLabelMode] = useState<'fret' | 'note'>('note');
  const [hoverPos, setHoverPos] = useState<{ s: number; f: number } | null>(null);
  const scalePcSet = useMemo(
    () => new Set(scaleOverlay?.pitchClasses ?? []),
    [scaleOverlay]
  );

  const safeTuning = tuning.length > 0 ? tuning : [64, 59, 55, 50, 45, 40];
  const stringCount = safeTuning.length;
  const fretCount = 24;

  // Build active note lookup: key = `${guitarString}:${fret}`
  const activeNotesMap = useMemo(() => {
    const map = new Map<string, { fret: number; isDead: boolean; isBend: boolean }>();
    if (!activeBeat || activeBeat.isRest) return map;
    for (const note of activeBeat.notes) {
      if (!Number.isFinite(note.fret) || note.fret < 0) continue;
      const gStr = alphaTabStringToGuitarString(note.string, stringCount);
      map.set(`${gStr}:${note.fret}`, {
        fret: note.fret,
        isDead: note.isDead,
        isBend: note.hasBend,
      });
    }
    return map;
  }, [activeBeat, stringCount]);

  // Realistic tapered guitar scale fret X coordinates
  const svgW = 1140;
  const nutX = 56;
  const rightPad = 14;
  const usableW = svgW - nutX - rightPad;

  const fretX = useMemo(() => {
    const xs: number[] = [nutX];
    // Mild realistic taper (not extreme so fret 24 remains comfortably clickable)
    const weights: number[] = [];
    let totalW = 0;
    for (let f = 1; f <= fretCount; f++) {
      const w = Math.pow(0.968, f - 1);
      weights.push(w);
      totalW += w;
    }
    let acc = nutX;
    for (let f = 1; f <= fretCount; f++) {
      acc += (weights[f - 1] / totalW) * usableW;
      xs.push(acc);
    }
    return xs;
  }, [usableW]);

  const topPad = 18;
  const bottomPad = 24;
  const stringGap = stringCount > 6 ? 18 : 20;
  const boardH = (stringCount - 1) * stringGap + 24;
  const svgH = topPad + boardH + bottomPad;

  const getStringY = (guitarString: number) =>
    topPad + 12 + (guitarString - 1) * stringGap;

  if (isPercussion) {
    return (
      <div
        style={{
          height: 110,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-muted)',
          fontSize: 12,
        }}
      >
        当前音轨为打击乐 / 架子鼓轨，虚拟指板仅用于弦乐器音轨。
      </div>
    );
  }

  return (
    <div style={{ padding: '6px 12px 8px', display: 'flex', flexDirection: 'column', gap: 4, flex: 1, minHeight: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, color: 'var(--text-secondary)' }}>
          <span>
            调弦：<strong style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>{formatTuningLabel(safeTuning)}</strong>
          </span>
          {capo > 0 && (
            <span className="status-pill warn">变调夹 Capo {capo} 品</span>
          )}
          {scaleOverlay && (
            <span
              className="status-pill"
              style={{
                background: 'rgba(14, 165, 233, 0.16)',
                color: '#7dd3fc',
                border: '1px solid rgba(56, 189, 248, 0.45)',
              }}
            >
              音阶指型：{scaleOverlay.label}（蓝框=主音）
              {onClearScaleOverlay && (
                <button
                  onClick={onClearScaleOverlay}
                  style={{ marginLeft: 4, padding: '0 3px', color: '#7dd3fc', fontSize: 11 }}
                  title="隐藏指板音阶"
                >
                  ×
                </button>
              )}
            </span>
          )}
          {!scaleOverlay && (
            <span style={{ color: 'var(--text-muted)' }}>
              {isPlaying ? '实时播放高亮中' : '提示：直接点击指板任意品格即可写入当前光标位置'}
            </span>
          )}
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          <button
            className={`dock-tab ${labelMode === 'note' ? 'active' : ''}`}
            onClick={() => setLabelMode('note')}
          >
            显示音名
          </button>
          <button
            className={`dock-tab ${labelMode === 'fret' ? 'active' : ''}`}
            onClick={() => setLabelMode('fret')}
          >
            显示品号
          </button>
        </div>
      </div>

      <div style={{ width: '100%' }}>
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          style={{ width: '100%', height: 132, display: 'block' }}
        >
          <defs>
            <linearGradient id="rosewoodGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#35241b" />
              <stop offset="50%" stopColor="#2a1c15" />
              <stop offset="100%" stopColor="#211610" />
            </linearGradient>
            <linearGradient id="nutGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#e8e2d3" />
              <stop offset="100%" stopColor="#c9c0ad" />
            </linearGradient>
          </defs>

          {/* Fretboard wood slab */}
          <rect
            x={nutX}
            y={topPad}
            width={usableW}
            height={boardH}
            rx={3}
            fill="url(#rosewoodGrad)"
            stroke="#4b3528"
            strokeWidth={1}
          />

          {/* Nut */}
          <rect x={nutX - 5} y={topPad} width={6} height={boardH} rx={1} fill="url(#nutGrad)" />

          {/* Fret wires & inlay markers */}
          {Array.from({ length: fretCount }, (_, idx) => {
            const f = idx + 1;
            const x = fretX[f];
            const midX = (fretX[f - 1] + x) / 2;
            const midY = topPad + boardH / 2;
            const isCapoFret = capo > 0 && f === capo;

            return (
              <g key={f}>
                <line
                  x1={x}
                  y1={topPad}
                  x2={x}
                  y2={topPad + boardH}
                  stroke="#9a9387"
                  strokeWidth={f === 12 ? 2 : 1.3}
                  opacity={0.75}
                />
                {SINGLE_DOT_FRETS.has(f) && (
                  <circle cx={midX} cy={midY} r={4.2} fill="#d6cbb8" opacity={0.42} />
                )}
                {DOUBLE_DOT_FRETS.has(f) && (
                  <>
                    <circle cx={midX} cy={topPad + boardH * 0.28} r={4.2} fill="#d6cbb8" opacity={0.48} />
                    <circle cx={midX} cy={topPad + boardH * 0.72} r={4.2} fill="#d6cbb8" opacity={0.48} />
                  </>
                )}
                {isCapoFret && (
                  <rect
                    x={midX - 5}
                    y={topPad - 4}
                    width={10}
                    height={boardH + 8}
                    rx={3}
                    fill="rgba(229, 160, 13, 0.72)"
                    stroke="#f5b427"
                    strokeWidth={1.2}
                  />
                )}
                {/* Fret number labels at bottom */}
                {(f === 1 || f === 3 || f === 5 || f === 7 || f === 9 || f === 12 || f === 15 || f === 17 || f === 19 || f === 21 || f === 24) && (
                  <text
                    x={midX}
                    y={topPad + boardH + 15}
                    textAnchor="middle"
                    fill={f === 12 || f === 24 ? '#e5a00d' : '#7b8394'}
                    fontSize={10}
                    fontFamily="var(--font-mono)"
                    fontWeight={f === 12 || f === 24 ? 700 : 500}
                  >
                    {f}
                  </text>
                )}
              </g>
            );
          })}

          {/* Strings */}
          {safeTuning.map((openMidi, sIdx) => {
            const gStr = sIdx + 1;
            const y = getStringY(gStr);
            const thickness = 1 + (sIdx / Math.max(1, stringCount - 1)) * 1.9;
            const isCursorStr = !isPlaying && gStr === cursorGuitarString;

            return (
              <g key={gStr}>
                {isCursorStr && (
                  <rect
                    x={nutX}
                    y={y - stringGap / 2}
                    width={usableW}
                    height={stringGap}
                    fill="rgba(229, 160, 13, 0.08)"
                  />
                )}
                {/* Open string note name badge */}
                <text
                  x={16}
                  y={y + 4}
                  textAnchor="middle"
                  fill={isCursorStr ? '#f5b427' : '#9ca3af'}
                  fontSize={11}
                  fontFamily="var(--font-mono)"
                  fontWeight={isCursorStr ? 700 : 600}
                >
                  {midiToNoteName(openMidi + capo, false)}
                </text>
                <line
                  x1={nutX - 4}
                  y1={y}
                  x2={svgW - rightPad}
                  y2={y}
                  stroke={isCursorStr ? '#f5c451' : sIdx >= 3 ? '#c8a97e' : '#d6dae2'}
                  strokeWidth={thickness}
                  opacity={isCursorStr ? 0.95 : 0.78}
                />
              </g>
            );
          })}

          {/* Clickable fret cells & active note markers */}
          {safeTuning.map((openMidi, sIdx) => {
            const gStr = sIdx + 1;
            const y = getStringY(gStr);
            return Array.from({ length: fretCount + 1 }, (_, fret) => {
              const cellX = fret === 0 ? nutX - 24 : fretX[fret - 1];
              const cellW = fret === 0 ? 22 : fretX[fret] - fretX[fret - 1];
              const cx = fret === 0 ? nutX - 13 : (fretX[fret - 1] + fretX[fret]) / 2;
              const active = activeNotesMap.get(`${gStr}:${fret}`);
              const isHover = hoverPos?.s === gStr && hoverPos?.f === fret;
              const pitch = openMidi + capo + fret;
              const pc = ((pitch % 12) + 12) % 12;
              const inScale = scaleOverlay ? scalePcSet.has(pc) : false;
              const isScaleRoot = scaleOverlay ? pc === scaleOverlay.rootPc : false;
              const txt = labelMode === 'note' ? midiToNoteName(pitch, false) : String(fret);

              return (
                <g
                  key={`${gStr}-${fret}`}
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHoverPos({ s: gStr, f: fret })}
                  onMouseLeave={() => setHoverPos(null)}
                  onClick={() => onSelectFret(gStr, fret)}
                >
                  <rect
                    x={cellX}
                    y={y - stringGap / 2}
                    width={cellW}
                    height={stringGap}
                    fill="transparent"
                  />
                  {inScale && !active && (
                    <>
                      <circle
                        cx={cx}
                        cy={y}
                        r={isScaleRoot ? 7.8 : 6.4}
                        fill={isScaleRoot ? 'rgba(14, 165, 233, 0.36)' : 'rgba(56, 189, 248, 0.18)'}
                        stroke={isScaleRoot ? '#38bdf8' : 'rgba(125, 211, 252, 0.55)'}
                        strokeWidth={isScaleRoot ? 1.8 : 1}
                      />
                      <text
                        x={cx}
                        y={y + 3}
                        textAnchor="middle"
                        fill={isScaleRoot ? '#e0f2fe' : '#bae6fd'}
                        fontSize={8.5}
                        fontWeight={isScaleRoot ? 800 : 600}
                        fontFamily="var(--font-mono)"
                        style={{ pointerEvents: 'none' }}
                      >
                        {midiToNoteName(pitch, false)}
                      </text>
                    </>
                  )}
                  {isHover && !active && (
                    <circle
                      cx={cx}
                      cy={y}
                      r={7.5}
                      fill="rgba(229, 160, 13, 0.3)"
                      stroke="#f5b427"
                      strokeWidth={1}
                    />
                  )}
                  {active && (
                    <>
                      <circle
                        cx={cx}
                        cy={y}
                        r={8.5}
                        fill={isPlaying ? '#22c55e' : active.isBend ? '#ea580c' : '#e5a00d'}
                        stroke="#14171d"
                        strokeWidth={1.5}
                      />
                      <text
                        x={cx}
                        y={y + 3.5}
                        textAnchor="middle"
                        fill="#111318"
                        fontSize={9.5}
                        fontWeight={800}
                        fontFamily="var(--font-mono)"
                        style={{ pointerEvents: 'none' }}
                      >
                        {active.isDead ? 'X' : txt}
                      </text>
                    </>
                  )}
                </g>
              );
            });
          })}
        </svg>
      </div>
    </div>
  );
};
