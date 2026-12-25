import React, { useState } from 'react'
import {
  BookOpen,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Moon,
  Plus,
  RefreshCw,
  Star,
  Sun,
  Trash2,
  X,
} from 'lucide-react'
import { openExternalSafe, saveDataUrlImage, triggerHaptic } from '../native/bridge'
import { fetchRandomOnlineFact } from '../services/feeds'
import type {
  AcademicPrefs,
  CachedSection,
  ChaoxingData,
  FactItem,
  GitHubRepoItem,
  HistoryEvent,
  NewsItem,
  QuoteItem,
  TimetableData,
} from '../types/app'
import {
  formatDueShort,
  formatMastheadDate,
  formatRelativeTime,
  getNextClassSummary,
  isCourseIgnored,
} from '../utils/format'
import { renderQuotePosterDataUrl } from '../utils/poster'

interface Props {
  dark: boolean
  onToggleTheme: () => void
  quotes: QuoteItem[]
  quoteIndex: number
  onNextQuote: () => void
  onAddQuote: (text: string, author: string, source: string) => void
  onDeleteCustomQuote: (id: string) => void
  news: CachedSection<NewsItem[]> | null
  repos: CachedSection<GitHubRepoItem[]> | null
  history: CachedSection<HistoryEvent[]> | null
  fact: FactItem
  onNextFact: (override?: FactItem) => void
  refreshing: boolean
  onRefreshAll: () => void
  timetable: TimetableData | null
  chaoxing: ChaoxingData | null
  prefs: AcademicPrefs
  termStartDate: string
  onGoAcademics: () => void
  onToast: (msg: string) => void
}

export const TodayView: React.FC<Props> = ({
  dark,
  onToggleTheme,
  quotes,
  quoteIndex,
  onNextQuote,
  onAddQuote,
  onDeleteCustomQuote,
  news,
  repos,
  history,
  fact,
  onNextFact,
  refreshing,
  onRefreshAll,
  timetable,
  chaoxing,
  prefs,
  termStartDate,
  onGoAcademics,
  onToast,
}) => {
  const [addOpen, setAddOpen] = useState(false)
  const [newText, setNewText] = useState('')
  const [newAuthor, setNewAuthor] = useState('')
  const [newSource, setNewSource] = useState('')
  const [onlineFactLoading, setOnlineFactLoading] = useState(false)
  const [savingPoster, setSavingPoster] = useState(false)

  const currentQuote = quotes[quoteIndex % Math.max(1, quotes.length)] || {
    id: 'fallback',
    text: '人类不能承受太多的真实。',
    author: 'T.S. 艾略特',
  }

  const nextClass = getNextClassSummary(timetable?.courses || [], termStartDate)

  const upcomingTasks = [...(chaoxing?.works || []), ...(chaoxing?.exams || [])]
    .filter((t) => !t.done && !prefs.completedTaskIds.includes(t.id))
    .filter((t) => !prefs.hiddenTaskIds.includes(t.id))
    .filter((t) => !isCourseIgnored(prefs.ignoredCourses, t.course))
    .sort((a, b) => (a.dueAt || Number.MAX_SAFE_INTEGER) - (b.dueAt || Number.MAX_SAFE_INTEGER))

  const topDdl = upcomingTasks[0]
  const hasUrgent = upcomingTasks.some((t) => t.urgent || (t.dueAt && t.dueAt - Date.now() <= 24 * 3600000 && t.dueAt > Date.now()))

  const handleCopyQuote = async () => {
    const line = currentQuote.source
      ? `「${currentQuote.text}」—— ${currentQuote.author}《${currentQuote.source}》`
      : `「${currentQuote.text}」—— ${currentQuote.author}`
    try {
      await navigator.clipboard.writeText(line)
      triggerHaptic('light')
      onToast('已复制到剪贴板')
    } catch {
      onToast(line.slice(0, 28) + '…')
    }
  }

  const handleSavePoster = async () => {
    setSavingPoster(true)
    try {
      const dataUrl = renderQuotePosterDataUrl(currentQuote, dark)
      const res = await saveDataUrlImage(dataUrl, `yuandian_quote_${Date.now()}.png`)
      triggerHaptic('medium')
      onToast(res.label)
    } catch (e) {
      onToast(e instanceof Error ? e.message : '保存海报失败')
    } finally {
      setSavingPoster(false)
    }
  }

  const handleSubmitQuote = () => {
    if (!newText.trim()) {
      onToast('请输入句子正文')
      return
    }
    onAddQuote(newText.trim(), newAuthor.trim() || '自录', newSource.trim())
    setNewText('')
    setNewAuthor('')
    setNewSource('')
    setAddOpen(false)
    onToast('已收入句库')
  }

  const handleOnlineFact = async () => {
    setOnlineFactLoading(true)
    try {
      const item = await fetchRandomOnlineFact()
      if (item) {
        onNextFact(item)
        onToast('已获取在线条目')
      } else {
        onNextFact()
        onToast('在线源暂不可达，已切换本地精选')
      }
    } finally {
      setOnlineFactLoading(false)
    }
  }

  return (
    <div>
      <header className="masthead">
        <div className="masthead-brand">
          <svg className="origin-mark" viewBox="0 0 40 40" fill="none" aria-hidden="true">
            <circle cx="20" cy="20" r="13" stroke="currentColor" strokeWidth="2.4" />
            <circle cx="20" cy="20" r="3.6" fill="currentColor" />
            <line x1="20" y1="2" x2="20" y2="5.5" stroke="currentColor" strokeWidth="2" strokeOpacity="0.45" />
            <line x1="20" y1="34.5" x2="20" y2="38" stroke="currentColor" strokeWidth="2" strokeOpacity="0.45" />
            <line x1="2" y1="20" x2="5.5" y2="20" stroke="currentColor" strokeWidth="2" strokeOpacity="0.45" />
            <line x1="34.5" y1="20" x2="38" y2="20" stroke="currentColor" strokeWidth="2" strokeOpacity="0.45" />
          </svg>
          <div>
            <h1 className="masthead-title font-serif">原点</h1>
            <div className="masthead-meta font-mono">{formatMastheadDate()}</div>
          </div>
        </div>
        <div className="masthead-actions">
          <button className="icon-btn" onClick={onRefreshAll} disabled={refreshing} aria-label="刷新今日内容">
            <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
          </button>
          <button className="icon-btn" onClick={onToggleTheme} aria-label="切换纸刊/夜墨">
            {dark ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </div>
      </header>

      {/* Quote Card */}
      <article className="card quote-card">
        <div className="quote-eyebrow font-mono">
          <span>每日摘录 · {String((quoteIndex % Math.max(1, quotes.length)) + 1).padStart(2, '0')} / {String(quotes.length).padStart(2, '0')}</span>
          {currentQuote.custom && <span>自录</span>}
        </div>
        <p className="quote-text font-serif">{currentQuote.text}</p>
        <div className="quote-author">
          — {currentQuote.author}
          {currentQuote.source ? `《${currentQuote.source}》` : ''}
        </div>
        <div className="quote-footer">
          <div className="btn-row">
            <button className="pill-btn compact" onClick={() => { triggerHaptic('light'); onNextQuote() }}>
              换一句
            </button>
            <button className="pill-btn compact" onClick={() => setAddOpen(true)}>
              <Plus size={12} /> 记一句
            </button>
          </div>
          <div className="btn-row">
            {currentQuote.custom && (
              <button
                className="pill-btn compact danger"
                onClick={() => onDeleteCustomQuote(currentQuote.id)}
                aria-label="删除自录句子"
              >
                <Trash2 size={12} />
              </button>
            )}
            <button className="pill-btn compact" onClick={handleCopyQuote} aria-label="复制">
              <Copy size={12} />
            </button>
            <button className="pill-btn compact" onClick={handleSavePoster} disabled={savingPoster}>
              <Download size={12} /> 存图
            </button>
          </div>
        </div>
      </article>

      {/* Two-row restrained Academics Summary Strip */}
      <button className="summary-strip" onClick={onGoAcademics}>
        <div className="summary-row">
          <div className="summary-left">
            <span className="dot" />
            <span className="summary-label">{nextClass.label}</span>
            <span className="summary-val">{nextClass.detail}</span>
          </div>
          <span className="summary-right font-mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
            {nextClass.right} <ChevronRight size={12} />
          </span>
        </div>
        <div className="summary-row">
          <div className="summary-left">
            <span className={`dot${hasUrgent ? ' urgent' : ''}`} />
            <span className="summary-label">待办</span>
            <span className="summary-val">
              {topDdl
                ? `${topDdl.title}${upcomingTasks.length > 1 ? `（共 ${upcomingTasks.length} 项）` : ''}`
                : chaoxing
                  ? '暂无待提交作业或考试'
                  : '尚未同步学习通'}
            </span>
          </div>
          <span className="summary-right font-mono">
            {topDdl ? formatDueShort(topDdl.dueAt, topDdl.dueText) : '查看'}
          </span>
        </div>
      </button>

      {/* Daily 10 Briefs */}
      <section className="section">
        <div className="section-header">
          <span className="section-title">每日十条早闻</span>
          <span className="section-tag font-mono">
            {news ? `${news.sourceLabel} · ${formatRelativeTime(news.updatedAt)}` : '加载中'}
          </span>
        </div>
        <div className="card" style={{ padding: '4px 16px' }}>
          <div className="list-divide">
            {(news?.items || []).map((item, idx) => (
              <button
                key={item.id}
                className="brief-item"
                onClick={() => item.url && openExternalSafe(item.url)}
              >
                <span className="brief-idx font-mono">{String(idx + 1).padStart(2, '0')}</span>
                <div className="brief-body">
                  <div className="brief-title">{item.title}</div>
                  {item.summary && <div className="brief-sub">{item.summary}</div>}
                </div>
                {item.url && <ExternalLink size={12} style={{ marginTop: 4, color: 'var(--ink-muted)', flexShrink: 0 }} />}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Fact + On This Day */}
      <section className="section">
        <div className="dual-grid">
          <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column' }}>
            <div className="mini-card-tag font-mono">你知道吗 · {fact.tag}</div>
            <div className="mini-card-title">{fact.title}</div>
            <div className="mini-card-body" style={{ flex: 1 }}>{fact.body}</div>
            <div className="btn-row" style={{ marginTop: 10 }}>
              <button className="pill-btn compact" onClick={() => onNextFact()}>
                换一条
              </button>
              <button className="pill-btn compact" onClick={handleOnlineFact} disabled={onlineFactLoading}>
                <BookOpen size={11} /> 在线
              </button>
            </div>
          </div>

          <div className="card" style={{ padding: 14 }}>
            <div className="mini-card-tag font-mono">
              历史上的今天 · {history?.sourceLabel || '精选'}
            </div>
            <div className="list-divide">
              {(history?.items || []).slice(0, 3).map((ev, i) => (
                <div key={`${ev.year}_${i}`} style={{ padding: i === 0 ? '2px 0 8px' : '8px 0 2px' }}>
                  <div className="font-mono" style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 600 }}>
                    {ev.year}
                  </div>
                  <div className="mini-card-body" style={{ marginTop: 2 }}>{ev.text}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* GitHub Repos */}
      <section className="section">
        <div className="section-header">
          <span className="section-title">GITHUB 好玩的项目</span>
          <span className="section-tag font-mono">
            {repos ? `${repos.sourceLabel}` : '加载中'}
          </span>
        </div>
        <div className="card" style={{ padding: '4px 16px' }}>
          <div className="list-divide">
            {(repos?.items || []).map((repo) => (
              <button
                key={repo.id}
                className="repo-item"
                style={{ width: '100%', textAlign: 'left' }}
                onClick={() => openExternalSafe(repo.url)}
              >
                <div className="repo-head">
                  <span className="repo-name font-mono">{repo.fullName}</span>
                  <span className="repo-stars font-mono">
                    <Star size={11} /> {repo.stars >= 1000 ? `${(repo.stars / 1000).toFixed(1)}k` : repo.stars}
                  </span>
                </div>
                <div className="repo-desc">{repo.description}</div>
                {repo.language && <div className="repo-lang font-mono">{repo.language}</div>}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Add Quote Sheet */}
      {addOpen && (
        <div className="sheet-backdrop" onClick={() => setAddOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head">
              <div className="sheet-title">记一句摘录</div>
              <button className="icon-btn" onClick={() => setAddOpen(false)} aria-label="关闭">
                <X size={16} />
              </button>
            </div>
            <div className="field">
              <label className="field-label">正文</label>
              <textarea
                className="textarea"
                placeholder="写下或粘贴一句话…"
                value={newText}
                onChange={(e) => setNewText(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="field-label">作者 / 出处</label>
              <input
                className="input"
                placeholder="例如：博尔赫斯"
                value={newAuthor}
                onChange={(e) => setNewAuthor(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="field-label">作品名（可选）</label>
              <input
                className="input"
                placeholder="例如：小径分岔的花园"
                value={newSource}
                onChange={(e) => setNewSource(e.target.value)}
              />
            </div>
            <button
              className="pill-btn primary"
              style={{ width: '100%', padding: '11px 16px', marginTop: 16 }}
              onClick={handleSubmitQuote}
            >
              收入句库
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
