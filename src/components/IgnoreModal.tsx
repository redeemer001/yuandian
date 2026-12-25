import React from 'react'
import { RotateCcw, X } from 'lucide-react'
import type { AcademicPrefs, ChaoxingData } from '../types/app'

interface Props {
  open: boolean
  prefs: AcademicPrefs
  chaoxing: ChaoxingData | null
  onClose: () => void
  onUnignoreCourse: (courseName: string) => void
  onUnhideTask: (taskId: string) => void
  onRestoreAll: () => void
}

export const IgnoreModal: React.FC<Props> = ({
  open,
  prefs,
  chaoxing,
  onClose,
  onUnignoreCourse,
  onUnhideTask,
  onRestoreAll,
}) => {
  if (!open) return null

  const findTaskTitle = (id: string): { title: string; course: string } => {
    const all = [...(chaoxing?.works || []), ...(chaoxing?.exams || [])]
    const hit = all.find((t) => t.id === id)
    if (hit) return { title: hit.title, course: hit.course }
    return { title: id, course: '已同步记录' }
  }

  const totalCount = prefs.ignoredCourses.length + prefs.hiddenTaskIds.length

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <div className="sheet-title">忽略与隐藏管理（{totalCount}）</div>
          <button className="icon-btn" onClick={onClose} aria-label="关闭">
            <X size={16} />
          </button>
        </div>

        {totalCount === 0 ? (
          <div className="empty-state">
            目前没有被忽略的课程或隐藏的任务。
            <br />
            在学习通列表中点击「隐藏」或「忽略课程」即可暂时收起不想看的内容。
          </div>
        ) : (
          <>
            {prefs.ignoredCourses.length > 0 && (
              <div style={{ marginBottom: 18 }}>
                <div className="section-title" style={{ marginBottom: 8 }}>
                  已忽略的课程（{prefs.ignoredCourses.length}）
                </div>
                <div className="list-divide">
                  {prefs.ignoredCourses.map((name) => (
                    <div key={name} className="setting-row">
                      <div>
                        <div className="setting-title">{name}</div>
                        <div className="setting-desc">其作业、考试与进度卡片均已隐藏</div>
                      </div>
                      <button className="pill-btn compact" onClick={() => onUnignoreCourse(name)}>
                        <RotateCcw size={12} /> 恢复
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {prefs.hiddenTaskIds.length > 0 && (
              <div style={{ marginBottom: 18 }}>
                <div className="section-title" style={{ marginBottom: 8 }}>
                  已隐藏的单条任务（{prefs.hiddenTaskIds.length}）
                </div>
                <div className="list-divide">
                  {prefs.hiddenTaskIds.map((id) => {
                    const info = findTaskTitle(id)
                    return (
                      <div key={id} className="setting-row">
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="setting-title" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {info.title}
                          </div>
                          {info.course && <div className="setting-desc">{info.course}</div>}
                        </div>
                        <button className="pill-btn compact" onClick={() => onUnhideTask(id)}>
                          <RotateCcw size={12} /> 恢复
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            <button className="pill-btn danger" style={{ width: '100%', padding: '10px 14px' }} onClick={onRestoreAll}>
              全部恢复显示
            </button>
          </>
        )}
      </div>
    </div>
  )
}
