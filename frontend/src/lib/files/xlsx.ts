/**
 * Правка Excel (xlsx) на месте. Читаются листы, общие строки и стили, ячейка меняется прямо в XML листа:
 * формулы, форматы, ширины, объединения, диаграммы и картинки остаются как были. Новое число, текст или формула кладётся в ту же ячейку
 * с прежним оформлением. После правки Excel пересчитает формулы при открытии (`fullCalcOnLoad`).
 * Показываются первые 1000 строк и 52 столбца листа; даты видны по формату ячейки, остальные форматы (проценты, валюта) показываются числом.
 */
import type JSZip from 'jszip'
import { XLSX_MIME, attr, byName, child, children, openZip, parseXml, readPart, serializeXml, snip, writeBlob } from './ooxml'

const M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const XML_NS = 'http://www.w3.org/XML/1998/namespace'
export const MAX_ROWS = 1000
export const MAX_COLS = 52
const MIN_ROWS = 25
const MIN_COLS = 8

export interface XCell {
  /** что показывать в таблице */
  text: string
  /** что показывать при правке (у формулы со знаком «=») */
  raw: string
  kind: 'text' | 'number' | 'bool' | 'error' | 'date' | 'empty'
  formula: boolean
  /** общая и массивная формулы закрыты: их нельзя править, не сломав соседей */
  locked: boolean
}
export interface XSheet {
  name: string
  path: string
  doc: Document
  rows: number
  cols: number
  /** лист длиннее или шире, чем показывается */
  truncated: boolean
  cells: Map<string, XCell>
  /** адрес → {было, стало}: первая запись «было» остаётся до конца */
  edits: Map<string, { before: string; after: string }>
}
export interface XlsxModel {
  zip: JSZip
  workbook: Document
  sheets: XSheet[]
  shared: string[]
  dateXf: Set<number>
  date1904: boolean
  /** формулу добавили или убрали: цепочку расчёта (calcChain) придётся выкинуть, Excel соберёт её сам */
  formulasTouched: boolean
}

export const colName = (n: number): string => {
  let s = ''
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s
  return s
}
export const colIndex = (letters: string): number => [...letters.toUpperCase()].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0)
export const refOf = (row: number, col: number) => `${colName(col)}${row}`
const parseRef = (ref: string) => {
  const m = /^([A-Z]+)(\d+)$/.exec(ref)
  return m ? { col: colIndex(m[1]!), row: Number(m[2]) } : null
}

const BUILTIN_DATE = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58])
const looksLikeDate = (code: string) => /[ymdhs]/i.test(code.replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, '').replace(/\\./g, '').replace(/General/gi, ''))

function richText(si: Element): string {
  let out = ''
  for (const t of byName(si, M, 't')) {
    // подсказки чтения (rPh) пропускаем
    if (t.parentElement?.localName === 'rPh') continue
    out += t.textContent ?? ''
  }
  return out
}

/** Серийный номер Excel → «2026-12-13» или «2026-12-13 14:30». */
export function serialToText(v: number, date1904 = false): string {
  const ms = Math.round((v - (date1904 ? 24107 : 25569)) * 86400 * 1000)
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  const day = `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`
  return v % 1 === 0 ? day : `${day} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`
}
export function textToSerial(s: string, date1904 = false): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?$/.exec(s.trim())
  if (!m) return null
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0))
  if (Number.isNaN(ms)) return null
  return Math.round(((ms / 86400000 + (date1904 ? 24107 : 25569)) + Number.EPSILON) * 1e9) / 1e9
}

function readCell(c: Element, m: XlsxModel): XCell {
  const t = c.getAttribute('t') ?? ''
  const style = Number(c.getAttribute('s') ?? 0)
  const f = child(c, M, 'f')
  const v = child(c, M, 'v')?.textContent ?? ''
  const isDate = m.dateXf.has(style)
  const formulaType = f?.getAttribute('t') ?? ''
  const shared = formulaType === 'shared' || formulaType === 'array'
  let text = ''
  let kind: XCell['kind'] = 'empty'
  if (t === 's') {
    text = m.shared[Number(v)] ?? ''
    kind = 'text'
  } else if (t === 'inlineStr') {
    const is = child(c, M, 'is')
    text = is ? richText(is) : ''
    kind = 'text'
  } else if (t === 'str') {
    text = v
    kind = 'text'
  } else if (t === 'b') {
    text = v === '1' ? 'TRUE' : 'FALSE'
    kind = 'bool'
  } else if (t === 'e') {
    text = v
    kind = 'error'
  } else if (v !== '') {
    const num = Number(v)
    if (isDate && Number.isFinite(num)) {
      text = serialToText(num, m.date1904)
      kind = 'date'
    } else {
      text = v
      kind = 'number'
    }
  }
  if (f) {
    const body = f.textContent ?? ''
    return { text, raw: `=${body}`, kind, formula: true, locked: shared }
  }
  return { text, raw: text, kind, formula: false, locked: false }
}

function readSheet(name: string, path: string, doc: Document, m: XlsxModel): XSheet {
  const cells = new Map<string, XCell>()
  let maxRow = 0
  let maxCol = 0
  const data = byName(doc, M, 'sheetData')[0]
  for (const row of data ? children(data, M, 'row') : []) {
    for (const c of children(row, M, 'c')) {
      const ref = c.getAttribute('r') ?? ''
      const pos = parseRef(ref)
      if (!pos) continue
      const cell = readCell(c, m)
      if (cell.kind === 'empty' && !cell.formula) continue
      cells.set(ref, cell)
      if (pos.row > maxRow) maxRow = pos.row
      if (pos.col > maxCol) maxCol = pos.col
    }
  }
  return {
    name,
    path,
    doc,
    rows: Math.min(Math.max(maxRow, MIN_ROWS), MAX_ROWS),
    cols: Math.min(Math.max(maxCol, MIN_COLS), MAX_COLS),
    truncated: maxRow > MAX_ROWS || maxCol > MAX_COLS,
    cells,
    edits: new Map(),
  }
}

export async function openXlsx(buf: ArrayBuffer): Promise<XlsxModel> {
  const zip = await openZip(buf)
  const wbXml = await readPart(zip, 'xl/workbook.xml')
  if (!wbXml) throw new Error('это не таблица Excel')
  const workbook = parseXml(wbXml)
  const model: XlsxModel = { zip, workbook, sheets: [], shared: [], dateXf: new Set(), date1904: false, formulasTouched: false }
  const pr = byName(workbook, M, 'workbookPr')[0]
  model.date1904 = pr?.getAttribute('date1904') === '1' || pr?.getAttribute('date1904') === 'true'

  const ss = await readPart(zip, 'xl/sharedStrings.xml')
  if (ss) model.shared = byName(parseXml(ss), M, 'si').map(richText)

  const st = await readPart(zip, 'xl/styles.xml')
  if (st) {
    const sd = parseXml(st)
    const custom = new Map<number, string>()
    for (const nf of byName(sd, M, 'numFmt')) custom.set(Number(nf.getAttribute('numFmtId')), nf.getAttribute('formatCode') ?? '')
    const xfs = byName(sd, M, 'cellXfs')[0]
    children(xfs ?? sd.documentElement, M, 'xf').forEach((xf, i) => {
      const id = Number(xf.getAttribute('numFmtId') ?? 0)
      if (BUILTIN_DATE.has(id) || (custom.has(id) && looksLikeDate(custom.get(id)!))) model.dateXf.add(i)
    })
  }

  const relsXml = await readPart(zip, 'xl/_rels/workbook.xml.rels')
  const targets = new Map<string, string>()
  if (relsXml) for (const r of Array.from(parseXml(relsXml).documentElement.children)) targets.set(r.getAttribute('Id') ?? '', r.getAttribute('Target') ?? '')
  const sheetEls = byName(workbook, M, 'sheet')
  for (const el of sheetEls) {
    if (el.getAttribute('state') === 'hidden' || el.getAttribute('state') === 'veryHidden') continue
    const target = targets.get(attr(el, R, 'id') ?? '')
    if (!target) continue
    const path = target.startsWith('/') ? target.slice(1) : `xl/${target}`
    const xml = await readPart(zip, path)
    if (!xml) continue
    const doc = parseXml(xml)
    if (doc.documentElement.localName !== 'worksheet') continue
    model.sheets.push(readSheet(el.getAttribute('name') ?? 'Лист', path, doc, model))
  }
  if (!model.sheets.length) throw new Error('в книге нет листов с данными')
  return model
}

const NUM = /^[+-]?(\d+([.,]\d*)?|[.,]\d+)(e[+-]?\d+)?$/i

function ensureRow(sheet: XSheet, data: Element, rowNo: number): Element {
  let before: Element | null = null
  for (const r of children(data, M, 'row')) {
    const n = Number(r.getAttribute('r'))
    if (n === rowNo) return r
    if (n > rowNo) {
      before = r
      break
    }
  }
  const row = sheet.doc.createElementNS(M, 'row')
  row.setAttribute('r', String(rowNo))
  data.insertBefore(row, before)
  return row
}

function ensureCell(sheet: XSheet, row: Element, ref: string, col: number): Element {
  let before: Element | null = null
  for (const c of children(row, M, 'c')) {
    const pos = parseRef(c.getAttribute('r') ?? '')
    if (!pos) continue
    if (pos.col === col) return c
    if (pos.col > col) {
      before = c
      break
    }
  }
  const c = sheet.doc.createElementNS(M, 'c')
  c.setAttribute('r', ref)
  row.insertBefore(c, before)
  return c
}

function growDimension(sheet: XSheet, row: number, col: number) {
  const dim = byName(sheet.doc, M, 'dimension')[0]
  if (!dim) return
  const m = /^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(dim.getAttribute('ref') ?? '')
  if (!m) return
  const c1 = colIndex(m[1]!)
  const r1 = Number(m[2])
  const c2 = m[3] ? colIndex(m[3]) : c1
  const r2 = m[4] ? Number(m[4]) : r1
  dim.setAttribute('ref', `${colName(Math.min(c1, col))}${Math.min(r1, row)}:${colName(Math.max(c2, col))}${Math.max(r2, row)}`)
}

/**
 * Кладёт введённое в ячейку. Число остаётся числом, «=…» формулой, дата в дате-ячейке датой, остальное текстом.
 * Возвращает текст ошибки или null; при ошибке ничего не меняется.
 */
export function setCell(m: XlsxModel, sheet: XSheet, ref: string, input: string): string | null {
  const pos = parseRef(ref)
  if (!pos || pos.row > MAX_ROWS || pos.col > MAX_COLS) return 'ячейка за пределами таблицы'
  const before = sheet.cells.get(ref)
  if (before?.locked) return 'это общая формула, её нельзя править без поломки соседних ячеек'
  const text = input.replace(/\r\n?/g, '\n')
  if ((before?.raw ?? '') === text) return null

  const data = byName(sheet.doc, M, 'sheetData')[0]
  if (!data) return 'в листе нет данных'
  const rowEl = ensureRow(sheet, data, pos.row)
  rowEl.removeAttribute('spans')
  const c = ensureCell(sheet, rowEl, ref, pos.col)
  const style = Number(c.getAttribute('s') ?? 0)
  const wasFormula = !!child(c, M, 'f')
  const isDate = m.dateXf.has(style)

  let serial: number | null = null
  if (isDate && text !== '' && !text.startsWith('=')) {
    serial = textToSerial(text, m.date1904)
    if (serial === null && !NUM.test(text)) return 'в ячейке с датой нужна дата вида 2026-12-13 (или 2026-12-13 14:30)'
  }

  // чистим старое содержимое, оформление (атрибут s) остаётся
  for (const ch of Array.from(c.children)) c.removeChild(ch)
  c.removeAttribute('t')
  let cell: XCell
  const mk = (tag: string) => sheet.doc.createElementNS(M, tag)
  if (text === '') {
    cell = { text: '', raw: '', kind: 'empty', formula: false, locked: false }
  } else if (text.startsWith('=') && text.length > 1) {
    const f = mk('f')
    f.textContent = text.slice(1)
    c.appendChild(f)
    cell = { text: '', raw: text, kind: 'empty', formula: true, locked: false }
    m.formulasTouched = true
  } else if (serial !== null || (isDate && NUM.test(text))) {
    const v = mk('v')
    const num = serial ?? Number(text.replace(',', '.'))
    v.textContent = String(num)
    c.appendChild(v)
    cell = { text: serialToText(num, m.date1904), raw: serialToText(num, m.date1904), kind: 'date', formula: false, locked: false }
  } else if (before?.kind === 'bool' && /^(TRUE|FALSE)$/i.test(text)) {
    const on = text.toUpperCase() === 'TRUE'
    c.setAttribute('t', 'b')
    const v = mk('v')
    v.textContent = on ? '1' : '0'
    c.appendChild(v)
    cell = { text: on ? 'TRUE' : 'FALSE', raw: on ? 'TRUE' : 'FALSE', kind: 'bool', formula: false, locked: false }
  } else if (NUM.test(text) && !/^[+-]?0\d/.test(text)) {
    const v = mk('v')
    v.textContent = String(Number(text.replace(',', '.')))
    c.appendChild(v)
    cell = { text: v.textContent, raw: v.textContent, kind: 'number', formula: false, locked: false }
  } else {
    c.setAttribute('t', 'inlineStr')
    const is = mk('is')
    const t = mk('t')
    t.setAttributeNS(XML_NS, 'xml:space', 'preserve')
    t.textContent = text
    is.appendChild(t)
    c.appendChild(is)
    cell = { text, raw: text, kind: 'text', formula: false, locked: false }
  }
  if (wasFormula || cell.formula) m.formulasTouched = true
  growDimension(sheet, pos.row, pos.col)
  if (cell.kind === 'empty' && !cell.formula) sheet.cells.delete(ref)
  else sheet.cells.set(ref, cell)
  const first = sheet.edits.get(ref)?.before ?? before?.raw ?? ''
  if (first === cell.raw) sheet.edits.delete(ref)
  else sheet.edits.set(ref, { before: first, after: cell.raw })
  return null
}

export interface XlsxChanges {
  count: number
  lines: string[]
}
export function xlsxChanges(m: XlsxModel): XlsxChanges {
  const lines: string[] = []
  let count = 0
  for (const s of m.sheets)
    for (const [ref, e] of s.edits) {
      count++
      lines.push(`${s.name}!${ref}: «${snip(e.before, 24)}» → «${snip(e.after, 24)}»`)
    }
  return { count, lines }
}

/** Порядок элементов workbook.xml по схеме: calcPr стоит перед этими. */
const AFTER_CALC = ['oleSize', 'customWorkbookViews', 'pivotCaches', 'smartTagPr', 'smartTagTypes', 'webPublishing', 'fileRecoveryPr', 'webPublishObjects', 'extLst']

export async function buildXlsx(m: XlsxModel): Promise<Blob> {
  for (const s of m.sheets) if (s.edits.size) m.zip.file(s.path, serializeXml(s.doc))
  const edited = m.sheets.some(s => s.edits.size)
  if (edited) {
    const root = m.workbook.documentElement
    let calc = child(root, M, 'calcPr')
    if (!calc) {
      calc = m.workbook.createElementNS(M, 'calcPr')
      const next = Array.from(root.children).find(e => AFTER_CALC.includes(e.localName))
      root.insertBefore(calc, next ?? null)
    }
    calc.setAttribute('fullCalcOnLoad', '1')
    m.zip.file('xl/workbook.xml', serializeXml(m.workbook))
  }
  if (edited && m.formulasTouched && m.zip.file('xl/calcChain.xml')) {
    m.zip.remove('xl/calcChain.xml')
    const ct = await readPart(m.zip, '[Content_Types].xml')
    if (ct) m.zip.file('[Content_Types].xml', ct.replace(/<Override[^>]*PartName="\/xl\/calcChain\.xml"[^>]*\/>/, ''))
    const rels = await readPart(m.zip, 'xl/_rels/workbook.xml.rels')
    if (rels) m.zip.file('xl/_rels/workbook.xml.rels', rels.replace(/<Relationship\b[^>]*calcChain[^>]*\/>/, ''))
  }
  return writeBlob(m.zip, XLSX_MIME)
}
