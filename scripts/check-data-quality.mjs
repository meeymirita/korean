#!/usr/bin/env node
/**
 * Проверка качества данных одним запуском (идёт в CI, `npm run data:check`): всё, что ломается молча и потом всплывает в заданиях.
 *  - у каждого слова словаря есть корейская запись, чтение и перевод;
 *  - слова не повторяются;
 *  - у каждого предложения-примера слов для заданий (`STUDY`) есть перевод;
 *  - переводы не пустые, без иероглифов в корейском тексте (китайские и японские знаки на платформе запрещены);
 *  - предложения «Перевода по грамматикам» не повторяются внутри одной грамматики и уровня и имеют перевод.
 * Выход: код 0, если всё чисто; иначе список нарушений и код 1.
 */
import { readFileSync } from 'node:fs'
import { close, load, stubLocalStorage } from '../tests/_load.mjs'

stubLocalStorage()
const { D } = await load('/src/data/korean/words.ts')
const { STUDY } = await load('/src/data/korean/study.ts')
const { TRANSLATIONS } = await load('/src/data/korean/translations.ts')
const pool = JSON.parse(readFileSync(new URL('./translation-sentences.json', import.meta.url), 'utf8'))
await close()

const problems = []
const fail = (kind, text) => problems.push(`${kind}: ${text}`)

const seen = new Map()
for (const w of D) {
  if (!w.k?.trim()) fail('слово без записи', `№${w.n}`)
  if (!w.r?.trim()) fail('слово без чтения', `${w.k} (№${w.n})`)
  if (!w.t?.trim()) fail('слово без перевода', `${w.k} (№${w.n})`)
  if (seen.has(w.k)) fail('повтор слова', `${w.k}: №${seen.get(w.k)} и №${w.n}`)
  else seen.set(w.k, w.n)
}
for (const w of STUDY) if (w.s && !TRANSLATIONS[w.s]?.trim()) fail('пример без перевода', `${w.k} (№${w.n}): ${w.s}`)
for (const [ko, ru] of Object.entries(TRANSLATIONS)) {
  if (!ru?.trim()) fail('пустой перевод', ko)
  if (/[一-鿿぀-ヿ]/.test(ko)) fail('иероглифы в корейском тексте', ko)
}
const poolSeen = new Set()
for (const p of pool) {
  if (!p.ko?.trim() || !p.ru?.trim()) fail('предложение пула без текста или перевода', JSON.stringify(p).slice(0, 80))
  const key = `${p.grammar}|${p.level}|${p.ko}`
  if (poolSeen.has(key)) fail('повтор в пуле', `${p.grammar}, уровень ${p.level}: ${p.ko}`)
  poolSeen.add(key)
}

if (problems.length) {
  console.error(`Качество данных: нарушений ${problems.length}`)
  for (const p of problems.slice(0, 60)) console.error(' -', p)
  process.exit(1)
}
console.log(`Качество данных в порядке: слов ${D.length}, переводов ${Object.keys(TRANSLATIONS).length}, предложений пула ${pool.length}`)
