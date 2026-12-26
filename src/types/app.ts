export type ThemeMode = 'light' | 'dark' | 'system'
export type TabId = 'today' | 'academics' | 'toolbox' | 'puzzle' | 'settings'

export interface QuoteItem {
  id: string
  text: string
  author: string
  source?: string
  custom?: boolean
}

export type NewsCategory = 'general' | 'ai'

export interface NewsItem {
  id: string
  title: string
  summary?: string
  url?: string
  source: string
  category?: NewsCategory
  publishedAt?: string
}

export interface GitHubRepoItem {
  id: string
  fullName: string
  description: string
  language?: string
  stars: number
  url: string
  topics?: string[]
}

export interface HistoryEvent {
  year: string
  text: string
  url?: string
}

export interface FactItem {
  id: string
  tag: string
  title: string
  body: string
  source?: string
}

export interface CachedSection<T> {
  items: T
  updatedAt: number
  sourceLabel: string
  isOfflineFallback?: boolean
}

// ---------- HAUST EAMS Timetable ----------
export interface TimetableSlot {
  weekday: number // 1=Mon .. 7=Sun
  startPeriod: number
  endPeriod: number
  weeks: string
  room: string
}

export interface TimetableCourse {
  id: string
  name: string
  code?: string
  teacher?: string
  credits?: string
  hours?: string
  weeks?: string
  category?: string
  exam?: string
  slots: TimetableSlot[]
}

export interface EamsExam {
  id: string
  name: string
  batch?: string
  date?: string
  time?: string
  room?: string
  seat?: string
  status?: string
}

export interface TimetableData {
  courses: TimetableCourse[]
  exams: EamsExam[]
  updatedAt: number
  termLabel?: string
  isSample?: boolean
}

// ---------- Chaoxing (Strictly 3 modules: work / exam / progress) ----------
export type ChaoxingTaskKind = 'work' | 'exam'

export interface ChaoxingTask {
  id: string
  kind: ChaoxingTaskKind
  title: string
  course: string
  status: string
  dueText: string
  dueAt: number | null
  url?: string
  urgent?: boolean
  done?: boolean
}

export interface ChaoxingCourseProgress {
  id: string
  key: string
  name: string
  teacher: string
  courseId: string
  classId: string
  cpi: string
  entryUrl: string
  percent: number | null
  completed: number | null
  total: number | null
  updatedAt: number
}

export interface ChaoxingData {
  works: ChaoxingTask[]
  exams: ChaoxingTask[]
  courses: ChaoxingCourseProgress[]
  updatedAt: number
  isSample?: boolean
}

// ---------- Ignore / Hide System ----------
export interface AcademicPrefs {
  ignoredCourses: string[]
  hiddenTaskIds: string[]
  completedTaskIds: string[]
}

// ---------- Toolbox Media ----------
export interface ImageResult {
  id: string
  title: string
  thumbUrl: string
  fullUrl: string
  width: number
  height: number
  source: string
  pageUrl?: string
}

export interface MusicResult {
  id: string
  title: string
  artist: string
  album: string
  coverUrl: string
  audioUrl: string
  durationSec?: number
  source: 'custom' | 'itunes'
  isPreview?: boolean
  referer?: string
}

export interface DownloadRecord {
  id: string
  fileName: string
  category: 'image' | 'video' | 'audio' | 'download'
  size: number
  uri: string
  folder: string
  mimeType: string
  createdAt: number
}

// ---------- App Settings ----------
export interface AppSettings {
  theme: ThemeMode
  termStartDate: string // YYYY-MM-DD (Monday of Week 1)
  newsFeedUrl: string // optional custom RSS or JSON API
  githubMirrorBase: string // optional proxy or default https://api.github.com
  videoParserUrl: string // optional custom parser template with {url}
  musicApiUrl: string // optional custom Meting/music search API
  pixabayApiKey: string // optional Pixabay key
  unsplashAccessKey: string // optional Unsplash key
}
