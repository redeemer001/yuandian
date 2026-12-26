import React, { useState, useRef } from 'react';

type Block = { id: string; label: string; r: number; c: number; w: number; h: number; color: string };
type Level = { name: string; blocks: Block[] };

const LEVELS: Level[] = [
  {
    name: '横刀立马',
    blocks: [
      { id: 'cc', label: '曹操', r: 0, c: 1, w: 2, h: 2, color: '#dc2626' },
      { id: 'zf', label: '张飞', r: 0, c: 0, w: 1, h: 2, color: '#2563eb' },
      { id: 'zy', label: '赵云', r: 0, c: 3, w: 1, h: 2, color: '#2563eb' },
      { id: 'mc', label: '马超', r: 2, c: 0, w: 1, h: 2, color: '#2563eb' },
      { id: 'hz', label: '黄忠', r: 2, c: 3, w: 1, h: 2, color: '#2563eb' },
      { id: 'gy', label: '关羽', r: 2, c: 1, w: 2, h: 1, color: '#16a34a' },
      { id: 's1', label: '兵', r: 3, c: 1, w: 1, h: 1, color: '#d97706' },
      { id: 's2', label: '兵', r: 3, c: 2, w: 1, h: 1, color: '#d97706' },
      { id: 's3', label: '兵', r: 4, c: 0, w: 1, h: 1, color: '#d97706' },
      { id: 's4', label: '兵', r: 4, c: 3, w: 1, h: 1, color: '#d97706' },
    ],
  },
  {
    name: '指挥若定',
    blocks: [
      { id: 'cc', label: '曹操', r: 0, c: 1, w: 2, h: 2, color: '#dc2626' },
      { id: 'zf', label: '张飞', r: 0, c: 0, w: 1, h: 2, color: '#2563eb' },
      { id: 'zy', label: '赵云', r: 0, c: 3, w: 1, h: 2, color: '#2563eb' },
      { id: 'mc', label: '马超', r: 3, c: 0, w: 1, h: 2, color: '#2563eb' },
      { id: 'hz', label: '黄忠', r: 3, c: 3, w: 1, h: 2, color: '#2563eb' },
      { id: 'gy', label: '关羽', r: 2, c: 1, w: 2, h: 1, color: '#16a34a' },
      { id: 's1', label: '兵', r: 2, c: 0, w: 1, h: 1, color: '#d97706' },
      { id: 's2', label: '兵', r: 2, c: 3, w: 1, h: 1, color: '#d97706' },
      { id: 's3', label: '兵', r: 3, c: 1, w: 1, h: 1, color: '#d97706' },
      { id: 's4', label: '兵', r: 3, c: 2, w: 1, h: 1, color: '#d97706' },
    ],
  },
  {
    name: '兵分三路',
    blocks: [
      { id: 'cc', label: '曹操', r: 0, c: 1, w: 2, h: 2, color: '#dc2626' },
      { id: 'zf', label: '张飞', r: 1, c: 0, w: 1, h: 2, color: '#2563eb' },
      { id: 'zy', label: '赵云', r: 1, c: 3, w: 1, h: 2, color: '#2563eb' },
      { id: 'mc', label: '马超', r: 3, c: 0, w: 1, h: 2, color: '#2563eb' },
      { id: 'hz', label: '黄忠', r: 3, c: 3, w: 1, h: 2, color: '#2563eb' },
      { id: 'gy', label: '关羽', r: 2, c: 1, w: 2, h: 1, color: '#16a34a' },
      { id: 's1', label: '兵', r: 0, c: 0, w: 1, h: 1, color: '#d97706' },
      { id: 's2', label: '兵', r: 0, c: 3, w: 1, h: 1, color: '#d97706' },
      { id: 's3', label: '兵', r: 3, c: 1, w: 1, h: 1, color: '#d97706' },
      { id: 's4', label: '兵', r: 3, c: 2, w: 1, h: 1, color: '#d97706' },
    ],
  },
];

const ROWS = 5;
const COLS = 4;

export default function Klotski({ onBack }: { onBack: () => void }) {
  const [levelIdx, setLevelIdx] = useState(0);
  const [blocks, setBlocks] = useState<Block[]>(() => LEVELS[0].blocks.map((b) => ({ ...b })));
  const [history, setHistory] = useState<Block[][]>([]);
  const startRef = useRef<{ id: string; x: number; y: number } | null>(null);

  const loadLevel = (idx: number) => {
    setLevelIdx(idx);
    setBlocks(LEVELS[idx].blocks.map((b) => ({ ...b })));
    setHistory([]);
  };

  const canMove = (list: Block[], b: Block, dr: number, dc: number) => {
    const nr = b.r + dr;
    const nc = b.c + dc;
    if (nr < 0 || nc < 0 || nr + b.h > ROWS || nc + b.w > COLS) return false;
    for (const o of list) {
      if (o.id === b.id) continue;
      const overlap = nc < o.c + o.w && nc + b.w > o.c && nr < o.r + o.h && nr + b.h > o.r;
      if (overlap) return false;
    }
    return true;
  };

  const tryMove = (id: string, dr: number, dc: number) => {
    const target = blocks.find((b) => b.id === id);
    if (!target || !canMove(blocks, target, dr, dc)) return;
    setHistory((h) => [...h, blocks.map((b) => ({ ...b }))]);
    setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, r: b.r + dr, c: b.c + dc } : b)));
  };

  const undo = () => {
    if (!history.length) return;
    const last = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setBlocks(last);
  };

  const caocao = blocks.find((b) => b.id === 'cc');
  const won = caocao && caocao.r === 3 && caocao.c === 1;

  return (
    <div style={ks.wrap}>
      <div style={ks.topbar}>
        <button style={ks.btn} onClick={onBack}>← 返回</button>
        <strong>华容道</strong>
        <button style={ks.btn} onClick={() => loadLevel(levelIdx)}>重开</button>
      </div>

      <div style={ks.row}>
        {LEVELS.map((lv, idx) => (
          <button
            key={lv.name}
            style={{ ...ks.pill, background: idx === levelIdx ? '#dc2626' : '#f3f4f6', color: idx === levelIdx ? '#fff' : '#111' }}
            onClick={() => loadLevel(idx)}
          >
            {lv.name}
          </button>
        ))}
      </div>

      <div style={ks.stats}>
        <span>步数：{history.length}</span>
        <button style={ks.btn} onClick={undo} disabled={!history.length}>撤销</button>
      </div>

      <div style={ks.board}>
        {blocks.map((b) => (
          <div
            key={b.id}
            onPointerDown={(e) => {
              startRef.current = { id: b.id, x: e.clientX, y: e.clientY };
            }}
            onPointerUp={(e) => {
              const s = startRef.current;
              startRef.current = null;
              if (!s || s.id !== b.id) return;
              const dx = e.clientX - s.x;
              const dy = e.clientY - s.y;
              if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
              if (Math.abs(dx) > Math.abs(dy)) tryMove(b.id, 0, dx > 0 ? 1 : -1);
              else tryMove(b.id, dy > 0 ? 1 : -1, 0);
            }}
            style={{
              ...ks.block,
              background: b.color,
              width: `${(b.w / COLS) * 100}%`,
              height: `${(b.h / ROWS) * 100}%`,
              left: `${(b.c / COLS) * 100}%`,
              top: `${(b.r / ROWS) * 100}%`,
            }}
          >
            {b.label}
          </div>
        ))}
        <div style={ks.exit} />
      </div>

      <p style={ks.tip}>拖动棋子滑动，将「曹操」移至底部正中出口即可通关</p>
      {won && <div style={ks.banner}>🎉 通关！共走 {history.length} 步</div>}
    </div>
  );
}

const ks: Record<string, React.CSSProperties> = {
  wrap: { padding: 12, maxWidth: 400, margin: '0 auto', fontFamily: 'system-ui, sans-serif' },
  topbar: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  btn: { padding: '6px 12px', borderRadius: 8, border: '1px solid #d1d5db', background: '#fff' },
  row: { display: 'flex', gap: 8, marginBottom: 10 },
  pill: { flex: 1, padding: '6px 0', borderRadius: 8, border: 'none', fontWeight: 600, fontSize: 13 },
  stats: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  board: {
    position: 'relative',
    width: '100%',
    aspectRatio: '4 / 5',
    background: '#1f2937',
    borderRadius: 10,
    overflow: 'hidden',
    touchAction: 'none',
    userSelect: 'none',
  },
  block: {
    position: 'absolute',
    boxSizing: 'border-box',
    border: '2px solid #1f2937',
    borderRadius: 8,
    color: '#fff',
    fontWeight: 700,
    fontSize: 16,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'left 0.12s ease, top 0.12s ease',
  },
  exit: {
    position: 'absolute',
    bottom: 0,
    left: '25%',
    width: '50%',
    height: 4,
    background: '#facc15',
  },
  tip: { fontSize: 12, color: '#6b7280', textAlign: 'center', marginTop: 10 },
  banner: { marginTop: 8, textAlign: 'center', padding: 10, borderRadius: 8, background: '#fef3c7', fontWeight: 600 },
};
