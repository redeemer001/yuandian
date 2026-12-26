import { BUILTIN_FACTS, FALLBACK_HISTORY, HISTORY_BY_MMDD } from '../data/facts'
import { SAMPLE_NEWS, SAMPLE_REPOS } from '../data/sampleData'
import { nativeFetchText } from '../native/bridge'
import type {
  AppSettings,
  CachedSection,
  FactItem,
  GitHubRepoItem,
  HistoryEvent,
  NewsCategory,
  NewsItem,
} from '../types/app'
import { getMMDD } from '../utils/format'

function stripHtml(raw: string): string {
  return (raw || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

function parseRssOrAtom(xmlText: string, sourceLabel: string): NewsItem[] {
  const doc = new DOMParser().parseFromString(xmlText, 'text/xml')
  const items: NewsItem[] = []
  const rssNodes = Array.from(doc.querySelectorAll('item'))
  if (rssNodes.length > 0) {
    for (const node of rssNodes.slice(0, 10)) {
      const title = stripHtml(node.querySelector('title')?.textContent || '')
      const link = stripHtml(node.querySelector('link')?.textContent || '')
      const desc = stripHtml(node.querySelector('description')?.textContent || '')
      if (!title) continue
      items.push({
        id: `rss_${items.length}_${title.slice(0, 10)}`,
        title,
        summary: desc.slice(0, 88),
        url: link,
        source: sourceLabel,
      })
    }
    return items
  }
  const atomNodes = Array.from(doc.querySelectorAll('entry'))
  for (const node of atomNodes.slice(0, 10)) {
    const title = stripHtml(node.querySelector('title')?.textContent || '')
    const linkEl = node.querySelector('link')
    const link = linkEl?.getAttribute('href') || stripHtml(linkEl?.textContent || '')
    const desc = stripHtml(node.querySelector('summary, content')?.textContent || '')
    if (!title) continue
    items.push({
      id: `atom_${items.length}_${title.slice(0, 10)}`,
      title,
      summary: desc.slice(0, 88),
      url: link,
      source: sourceLabel,
    })
  }
  return items
}

function tryParseGenericNewsJson(text: string, sourceLabel: string): NewsItem[] {
  const data = JSON.parse(text)
  const list = Array.isArray(data)
    ? data
    : Array.isArray(data?.data)
      ? data.data
      : Array.isArray(data?.data?.news)
        ? data.data.news
        : Array.isArray(data?.items)
          ? data.items
          : Array.isArray(data?.news)
            ? data.news
            : []

  const items: NewsItem[] = []
  for (const row of list.slice(0, 10)) {
    if (typeof row === 'string') {
      items.push({ id: `jn_${items.length}`, title: row.trim(), source: sourceLabel })
      continue
    }
    const title = String(row?.title || row?.name || row?.text || '').trim()
    if (!title) continue
    items.push({
      id: String(row?.id || `jn_${items.length}`),
      title,
      summary: row?.summary || row?.content ? stripHtml(String(row.summary || row.content)).slice(0, 88) : undefined,
      url: row?.url || row?.link || undefined,
      source: sourceLabel,
    })
  }
  return items
}

export async function fetchDailyNews(
  settings: AppSettings,
  category: NewsCategory = 'general'
): Promise<CachedSection<NewsItem[]>> {
  const sources: Array<{ url: string; label: string; kind: 'auto' | 'rss' | 'v2ex' }> = []
  if (category === 'ai') {
    sources.push(
      { url: 'https://www.qbitai.com/feed', label: '量子位 AI', kind: 'rss' },
      { url: 'https://www.jiqizhixin.com/rss', label: '机器之心', kind: 'rss' },
      { url: 'https://rsshub.app/arxiv/category/cs.AI', label: 'arXiv AI', kind: 'rss' },
      { url: 'https://www.ithome.com/rss/', label: 'IT之家', kind: 'rss' }
    )
  } else {
    if (settings.newsFeedUrl.trim()) {
      sources.push({ url: settings.newsFeedUrl.trim(), label: '自定义源', kind: 'auto' })
    }
    sources.push(
      { url: 'https://www.ithome.com/rss/', label: 'IT之家', kind: 'rss' },
      { url: 'https://sspai.com/feed', label: '少数派', kind: 'rss' },
      { url: 'https://www.v2ex.com/api/topics/hot.json', label: 'V2EX 热门', kind: 'v2ex' }
    )
  }

  for (const src of sources) {
    try {
      const res = await nativeFetchText(src.url, { timeoutMs: 9000 })
      if (!res.ok || !res.data) continue
      let items: NewsItem[] = []
      if (src.kind === 'v2ex') {
        const arr = JSON.parse(res.data)
        if (Array.isArray(arr)) {
          items = arr.slice(0, 10).map((it: Record<string, unknown>, i: number) => ({
            id: String(it.id ?? i),
            title: String(it.title || '').trim(),
            url: String(it.url || ''),
            source: src.label,
            category,
          })).filter((x) => x.title)
        }
      } else if (src.kind === 'rss' || res.data.trim().startsWith('<')) {
        items = parseRssOrAtom(res.data, src.label).map((x) => ({ ...x, category }))
      } else {
        items = tryParseGenericNewsJson(res.data, src.label).map((x) => ({ ...x, category }))
      }
      if (items.length >= 3) {
        return { items: items.slice(0, 10), updatedAt: Date.now(), sourceLabel: `实时 · ${src.label}` }
      }
    } catch {
      // try next feed
    }
  }

  return {
    items: SAMPLE_NEWS.map((x) => ({ ...x, category })),
    updatedAt: Date.now(),
    sourceLabel: '离线示例',
    isOfflineFallback: true,
  }
}

export async function fetchTrendingRepos(settings: AppSettings): Promise<CachedSection<GitHubRepoItem[]>> {
  const base = (settings.githubMirrorBase || 'https://api.github.com').replace(/\/+$/, '')
  const sinceDate = new Date(Date.now() - 21 * 86400 * 1000)
  const since = `${sinceDate.getFullYear()}-${String(sinceDate.getMonth() + 1).padStart(2, '0')}-${String(sinceDate.getDate()).padStart(2, '0')}`
  const url = `${base}/search/repositories?q=created:>${since}&sort=stars&order=desc&per_page=8`

  try {
    const res = await nativeFetchText(url, {
      timeoutMs: 10000,
      headers: { Accept: 'application/vnd.github+json' },
    })
    if (res.ok && res.data) {
      const json = JSON.parse(res.data)
      const list = Array.isArray(json?.items) ? json.items : []
      const repos: GitHubRepoItem[] = list.slice(0, 6).map((r: Record<string, unknown>) => ({
        id: String(r.id || r.full_name),
        fullName: String(r.full_name || ''),
        description: String(r.description || '暂无简介').trim(),
        language: r.language ? String(r.language) : undefined,
        stars: Number(r.stargazers_count || 0),
        url: String(r.html_url || ''),
      })).filter((x: GitHubRepoItem) => x.fullName)
      if (repos.length > 0) {
        return { items: repos, updatedAt: Date.now(), sourceLabel: '实时 · GitHub' }
      }
    }
  } catch {
    // fallback below
  }

  return {
    items: SAMPLE_REPOS,
    updatedAt: Date.now(),
    sourceLabel: '离线精选',
    isOfflineFallback: true,
  }
}

export async function fetchTodayHistory(): Promise<CachedSection<HistoryEvent[]>> {
  const now = new Date()
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  const url = `https://zh.wikipedia.org/api/rest_v1/feed/onthisday/events/${mm}/${dd}`

  try {
    const res = await nativeFetchText(url, {
      timeoutMs: 8000,
      headers: { Accept: 'application/json' },
    })
    if (res.ok && res.data) {
      const json = JSON.parse(res.data)
      const raw = Array.isArray(json?.events) ? json.events : []
      const events: HistoryEvent[] = raw
        .slice(0, 5)
        .map((e: Record<string, unknown>) => {
          const pages = Array.isArray(e.pages) ? e.pages : []
          const firstPage = (pages[0] || {}) as Record<string, unknown>
          const contentUrls = (firstPage.content_urls || {}) as Record<string, unknown>
          const mobile = (contentUrls.mobile || contentUrls.desktop || {}) as Record<string, unknown>
          return {
            year: String(e.year || ''),
            text: String(e.text || '').trim(),
            url: typeof mobile.page === 'string' ? mobile.page : undefined,
          }
        })
        .filter((e: HistoryEvent) => e.text)
      if (events.length > 0) {
        return { items: events.slice(0, 3), updatedAt: Date.now(), sourceLabel: '实时 · 维基' }
      }
    }
  } catch {
    // fallback
  }

  const mmdd = getMMDD(now)
  const local = HISTORY_BY_MMDD[mmdd] || FALLBACK_HISTORY
  return {
    items: local,
    updatedAt: Date.now(),
    sourceLabel: '离线精选',
    isOfflineFallback: true,
  }
}

export async function fetchRandomOnlineFact(): Promise<FactItem | null> {
  try {
    const res = await nativeFetchText('https://zh.wikipedia.org/api/rest_v1/page/random/summary', {
      timeoutMs: 7000,
      headers: { Accept: 'application/json' },
    })
    if (!res.ok || !res.data) return null
    const json = JSON.parse(res.data)
    if (!json?.title || !json?.extract) return null
    return {
      id: `wiki_${Date.now()}`,
      tag: '维基随机',
      title: String(json.title),
      body: String(json.extract).slice(0, 140),
      source: json.content_urls?.mobile?.page || undefined,
    }
  } catch {
    return null
  }
}

export function getDailyBuiltinFact(offset = 0): FactItem {
  const daySeed = Math.floor(Date.now() / 86400000)
  return BUILTIN_FACTS[Math.abs(daySeed + offset) % BUILTIN_FACTS.length]
}
