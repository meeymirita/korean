import { after, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { close, load, stubLocalStorage } from './_load.mjs'

stubLocalStorage()
const { mistakeWords, mistakeTasks, mistakeDiary } = await load('/src/data/mistakes.ts')
const { G } = await load('/src/data/korean/grammar.ts')
const { normalize } = await load('/src/stores/progress.ts')
const { D } = await load('/src/data/korean/words.ts')
after(close)

const stat = (ok, bad, streak = 0) => ({ ok, bad, streak, last: 1 })
function data(map) {
  const p = normalize({ v: 1 })
  for (const [k, s] of Object.entries(map)) p.words[k] = s
  return p
}
const [a, b, c, d] = D.slice(0, 4).map(x => x.k)

describe('мои ошибки', () => {
  test('слова без ошибок и чужие слова не попадают', () => {
    const p = data({ [a]: stat(5, 0), 'нет такого': stat(0, 9), [b]: stat(1, 1) })
    assert.deepEqual(mistakeWords(p).map(m => m.word.k), [b])
  })

  test('сначала где больше ошибок, при равенстве где выше доля неверных', () => {
    const p = data({ [a]: stat(0, 2), [b]: stat(10, 5), [c]: stat(1, 2), [d]: stat(0, 1) })
    assert.deepEqual(mistakeWords(p).map(m => m.word.k), [b, a, c, d])
  })

  test('выученное слово с ошибками в прошлом помечено, лимит работает', () => {
    const p = data({ [a]: stat(6, 2, 5), [b]: stat(0, 1) })
    const m = mistakeWords(p)
    assert.equal(m.find(x => x.word.k === a).learned, true)
    assert.equal(m.find(x => x.word.k === b).learned, false)
    assert.equal(mistakeWords(p, 1).length, 1)
  })

  test('тренировка: по заданию на слово с ошибкой, ответ среди вариантов; без ошибок пусто', () => {
    const p = data({ [a]: stat(0, 2), [b]: stat(0, 3), [c]: stat(0, 1) })
    const t = mistakeTasks(p, 10)
    assert.equal(t.length, 3)
    assert.deepEqual(new Set(t.map(x => x.word)).size, 3)
    for (const x of t) assert.ok(x.options.includes(x.answer))
    assert.deepEqual(mistakeTasks(data({ [a]: stat(4, 0) })), [])
  })
})

describe('дневник ошибок по темам', () => {
  const NOW = 1_800_000_000_000
  const DAY = 86_400_000
  const card = G.find(g => g.st === 'ok')
  const e = (ago, ok, g, q) => ({ t: NOW - ago * DAY, w: null, ok, s: 'game', d: { g, q, a: 'верно', y: 'не то' } })

  test('собирает ошибки по правилам, сначала где их больше, с тремя свежими разными примерами', () => {
    const log = [
      e(0, false, card.id, 'пример 4'), e(1, false, card.id, 'пример 3'), e(1, false, card.id, 'пример 3'), e(2, false, card.id, 'пример 2'), e(3, false, card.id, 'пример 1'), e(3, true, card.id, 'пример 0'),
      e(0, false, 'num', 'число'), e(0, true, 'num', 'число 2'),
      e(1, true, 'part', 'без ошибок'),
      e(2, false, 'нет такого', 'чужое'),
      e(40, false, 'when', 'давно'),
    ]
    const rows = mistakeDiary(log, 30, 12, NOW)
    assert.deepEqual(rows.map(r => r.id), [`rule:${card.id}`, 'mode:num'], 'правила без ошибок, чужие и старше 30 дней не попадают')
    assert.equal(rows[0].bad, 5)
    assert.equal(rows[0].total, 6)
    assert.equal(rows[0].share, 83)
    assert.deepEqual(rows[0].examples.map(x => x.q), ['пример 4', 'пример 3', 'пример 2'])
    assert.ok(rows[0].link.query.game, 'есть ссылка потренировать')
    assert.equal(rows[1].share, 50)
  })

  test('лимит строк работает', () => {
    const log = ['num', 'when', 'form'].map(g => e(0, false, g, 'x'))
    assert.equal(mistakeDiary(log, 30, 2, NOW).length, 2)
  })
})
