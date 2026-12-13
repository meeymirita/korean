/**
 * Правка текста в Word (docx) на месте. Читается word/document.xml: абзацы и таблицы показываются как список блоков,
 * текст абзаца можно менять, добавлять абзацы и удалять их. Меняется только изменённый кусок текста внутри нужного «прогона» (w:r),
 * поэтому шрифты, жирный, ссылки, картинки, колонтитулы и всё остальное остаются как были.
 * Абзацы с картинками, полями (оглавление, номера страниц) и сносками закрыты: их текст не трогаем, чтобы не сломать файл.
 */
import type JSZip from 'jszip'
import { DOCX_MIME, attr, byName, child, children, descendants, describeChange, openZip, parseXml, readPart, serializeXml, snip, writeBlob } from './ooxml'

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const XML_NS = 'http://www.w3.org/XML/1998/namespace'
/** Что внутри абзаца делает его закрытым для правки. */
const LOCKING = new Set(['drawing', 'pict', 'object', 'fldChar', 'fldSimple', 'instrText', 'footnoteReference', 'endnoteReference', 'commentReference', 'sym', 'ptab', 'noBreakHyphen'])

export interface DPara {
  kind: 'p'
  id: number
  /** текущий текст (его правит человек) */
  text: string
  /** текст при открытии файла; у нового абзаца пусто */
  orig: string
  heading: number
  list: boolean
  bold: boolean
  /** абзац с картинкой или полем: только чтение */
  locked: boolean
  added: boolean
  removed: boolean
  xml: Element
}
export interface DCell {
  blocks: DBlock[]
}
export interface DTable {
  kind: 'tbl'
  id: number
  rows: DCell[][]
}
export type DBlock = DPara | DTable

export interface DocxModel {
  zip: JSZip
  doc: Document
  blocks: DBlock[]
  /** номер для нового абзаца */
  nextId: number
}

interface Seg {
  node: Element
  kind: 't' | 'tab' | 'br'
}

/** Куски текста абзаца по порядку: w:t, w:tab и обычный перенос w:br. */
function segments(p: Element): Seg[] {
  const out: Seg[] = []
  for (const el of descendants(p)) {
    if (el.namespaceURI !== W) continue
    if (el.localName === 't') out.push({ node: el, kind: 't' })
    else if (el.localName === 'tab' && el.parentElement?.localName === 'r') out.push({ node: el, kind: 'tab' })
    else if ((el.localName === 'br' || el.localName === 'cr') && !attr(el, W, 'type')) out.push({ node: el, kind: 'br' })
  }
  return out
}
const partText = (s: Seg) => (s.kind === 't' ? (s.node.textContent ?? '') : s.kind === 'tab' ? '\t' : '\n')

function locked(p: Element): boolean {
  for (const el of descendants(p)) {
    if (LOCKING.has(el.localName)) return true
    if (el.localName === 'br' && attr(el, W, 'type')) return true
  }
  return false
}

export const paragraphText = (p: Element) => segments(p).map(partText).join('')

function paragraphInfo(p: Element) {
  const style = (() => { const s = child(child(p, W, 'pPr') ?? p, W, 'pStyle'); return s ? (attr(s, W, 'val') ?? '') : '' })()
  const m = /^(?:Heading|heading|Заголовок)\s*(\d)$/.exec(style)
  const heading = m ? Number(m[1]) : /^(Title|Название)$/.test(style) ? 1 : 0
  const firstRun = children(p, W, 'r')[0]
  const b = firstRun ? child(child(firstRun, W, 'rPr') ?? firstRun, W, 'b') : null
  return { heading, list: !!child(child(p, W, 'pPr') ?? p, W, 'numPr'), bold: !!b && attr(b, W, 'val') !== '0' && attr(b, W, 'val') !== 'false' }
}

function walk(container: Element, m: { n: number }): DBlock[] {
  const out: DBlock[] = []
  for (const el of Array.from(container.children)) {
    if (el.namespaceURI !== W) continue
    if (el.localName === 'p') {
      const text = paragraphText(el)
      out.push({ kind: 'p', id: m.n++, text, orig: text, ...paragraphInfo(el), locked: locked(el), added: false, removed: false, xml: el })
    } else if (el.localName === 'tbl') {
      const rows = children(el, W, 'tr').map(tr => children(tr, W, 'tc').map(tc => ({ blocks: walk(tc, m) })))
      out.push({ kind: 'tbl', id: m.n++, rows })
    } else if (el.localName === 'sdt') {
      const content = child(el, W, 'sdtContent')
      if (content) out.push(...walk(content, m))
    }
  }
  return out
}

export async function openDocx(buf: ArrayBuffer): Promise<DocxModel> {
  const zip = await openZip(buf)
  const xml = await readPart(zip, 'word/document.xml')
  if (!xml) throw new Error('это не документ Word')
  const doc = parseXml(xml)
  const body = byName(doc, W, 'body')[0]
  if (!body) throw new Error('в документе нет текста')
  const counter = { n: 0 }
  const blocks = walk(body, counter)
  return { zip, doc, blocks, nextId: counter.n }
}

/** Все абзацы по порядку, включая ячейки таблиц. */
export function allParagraphs(blocks: DBlock[]): DPara[] {
  const out: DPara[] = []
  for (const b of blocks) {
    if (b.kind === 'p') out.push(b)
    else for (const row of b.rows) for (const cell of row) out.push(...allParagraphs(cell.blocks))
  }
  return out
}

/** Меняет текст абзаца, трогая только изменившийся кусок: общее начало и общий конец остаются в своих прогонах. */
export function setParagraphText(doc: Document, p: Element, text: string) {
  const segs = segments(p)
  const parts = segs.map(partText)
  const old = parts.join('')
  if (old === text) return
  let pre = 0
  while (pre < old.length && pre < text.length && old[pre] === text[pre]) pre++
  let suf = 0
  while (suf < old.length - pre && suf < text.length - pre && old[old.length - 1 - suf] === text[text.length - 1 - suf]) suf++
  const mid = text.slice(pre, text.length - suf)
  const cutFrom = pre
  const cutTo = old.length - suf

  // 1) выкидываем старый кусок
  let off = 0
  const target = { i: -1, at: 0 }
  parts.forEach((s, i) => {
    const a = off
    const b = off + s.length
    off = b
    const from = Math.max(cutFrom, a) - a
    const to = Math.min(cutTo, b) - a
    if (to > from) parts[i] = s.slice(0, from) + s.slice(to)
    // куда вставлять новое: в часть, где кончается текст до разреза (так сохраняется оформление слева), иначе в первую
    if (target.i === -1 && cutFrom > a && cutFrom <= b && segs[i]!.kind === 't') {
      target.i = i
      target.at = Math.min(cutFrom, b) - a
    }
  })
  if (target.i === -1) {
    // разрез в самом начале или после не-текстового куска: берём первую текстовую часть
    const first = segs.findIndex(s => s.kind === 't')
    if (first >= 0) {
      target.i = first
      target.at = cutFrom === 0 ? 0 : parts[first]!.length
    }
  }
  if (target.i >= 0) parts[target.i] = parts[target.i]!.slice(0, target.at) + mid + parts[target.i]!.slice(target.at)
  else if (mid) {
    // абзац без текста: добавляем свой прогон, оформление берём у первого прогона, если он есть
    const run = doc.createElementNS(W, 'w:r')
    const rPr = children(p, W, 'r')[0] ? child(children(p, W, 'r')[0]!, W, 'rPr') : null
    if (rPr) run.appendChild(rPr.cloneNode(true))
    p.appendChild(run)
    const t = doc.createElementNS(W, 'w:t')
    run.appendChild(t)
    segs.push({ node: t, kind: 't' })
    parts.push(mid)
    target.i = parts.length - 1
  }

  // 2) пишем обратно
  segs.forEach((s, i) => {
    const str = parts[i]!
    if (s.kind !== 't') {
      if (str === '') s.node.parentNode?.removeChild(s.node)
      return
    }
    const nodes: Element[] = []
    for (const piece of str.split(/(\t|\n)/)) {
      if (piece === '') continue
      if (piece === '\t') nodes.push(doc.createElementNS(W, 'w:tab'))
      else if (piece === '\n') nodes.push(doc.createElementNS(W, 'w:br'))
      else {
        const t = doc.createElementNS(W, 'w:t')
        t.setAttributeNS(XML_NS, 'xml:space', 'preserve')
        t.textContent = piece
        nodes.push(t)
      }
    }
    const parent = s.node.parentNode
    if (!parent) return
    for (const n of nodes) parent.insertBefore(n, s.node)
    parent.removeChild(s.node)
  })
}

/** Новый пустой абзац после данного (в XML и в списке блоков): абзацные настройки берутся у соседа. */
export function newParagraphAfter(m: DocxModel, after: DPara): DPara {
  const p = m.doc.createElementNS(W, 'w:p')
  const pPr = child(after.xml, W, 'pPr')
  if (pPr) p.appendChild(pPr.cloneNode(true))
  after.xml.parentNode?.insertBefore(p, after.xml.nextSibling)
  const para: DPara = { kind: 'p', id: m.nextId++, text: '', orig: '', heading: after.heading, list: after.list, bold: after.bold, locked: false, added: true, removed: false, xml: p }
  const list = containerOf(m.blocks, after)
  if (list) list.splice(list.indexOf(after) + 1, 0, para)
  return para
}

/** Список блоков (корень или ячейка таблицы), в котором лежит абзац. */
export function containerOf(blocks: DBlock[], p: DPara): DBlock[] | null {
  if (blocks.includes(p)) return blocks
  for (const b of blocks) {
    if (b.kind !== 'tbl') continue
    for (const row of b.rows) for (const cell of row) {
      const r = containerOf(cell.blocks, p)
      if (r) return r
    }
  }
  return null
}

export interface DocxChanges {
  changed: number
  added: number
  removed: number
  lines: string[]
}

/** Что изменено: для окна подтверждения и записи в историю версий. */
export function docxChanges(m: DocxModel): DocxChanges {
  const all = allParagraphs(m.blocks)
  const lines: string[] = []
  let changed = 0
  let added = 0
  let removed = 0
  for (const p of all) {
    if (p.added && p.removed) continue
    if (p.removed) {
      removed++
      lines.push(`Удалён абзац «${snip(p.orig)}»`)
    } else if (p.added) {
      if (p.text.trim()) {
        added++
        lines.push(`Новый абзац «${snip(p.text)}»`)
      }
    } else if (p.text !== p.orig) {
      changed++
      lines.push(describeChange(p.orig, p.text))
    }
  }
  return { changed, added, removed, lines }
}

/** Собирает файл: применяет правки к XML и пакует архив заново. Остальные части архива не затрагиваются. */
export async function buildDocx(m: DocxModel): Promise<Blob> {
  for (const p of allParagraphs(m.blocks)) {
    if (p.removed) {
      const parent = p.xml.parentNode as Element | null
      if (p.added) parent?.removeChild(p.xml)
      else if (parent?.localName === 'tc' && children(parent, W, 'p').length <= 1) setParagraphText(m.doc, p.xml, '')
      else parent?.removeChild(p.xml)
    } else if (!p.locked && p.text !== paragraphText(p.xml)) setParagraphText(m.doc, p.xml, p.text)
  }
  m.zip.file('word/document.xml', serializeXml(m.doc))
  return writeBlob(m.zip, DOCX_MIME)
}
