import React from 'react';
import { Keyboard, X } from 'lucide-react';

export const ShortcutsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const groups = [
    {
      title: '光标与数字输入（与 Guitar Pro 一致）',
      rows: [
        ['0 ~ 9', '输入品格数（快速连按两位如 1→2 自动输入 12 品）'],
        ['↑ / ↓', '在各琴弦之间上下移动光标'],
        ['← / →', '逐拍左右移动（曲尾按 → 自动追加新小节）'],
        ['Tab / Shift+Tab', '跳转至下一小节 / 上一小节'],
        ['Delete / Backspace', '删除当前音符（当前弦为空时 Backspace 删除本拍）'],
        ['Insert', '在当前位置后插入一拍'],
      ],
    },
    {
      title: '时值与吉他演奏技巧',
      rows: [
        ['+ / -', '缩短时值（四→八→十六分）/ 延长时值（十六→八→四分）'],
        ['. （点号）', '切换附点 / 双附点'],
        ['T', '切换三连音 (3:2)'],
        ['R', '设为休止符'],
        ['L', '切换延音线 (Tie)'],
        ['H', '击弦 / 勾弦 (Hammer-On / Pull-Off)'],
        ['S', '滑音循环切换 (Legato / Shift / Up / Down)'],
        ['B', '推弦循环切换 (半音 / 全音 / 推放 / 取消)'],
        ['P / I / X / V / N / A / G', '闷音 / 余音 / 死音 / 颤音 / 泛音 / 扫弦 / 幽灵音'],
      ],
    },
    {
      title: '播放、练习与文件',
      rows: [
        ['Space', '播放 / 暂停'],
        ['Ctrl+Z / Ctrl+Y', '撤销 / 重做（无损快照）'],
        ['Ctrl+C / Ctrl+V', '复制 / 粘贴当前拍'],
        ['Ctrl+O / Ctrl+S', '打开吉他谱 / 保存'],
        ['F5 / F6 / F7', '切换虚拟指板 / 练习模式 / 音轨混音台'],
        ['F8 / F9 / F10', '循环开关 / 节拍器 / 预备拍'],
      ],
    },
  ];

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal-card" style={{ maxWidth: 640 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <Keyboard size={16} color="#e5a00d" />
            <span>TabForge Studio 键盘写谱快捷键指南</span>
          </div>
          <button className="tb-btn icon-only" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <div className="modal-body">
          {groups.map((g) => (
            <div key={g.title} className="panel-block">
              <div className="panel-block-title">{g.title}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {g.rows.map(([k, desc]) => (
                  <div
                    key={k}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: 12,
                      paddingBottom: 4,
                      borderBottom: '1px solid #262a35',
                    }}
                  >
                    <kbd
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 11,
                        padding: '2px 7px',
                        background: '#14171d',
                        border: '1px solid #3c4353',
                        borderRadius: 4,
                        color: '#f5b427',
                      }}
                    >
                      {k}
                    </kbd>
                    <span style={{ color: 'var(--text-secondary)', textAlign: 'right' }}>{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="modal-footer">
          <button className="tb-btn primary" onClick={onClose}>
            知道了
          </button>
        </div>
      </div>
    </div>
  );
};
