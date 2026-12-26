import React, { useState } from 'react'
import {
  BookOpen,
  Copy,
  Download,
  ExternalLink,
  Moon,
  Plus,
  RefreshCw,
  Sun,
  Trash2,
  X,
} from 'lucide-react'
import { openExternalSafe, saveDataUrlImage, triggerHaptic } from '../native/bridge'
import { fetchRandomOnlineFact } from '../services/feeds'
import type {
  CachedSection,
  FactItem,
  HistoryEvent,
  NewsCategory,
  NewsItem,
  QuoteItem,
} from '../types/app'
import { formatMastheadDate, formatRelativeTime } from '../utils/format'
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
  newsCategory: NewsCategory
  onChangeNewsCategory: (cat: NewsCategory) => void
  history: CachedSection<HistoryEvent[]> | null
  fact: FactItem
  onNextFact: (override?: FactItem) => void
  refreshing: boolean
  onRefreshAll: () => void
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
  newsCategory,
  onChangeNewsCategory,
  history,
  fact,
  onNextFact,
  refreshing,
  onRefreshAll,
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

      {/* Daily 10 Briefs */}
      <section className="section">
        <div className="section-header">
          <span className="section-title">每日十条早闻</span>
          <span className="section-tag font-mono">
            {news ? `${news.sourceLabel} · ${formatRelativeTime(news.updatedAt)}` : '加载中'}
          </span>
        </div>
        <div className="segmented" style={{ marginBottom: 10 }}>
          <button
            className={`seg-item${newsCategory === 'general' ? ' active' : ''}`}
            onClick={() => onChangeNewsCategory('general')}
          >
            综合
          </button>
          <button
            className={`seg-item${newsCategory === 'ai' ? ' active' : ''}`}
            onClick={() => onChangeNewsCategory('ai')}
          >
            AI
          </button>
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
