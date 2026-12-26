import React, { useState, useEffect, useCallback } from 'react';

type Difficulty = 'easy' | 'medium' | 'hard';
type Cell = {
  mine: boolean;
  revealed: boolean;
  flagged: boolean;
  adjacent: number;
};

const CONFIG: Record<Difficulty, { rows: number; cols: number; mines: number; label: string }> = {
  easy: { rows: 9, cols: 9, mines: 10, label: '初级' },
  medium: { rows: 12, cols: 10, mines: 20, label: '中级' },
  hard: { rows: 16, cols: 12, mines: 35, label: '高级' },
};

const NUM_COLORS = ['', '#2563eb', '#16a34a', '#dc2626', '#7c3aed', '#991b1b', '#0d9488', '#111827', '#4b5563'];

function createEmptyBoard(rows: number, cols: number): Cell[][] {
  return Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({ mine: false, revealed: false, flagged: false, adjacent: 0 }))
  );
}

function placeMines(board: Cell[][], mines: number, safeR: number, safeC: number) {
  const rows = board.length;
  const cols = board[0].length;
  let placed = 0;
  while (placed < mines) {
    const r = Math.floor(Math.random() * rows);
    const c = Math.floor(Math.random() * cols);
    if (board[r][c].mine || (Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1)) continue;
    board[r][c].mine = true;
    placed++;
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (board[r][c].mine) continue;
      let count = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && board[nr][nc].mine) count++;
        }
      }
      board[r][c].adjacent = count;
    }
  }
}

export default function Minesweeper({ onBack }: { onBack: () => void }) {
  const [diff, setDiff] = useState<Difficulty>('easy');
  const [board, setBoard] = useState<Cell[][]>(() => createEmptyBoard(CONFIG.easy.rows, CONFIG.easy.cols));
  const [status, setStatus] = useState<'idle' | 'playing' | 'won' | 'lost'>('idle');
  const [flagMode, setFlagMode] = useState(false);
  const [time, setTime] = useState(0);
  const [bestTimes, setBestTimes] = useState<Partial<Record<Difficulty, number>>>(() => {
    try {
      return JSON.parse(localStorage.getItem('yuandian_ms_best') || '{}');
    } catch {
      return {};
    }
  });

  const { rows, cols, mines } = CONFIG[diff];

  const reset = useCallback((d: Difficulty = diff) => {
    const cfg = CONFIG[d];
    setDiff(d);
    setBoard(createEmptyBoard(cfg.rows, cfg.cols));
    setStatus('idle');
    setTime(0);
  }, [diff]);

  useEffect(() => {
    if (status !== 'playing') return;
    const timer = window.setInterval(() => setTime((t) => t + 1), 1000);
    return () => window.clearInterval(timer);
  }, [status]);

  const flagCount = board.flat().filter((c) => c.flagged).length;

  const reveal = (r: number, c: number) => {
    if (status === 'won' || status === 'lost') return;
    const next = board.map((row) => row.map((cell) => ({ ...cell })));
    const cell = next[r][c];
    if (cell.revealed) return;

    if (flagMode) {
      cell.flagged = !cell.flagged;
      setBoard(next);
      return;
    }
    if (cell.flagged) return;

    if (status === 'idle') {
      placeMines(next, mines, r, c);
      setStatus('playing');
    }

    if (next[r][c].mine) {
      next.forEach((row) => row.forEach((item) => { if (item.mine) item.revealed = true; }));
      setBoard(next);
      setStatus('lost');
      return;
    }

    const stack: [number, number][] = [[r, c]];
    while (stack.length) {
      const [cr, cc] = stack.pop()!;
      const cur = next[cr][cc];
      if (cur.revealed || cur.flagged) continue;
      cur.revealed = true;
      if (cur.adjacent === 0) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = cr + dr;
            const nc = cc + dc;
            if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !next[nr][nc].revealed) {
              stack.push([nr, nc]);
            }
          }
        }
      }
    }

    const unrevealedSafe = next.flat().filter((item) => !item.mine && !item.revealed).length;
    setBoard(next);
    if (unrevealedSafe === 0) {
      setStatus('won');
      const prevBest = bestTimes[diff];
      if (prevBest === undefined || time < prevBest) {
        const updated = { ...bestTimes, [diff]: time };
        setBestTimes(updated);
        localStorage.setItem('yuandian_ms_best', JSON.stringify(updated));
      }
    }
  };

  return (
    <div style={s.wrap}>
      <div style={s.topbar}>
        <button style={s.btn} onClick={onBack}>← 返回</button>
        <strong>扫雷</strong>
        <button style={s.btn} onClick={() => reset()}>重开</button>
      </div>

      <div style={s.row}>
        {(Object.keys(CONFIG) as Difficulty[]).map((d) => (
          <button
            key={d}
            style={{ ...s.pill, background: diff === d ? '#2563eb' : '#f3f4f6', color: diff === d ? '#fff' : '#111' }}
            onClick={() => reset(d)}
          >
            {CONFIG[d].label}
          </button>
        ))}
      </div>

      <div style={s.stats}>
        <span>🚩 {mines - flagCount}</span>
        <span>⏱ {time}s</span>
        <span>🏆 {bestTimes[diff] !== undefined ? `${bestTimes[diff]}s` : '--'}</span>
      </div>

      <div
        style={{
          ...s.board,
          gridTemplateColumns: `repeat(${cols}, 1fr)`,
        }}
      >
        {board.map((row, r) =>
          row.map((cell, c) => (
            <button
              key={`${r}-${c}`}
              onClick={() => reveal(r, c)}
              style={{
                ...s.cell,
                background: cell.revealed ? (cell.mine ? '#fecaca' : '#e5e7eb') : '#ffffff',
                color: NUM_COLORS[cell.adjacent] || '#111',
              }}
            >
              {cell.revealed ? (cell.mine ? '💣' : cell.adjacent || '') : cell.flagged ? '🚩' : ''}
            </button>
          ))
        )}
      </div>

      <div style={s.bottom}>
        <button
          style={{ ...s.modeBtn, background: !flagMode ? '#111827' : '#f3f4f6', color: !flagMode ? '#fff' : '#111' }}
          onClick={() => setFlagMode(false)}
        >
          ⛏️ 挖雷
        </button>
        <button
          style={{ ...s.modeBtn, background: flagMode ? '#dc2626' : '#f3f4f6', color: flagMode ? '#fff' : '#111' }}
          onClick={() => setFlagMode(true)}
        >
          🚩 插旗
        </button>
      </div>

      {(status === 'won' || status === 'lost') && (
        <div style={s.banner}>
          {status === 'won' ? `🎉 通关！用时 ${time} 秒` : '💥 踩雷了，再来一局'}
        </div>
      )}
    </div>
  );
}

const s: Record<string, React.CSSProperties> = {
  wrap: { padding: 12, maxWidth: 440, margin: '0 auto', fontFamily: 'system-ui, sans-serif', touchAction: 'manipulation' },
  topbar: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  btn: { padding: '6px 12px', borderRadius: 8, border: '1px solid #d1d5db', background: '#fff' },
  row: { display: 'flex', gap: 8, marginBottom: 10 },
  pill: { flex: 1, padding: '6px 0', borderRadius: 8, border: 'none', fontWeight: 600 },
  stats: { display: 'flex', justifyContent: 'space-between', fontSize: 14, marginBottom: 8, padding: '0 4px' },
  board: { display: 'grid', gap: 2, background: '#9ca3af', padding: 2, borderRadius: 8 },
  cell: {
    aspectRatio: '1 / 1',
    border: 'none',
    padding: 0,
    fontSize: 14,
    fontWeight: 700,
    borderRadius: 3,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottom: { display: 'flex', gap: 10, marginTop: 12 },
  modeBtn: { flex: 1, padding: '10px 0', borderRadius: 10, border: 'none', fontSize: 15, fontWeight: 600 },
  banner: { marginTop: 12, textAlign: 'center', padding: 10, borderRadius: 8, background: '#fef3c7', fontWeight: 600 },
};
