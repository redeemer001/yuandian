import React, { useState } from 'react';
import Minesweeper from './Minesweeper';
import Klotski from './Klotski';

type GameId = 'hall' | 'minesweeper' | 'klotski';

const GAMES = [
  { id: 'minesweeper', name: '扫雷', desc: '经典排雷 · 挖雷/插旗切换', ready: true, icon: '💣' },
  { id: 'klotski', name: '华容道', desc: '三国经典 · 横刀立马', ready: true, icon: '🧩' },
  { id: 'sudoku', name: '数独', desc: '即将上线', ready: false, icon: '🔢' },
  { id: 'othello', name: '黑白棋', desc: '即将上线', ready: false, icon: '⚫' },
  { id: 'xiangqi', name: '中国象棋', desc: '即将上线', ready: false, icon: '♟️' },
] as const;

export default function PuzzleHall() {
  const [activeGame, setActiveGame] = useState<GameId>('hall');

  if (activeGame === 'minesweeper') {
    return <Minesweeper onBack={() => setActiveGame('hall')} />;
  }
  if (activeGame === 'klotski') {
    return <Klotski onBack={() => setActiveGame('hall')} />;
  }

  return (
    <div style={styles.container}>
      <h2 style={styles.title}>益智游戏</h2>
      <div style={styles.grid}>
        {GAMES.map((g) => (
          <button
            key={g.id}
            style={{
              ...styles.card,
              opacity: g.ready ? 1 : 0.55,
              cursor: g.ready ? 'pointer' : 'not-allowed',
            }}
            onClick={() => {
              if (g.ready && (g.id === 'minesweeper' || g.id === 'klotski')) {
                setActiveGame(g.id);
              }
            }}
          >
            <div style={styles.icon}>{g.icon}</div>
            <div style={styles.name}>{g.name}</div>
            <div style={styles.desc}>{g.desc}</div>
          </button>
        ))}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    padding: 16,
    maxWidth: 480,
    margin: '0 auto',
    fontFamily: 'system-ui, -apple-system, sans-serif',
  },
  title: { margin: '0 0 16px', fontSize: 22, fontWeight: 700 },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, 1fr)',
    gap: 12,
  },
  card: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    padding: 16,
    borderRadius: 12,
    border: '1px solid #e5e7eb',
    background: '#ffffff',
    textAlign: 'left',
  },
  icon: { fontSize: 28, marginBottom: 8 },
  name: { fontSize: 16, fontWeight: 600, color: '#111827' },
  desc: { fontSize: 12, color: '#6b7280', marginTop: 4 },
};
