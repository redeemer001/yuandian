import type { ChaoxingTask, TimetableCourse, TimetableSlot } from '../types/app'

export const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

export const PERIOD_TIMES: Record<number, { start: string; end: string }> = {
  1: { start: '08:00', end: '08:45' },
  2: { start: '08:55', end: '09:40' },
  3: { start: '10:00', end: '10:45' },
  4: { start: '10:55', end: '11:40' },
  5: { start: '14:00', end: '14:45' },
  6: { start: '14:55', end: '15:40' },
  7: { start: '16:00', end: '16:45' },
  8: { start: '16:55', end: '17:40' },
  9: { start: '19:00', end: '19:45' },
  10: { start: '19:55', end: '20:40' },
  11: { start: '20:50', end: '21:35' },
  12: { start: '21:45', end: '22:30' },
}

export function formatMastheadDate(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const wd = WEEKDAYS[(d.getDay() + 6) % 7]
  return `${y}.${m}.${day} · 星期${wd}`
}

export function getTodayWeekday(d = new Date()): number {
  return ((d.getDay() + 6) % 7) + 1 // 1=Mon..7=Sun
}

export function getMMDD(d = new Date()): string {
  return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function getCurrentTeachingWeek(termStartDate: string, now = new Date()): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((termStartDate || '').trim())
  if (!m) return 1
  const start = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0, 0)
  const diffDays = Math.floor((now.getTime() - start.getTime()) / 86400000)
  const wk = Math.floor(diffDays / 7) + 1
  return Math.max(1, Math.min(20, wk))
}

export function slotIncludesWeek(weeksStr: string, week: number): boolean {
  const text = (weeksStr || '').trim()
  if (!text || /全周|每周/.test(text)) return true
  const tokens = text.split(/[,\s，、；;]+/).filter(Boolean)
  for (const raw of tokens) {
    const isOdd = raw.includes('单')
    const isEven = raw.includes('双')
    if (isOdd && week % 2 === 0) continue
    if (isEven && week % 2 === 1) continue
    const rangeMatch = /(\d+)\s*[-~～至到]\s*(\d+)/.exec(raw)
    if (rangeMatch) {
      const a = Number(rangeMatch[1])
      const b = Number(rangeMatch[2])
      if (week >= Math.min(a, b) && week <= Math.max(a, b)) return true
      continue
    }
    const singleMatch = /(\d+)/.exec(raw)
    if (singleMatch && Number(singleMatch[1]) === week) return true
  }
  return false
}

export function getPeriodRangeTime(startPeriod: number, endPeriod: number): { start: string; end: string } {
  const s = PERIOD_TIMES[startPeriod]?.start || `第${startPeriod}节`
  const e = PERIOD_TIMES[endPeriod]?.end || `第${endPeriod}节`
  return { start: s, end: e }
}

export interface DaySlotItem {
  course: TimetableCourse
  slot: TimetableSlot
  startStr: string
  endStr: string
}

export function getClassesForDay(courses: TimetableCourse[], week: number, weekday: number): DaySlotItem[] {
  const items: DaySlotItem[] = []
  for (const course of courses) {
    for (const slot of course.slots) {
      if (slot.weekday === weekday && slotIncludesWeek(slot.weeks, week)) {
        const { start, end } = getPeriodRangeTime(slot.startPeriod, slot.endPeriod)
        items.push({ course, slot, startStr: start, endStr: end })
      }
    }
  }
  return items.sort((a, b) => a.slot.startPeriod - b.slot.startPeriod)
}

export function getNextClassSummary(courses: TimetableCourse[], termStartDate: string): {
  label: string
  detail: string
  right: string
} {
  if (!courses.length) {
    return { label: '课表', detail: '尚未同步课表', right: '去连接' }
  }
  const now = new Date()
  const week = getCurrentTeachingWeek(termStartDate, now)
  const wd = getTodayWeekday(now)
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const today = getClassesForDay(courses, week, wd)

  for (const item of today) {
    const [eh, em] = item.endStr.split(':').map(Number)
    if (!Number.isNaN(eh) && eh * 60 + (em || 0) > nowMin) {
      const [sh, sm] = item.startStr.split(':').map(Number)
      const ongoing = !Number.isNaN(sh) && sh * 60 + (sm || 0) <= nowMin
      return {
        label: ongoing ? '上课' : '下节',
        detail: `${item.course.name}${item.slot.room ? ` · ${item.slot.room}` : ''}`,
        right: ongoing ? '进行中' : item.startStr,
      }
    }
  }
  if (today.length > 0) {
    return { label: '今日', detail: `今日 ${today.length} 节课已结束`, right: `第${week}周` }
  }
  return { label: '今日', detail: '今日无课', right: `第${week}周` }
}

// Fuzzy course matching ported from StudyController.swift
export function normalizeCourseKey(name: string): string {
  const s = (name || '')
    .toLowerCase()
    .replace(/[\s\-_()（）《》〈〉·.,，。:：;；/\\]+/g, '')
  return s.trim()
}

export function courseMatches(ignoredRaw: string, candidateRaw: string): boolean {
  const a = normalizeCourseKey(ignoredRaw)
  const b = normalizeCourseKey(candidateRaw)
  if (!a || !b) return false
  if (a === b) return true
  const rawA = (ignoredRaw || '').trim().toLowerCase()
  const rawB = (candidateRaw || '').trim().toLowerCase()
  if ((rawA.endsWith('...') || rawA.endsWith('…')) && b.startsWith(a)) return true
  if ((rawB.endsWith('...') || rawB.endsWith('…')) && a.startsWith(b)) return true
  if (a.length >= 4 && b.includes(a)) return true
  if (b.length >= 4 && a.includes(b)) return true
  return false
}

export function isCourseIgnored(ignoredCourses: string[], courseName: string): boolean {
  return ignoredCourses.some((ig) => courseMatches(ig, courseName))
}

export function blocksAutoRenewalForExams(exams: ChaoxingTask[]): boolean {
  const now = Date.now()
  return exams.some((ex) => {
    if (ex.done || !ex.dueAt) return false
    const diff = ex.dueAt - now
    // Within 30 minutes before exam or up to 3 hours after start
    return diff <= 30 * 60 * 1000 && diff >= -3 * 3600 * 1000
  })
}

export function formatRelativeTime(ts?: number): string {
  if (!ts) return '未同步'
  const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000))
  if (diff < 60) return '刚刚'
  if (diff < 3600) return `${Math.floor(diff / 60)} 分钟前`
  if (diff < 86400) return `${Math.floor(diff / 3600)} 小时前`
  const d = new Date(ts)
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

export function formatDueShort(dueAt: number | null, fallback: string): string {
  if (!dueAt) return fallback || '未注明截止'
  const diff = dueAt - Date.now()
  if (diff <= 0) return '已过截止'
  const h = Math.floor(diff / 3600000)
  if (h < 1) return `${Math.max(1, Math.floor(diff / 60000))} 分钟后`
  if (h < 24) return `${h} 小时后`
  const d = Math.floor(h / 24)
  return `${d} 天后`
}

export function safeFileBase(name: string): string {
  return (name || 'yuandian').replace(/[\\/:*?"<>|\r\n\t]+/g, '_').slice(0, 60).trim() || 'yuandian'
}
