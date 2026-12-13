/**
 * Общие помощники для docx и xlsx: оба формата это zip с XML. Файл правится «на месте»: меняются только нужные места
 * одного XML-файла внутри архива, остальное (стили, картинки, формулы, колонтитулы) остаётся байт в байт.
 */
import JSZip from 'jszip'

export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
/** Распакованная часть больше этого размера не открывается (защита от «бомб»: маленький файл, огромный XML). */
const MAX_PART = 40 * 1024 * 1024

export async function openZip(buf: ArrayBuffer): Promise<JSZip> {
  return JSZip.loadAsync(buf)
}

export async function readPart(zip: JSZip, name: string): Promise<string | null> {
  const f = zip.file(name)
  if (!f) return null
  const s = await f.async('string')
  if (s.length > MAX_PART) throw new Error('часть файла слишком большая')
  return s
}

export function parseXml(s: string): Document {
  const d = new DOMParser().parseFromString(s, 'application/xml')
  if (d.getElementsByTagName('parsererror').length) throw new Error('не удалось прочитать XML')
  return d
}

export function serializeXml(d: Document): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${new XMLSerializer().serializeToString(d.documentElement)}`
}

export function writeBlob(zip: JSZip, mime: string): Promise<Blob> {
  return zip.generateAsync({ type: 'blob', mimeType: mime, compression: 'DEFLATE', compressionOptions: { level: 6 } })
}

/** Первый дочерний элемент с таким именем (в нужном пространстве имён). */
export function child(el: Element, ns: string, name: string): Element | null {
  for (const c of Array.from(el.children)) if (c.localName === name && c.namespaceURI === ns) return c
  return null
}

/** Дочерние элементы с таким именем. */
export function children(el: Element, ns: string, name: string): Element[] {
  return Array.from(el.children).filter(c => c.localName === name && c.namespaceURI === ns)
}

/** Все потомки элемента по порядку документа (без него самого). Свой обход: тестовое окружение не умеет getElementsByTagNameNS. */
export function descendants(root: Element): Element[] {
  const out: Element[] = []
  const stack = Array.from(root.children).reverse()
  while (stack.length) {
    const el = stack.pop()!
    out.push(el)
    for (let i = el.children.length - 1; i >= 0; i--) stack.push(el.children[i]!)
  }
  return out
}

/** Элементы с таким именем в пространстве имён среди потомков (и сам корень, если подходит). */
export function byName(root: Element | Document, ns: string, local: string): Element[] {
  const el = 'documentElement' in root ? root.documentElement : root
  return [el, ...descendants(el)].filter(e => e.localName === local && e.namespaceURI === ns)
}

/** Значение атрибута с пространством имён (w:val, r:id). Если окружение не разбирает пространства атрибутов, ищется по имени после двоеточия. */
export function attr(el: Element, ns: string, local: string): string | null {
  const v = el.getAttributeNS(ns, local)
  if (v !== null && v !== undefined) return v
  for (const a of Array.from(el.attributes)) if (a.name.endsWith(`:${local}`)) return a.value
  return null
}

/** Что поменялось в тексте: «в начале … : добавлено «…»», «удалено «…»» или «было → стало», по общему началу и концу. */
export function describeChange(before: string, after: string): string {
  let pre = 0
  while (pre < before.length && pre < after.length && before[pre] === after[pre]) pre++
  let suf = 0
  while (suf < before.length - pre && suf < after.length - pre && before[before.length - 1 - suf] === after[after.length - 1 - suf]) suf++
  const from = before.slice(pre, before.length - suf)
  const to = after.slice(pre, after.length - suf)
  const where = `«${snip(before, 28)}»`
  if (!from) return `${where}: добавлено «${snip(to, 40)}»`
  if (!to) return `${where}: удалено «${snip(from, 40)}»`
  return `${where}: «${snip(from, 30)}» → «${snip(to, 30)}»`
}

/** Короткий вид текста для списка изменений: «начало…». */
export function snip(s: string, n = 40): string {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > n ? `${t.slice(0, n - 1)}…` : t || '(пусто)'
}
