// Темы для сервера: недельный отчёт по занятиям (PDF в Telegram) считает ответы по темам слов и по правилам грамматики.
// Пишет backend/src/study/topics.ts из данных сайта: слово для заданий → названия его тем, id правила → корейское название.
// Запуск: node scripts/build-study-topics.mjs (после смены слов или грамматики; сам собирается через `npm run sync`).
// Тест tests/study-topics.test.mjs следит, что файл не отстал.
import { writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { close, load, stubLocalStorage } from '../tests/_load.mjs'

export const OUT = fileURLToPath(new URL('../backend/src/study/topics.ts', import.meta.url))

export async function data() {
  stubLocalStorage()
  const { STUDY } = await load('/src/data/korean/study.ts')
  const { CATN } = await load('/src/data/korean/words.ts')
  const { G } = await load('/src/data/korean/grammar.ts')
  const words = {}
  for (const d of STUDY) {
    const names = [...new Set(d.c.map(c => CATN[c] ?? c))]
    if (names.length) words[d.k] ??= names // служебные слова (вопросы, частицы) без темы в отчёт по темам не идут
  }
  const rules = Object.fromEntries(G.map(g => [g.id, g.ko.replace(/\s+/g, ' ').trim()]))
  return { words, rules }
}

export async function build() {
  const { words, rules } = await data()
  const w = Object.entries(words).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`)
  const r = Object.entries(rules).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`)
  return `// Файл создаёт scripts/build-study-topics.mjs из данных сайта, руками не править.
/** Слово для заданий → названия его тем (как на сайте). */
export const WORD_TOPICS: Record<string, string[]> = {
${w.join('\n')}
}

/** Id карточки грамматики → её название (корейское). */
export const RULE_NAMES: Record<string, string> = {
${r.join('\n')}
}
`
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(OUT, await build())
  close()
  console.log('записано:', OUT)
}
