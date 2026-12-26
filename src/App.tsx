import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, Compass, Gamepad2, SlidersHorizontal, Wrench } from 'lucide-react'
import { AcademicsView } from './components/AcademicsView'
import { IgnoreModal } from './components/IgnoreModal'
import { SettingsView } from './components/SettingsView'
import { TodayView } from './components/TodayView'
import { ToolboxView } from './components/ToolboxView'
import { PuzzleHall } from './games'
import { BUILTIN_FACTS } from './data/facts'
import { BUILTIN_QUOTES } from './data/quotes'
import { syncSystemAppearance, triggerHaptic } from './native/bridge'
import {
  fetchDailyNews,
  fetchTodayHistory,
  fetchTrendingRepos,
  getDailyBuiltinFact,
} from './services/feeds'
import {
  clearAllAppData,
  DEFAULT_PREFS,
  DEFAULT_SETTINGS,
  loadAcademicPrefs,
  loadCachedHistory,
  loadCachedNews,
  loadCachedRepos,
  loadChaoxing,
  loadCustomQuotes,
  loadDownloads,
  loadQuoteIdx,
  loadSettings,
  loadTimetable,
  saveAcademicPrefs,
  saveCachedHistory,
  saveCachedNews,
  saveCachedRepos,
  saveChaoxing,
  saveCustomQuotes,
  saveDownloads,
  saveQuoteIdx,
  saveSettings,
  saveTimetable,
} from './services/storage'
import type {
  AcademicPrefs,
  AppSettings,
  CachedSection,
  ChaoxingData,
  DownloadRecord,
  FactItem,
  GitHubRepoItem,
  HistoryEvent,
  NewsItem,
  QuoteItem,
  TabId,
  TimetableData,
} from './types/app'

interface ToastState {
  msg: string
  undo?: () => void
}

export const App: React.FC = () => {
  const [tab, setTab] = useState<TabId>('today')
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings())
  const [customQuotes, setCustomQuotes] = useState<QuoteItem[]>(() => loadCustomQuotes())
  const [quoteIndex, setQuoteIndex] = useState<number>(() => loadQuoteIdx())
  const [news, setNews] = useState<CachedSection<NewsItem[]> | null>(() => loadCachedNews())
  const [repos, setRepos] = useState<CachedSection<GitHubRepoItem[]> | null>(() => loadCachedRepos())
  const [history, setHistory] = useState<CachedSection<HistoryEvent[]> | null>(() => loadCachedHistory())
  const [factOffset, setFactOffset] = useState(0)
  const [overrideFact, setOverrideFact] = useState<FactItem | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const [timetable, setTimetable] = useState<TimetableData | null>(() => loadTimetable())
  const [chaoxing, setChaoxing] = useState<ChaoxingData | null>(() => loadChaoxing())
  const [prefs, setPrefs] = useState<AcademicPrefs>(() => loadAcademicPrefs())
  const [downloads, setDownloads] = useState<DownloadRecord[]>(() => loadDownloads())
  const [ignoreModalOpen, setIgnoreModalOpen] = useState(false)

  const [toast, setToast] = useState<ToastState | null>(null)
  const toastTimer = useRef<number | null>(null)

  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
  )

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const resolvedDark = settings.theme === 'dark' || (settings.theme === 'system' && systemDark)

  useEffect(() => {
    void syncSystemAppearance(resolvedDark, settings.theme)
  }, [resolvedDark, settings.theme])

  const showToast = useCallback((msg: string, undo?: () => void) => {
    setToast({ msg, undo })
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), undo ? 4600 : 2800)
  }, [])

  const refreshFeeds = useCallback(async (activeSettings: AppSettings) => {
    setRefreshing(true)
    try {
      const [n, r, h] = await Promise.all([
        fetchDailyNews(activeSettings),
        fetchTrendingRepos(activeSettings),
        fetchTodayHistory(),
      ])
      setNews(n); saveCachedNews(n)
      setRepos(r); saveCachedRepos(r)
      setHistory(h); saveCachedHistory(h)
    } finally {
      setRefreshing(false)
    }
  }, [])

  // Auto-fetch once on launch if stale (> 3 hours) or missing
  useEffect(() => {
    const stale = !news || Date.now() - news.updatedAt > 3 * 3600 * 1000
    if (stale) void refreshFeeds(settings)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const allQuotes = useMemo(() => [...customQuotes, ...BUILTIN_QUOTES], [customQuotes])
  const currentFact = overrideFact || getDailyBuiltinFact(factOffset)

  const handleUpdateSettings = (patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch }
      saveSettings(next)
      return next
    })
  }

  const handleToggleTheme = () => {
    triggerHaptic('light')
    handleUpdateSettings({ theme: resolvedDark ? 'light' : 'dark' })
  }

  const handleNextQuote = () => {
    setQuoteIndex((prev) => {
      const next = (prev + 1) % Math.max(1, allQuotes.length)
      saveQuoteIdx(next)
      return next
    })
  }

  const handleAddQuote = (text: string, author: string, source: string) => {
    const item: QuoteItem = {
      id: `cq_${Date.now()}`,
      text,
      author,
      source: source || undefined,
      custom: true,
    }
    const next = [item, ...customQuotes]
    setCustomQuotes(next)
    saveCustomQuotes(next)
    setQuoteIndex(0)
    saveQuoteIdx(0)
  }

  const handleDeleteCustomQuote = (id: string) => {
    const next = customQuotes.filter((q) => q.id !== id)
    setCustomQuotes(next)
    saveCustomQuotes(next)
    setQuoteIndex(0)
    saveQuoteIdx(0)
    showToast('已删除自录句子')
  }

  const handleSetTimetable = (t: TimetableData | null) => {
    setTimetable(t)
    saveTimetable(t)
  }

  const handleSetChaoxing = (c: ChaoxingData | null) => {
    setChaoxing(c)
    saveChaoxing(c)
  }

  const updatePrefs = (next: AcademicPrefs) => {
    setPrefs(next)
    saveAcademicPrefs(next)
  }

  const handleHideTask = (taskId: string, label: string) => {
    if (prefs.hiddenTaskIds.includes(taskId)) return
    const prev = prefs
    updatePrefs({ ...prefs, hiddenTaskIds: [...prefs.hiddenTaskIds, taskId] })
    triggerHaptic('light')
    showToast(`已隐藏「${label.slice(0, 14)}${label.length > 14 ? '…' : ''}」`, () => updatePrefs(prev))
  }

  const handleIgnoreCourse = (courseName: string) => {
    if (prefs.ignoredCourses.includes(courseName)) return
    const prev = prefs
    updatePrefs({ ...prefs, ignoredCourses: [...prefs.ignoredCourses, courseName] })
    triggerHaptic('light')
    showToast(`已忽略课程「${courseName.slice(0, 12)}」`, () => updatePrefs(prev))
  }

  const handleToggleComplete = (taskId: string) => {
    const exists = prefs.completedTaskIds.includes(taskId)
    const next = exists
      ? prefs.completedTaskIds.filter((x) => x !== taskId)
      : [...prefs.completedTaskIds, taskId]
    updatePrefs({ ...prefs, completedTaskIds: next })
    triggerHaptic('light')
  }

  const handleAddDownload = (rec: DownloadRecord) => {
    setDownloads((prev) => {
      const next = [rec, ...prev].slice(0, 80)
      saveDownloads(next)
      return next
    })
  }

  const handleResetAll = () => {
    clearAllAppData()
    setSettings(DEFAULT_SETTINGS)
    setCustomQuotes([])
    setQuoteIndex(0)
    setTimetable(null)
    setChaoxing(null)
    setPrefs(DEFAULT_PREFS)
    setDownloads([])
    setNews(null)
    setRepos(null)
    setHistory(null)
    showToast('已清空全部本地数据')
  }

  return (
    <div className="app-shell">
      <main className="page-scroll">
        {tab === 'today' && (
          <TodayView
            dark={resolvedDark}
            onToggleTheme={handleToggleTheme}
            quotes={allQuotes}
            quoteIndex={quoteIndex}
            onNextQuote={handleNextQuote}
            onAddQuote={handleAddQuote}
            onDeleteCustomQuote={handleDeleteCustomQuote}
            news={news}
            repos={repos}
            history={history}
            fact={currentFact}
            onNextFact={(ov) => {
              if (ov) setOverrideFact(ov)
              else {
                setOverrideFact(null)
                setFactOffset((o) => (o + 1) % BUILTIN_FACTS.length)
              }
            }}
            refreshing={refreshing}
            onRefreshAll={() => void refreshFeeds(settings)}
            timetable={timetable}
            chaoxing={chaoxing}
            prefs={prefs}
            termStartDate={settings.termStartDate}
            onGoAcademics={() => setTab('academics')}
            onToast={(m) => showToast(m)}
          />
        )}

        {tab === 'academics' && (
          <AcademicsView
            timetable={timetable}
            onSetTimetable={handleSetTimetable}
            chaoxing={chaoxing}
            onSetChaoxing={handleSetChaoxing}
            prefs={prefs}
            onHideTask={handleHideTask}
            onIgnoreCourse={handleIgnoreCourse}
            onToggleComplete={handleToggleComplete}
            onOpenIgnoreModal={() => setIgnoreModalOpen(true)}
            termStartDate={settings.termStartDate}
            onToast={(m) => showToast(m)}
          />
        )}

        {tab === 'toolbox' && (
          <ToolboxView
            settings={settings}
            dark={resolvedDark}
            downloads={downloads}
            onAddDownload={handleAddDownload}
            onToast={(m) => showToast(m)}
          />
        )}

        {tab === 'puzzle' && <PuzzleHall />}

        {tab === 'settings' && (
          <SettingsView
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            prefs={prefs}
            onOpenIgnoreModal={() => setIgnoreModalOpen(true)}
            timetable={timetable}
            onSetTimetable={handleSetTimetable}
            onResetAll={handleResetAll}
            onToast={(m) => showToast(m)}
          />
        )}
      </main>

      <nav className="bottom-nav" aria-label="主导航">
        {([
          ['today', '今日', Compass],
          ['academics', '课业', BookOpen],
          ['toolbox', '工具箱', Wrench],
          ['puzzle', '益智', Gamepad2],
          ['settings', '设置', SlidersHorizontal],
        ] as Array<[TabId, string, React.FC<{ size?: number }>]>).map(([id, label, Icon]) => (
          <button
            key={id}
            className={`nav-item${tab === id ? ' active' : ''}`}
            onClick={() => { triggerHaptic('light'); setTab(id) }}
          >
            <Icon size={18} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <IgnoreModal
        open={ignoreModalOpen}
        prefs={prefs}
        chaoxing={chaoxing}
        onClose={() => setIgnoreModalOpen(false)}
        onUnignoreCourse={(name) => {
          updatePrefs({ ...prefs, ignoredCourses: prefs.ignoredCourses.filter((c) => c !== name) })
          showToast(`已恢复课程「${name}」`)
        }}
        onUnhideTask={(id) => {
          updatePrefs({ ...prefs, hiddenTaskIds: prefs.hiddenTaskIds.filter((x) => x !== id) })
          showToast('已恢复该任务')
        }}
        onRestoreAll={() => {
          updatePrefs({ ...prefs, ignoredCourses: [], hiddenTaskIds: [] })
          setIgnoreModalOpen(false)
          showToast('已全部恢复显示')
        }}
      />

      {toast && (
        <div className="toast" role="status">
          <span>{toast.msg}</span>
          {toast.undo && (
            <button
              className="toast-undo"
              onClick={() => {
                toast.undo?.()
                setToast(null)
              }}
            >
              撤销
            </button>
          )}
        </div>
      )}
    </div>
  )
}
