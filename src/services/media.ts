import { isNativeAndroid, nativeFetchText, SchoolBrowser } from '../native/bridge'
import type { AppSettings, DownloadRecord, ImageResult, MusicResult } from '../types/app'
import { safeFileBase } from '../utils/format'

export interface ResolvedVideo {
  title: string
  url: string
  referer?: string
  coverUrl?: string
  source: string
  fileName: string
}

export function extractFirstUrl(text: string): string {
  const m = /https?:\/\/[^\s"'<>，。；！）)】\]]+/i.exec(text || '')
  return m ? m[0].trim() : ''
}

function deepFindVideoUrl(obj: unknown): string {
  if (!obj || typeof obj !== 'object') return ''
  const preferredKeys = ['nwm_video_url', 'video_url', 'play_url', 'download_url', 'mp4', 'play', 'url', 'video']
  const rec = obj as Record<string, unknown>
  for (const k of preferredKeys) {
    const val = rec[k]
    if (typeof val === 'string' && /^https?:\/\//i.test(val) && !/\.json(\?|$)/i.test(val)) {
      if (k !== 'url' || /\.(mp4|mov|webm|m3u8)|video|play|mime_type=video/i.test(val) || Object.keys(rec).length <= 4) {
        return val
      }
    }
  }
  for (const childKey of ['data', 'result', 'item', 'media']) {
    if (rec[childKey] && typeof rec[childKey] === 'object') {
      const nested = deepFindVideoUrl(rec[childKey])
      if (nested) return nested
    }
  }
  return ''
}

export async function resolveVideoUrl(rawInput: string, settings: AppSettings): Promise<ResolvedVideo> {
  const url = extractFirstUrl(rawInput)
  if (!url) throw new Error('未识别到有效的 http/https 链接，请粘贴包含链接的分享文本或直链。')

  // 1) Direct media link (.mp4 / .webm / .mov)
  if (/\.(mp4|mov|webm|mkv)(\?|$)/i.test(url)) {
    const tail = url.split('?')[0].split('/').pop() || 'video.mp4'
    return {
      title: tail,
      url,
      source: '直链视频',
      fileName: safeFileBase(tail),
    }
  }

  // 2) Bilibili BV / b23.tv public progressive MP4 resolver
  let targetUrl = url
  if (/b23\.tv\//i.test(url)) {
    try {
      const res = await nativeFetchText(url, { timeoutMs: 9000 })
      if (res.url) targetUrl = res.url
    } catch {
      // keep original
    }
  }
  const bvMatch = /(BV[0-9A-Za-z]{10})/i.exec(targetUrl) || /(BV[0-9A-Za-z]{10})/i.exec(rawInput)
  if (bvMatch) {
    const bvid = bvMatch[1]
    const viewRes = await nativeFetchText(`https://api.bilibili.com/x/web-interface/view?bvid=${bvid}`, {
      timeoutMs: 10000,
      headers: { Referer: 'https://www.bilibili.com/' },
    })
    const viewJson = JSON.parse(viewRes.data || '{}')
    const cid = viewJson?.data?.cid
    const title = String(viewJson?.data?.title || bvid)
    const pic = String(viewJson?.data?.pic || '').replace(/^http:/, 'https:')
    if (cid) {
      const playRes = await nativeFetchText(
        `https://api.bilibili.com/x/player/playurl?bvid=${bvid}&cid=${cid}&qn=64&fnval=1&platform=html5&high_quality=1`,
        {
          timeoutMs: 10000,
          headers: { Referer: `https://www.bilibili.com/video/${bvid}` },
        }
      )
      const playJson = JSON.parse(playRes.data || '{}')
      const durl = playJson?.data?.durl?.[0]?.url
      if (typeof durl === 'string' && durl.startsWith('http')) {
        return {
          title,
          url: durl,
          coverUrl: pic || undefined,
          referer: `https://www.bilibili.com/video/${bvid}`,
          source: 'Bilibili 直连',
          fileName: `${safeFileBase(title)}.mp4`,
        }
      }
    }
  }

  // 3) User custom parser endpoint template (hot-swappable in Settings)
  const parserTpl = (settings.videoParserUrl || '').trim()
  if (parserTpl) {
    const reqUrl = parserTpl.includes('{url}')
      ? parserTpl.replace('{url}', encodeURIComponent(url))
      : `${parserTpl}${parserTpl.includes('?') ? '&' : '?'}url=${encodeURIComponent(url)}`
    const res = await nativeFetchText(reqUrl, { timeoutMs: 14000 })
    if (!res.ok) throw new Error(`自定义解析接口返回 HTTP ${res.status}`)
    const json = JSON.parse(res.data || '{}')
    const found = deepFindVideoUrl(json)
    if (!found) throw new Error('自定义解析接口未返回可用视频直链，请检查返回格式。')
    const title = String(json?.data?.title || json?.title || `video_${Date.now()}`)
    return {
      title,
      url: found,
      source: '自定义解析源',
      fileName: `${safeFileBase(title)}.mp4`,
    }
  }

  throw new Error('暂不支持直接解析此平台加密链接。你可以粘贴 .mp4 直链、B站 BV/b23.tv 链接，或在「设置 → 媒体源」填入自定义视频解析 API 地址。')
}

export async function searchImages(query: string, settings: AppSettings): Promise<{ items: ImageResult[]; sourceLabel: string }> {
  const q = (query || '').trim()
  if (!q) throw new Error('请输入搜索关键词')

  // Optional Pixabay API Key
  if (settings.pixabayApiKey.trim()) {
    try {
      const url = `https://pixabay.com/api/?key=${encodeURIComponent(settings.pixabayApiKey.trim())}&q=${encodeURIComponent(q)}&image_type=photo&per_page=18&safesearch=true`
      const res = await nativeFetchText(url, { timeoutMs: 10000 })
      if (res.ok) {
        const json = JSON.parse(res.data || '{}')
        const hits = Array.isArray(json?.hits) ? json.hits : []
        const items: ImageResult[] = hits.map((h: Record<string, unknown>) => ({
          id: `px_${h.id}`,
          title: String(h.tags || q),
          thumbUrl: String(h.webformatURL || h.previewURL || ''),
          fullUrl: String(h.largeImageURL || h.webformatURL || ''),
          width: Number(h.imageWidth || 0),
          height: Number(h.imageHeight || 0),
          source: 'Pixabay',
          pageUrl: String(h.pageURL || ''),
        })).filter((x: ImageResult) => x.thumbUrl && x.fullUrl)
        if (items.length > 0) return { items, sourceLabel: 'Pixabay' }
      }
    } catch {
      // fall through
    }
  }

  // Optional Unsplash Access Key
  if (settings.unsplashAccessKey.trim()) {
    try {
      const url = `https://api.unsplash.com/search/photos?query=${encodeURIComponent(q)}&per_page=18`
      const res = await nativeFetchText(url, {
        timeoutMs: 10000,
        headers: { Authorization: `Client-ID ${settings.unsplashAccessKey.trim()}` },
      })
      if (res.ok) {
        const json = JSON.parse(res.data || '{}')
        const hits = Array.isArray(json?.results) ? json.results : []
        const items: ImageResult[] = hits.map((h: Record<string, unknown>) => {
          const urls = (h.urls || {}) as Record<string, string>
          return {
            id: `us_${h.id}`,
            title: String(h.alt_description || h.description || q),
            thumbUrl: urls.small || urls.regular || '',
            fullUrl: urls.full || urls.regular || '',
            width: Number(h.width || 0),
            height: Number(h.height || 0),
            source: 'Unsplash',
          }
        }).filter((x: ImageResult) => x.thumbUrl && x.fullUrl)
        if (items.length > 0) return { items, sourceLabel: 'Unsplash' }
      }
    } catch {
      // fall through
    }
  }

  // Default zero-key: Wikimedia Commons
  const wikiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=18&gsrsearch=${encodeURIComponent(q)}&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=640&format=json&origin=*`
  const res = await nativeFetchText(wikiUrl, { timeoutMs: 12000 })
  if (!res.ok) throw new Error(`图片搜索失败 (HTTP ${res.status})`)
  const json = JSON.parse(res.data || '{}')
  const pages = Object.values(json?.query?.pages || {}) as Array<Record<string, unknown>>
  const items: ImageResult[] = []
  for (const p of pages) {
    const infoList = Array.isArray(p.imageinfo) ? p.imageinfo : []
    const info = infoList[0] as Record<string, unknown> | undefined
    if (!info) continue
    const mime = String(info.mime || '')
    if (!/^image\/(jpeg|png|webp)$/i.test(mime)) continue
    const fullUrl = String(info.url || '')
    const thumbUrl = String(info.thumburl || fullUrl)
    if (!fullUrl) continue
    items.push({
      id: `wm_${String(p.pageid)}`,
      title: String(p.title || '').replace(/^File:/i, '').replace(/\.[^.]+$/, ''),
      thumbUrl,
      fullUrl,
      width: Number(info.width || 0),
      height: Number(info.height || 0),
      source: 'Wikimedia',
      pageUrl: String(info.descriptionurl || ''),
    })
  }
  return { items, sourceLabel: 'Wikimedia Commons' }
}

export async function searchMusic(query: string, settings: AppSettings): Promise<{ items: MusicResult[]; sourceLabel: string }> {
  const q = (query || '').trim()
  if (!q) throw new Error('请输入歌名或歌手')

  // 1) Custom Meting / music API if configured in Settings
  if (settings.musicApiUrl.trim()) {
    try {
      const tpl = settings.musicApiUrl.trim()
      const url = tpl.includes('{q}')
        ? tpl.replace('{q}', encodeURIComponent(q))
        : `${tpl}${tpl.includes('?') ? '&' : '?'}type=search&keyword=${encodeURIComponent(q)}`
      const res = await nativeFetchText(url, { timeoutMs: 12000 })
      if (res.ok && res.data) {
        const parsed = JSON.parse(res.data)
        const list = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.data)
            ? parsed.data
            : Array.isArray(parsed?.result?.songs)
              ? parsed.result.songs
              : []
        const items: MusicResult[] = list.slice(0, 20).map((it: Record<string, unknown>, i: number) => ({
          id: `cm_${String(it.id || i)}`,
          title: String(it.name || it.title || '未知曲目'),
          artist: String(it.artist || it.author || it.singer || '未知歌手'),
          album: String(it.album || ''),
          coverUrl: String(it.pic || it.cover || ''),
          audioUrl: String(it.url || it.playUrl || it.play_url || ''),
          source: 'custom' as const,
          isPreview: false,
        })).filter((x: MusicResult) => x.audioUrl)
        if (items.length > 0) return { items, sourceLabel: '自定义音源 · 完整直链' }
      }
    } catch {
      // fall back to iTunes
    }
  }

  // 2) Built-in zero-key iTunes Search API (official metadata + 30s m4a preview)
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=song&limit=18&country=CN`
  const res = await nativeFetchText(url, { timeoutMs: 12000 })
  if (!res.ok) throw new Error(`音乐检索失败 (HTTP ${res.status})`)
  const json = JSON.parse(res.data || '{}')
  const list = Array.isArray(json?.results) ? json.results : []
  const items: MusicResult[] = list.map((it: Record<string, unknown>) => ({
    id: `it_${String(it.trackId)}`,
    title: String(it.trackName || ''),
    artist: String(it.artistName || ''),
    album: String(it.collectionName || ''),
    coverUrl: String(it.artworkUrl100 || '').replace('100x100bb', '400x400bb'),
    audioUrl: String(it.previewUrl || ''),
    durationSec: it.trackTimeMillis ? Math.round(Number(it.trackTimeMillis) / 1000) : undefined,
    source: 'itunes' as const,
    isPreview: true,
  })).filter((x: MusicResult) => x.title && x.audioUrl)

  return { items, sourceLabel: 'iTunes 检索（30s 官方试听）' }
}

export async function performNativeDownload(opts: {
  url: string
  fileName: string
  category: 'image' | 'video' | 'audio' | 'download'
  referer?: string
  onProgress?: (percent: number) => void
}): Promise<DownloadRecord> {
  const downloadId = `dl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
  if (isNativeAndroid) {
    const listener = await SchoolBrowser.addListener('mediaDownloadProgress', (ev) => {
      if (ev.downloadId === downloadId && opts.onProgress) {
        opts.onProgress(ev.percent)
      }
    })
    try {
      const res = await SchoolBrowser.downloadMedia({
        url: opts.url,
        fileName: opts.fileName,
        category: opts.category,
        referer: opts.referer,
        downloadId,
      })
      return {
        id: downloadId,
        fileName: res.fileName,
        category: opts.category,
        size: res.size,
        uri: res.uri,
        folder: res.folder,
        mimeType: res.mimeType,
        createdAt: Date.now(),
      }
    } finally {
      await listener.remove()
    }
  }

  // Browser preview fallback
  const a = document.createElement('a')
  a.href = opts.url
  a.target = '_blank'
  a.rel = 'noopener noreferrer'
  a.download = opts.fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  if (opts.onProgress) opts.onProgress(100)
  return {
    id: downloadId,
    fileName: opts.fileName,
    category: opts.category,
    size: 0,
    uri: opts.url,
    folder: '浏览器下载',
    mimeType: '',
    createdAt: Date.now(),
  }
}
