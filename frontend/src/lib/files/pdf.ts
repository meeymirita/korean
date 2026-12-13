/**
 * Пометки поверх PDF: выделение цветом и текст. Сам текст PDF не меняется: пометки рисуются поверх страницы и сохраняются в новую версию.
 * Текст пометки рисуется на холсте и кладётся картинкой, поэтому работает любой алфавит (русский, корейский) без встроенных шрифтов.
 * Координаты в пунктах PDF от левого верхнего угла страницы.
 */
import { PDFDocument, rgb } from 'pdf-lib'
import { snip } from './ooxml'

export interface PdfNote {
  id: number
  /** страница с нуля */
  page: number
  kind: 'text' | 'mark'
  x: number
  y: number
  /** у выделения размеры; у текста их считает отрисовка */
  w: number
  h: number
  text: string
  size: number
}

export interface TextImage {
  png: Uint8Array
  /** размер в пунктах PDF */
  w: number
  h: number
}

/** Рисует текст пометки на холсте (в три раза крупнее, чтобы был чётким) и возвращает PNG. */
export async function renderTextImage(text: string, size: number): Promise<TextImage> {
  const scale = 3
  const lines = text.split('\n')
  const font = `600 ${size * scale}px "Noto Sans KR", Archivo, system-ui, sans-serif`
  const probe = document.createElement('canvas').getContext('2d')!
  probe.font = font
  const pad = 2 * scale
  const w = Math.ceil(Math.max(...lines.map(l => probe.measureText(l).width), 4)) + pad * 2
  const lineH = Math.ceil(size * scale * 1.3)
  const h = lineH * lines.length + pad * 2
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.font = font
  ctx.textBaseline = 'top'
  ctx.fillStyle = 'rgba(255, 244, 150, .92)'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#b3261e'
  lines.forEach((l, i) => ctx.fillText(l, pad, pad + i * lineH + (lineH - size * scale) / 2))
  const blob: Blob = await new Promise((res, rej) => canvas.toBlob(b => (b ? res(b) : rej(new Error('не получилось нарисовать пометку'))), 'image/png'))
  return { png: new Uint8Array(await blob.arrayBuffer()), w: w / scale, h: h / scale }
}

/** Сколько места занимает текст пометки (для рамки в редакторе), в пунктах. */
export function measureText(text: string, size: number): { w: number; h: number } {
  const lines = text.split('\n')
  return { w: Math.max(...lines.map(l => [...l].reduce((a, c) => a + (c.charCodeAt(0) > 0x2e80 ? size : size * 0.58), 0)), 8) + 4, h: size * 1.3 * lines.length + 4 }
}

export interface PdfChanges {
  count: number
  lines: string[]
}
export function pdfChanges(notes: PdfNote[]): PdfChanges {
  const lines = notes.map(n => (n.kind === 'mark' ? `Выделение на стр. ${n.page + 1}` : `Пометка на стр. ${n.page + 1}: «${snip(n.text, 40)}»`))
  return { count: notes.length, lines }
}

/** Собирает PDF с пометками. `render` можно подменить в тестах (на сервере и в тестовой среде холста нет). */
export async function buildPdf(src: ArrayBuffer, notes: PdfNote[], render: (text: string, size: number) => Promise<TextImage> = renderTextImage): Promise<Blob> {
  const pdf = await PDFDocument.load(src)
  for (const n of notes) {
    const page = pdf.getPage(n.page)
    const box = page.getCropBox()
    if (n.kind === 'mark') {
      page.drawRectangle({ x: box.x + n.x, y: box.y + box.height - n.y - n.h, width: n.w, height: n.h, color: rgb(1, 0.9, 0.15), opacity: 0.4, borderWidth: 0 })
    } else if (n.text.trim()) {
      const img = await render(n.text, n.size)
      const png = await pdf.embedPng(img.png)
      page.drawImage(png, { x: box.x + n.x, y: box.y + box.height - n.y - img.h, width: img.w, height: img.h })
    }
  }
  const bytes = await pdf.save()
  return new Blob([bytes.slice().buffer as ArrayBuffer], { type: 'application/pdf' })
}
