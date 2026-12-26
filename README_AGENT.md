# yuandian 益智板块模块（供 Agent 接入与后续扩展）

## 包含文件
- `src/games/PuzzleHall.tsx`：益智大厅入口（已接入扫雷、华容道，预留数独、黑白棋、中国象棋）
- `src/games/Minesweeper.tsx`：扫雷（初/中/高三档、首次点击安全、挖雷/插旗切换、`localStorage` 最佳时间）
- `src/games/Klotski.tsx`：三国华容道（3 个经典关卡、触屏滑动、撤销上一步、步数统计）
- `src/games/index.ts`：统一导出

## 接入步骤（请 Agent 执行）
1. 将本包中的 `src/games/` 目录复制到 `yuandian` 项目对应位置（如已有同名目录请先对比合并）。
2. 在主导航 / 路由中新增「益智」入口，挂载 `<PuzzleHall />`：
   ```tsx
   import { PuzzleHall } from './games';
   ```
3. 运行本地构建检查（如 `npm run build`）确认无 TypeScript 或打包报错。
4. 后续可扩展游戏：
   - 数独：建议使用 MIT 开源核心库负责生成与校验，UI 加上草稿/笔记模式与冲突高亮。
   - 黑白棋：八方向夹子翻转 + 权重表/Alpha-Beta 人机对战。
   - 中国象棋：优先复用成熟的 MIT 开源规则/AI 库（`xiangqi`），先做本地双人同屏与合法走子校验。
5. 提交前务必执行 `git status` 和 `git show --stat`，确认 `src/` 下所有新增和修改的文件均已暂存并 `git push` 到 GitHub。
