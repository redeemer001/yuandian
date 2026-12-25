import { Capacitor, registerPlugin } from '@capacitor/core'
import type { PluginListenerHandle } from '@capacitor/core'

export interface HttpResponse {
  status: number
  ok: boolean
  data: string
  contentType: string
  url: string
}

export interface DownloadMediaResult {
  ok: boolean
  uri: string
  fileName: string
  size: number
  mimeType: string
  folder: string
}

export interface MediaProgressEvent {
  downloadId: string
  received: number
  total: number
  percent: number
}

interface SchoolBrowserNative {
  open(opts: { url: string; title?: string }): Promise<{ ok: boolean }>
  close(): Promise<void>
  isOpen(): Promise<{ open: boolean }>
  evalOverlay(opts: { js: string }): Promise<{ value: string }>
  load(opts: { url: string; timeoutMs?: number; referer?: string }): Promise<{ url: string }>
  eval(opts: { js: string }): Promise<{ value: string }>
  currentUrl(): Promise<{ url: string }>
  cookies(opts: { url: string }): Promise<{ value: string }>
  clearCookiesForHosts(opts: { hosts: string }): Promise<void>
  clearCookies(): Promise<void>
  clearWebCache(): Promise<void>
  statusBar(opts: { color: string; dark: boolean }): Promise<void>
  setThemeMode(opts: { mode: string }): Promise<void>
  haptic(opts: { style?: 'light' | 'medium' }): Promise<void>
  launchApp(opts: { packageName: string }): Promise<{ launched: boolean }>
  openExternal(opts: { url: string }): Promise<void>
  httpRequest(opts: {
    url: string
    method?: string
    headers?: Record<string, string>
    body?: string
    timeoutMs?: number
  }): Promise<HttpResponse>
  downloadMedia(opts: {
    url: string
    fileName?: string
    category: 'image' | 'video' | 'audio' | 'download'
    referer?: string
    userAgent?: string
    downloadId?: string
  }): Promise<DownloadMediaResult>
  saveImageToGallery(opts: {
    dataUrl: string
    filename?: string
  }): Promise<{ ok: boolean; uri: string; fileName: string; folder: string }>
  openDownloadedFile(opts: { uri: string; mimeType?: string }): Promise<void>
  addListener(eventName: 'browserUrlChanged', cb: (ev: { url: string }) => void): Promise<PluginListenerHandle>
  addListener(eventName: 'browserClosed', cb: (ev: { url: string }) => void): Promise<PluginListenerHandle>
  addListener(eventName: 'mediaDownloadProgress', cb: (ev: MediaProgressEvent) => void): Promise<PluginListenerHandle>
}

export const isNativeAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'

export const SchoolBrowser = registerPlugin<SchoolBrowserNative>('SchoolBrowser')

export async function nativeFetchText(
  url: string,
  opts?: { method?: string; headers?: Record<string, string>; body?: string; timeoutMs?: number }
): Promise<HttpResponse> {
  if (isNativeAndroid) {
    return SchoolBrowser.httpRequest({
      url,
      method: opts?.method || 'GET',
      headers: opts?.headers,
      body: opts?.body,
      timeoutMs: opts?.timeoutMs ?? 12000,
    })
  }
  const ctrl = new AbortController()
  const timer = window.setTimeout(() => ctrl.abort(), opts?.timeoutMs ?? 10000)
  try {
    const res = await fetch(url, {
      method: opts?.method || 'GET',
      headers: opts?.headers,
      body: opts?.body,
      signal: ctrl.signal,
    })
    const data = await res.text()
    return {
      status: res.status,
      ok: res.ok,
      data,
      contentType: res.headers.get('content-type') || '',
      url: res.url || url,
    }
  } finally {
    window.clearTimeout(timer)
  }
}

export async function triggerHaptic(style: 'light' | 'medium' = 'light') {
  if (isNativeAndroid) {
    try {
      await SchoolBrowser.haptic({ style })
    } catch {
      // ignore
    }
  }
}

export async function syncSystemAppearance(resolvedDark: boolean, mode: 'light' | 'dark' | 'system') {
  const bg = resolvedDark ? '#111110' : '#F7F5F0'
  document.documentElement.setAttribute('data-theme', resolvedDark ? 'dark' : 'light')
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', bg)
  if (isNativeAndroid) {
    try {
      await SchoolBrowser.setThemeMode({ mode })
      await SchoolBrowser.statusBar({ color: bg, dark: !resolvedDark })
    } catch {
      // ignore
    }
  }
}

export async function openExternalSafe(url: string) {
  if (!url) return
  if (isNativeAndroid) {
    try {
      await SchoolBrowser.openExternal({ url })
      return
    } catch {
      // fallback
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer')
}

export async function saveDataUrlImage(dataUrl: string, filename: string): Promise<{ ok: boolean; label: string }> {
  if (isNativeAndroid) {
    const res = await SchoolBrowser.saveImageToGallery({ dataUrl, filename })
    return { ok: res.ok, label: `已保存到 ${res.folder}/${res.fileName}` }
  }
  const a = document.createElement('a')
  a.href = dataUrl
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  return { ok: true, label: `已导出 ${filename}` }
}
