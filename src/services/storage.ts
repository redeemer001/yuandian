import type {
  AcademicPrefs,
  AppSettings,
  CachedSection,
  ChaoxingData,
  DownloadRecord,
  GitHubRepoItem,
  HistoryEvent,
  NewsItem,
  QuoteItem,
  TimetableData,
} from '../types/app'

const KEYS = {
  settings: 'yd_settings_v1',
  customQuotes: 'yd_custom_quotes_v1',
  quoteIdx: 'yd_quote_idx_v1',
  news: 'yd_news_v1',
  repos: 'yd_repos_v1',
  history: 'yd_history_v1',
  timetable: 'yd_timetable_v1',
  chaoxing: 'yd_chaoxing_v1',
  academicPrefs: 'yd_academic_prefs_v1',
  downloads: 'yd_downloads_v1',
} as const

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  termStartDate: '2026-09-07',
  newsFeedUrl: '',
  githubMirrorBase: 'https://api.github.com',
  videoParserUrl: '',
  musicApiUrl: '',
  pixabayApiKey: '',
  unsplashAccessKey: '',
}

export const DEFAULT_PREFS: AcademicPrefs = {
  ignoredCourses: [],
  hiddenTaskIds: [],
  completedTaskIds: [],
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeJson<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // storage quota guard
  }
}

export const loadSettings = (): AppSettings => ({
  ...DEFAULT_SETTINGS,
  ...readJson<Partial<AppSettings>>(KEYS.settings, {}),
})
export const saveSettings = (s: AppSettings) => writeJson(KEYS.settings, s)

export const loadCustomQuotes = (): QuoteItem[] => readJson(KEYS.customQuotes, [])
export const saveCustomQuotes = (q: QuoteItem[]) => writeJson(KEYS.customQuotes, q)

export const loadQuoteIdx = (): number => readJson(KEYS.quoteIdx, 0)
export const saveQuoteIdx = (idx: number) => writeJson(KEYS.quoteIdx, idx)

export const loadCachedNews = (): CachedSection<NewsItem[]> | null => readJson(KEYS.news, null)
export const saveCachedNews = (v: CachedSection<NewsItem[]>) => writeJson(KEYS.news, v)

export const loadCachedRepos = (): CachedSection<GitHubRepoItem[]> | null => readJson(KEYS.repos, null)
export const saveCachedRepos = (v: CachedSection<GitHubRepoItem[]>) => writeJson(KEYS.repos, v)

export const loadCachedHistory = (): CachedSection<HistoryEvent[]> | null => readJson(KEYS.history, null)
export const saveCachedHistory = (v: CachedSection<HistoryEvent[]>) => writeJson(KEYS.history, v)

export const loadTimetable = (): TimetableData | null => readJson(KEYS.timetable, null)
export const saveTimetable = (v: TimetableData | null) => {
  if (v === null) localStorage.removeItem(KEYS.timetable)
  else writeJson(KEYS.timetable, v)
}

export const loadChaoxing = (): ChaoxingData | null => readJson(KEYS.chaoxing, null)
export const saveChaoxing = (v: ChaoxingData | null) => {
  if (v === null) localStorage.removeItem(KEYS.chaoxing)
  else writeJson(KEYS.chaoxing, v)
}

export const loadAcademicPrefs = (): AcademicPrefs => ({
  ...DEFAULT_PREFS,
  ...readJson<Partial<AcademicPrefs>>(KEYS.academicPrefs, {}),
})
export const saveAcademicPrefs = (v: AcademicPrefs) => writeJson(KEYS.academicPrefs, v)

export const loadDownloads = (): DownloadRecord[] => readJson(KEYS.downloads, [])
export const saveDownloads = (v: DownloadRecord[]) => writeJson(KEYS.downloads, v.slice(0, 80))

export function clearAllAppData() {
  Object.values(KEYS).forEach((k) => localStorage.removeItem(k))
}
