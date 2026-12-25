import React, { useMemo, useState } from 'react'
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  EyeOff,
  LogIn,
  RefreshCw,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { SAMPLE_CHAOXING, SAMPLE_TIMETABLE } from '../data/sampleData'
import { isNativeAndroid, openExternalSafe, triggerHaptic } from '../native/bridge'
import { launchChaoxingApp, openChaoxingLogin, syncChaoxing } from '../services/chaoxing'
import { openHaustLogin, syncHaustTimetable } from '../services/eams'
import type {
  AcademicPrefs,
  ChaoxingData,
  TimetableCourse,
  TimetableData,
  TimetableSlot,
} from '../types/app'
import {
  blocksAutoRenewalForExams,
  formatDueShort,
  formatRelativeTime,
  getClassesForDay,
  getCurrentTeachingWeek,
  getPeriodRangeTime,
  getTodayWeekday,
  isCourseIgnored,
  slotIncludesWeek,
  WEEKDAYS,
} from '../utils/format'

interface Props {
  timetable: TimetableData | null
  onSetTimetable: (t: TimetableData | null) => void
  chaoxing: ChaoxingData | null
  onSetChaoxing: (c: ChaoxingData | null) => void
  prefs: AcademicPrefs
  onHideTask: (taskId: string, label: string) => void
  onIgnoreCourse: (courseName: string) => void
  onToggleComplete: (taskId: string) => void
  onOpenIgnoreModal: () => void
  termStartDate: string
  onToast: (msg: string) => void
}

export const AcademicsView: React.FC<Props> = ({
  timetable,
  onSetTimetable,
  chaoxing,
  onSetChaoxing,
  prefs,
  onHideTask,
  onIgnoreCourse,
  onToggleComplete,
  onOpenIgnoreModal,
  termStartDate,
  onToast,
}) => {
  const [subTab, setSubTab] = useState<'timetable' | 'chaoxing'>('timetable')
  const [viewMode, setViewMode] = useState<'day' | 'week'>('day')
  const [selectedWeek, setSelectedWeek] = useState(() => getCurrentTeachingWeek(termStartDate))
  const [selectedDay, setSelectedDay] = useState(() => getTodayWeekday())
  const [examOpen, setExamOpen] = useState(false)
  const [syncingEams, setSyncingEams] = useState(false)
  const [syncingCx, setSyncingCx] = useState(false)
  const [cxSection, setCxSection] = useState<'work' | 'exam' | 'progress'>('work')
  const [selectedSlot, setSelectedSlot] = useState<{ course: TimetableCourse; slot: TimetableSlot } | null>(null)

  const todayWeek = getCurrentTeachingWeek(termStartDate)
  const todayWd = getTodayWeekday()
  const ignoredCount = prefs.ignoredCourses.length + prefs.hiddenTaskIds.length

  const dayClasses = useMemo(
    () => getClassesForDay(timetable?.courses || [], selectedWeek, selectedDay),
    [timetable, selectedWeek, selectedDay]
  )

  const weekBlocks = useMemo(() => {
    const out: Array<{ course: TimetableCourse; slot: TimetableSlot }> = []
    for (const c of timetable?.courses || []) {
      for (const s of c.slots) {
        if (slotIncludesWeek(s.weeks, selectedWeek)) {
          out.push({ course: c, slot: s })
        }
      }
    }
    return out
  }, [timetable, selectedWeek])

  const filteredWorks = useMemo(
    () =>
      (chaoxing?.works || []).filter(
        (t) => !prefs.hiddenTaskIds.includes(t.id) && !isCourseIgnored(prefs.ignoredCourses, t.course)
      ),
    [chaoxing, prefs]
  )

  const filteredExams = useMemo(
    () =>
      (chaoxing?.exams || []).filter(
        (t) => !prefs.hiddenTaskIds.includes(t.id) && !isCourseIgnored(prefs.ignoredCourses, t.course)
      ),
    [chaoxing, prefs]
  )

  const filteredCourses = useMemo(
    () =>
      (chaoxing?.courses || []).filter(
        (c) => !isCourseIgnored(prefs.ignoredCourses, c.name)
      ),
    [chaoxing, prefs]
  )

  const examPaused = blocksAutoRenewalForExams(chaoxing?.exams || [])

  const handleConnectEams = async () => {
    try {
      await openHaustLogin()
      onToast('登录后点击右上角「完成」，再点「同步课表」')
    } catch (e) {
      onToast(e instanceof Error ? e.message : '打开教务失败')
    }
  }

  const handleSyncEams = async () => {
    setSyncingEams(true)
    try {
      const data = await syncHaustTimetable()
      onSetTimetable(data)
      triggerHaptic('medium')
      onToast(`已同步 ${data.courses.length} 门课程、${data.exams.length} 场考试`)
    } catch (e) {
      const msg = e instanceof Error ? e.message : '同步失败'
      if (msg === 'NEED_LOGIN') {
        onToast('教务会话已过期，请先点击「连接教务」登录')
        if (isNativeAndroid) void openHaustLogin()
      } else {
        onToast(msg)
      }
    } finally {
      setSyncingEams(false)
    }
  }

  const handleConnectCx = async () => {
    try {
      await openChaoxingLogin()
      onToast('登录后点击右上角「完成」，再点「同步」')
    } catch (e) {
      onToast(e instanceof Error ? e.message : '打开学习通失败')
    }
  }

  const handleSyncCx = async () => {
    setSyncingCx(true)
    try {
      const data = await syncChaoxing()
      onSetChaoxing(data)
      triggerHaptic('medium')
      onToast(`已同步作业 ${data.works.length} · 考试 ${data.exams.length} · 课程 ${data.courses.length}`)
    } catch (e) {
      const msg = e instanceof Error ? e.message : '同步失败'
      if (msg === 'NEED_LOGIN') {
        onToast('学习通会话已过期，请先点击「登录」')
        if (isNativeAndroid) void openChaoxingLogin()
      } else {
        onToast(msg)
      }
    } finally {
      setSyncingCx(false)
    }
  }

  const handleLaunchCx = async () => {
    const ok = await launchChaoxingApp()
    if (!ok) onToast('未检测到学习通 App 或当前为浏览器预览')
  }

  return (
    <div>
      <header className="masthead">
        <div>
          <h1 className="masthead-title font-serif">课业</h1>
          <div className="masthead-meta font-mono">
            {subTab === 'timetable'
              ? `当前第 ${todayWeek} 周 · ${timetable ? formatRelativeTime(timetable.updatedAt) : '未同步'}`
              : `学习通（作业 / 考试 / 进度）· ${chaoxing ? formatRelativeTime(chaoxing.updatedAt) : '未同步'}`}
          </div>
        </div>
        <button className="pill-btn compact" onClick={onOpenIgnoreModal}>
          <SlidersHorizontal size={12} /> 已隐藏 {ignoredCount > 0 ? `(${ignoredCount})` : ''}
        </button>
      </header>

      <div className="segmented">
        <button
          className={`seg-item${subTab === 'timetable' ? ' active' : ''}`}
          onClick={() => setSubTab('timetable')}
        >
          课表
        </button>
        <button
          className={`seg-item${subTab === 'chaoxing' ? ' active' : ''}`}
          onClick={() => setSubTab('chaoxing')}
        >
          学习通
        </button>
      </div>

      {/* ---------- TIMETABLE ---------- */}
      {subTab === 'timetable' && (
        <div style={{ marginTop: 12 }}>
          <div className="btn-row" style={{ justifyContent: 'space-between' }}>
            <div className="btn-row">
              <button className="pill-btn compact" onClick={handleConnectEams}>
                <LogIn size={12} /> 连接教务
              </button>
              <button className="pill-btn compact primary" onClick={handleSyncEams} disabled={syncingEams}>
                <RefreshCw size={12} className={syncingEams ? 'spin' : ''} /> 同步课表
              </button>
              {!timetable && (
                <button className="pill-btn compact" onClick={() => onSetTimetable(SAMPLE_TIMETABLE)}>
                  示例
                </button>
              )}
            </div>
            <div className="btn-row">
              <button
                className={`pill-btn compact${viewMode === 'day' ? ' accent' : ''}`}
                onClick={() => setViewMode('day')}
              >
                日
              </button>
              <button
                className={`pill-btn compact${viewMode === 'week' ? ' accent' : ''}`}
                onClick={() => setViewMode('week')}
              >
                周
              </button>
            </div>
          </div>

          {timetable?.isSample && (
            <div className="section-tag" style={{ marginTop: 8 }}>
              当前展示为示例课表，连接教务后自动覆盖。
            </div>
          )}

          <div className="week-bar">
            <div className="week-stepper">
              <button
                className="icon-btn"
                style={{ width: 28, height: 28 }}
                onClick={() => setSelectedWeek((w) => Math.max(1, w - 1))}
              >
                <ChevronLeft size={14} />
              </button>
              <span className="week-label font-mono">第 {selectedWeek} 周</span>
              <button
                className="icon-btn"
                style={{ width: 28, height: 28 }}
                onClick={() => setSelectedWeek((w) => Math.min(20, w + 1))}
              >
                <ChevronRight size={14} />
              </button>
            </div>
            {selectedWeek !== todayWeek && (
              <button className="pill-btn compact" onClick={() => { setSelectedWeek(todayWeek); setSelectedDay(todayWd) }}>
                回到本周
              </button>
            )}
          </div>

          {viewMode === 'day' ? (
            <>
              <div className="day-strip">
                {WEEKDAYS.map((wd, idx) => {
                  const num = idx + 1
                  const has = getClassesForDay(timetable?.courses || [], selectedWeek, num).length > 0
                  return (
                    <button
                      key={wd}
                      className={`day-cell${selectedDay === num ? ' active' : ''}${has ? ' has-class' : ''}`}
                      onClick={() => setSelectedDay(num)}
                    >
                      <span>周{wd}</span>
                    </button>
                  )
                })}
              </div>

              {dayClasses.length === 0 ? (
                <div className="card empty-state">
                  {timetable ? `第 ${selectedWeek} 周周${WEEKDAYS[selectedDay - 1]}无课程安排。` : '尚未同步课表。连接河科大教务或加载「示例」预览布局。'}
                </div>
              ) : (
                dayClasses.map((item, i) => (
                  <button
                    key={`${item.course.id}_${i}`}
                    className="slot-card"
                    onClick={() => setSelectedSlot({ course: item.course, slot: item.slot })}
                  >
                    <div className="slot-time font-mono">
                      <div>{item.startStr}</div>
                      <div style={{ opacity: 0.65 }}>{item.endStr}</div>
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="slot-name">{item.course.name}</div>
                      <div className="slot-meta">
                        {item.slot.room || '未标教室'} · 第 {item.slot.startPeriod}-{item.slot.endPeriod} 节
                        {item.course.teacher ? ` · ${item.course.teacher}` : ''}
                      </div>
                    </div>
                  </button>
                ))
              )}
            </>
          ) : (
            <div className="week-grid-wrap">
              <div className="week-grid">
                <div className="wg-head" />
                {WEEKDAYS.map((wd, idx) => (
                  <div
                    key={wd}
                    className={`wg-head${selectedWeek === todayWeek && idx + 1 === todayWd ? ' today' : ''}`}
                  >
                    周{wd}
                  </div>
                ))}
                {Array.from({ length: 10 }, (_, row) => {
                  const p = row + 1
                  return (
                    <React.Fragment key={p}>
                      <div className="wg-period font-mono" style={{ gridColumn: 1, gridRow: p + 1 }}>
                        {p}
                      </div>
                      {Array.from({ length: 7 }, (_, col) => (
                        <div key={col} className="wg-bg" style={{ gridColumn: col + 2, gridRow: p + 1 }} />
                      ))}
                    </React.Fragment>
                  )
                })}
                {weekBlocks.map((b, idx) => {
                  const rStart = Math.max(1, Math.min(10, b.slot.startPeriod))
                  const rEnd = Math.max(rStart, Math.min(10, b.slot.endPeriod))
                  return (
                    <button
                      key={`${b.course.id}_${idx}`}
                      className="wg-block"
                      style={{
                        gridColumn: b.slot.weekday + 1,
                        gridRow: `${rStart + 1} / ${rEnd + 2}`,
                      }}
                      onClick={() => setSelectedSlot(b)}
                    >
                      <span className="wg-block-name">{b.course.name}</span>
                      {b.slot.room && <span className="wg-block-room">{b.slot.room}</span>}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* Collapsible Exam Table */}
          <div className="section">
            <button className="collapse-head" onClick={() => setExamOpen((v) => !v)}>
              <span>考试安排（{timetable?.exams.length || 0}）</span>
              {examOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>
            {examOpen && (
              <div className="collapse-body">
                {(timetable?.exams || []).length === 0 ? (
                  <div className="card empty-state">暂无考试安排数据</div>
                ) : (
                  timetable!.exams.map((ex) => (
                    <div key={ex.id} className="exam-row">
                      <div className="task-title">{ex.name}</div>
                      <div className="task-course font-mono">
                        {ex.date || '待定'} {ex.time || ''} · {ex.room || '未标考场'}
                        {ex.seat ? ` · 座号 ${ex.seat}` : ''}
                      </div>
                      {(ex.batch || ex.status) && (
                        <div style={{ marginTop: 6 }} className="btn-row">
                          {ex.batch && <span className="badge">{ex.batch}</span>}
                          {ex.status && <span className="badge ok">{ex.status}</span>}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------- CHAOXING (STRICTLY 3 MODULES: WORK / EXAM / PROGRESS) ---------- */}
      {subTab === 'chaoxing' && (
        <div style={{ marginTop: 12 }}>
          {examPaused && (
            <div className="warn-banner">
              检测到临近或正在进行的考试，已暂停后台自动续期，以免影响正常作答。
            </div>
          )}

          <div className="btn-row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
            <div className="btn-row">
              <button className="pill-btn compact" onClick={handleConnectCx}>
                <LogIn size={12} /> 登录
              </button>
              <button className="pill-btn compact primary" onClick={handleSyncCx} disabled={syncingCx}>
                <RefreshCw size={12} className={syncingCx ? 'spin' : ''} /> 同步
              </button>
              {!chaoxing && (
                <button className="pill-btn compact" onClick={() => onSetChaoxing(SAMPLE_CHAOXING)}>
                  示例
                </button>
              )}
            </div>
            <button className="pill-btn compact" onClick={handleLaunchCx}>
              打开学习通
            </button>
          </div>

          <div className="segmented" style={{ marginBottom: 12 }}>
            <button className={`seg-item${cxSection === 'work' ? ' active' : ''}`} onClick={() => setCxSection('work')}>
              作业 ({filteredWorks.length})
            </button>
            <button className={`seg-item${cxSection === 'exam' ? ' active' : ''}`} onClick={() => setCxSection('exam')}>
              考试 ({filteredExams.length})
            </button>
            <button className={`seg-item${cxSection === 'progress' ? ' active' : ''}`} onClick={() => setCxSection('progress')}>
              课程进度 ({filteredCourses.length})
            </button>
          </div>

          {chaoxing?.isSample && (
            <div className="section-tag" style={{ marginBottom: 8 }}>
              当前展示为示例数据，登录后点「同步」拉取真实记录。
            </div>
          )}

          {(cxSection === 'work' || cxSection === 'exam') && (
            <div>
              {(cxSection === 'work' ? filteredWorks : filteredExams).length === 0 ? (
                <div className="card empty-state">
                  {chaoxing
                    ? `当前列表为空（如有不想显示的条目，可点「已隐藏」查看恢复）。`
                    : '尚未同步学习通。点击「登录」→「同步」即可仅拉取作业、考试与课程进度。'}
                </div>
              ) : (
                (cxSection === 'work' ? filteredWorks : filteredExams).map((t) => {
                  const localDone = t.done || prefs.completedTaskIds.includes(t.id)
                  return (
                    <div key={t.id} className={`task-card${localDone ? ' done' : ''}`}>
                      <div className="task-top">
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="task-title">{t.title}</div>
                          {t.course && <div className="task-course">{t.course}</div>}
                        </div>
                        <button
                          className="icon-btn"
                          style={{ width: 28, height: 28 }}
                          onClick={() => onToggleComplete(t.id)}
                          aria-label="标记完成"
                        >
                          <Check size={13} />
                        </button>
                      </div>
                      <div className="task-meta">
                        <div className="btn-row">
                          <span className={`badge${!localDone && t.urgent ? ' urgent' : ''}${localDone ? ' ok' : ''}`}>
                            {localDone ? '已完成' : t.status}
                          </span>
                          <span className="section-tag font-mono">{formatDueShort(t.dueAt, t.dueText)}</span>
                        </div>
                        <div className="btn-row">
                          {t.url && (
                            <button className="pill-btn compact" onClick={() => openExternalSafe(t.url!)}>
                              <ExternalLink size={11} />
                            </button>
                          )}
                          <button className="pill-btn compact" onClick={() => onHideTask(t.id, t.title)}>
                            <EyeOff size={11} /> 隐藏
                          </button>
                          {t.course && (
                            <button className="pill-btn compact" onClick={() => onIgnoreCourse(t.course)}>
                              忽略课程
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          )}

          {cxSection === 'progress' && (
            <div>
              {filteredCourses.length === 0 ? (
                <div className="card empty-state">暂无课程进度数据</div>
              ) : (
                filteredCourses.map((c) => (
                  <div key={c.id} className="task-card">
                    <div className="task-top">
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="task-title">{c.name}</div>
                        <div className="task-course">{c.teacher || '未知教师'}</div>
                      </div>
                      <span className="font-mono" style={{ fontSize: 13, fontWeight: 600 }}>
                        {c.percent !== null ? `${c.percent}%` : '—'}
                      </span>
                    </div>
                    <div className="progress-track">
                      <div className="progress-fill" style={{ width: `${c.percent ?? 0}%` }} />
                    </div>
                    <div className="task-meta">
                      <span className="section-tag font-mono">
                        {c.completed !== null && c.total !== null ? `任务点 ${c.completed} / ${c.total}` : '点击同步更新进度'}
                      </span>
                      <div className="btn-row">
                        {c.entryUrl && (
                          <button className="pill-btn compact" onClick={() => openExternalSafe(c.entryUrl)}>
                            打开
                          </button>
                        )}
                        <button className="pill-btn compact" onClick={() => onIgnoreCourse(c.name)}>
                          <EyeOff size={11} /> 忽略课程
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Course Slot Detail Sheet */}
      {selectedSlot && (
        <div className="sheet-backdrop" onClick={() => setSelectedSlot(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head">
              <div className="sheet-title">{selectedSlot.course.name}</div>
              <button className="icon-btn" onClick={() => setSelectedSlot(null)} aria-label="关闭">
                <X size={16} />
              </button>
            </div>
            <div className="list-divide">
              <div className="setting-row">
                <span className="setting-desc">时间</span>
                <span className="setting-title font-mono">
                  周{WEEKDAYS[selectedSlot.slot.weekday - 1]} 第 {selectedSlot.slot.startPeriod}-{selectedSlot.slot.endPeriod} 节（{getPeriodRangeTime(selectedSlot.slot.startPeriod, selectedSlot.slot.endPeriod).start}-{getPeriodRangeTime(selectedSlot.slot.startPeriod, selectedSlot.slot.endPeriod).end}）
                </span>
              </div>
              <div className="setting-row">
                <span className="setting-desc">教室</span>
                <span className="setting-title">{selectedSlot.slot.room || '未标'}</span>
              </div>
              <div className="setting-row">
                <span className="setting-desc">周次</span>
                <span className="setting-title font-mono">{selectedSlot.slot.weeks || selectedSlot.course.weeks || '全周'}</span>
              </div>
              {selectedSlot.course.teacher && (
                <div className="setting-row">
                  <span className="setting-desc">教师</span>
                  <span className="setting-title">{selectedSlot.course.teacher}</span>
                </div>
              )}
              {(selectedSlot.course.credits || selectedSlot.course.hours) && (
                <div className="setting-row">
                  <span className="setting-desc">学分 / 学时</span>
                  <span className="setting-title font-mono">
                    {selectedSlot.course.credits || '—'} / {selectedSlot.course.hours || '—'}
                  </span>
                </div>
              )}
              {selectedSlot.course.exam && (
                <div className="setting-row">
                  <span className="setting-desc">考核方式</span>
                  <span className="setting-title">{selectedSlot.course.exam}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
