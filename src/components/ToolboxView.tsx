import React, { useRef, useState } from 'react'
import {
  Download,
  ExternalLink,
  FolderOpen,
  Image as ImageIcon,
  Music,
  Pause,
  Play,
  Search,
  Sparkles,
  Video,
  X,
} from 'lucide-react'
import { isNativeAndroid, saveDataUrlImage, SchoolBrowser, triggerHaptic } from '../native/bridge'
import {
  performNativeDownload,
  resolveVideoUrl,
  searchImages,
  searchMusic,
  type ResolvedVideo,
} from '../services/media'
import type { AppSettings, DownloadRecord, ImageResult, MusicResult } from '../types/app'
import { formatBytes, safeFileBase } from '../utils/format'
import { renderMinimalWallpaper, type WallpaperPreset } from '../utils/poster'

interface Props {
  settings: AppSettings
  dark: boolean
  downloads: DownloadRecord[]
  onAddDownload: (rec: DownloadRecord) => void
  onToast: (msg: string) => void
}

const WALLPAPERS: Array<{ id: WallpaperPreset; label: string }> = [
  { id: 'rings', label: '同心圆' },
  { id: 'horizon', label: '地平线' },
  { id: 'grid', label: '坐标网' },
  { id: 'eclipse', label: '月蚀' },
]

const REVERSE_ENGINES = [
  { id: 'google', label: 'Google Lens', buildUrl: (u: string) => u ? `https://lens.google.com/uploadbyurl?url=${encodeURIComponent(u)}` : 'https://lens.google.com/' },
  { id: 'bing', label: 'Bing 识图', buildUrl: (u: string) => u ? `https://www.bing.com/images/search?view=detailv2&iss=sbi&q=imgurl:${encodeURIComponent(u)}` : 'https://www.bing.com/visualsearch' },
  { id: 'yandex', label: 'Yandex 识图', buildUrl: (u: string) => u ? `https://yandex.com/images/search?rpt=imageview&url=${encodeURIComponent(u)}` : 'https://yandex.com/images/' },
  { id: 'tineye', label: 'TinEye', buildUrl: (u: string) => u ? `https://tineye.com/search?url=${encodeURIComponent(u)}` : 'https://tineye.com/' },
  { id: 'saucenao', label: 'SauceNAO（二次元）', buildUrl: (u: string) => u ? `https://saucenao.com/search.php?url=${encodeURIComponent(u)}` : 'https://saucenao.com/' },
  { id: 'iqdb', label: 'IQDB（二次元）', buildUrl: (u: string) => u ? `https://iqdb.org/?url=${encodeURIComponent(u)}` : 'https://iqdb.org/' },
]

export const ToolboxView: React.FC<Props> = ({ settings, dark, downloads, onAddDownload, onToast }) => {
  const [tab, setTab] = useState<'video' | 'music' | 'image'>('video')

  // Video state
  const [videoInput, setVideoInput] = useState('')
  const [resolving, setResolving] = useState(false)
  const [resolved, setResolved] = useState<ResolvedVideo | null>(null)
  const [dlProgress, setDlProgress] = useState<{ label: string; percent: number } | null>(null)

  // Music state
  const [musicQuery, setMusicQuery] = useState('')
  const [searchingMusic, setSearchingMusic] = useState(false)
  const [musicSource, setMusicSource] = useState('')
  const [musicResults, setMusicResults] = useState<MusicResult[]>([])
  const [playingTrack, setPlayingTrack] = useState<MusicResult | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  // Image state
  const [imgQuery, setImgQuery] = useState('')
  const [searchingImg, setSearchingImg] = useState(false)
  const [imgSource, setImgSource] = useState('')
  const [imgResults, setImgResults] = useState<ImageResult[]>([])
  const [previewImg, setPreviewImg] = useState<ImageResult | null>(null)

  const handleResolveVideo = async () => {
    if (!videoInput.trim()) return
    setResolving(true)
    setResolved(null)
    try {
      const r = await resolveVideoUrl(videoInput.trim(), settings)
      setResolved(r)
      onToast(`解析成功（${r.source}）`)
    } catch (e) {
      onToast(e instanceof Error ? e.message : '解析失败')
    } finally {
      setResolving(false)
    }
  }

  const handleDownloadVideo = async (v: ResolvedVideo) => {
    setDlProgress({ label: v.fileName, percent: 0 })
    try {
      const rec = await performNativeDownload({
        url: v.url,
        fileName: v.fileName,
        category: 'video',
        referer: v.referer,
        onProgress: (p) => setDlProgress({ label: v.fileName, percent: p }),
      })
      onAddDownload(rec)
      triggerHaptic('medium')
      onToast(`已保存到 ${rec.folder}/${rec.fileName}`)
    } catch (e) {
      onToast(e instanceof Error ? e.message : '下载失败')
    } finally {
      setDlProgress(null)
    }
  }

  const handleSearchMusic = async () => {
    if (!musicQuery.trim()) return
    setSearchingMusic(true)
    try {
      const res = await searchMusic(musicQuery.trim(), settings)
      setMusicResults(res.items)
      setMusicSource(res.sourceLabel)
      if (res.items.length === 0) onToast('未找到匹配曲目')
    } catch (e) {
      onToast(e instanceof Error ? e.message : '音乐检索失败')
    } finally {
      setSearchingMusic(false)
    }
  }

  const handleTogglePlay = (track: MusicResult) => {
    if (playingTrack?.id === track.id && audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause()
        setIsPlaying(false)
      } else {
        void audioRef.current.play()
        setIsPlaying(true)
      }
      return
    }
    setPlayingTrack(track)
    setIsPlaying(true)
    window.setTimeout(() => {
      if (audioRef.current) {
        audioRef.current.src = track.audioUrl
        void audioRef.current.play().catch(() => setIsPlaying(false))
      }
    }, 50)
  }

  const handleDownloadMusic = async (track: MusicResult) => {
    const ext = /\.flac/i.test(track.audioUrl) ? '.flac' : /\.mp3/i.test(track.audioUrl) ? '.mp3' : '.m4a'
    const fileName = `${safeFileBase(`${track.artist} - ${track.title}`)}${ext}`
    setDlProgress({ label: fileName, percent: 0 })
    try {
      const rec = await performNativeDownload({
        url: track.audioUrl,
        fileName,
        category: 'audio',
        referer: track.referer,
        onProgress: (p) => setDlProgress({ label: fileName, percent: p }),
      })
      onAddDownload(rec)
      triggerHaptic('medium')
      onToast(`已保存到 ${rec.folder}/${rec.fileName}`)
    } catch (e) {
      onToast(e instanceof Error ? e.message : '音频下载失败')
    } finally {
      setDlProgress(null)
    }
  }

  const handleSearchImages = async () => {
    if (!imgQuery.trim()) return
    setSearchingImg(true)
    try {
      const res = await searchImages(imgQuery.trim(), settings)
      setImgResults(res.items)
      setImgSource(res.sourceLabel)
      if (res.items.length === 0) onToast('未找到匹配图片，换个英文或中文关键词试试')
    } catch (e) {
      onToast(e instanceof Error ? e.message : '图片检索失败')
    } finally {
      setSearchingImg(false)
    }
  }

  const handleDownloadImage = async (img: ImageResult) => {
    const extMatch = /\.(jpg|jpeg|png|webp)/i.exec(img.fullUrl)
    const ext = extMatch ? `.${extMatch[1].toLowerCase()}` : '.jpg'
    const fileName = `${safeFileBase(img.title)}${ext}`
    setDlProgress({ label: fileName, percent: 0 })
    try {
      const rec = await performNativeDownload({
        url: img.fullUrl,
        fileName,
        category: 'image',
        onProgress: (p) => setDlProgress({ label: fileName, percent: p }),
      })
      onAddDownload(rec)
      triggerHaptic('medium')
      onToast(`已保存到 ${rec.folder}/${rec.fileName}`)
      setPreviewImg(null)
    } catch (e) {
      onToast(e instanceof Error ? e.message : '图片保存失败')
    } finally {
      setDlProgress(null)
    }
  }

  const handleGenerateWallpaper = async (preset: WallpaperPreset, label: string) => {
    try {
      const dataUrl = renderMinimalWallpaper(preset, dark)
      const res = await saveDataUrlImage(dataUrl, `yuandian_wallpaper_${preset}_${dark ? 'dark' : 'light'}.png`)
      triggerHaptic('medium')
      onToast(`「${label}」${res.label}`)
    } catch (e) {
      onToast(e instanceof Error ? e.message : '壁纸生成失败')
    }
  }

  const handleOpenRecord = async (rec: DownloadRecord) => {
    if (!isNativeAndroid) {
      window.open(rec.uri, '_blank', 'noopener,noreferrer')
      return
    }
    try {
      await SchoolBrowser.openDownloadedFile({ uri: rec.uri, mimeType: rec.mimeType })
    } catch (e) {
      onToast(e instanceof Error ? e.message : '打开文件失败')
    }
  }

  return (
    <div>
      <header className="masthead">
        <div>
          <h1 className="masthead-title font-serif">工具箱</h1>
          <div className="masthead-meta font-mono">纯原生直连 · 无中转服务器</div>
        </div>
      </header>

      <div className="segmented">
        <button className={`seg-item${tab === 'video' ? ' active' : ''}`} onClick={() => setTab('video')}>
          <Video size={13} /> 视频
        </button>
        <button className={`seg-item${tab === 'music' ? ' active' : ''}`} onClick={() => setTab('music')}>
          <Music size={13} /> 音乐
        </button>
        <button className={`seg-item${tab === 'image' ? ' active' : ''}`} onClick={() => setTab('image')}>
          <ImageIcon size={13} /> 以图搜图
        </button>
      </div>

      {dlProgress && (
        <div className="dl-progress">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
              正在下载：{dlProgress.label}
            </span>
            <span className="font-mono" style={{ marginLeft: 8 }}>
              {dlProgress.percent >= 0 ? `${dlProgress.percent}%` : '…'}
            </span>
          </div>
          <div className="progress-track" style={{ marginTop: 0 }}>
            <div className="progress-fill" style={{ width: `${Math.max(5, dlProgress.percent)}%` }} />
          </div>
        </div>
      )}

      {/* ---------- VIDEO ---------- */}
      {tab === 'video' && (
        <div className="card" style={{ marginTop: 14 }}>
          <div className="field">
            <label className="field-label">粘贴视频链接或分享口令</label>
            <textarea
              className="textarea"
              placeholder="支持 .mp4/.webm 直链、B站 BV/b23.tv 链接；如需解析其他平台，可在「设置 → 媒体源」填入自定义解析 API。"
              value={videoInput}
              onChange={(e) => setVideoInput(e.target.value)}
            />
          </div>
          <div className="btn-row" style={{ marginTop: 12 }}>
            <button className="pill-btn primary" onClick={handleResolveVideo} disabled={resolving || !videoInput.trim()}>
              {resolving ? '解析中…' : '解析直链'}
            </button>
            {videoInput && (
              <button className="pill-btn" onClick={() => { setVideoInput(''); setResolved(null) }}>
                清空
              </button>
            )}
          </div>

          {resolved && (
            <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
              {resolved.coverUrl && (
                <img
                  src={resolved.coverUrl}
                  alt={resolved.title}
                  style={{ width: '100%', maxHeight: 190, objectFit: 'cover', borderRadius: 10, marginBottom: 10 }}
                />
              )}
              <div className="setting-title">{resolved.title}</div>
              <div className="setting-desc" style={{ marginBottom: 10 }}>
                来源：{resolved.source} · 将保存至 Movies/原点
              </div>
              <button className="pill-btn primary" style={{ width: '100%', padding: '10px 14px' }} onClick={() => handleDownloadVideo(resolved)}>
                <Download size={14} /> 下载到手机相册
              </button>
            </div>
          )}
        </div>
      )}

      {/* ---------- MUSIC ---------- */}
      {tab === 'music' && (
        <div style={{ marginTop: 14 }}>
          <div className="card">
            <div className="search-bar">
              <input
                className="input"
                placeholder="搜歌名 / 歌手 / 专辑…"
                value={musicQuery}
                onChange={(e) => setMusicQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearchMusic()}
              />
              <button className="pill-btn primary" onClick={handleSearchMusic} disabled={searchingMusic}>
                <Search size={14} />
              </button>
            </div>
            <div className="field-hint" style={{ marginTop: 8 }}>
              {settings.musicApiUrl.trim()
                ? '已配置自定义音源（可在设置中切换）。'
                : '当前使用内置 iTunes 检索（支持 30s 官方试听与下载）；如需完整音轨，可在「设置 → 媒体源」填入 Meting API。'}
            </div>

            {playingTrack && (
              <div className="mini-player">
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="music-title">{playingTrack.title}</div>
                  <div className="music-artist">{playingTrack.artist} · {playingTrack.isPreview ? '试听片段' : '完整音源'}</div>
                </div>
                <button className="icon-btn" onClick={() => handleTogglePlay(playingTrack)}>
                  {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                </button>
              </div>
            )}

            <audio ref={audioRef} onEnded={() => setIsPlaying(false)} style={{ display: 'none' }} />
          </div>

          {musicResults.length > 0 && (
            <div className="card" style={{ marginTop: 12, padding: '8px 14px' }}>
              <div className="section-tag font-mono" style={{ marginBottom: 4 }}>音源：{musicSource}</div>
              <div className="list-divide">
                {musicResults.map((track) => (
                  <div key={track.id} className="music-row">
                    {track.coverUrl ? (
                      <img src={track.coverUrl} alt={track.title} className="music-cover" />
                    ) : (
                      <div className="music-cover" />
                    )}
                    <div className="music-info">
                      <div className="music-title">{track.title}</div>
                      <div className="music-artist">
                        {track.artist}{track.album ? ` · ${track.album}` : ''}
                      </div>
                    </div>
                    <button className="icon-btn" style={{ width: 30, height: 30 }} onClick={() => handleTogglePlay(track)}>
                      {playingTrack?.id === track.id && isPlaying ? <Pause size={13} /> : <Play size={13} />}
                    </button>
                    <button className="icon-btn" style={{ width: 30, height: 30 }} onClick={() => handleDownloadMusic(track)}>
                      <Download size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ---------- IMAGE (REVERSE SEARCH) ---------- */}
      {tab === 'image' && (
        <div style={{ marginTop: 14 }}>
          <div className="card">
            <div className="field">
              <label className="field-label">粘贴图片直链（以图搜图）</label>
              <input
                className="input"
                placeholder="https://example.com/photo.jpg（留空则直接打开识图页上传本地图片）"
                value={imgQuery}
                onChange={(e) => setImgQuery(e.target.value)}
              />
            </div>
            <div className="btn-row" style={{ marginTop: 12, flexWrap: 'wrap' }}>
              {REVERSE_ENGINES.map((eng) => (
                <button
                  key={eng.id}
                  className="pill-btn compact"
                  onClick={() => {
                    const url = eng.buildUrl(imgQuery.trim())
                    window.open(url, '_blank', 'noopener,noreferrer')
                  }}
                >
                  <ExternalLink size={11} /> {eng.label}
                </button>
              ))}
            </div>
            <div className="field-hint" style={{ marginTop: 10 }}>
              输入图片 URL 可一键跳转对应引擎反查来源；留空点击可直接打开该引擎的上传识图页面。
            </div>
            <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
              <div className="section-tag" style={{ marginBottom: 8 }}>
                <Sparkles size={12} /> 离线极简壁纸直出（匹配当前{dark ? '夜墨' : '纸刊'}配色）
              </div>
              <div className="btn-row">
                {WALLPAPERS.map((wp) => (
                  <button
                    key={wp.id}
                    className="pill-btn compact"
                    onClick={() => handleGenerateWallpaper(wp.id, wp.label)}
                  >
                    <Download size={11} /> {wp.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------- DOWNLOAD HISTORY ---------- */}
      {downloads.length > 0 && (
        <section className="section">
          <div className="section-header">
            <span className="section-title">最近下载（{downloads.length}）</span>
          </div>
          <div className="card" style={{ padding: '4px 14px' }}>
            <div className="list-divide">
              {downloads.slice(0, 10).map((rec) => (
                <div key={rec.id} className="setting-row">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="setting-title" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {rec.fileName}
                    </div>
                    <div className="setting-desc font-mono">
                      {rec.folder} · {formatBytes(rec.size)}
                    </div>
                  </div>
                  <button className="pill-btn compact" onClick={() => handleOpenRecord(rec)}>
                    <FolderOpen size={12} /> 打开
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Image Preview Sheet */}
      {previewImg && (
        <div className="sheet-backdrop" onClick={() => setPreviewImg(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head">
              <div className="sheet-title" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '80%' }}>
                {previewImg.title}
              </div>
              <button className="icon-btn" onClick={() => setPreviewImg(null)} aria-label="关闭">
                <X size={16} />
              </button>
            </div>
            <img src={previewImg.thumbUrl} alt={previewImg.title} className="sheet-img-preview" />
            <div className="setting-desc font-mono" style={{ marginTop: 10 }}>
              {previewImg.width} × {previewImg.height} · {previewImg.source}
            </div>
            <div className="btn-row" style={{ marginTop: 14 }}>
              <button className="pill-btn primary" style={{ flex: 1, padding: '10px 14px' }} onClick={() => handleDownloadImage(previewImg)}>
                <Download size={14} /> 保存原图到相册
              </button>
              {previewImg.pageUrl && (
                <button className="pill-btn" style={{ padding: '10px 14px' }} onClick={() => window.open(previewImg.pageUrl, '_blank', 'noopener,noreferrer')}>
                  <ExternalLink size={14} />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
