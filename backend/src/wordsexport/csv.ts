/** Сборка CSV «Мои слова» (чистые функции, без базы). */

export const WORDS_CSV_HEAD = ['Корейский', 'Чтение', 'Перевод', 'Очки', 'Верных', 'Ошибок', 'Выучено'] as const

export interface WordsCsvRow {
  ko: string
  reading: string
  ru: string
  /** очки слова: серия верных ответов подряд (верно +1, ошибка −1, выучено на 5) */
  score: number
  ok: number
  bad: number
  known: boolean
}

/** Поле CSV: в кавычки, если есть запятая, кавычка, перенос или край-пробел; кавычка удваивается; ячейка не должна читаться Excel как формула. */
export function csvField(v: string | number): string {
  let s = String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s
  return /[",\r\n]|^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Поле для Anki: без табуляции и переносов (они ломают строку) и лишних пробелов. */
const ankiField = (v: string) => v.replace(/[\t\r\n]+/g, ' ').trim()

/**
 * Текст для импорта в Anki («Файл → Импорт», разделитель табуляция): лицевая сторона корейское слово, оборот перевод и чтение.
 * Заголовочные строки `#…` Anki читает сам: разделитель, колонки, колода и тип записи; в метках `uri-mal` и `vyucheno` (если слово выучено).
 */
export function buildWordsAnki(rows: WordsCsvRow[]): string {
  const lines = ['#separator:tab', '#html:false', '#notetype:Basic', '#deck:우리말', '#columns:Front\tBack\tTags', '#tags column:3']
  for (const r of rows) lines.push([ankiField(r.ko), ankiField(r.reading ? `${r.ru} (${r.reading})` : r.ru), r.known ? 'uri-mal vyucheno' : 'uri-mal'].join('\t'))
  return lines.join('\n') + '\n'
}

/** Текст файла: BOM UTF-8 (Excel узнаёт кодировку), строки через CRLF, первая строка заголовок. */
export function buildWordsCsv(rows: WordsCsvRow[]): string {
  const lines = [WORDS_CSV_HEAD.map(csvField).join(',')]
  for (const r of rows) lines.push([r.ko, r.reading, r.ru, r.score, r.ok, r.bad, r.known ? 'да' : 'нет'].map(csvField).join(','))
  return '﻿' + lines.join('\r\n') + '\r\n'
}
