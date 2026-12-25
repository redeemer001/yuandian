import React, { useRef } from 'react'
import { Download, LogOut, RotateCcw, SlidersHorizontal, Trash2, Upload } from 'lucide-react'
import { logoutChaoxing } from '../services/chaoxing'
import { logoutHaust } from '../services/eams'
import type { AcademicPrefs, AppSettings, ThemeMode, TimetableData } from '../types/app'

interface Props {
  settings: AppSettings
  onUpdateSettings: (patch: Partial<AppSettings>) => void
  prefs: AcademicPrefs
  onOpenIgnoreModal: () => void
  timetable: TimetableData | null
  onSetTimetable: (t: TimetableData | null) => void
  onResetAll: () => void
  onToast: (msg: string) => void
}

export const SettingsView: React.FC<Props> = ({
  settings,
  onUpdateSettings,
  prefs,
  onOpenIgnoreModal,
  timetable,
  onSetTimetable,
  onResetAll,
  onToast,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null)
  const ignoredCount = prefs.ignoredCourses.length + prefs.hiddenTaskIds.length

  const handleExportTimetable = () => {
    if (!timetable) {
      onToast('当前没有可导出的课表')
      return
    }
    const blob = new Blob([JSON.stringify(timetable, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `yuandian_timetable_${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    onToast('已导出课表 JSON')
  }

  const handleImportTimetable = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}')) as TimetableData
        if (!Array.isArray(parsed.courses)) throw new Error('格式不匹配')
        onSetTimetable({ ...parsed, updatedAt: Date.now(), isSample: false })
        onToast(`已导入 ${parsed.courses.length} 门课程`)
      } catch {
        onToast('JSON 文件格式无效')
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  const handleLogoutHaust = async () => {
    await logoutHaust()
    onToast('已退出教务登录态')
  }

  const handleLogoutCx = async () => {
    await logoutChaoxing()
    onToast('已退出学习通登录态')
  }

  return (
    <div>
      <header className="masthead">
        <div>
          <h1 className="masthead-title font-serif">设置</h1>
          <div className="masthead-meta font-mono">原点 · v1.0.0</div>
        </div>
      </header>

      {/* Appearance */}
      <section className="card">
        <div className="section-title" style={{ marginBottom: 10 }}>外观主题</div>
        <div className="segmented">
          {([
            ['light', '纸刊白'],
            ['dark', '夜墨黑'],
            ['system', '跟随系统'],
          ] as Array<[ThemeMode, string]>).map(([mode, label]) => (
            <button
              key={mode}
              className={`seg-item${settings.theme === mode ? ' active' : ''}`}
              onClick={() => onUpdateSettings({ theme: mode })}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* Academics */}
      <section className="card" style={{ marginTop: 14 }}>
        <div className="section-title" style={{ marginBottom: 8 }}>课业与会话</div>
        <div className="field">
          <label className="field-label">学期第一周周一日期</label>
          <input
            type="date"
            className="input font-mono"
            value={settings.termStartDate}
            onChange={(e) => onUpdateSettings({ termStartDate: e.target.value })}
          />
        </div>
        <div className="list-divide" style={{ marginTop: 8 }}>
          <div className="setting-row">
            <div>
              <div className="setting-title">忽略与隐藏管理</div>
              <div className="setting-desc">已忽略 {prefs.ignoredCourses.length} 门课程 · 已隐藏 {prefs.hiddenTaskIds.length} 条任务</div>
            </div>
            <button className="pill-btn compact" onClick={onOpenIgnoreModal}>
              <SlidersHorizontal size={12} /> 管理 ({ignoredCount})
            </button>
          </div>
          <div className="setting-row">
            <div>
              <div className="setting-title">课表 JSON 备份</div>
              <div className="setting-desc">手动导出或从本地文件恢复</div>
            </div>
            <div className="btn-row">
              <button className="pill-btn compact" onClick={handleExportTimetable}>
                <Download size={12} /> 导出
              </button>
              <button className="pill-btn compact" onClick={() => fileRef.current?.click()}>
                <Upload size={12} /> 导入
              </button>
              <input ref={fileRef} type="file" accept=".json" style={{ display: 'none' }} onChange={handleImportTimetable} />
            </div>
          </div>
          <div className="setting-row">
            <div>
              <div className="setting-title">登录态管理</div>
              <div className="setting-desc">Cookie 仅保存在本机 WebView 中，互不影响</div>
            </div>
            <div className="btn-row">
              <button className="pill-btn compact" onClick={handleLogoutHaust}>
                <LogOut size={12} /> 教务
              </button>
              <button className="pill-btn compact" onClick={handleLogoutCx}>
                <LogOut size={12} /> 学习通
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Hot-swappable Media & Feed Endpoints */}
      <section className="card" style={{ marginTop: 14 }}>
        <div className="section-title" style={{ marginBottom: 4 }}>数据源与解析接口</div>
        <div className="field-hint" style={{ marginBottom: 12 }}>
          遇到平台规则变动时，直接在此替换接口即可，无需重新打包 APK。留空则使用默认直连源。
        </div>
        <div className="field">
          <label className="field-label">自定义早闻 RSS / JSON 地址</label>
          <input
            className="input font-mono"
            placeholder="留空默认 IT之家 → 少数派 → V2EX"
            value={settings.newsFeedUrl}
            onChange={(e) => onUpdateSettings({ newsFeedUrl: e.target.value })}
          />
        </div>
        <div className="field">
          <label className="field-label">GitHub API 地址（可填反代）</label>
          <input
            className="input font-mono"
            placeholder="https://api.github.com"
            value={settings.githubMirrorBase}
            onChange={(e) => onUpdateSettings({ githubMirrorBase: e.target.value })}
          />
        </div>
        <div className="field">
          <label className="field-label">自定义视频解析 API 模板</label>
          <input
            className="input font-mono"
            placeholder="例如 https://your-api.example/parse?url={url}"
            value={settings.videoParserUrl}
            onChange={(e) => onUpdateSettings({ videoParserUrl: e.target.value })}
          />
        </div>
        <div className="field">
          <label className="field-label">自定义音乐 / Meting API 地址</label>
          <input
            className="input font-mono"
            placeholder="例如 https://your-meting.example/api"
            value={settings.musicApiUrl}
            onChange={(e) => onUpdateSettings({ musicApiUrl: e.target.value })}
          />
        </div>
        <div className="field">
          <label className="field-label">Pixabay API Key（可选，增强搜图）</label>
          <input
            className="input font-mono"
            placeholder="留空则默认 Wikimedia Commons"
            value={settings.pixabayApiKey}
            onChange={(e) => onUpdateSettings({ pixabayApiKey: e.target.value })}
          />
        </div>
        <div className="field">
          <label className="field-label">Unsplash Access Key（可选）</label>
          <input
            className="input font-mono"
            placeholder="可选填"
            value={settings.unsplashAccessKey}
            onChange={(e) => onUpdateSettings({ unsplashAccessKey: e.target.value })}
          />
        </div>
      </section>

      {/* About & Reset */}
      <section className="card" style={{ marginTop: 14 }}>
        <div className="section-title" style={{ marginBottom: 8 }}>关于与数据</div>
        <div className="field-hint" style={{ marginBottom: 12 }}>
          「原点」为个人自用客户端，不收集、不上传任何账号与浏览数据。教务与学习通仅使用本地 WebView Cookie 直连官方接口；工具箱下载文件统一保存至手机相册、音乐、影片或下载目录中的「原点」子文件夹。
        </div>
        <div className="btn-row">
          <button
            className="pill-btn compact"
            onClick={() => onUpdateSettings({
              newsFeedUrl: '',
              githubMirrorBase: 'https://api.github.com',
              videoParserUrl: '',
              musicApiUrl: '',
            })}
          >
            <RotateCcw size={12} /> 恢复默认源
          </button>
          <button
            className="pill-btn compact danger"
            onClick={() => {
              if (window.confirm('确定清空本地缓存、自录句子、课表与隐藏设置吗？')) {
                onResetAll()
              }
            }}
          >
            <Trash2 size={12} /> 清空全部本地数据
          </button>
        </div>
      </section>
    </div>
  )
}
