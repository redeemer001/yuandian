import type { QuoteItem } from '../types/app'

function wrapChineseLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const chars = Array.from(text)
  const lines: string[] = []
  let line = ''
  for (const ch of chars) {
    const test = line + ch
    if (ctx.measureText(test).width > maxWidth && line.length > 0) {
      lines.push(line)
      line = ch
    } else {
      line = test
    }
  }
  if (line) lines.push(line)
  return lines
}

export function renderQuotePosterDataUrl(quote: QuoteItem, dark: boolean): string {
  const W = 1080
  const H = 1440
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!

  const bg = dark ? '#111110' : '#F7F5F0'
  const ink = dark ? '#EBE8E1' : '#141413'
  const muted = dark ? '#848078' : '#78746C'
  const border = dark ? '#2A2925' : '#DDD7CB'

  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  // Hairline editorial frame
  ctx.strokeStyle = border
  ctx.lineWidth = 2
  ctx.strokeRect(72, 72, W - 144, H - 144)

  // Brand origin mark
  ctx.save()
  ctx.translate(152, 168)
  ctx.strokeStyle = ink
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.arc(0, 0, 22, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = ink
  ctx.beginPath()
  ctx.arc(0, 0, 5.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  ctx.fillStyle = ink
  ctx.font = '600 34px "Noto Serif SC", "Songti SC", Georgia, serif'
  ctx.fillText('原 点', 200, 180)

  const d = new Date()
  const dateStr = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
  ctx.fillStyle = muted
  ctx.font = '400 24px ui-monospace, monospace'
  ctx.textAlign = 'right'
  ctx.fillText(dateStr, W - 126, 177)
  ctx.textAlign = 'left'

  // Quote body
  ctx.fillStyle = ink
  ctx.font = '500 58px "Noto Serif SC", "Songti SC", Georgia, serif'
  const lines = wrapChineseLines(ctx, quote.text, W - 280)
  const lineH = 98
  const startY = Math.round(H / 2 - ((lines.length - 1) * lineH) / 2)
  lines.forEach((ln, i) => {
    ctx.fillText(ln, 140, startY + i * lineH)
  })

  // Attribution
  const attr = quote.source ? `— ${quote.author}《${quote.source}》` : `— ${quote.author}`
  ctx.fillStyle = muted
  ctx.font = '400 30px "Noto Sans SC", -apple-system, sans-serif'
  ctx.fillText(attr, 140, startY + lines.length * lineH + 40)

  // Bottom footer rule
  ctx.strokeStyle = border
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(140, H - 170)
  ctx.lineTo(W - 140, H - 170)
  ctx.stroke()

  ctx.fillStyle = muted
  ctx.font = '400 22px ui-monospace, monospace'
  ctx.fillText('ORIGIN · 每日摘录', 140, H - 122)

  return canvas.toDataURL('image/png')
}

export type WallpaperPreset = 'rings' | 'horizon' | 'grid' | 'eclipse'

export function renderMinimalWallpaper(preset: WallpaperPreset, dark: boolean): string {
  const W = 1080
  const H = 2340
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!

  const bg = dark ? '#10100F' : '#F4F1EB'
  const ink = dark ? '#E8E4DC' : '#181816'
  const muted = dark ? '#34332F' : '#D9D3C7'

  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  if (preset === 'rings') {
    const cx = W / 2
    const cy = H * 0.46
    for (let i = 1; i <= 7; i++) {
      ctx.strokeStyle = i === 1 ? ink : muted
      ctx.globalAlpha = i === 1 ? 0.9 : Math.max(0.14, 0.72 - i * 0.08)
      ctx.lineWidth = i === 1 ? 3 : 1.5
      ctx.beginPath()
      ctx.arc(cx, cy, 48 + i * 68, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    ctx.fillStyle = ink
    ctx.beginPath()
    ctx.arc(cx, cy, 14, 0, Math.PI * 2)
    ctx.fill()
  } else if (preset === 'horizon') {
    const y0 = H * 0.52
    ctx.strokeStyle = ink
    ctx.globalAlpha = 0.85
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.moveTo(120, y0)
    ctx.lineTo(W - 120, y0)
    ctx.stroke()
    for (let i = 1; i <= 14; i++) {
      ctx.strokeStyle = muted
      ctx.globalAlpha = Math.max(0.12, 0.85 - i * 0.05)
      ctx.lineWidth = 1.5
      const y = y0 + Math.pow(i, 1.52) * 14
      ctx.beginPath()
      ctx.moveTo(120 + i * 16, y)
      ctx.lineTo(W - 120 - i * 16, y)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    ctx.fillStyle = ink
    ctx.beginPath()
    ctx.arc(W / 2, y0 - 110, 74, 0, Math.PI * 2)
    ctx.fill()
  } else if (preset === 'grid') {
    ctx.strokeStyle = muted
    ctx.lineWidth = 1.2
    ctx.globalAlpha = 0.45
    const step = 90
    for (let x = step; x < W; x += step) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke()
    }
    for (let y = step; y < H; y += step) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke()
    }
    ctx.globalAlpha = 1
    ctx.fillStyle = ink
    ctx.beginPath()
    ctx.arc(W / 2, H / 2 - 40, 22, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = ink
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(W / 2, H / 2 - 40, 180, 0, Math.PI * 2)
    ctx.stroke()
  } else {
    const cx = W / 2
    const cy = H * 0.45
    ctx.fillStyle = ink
    ctx.beginPath()
    ctx.arc(cx, cy, 240, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = bg
    ctx.beginPath()
    ctx.arc(cx + 68, cy - 42, 232, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = ink
    ctx.beginPath()
    ctx.arc(cx + 210, cy + 280, 12, 0, Math.PI * 2)
    ctx.fill()
  }

  return canvas.toDataURL('image/png')
}
