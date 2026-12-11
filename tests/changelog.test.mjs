import { after, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { close, load } from './_load.mjs'
import { OUT, build, dateRu } from '../scripts/build-changelog.mjs'

after(close)

describe('CHANGELOG.md', () => {
  test('файл совпадает с «Историей» сайта (иначе: node scripts/build-changelog.mjs)', async () => {
    assert.equal(readFileSync(OUT, 'utf8'), await build())
  })

  test('каждая запись истории попала в файл, новое сверху', async () => {
    const { HISTORY } = await load('/src/data/history.ts')
    const text = readFileSync(OUT, 'utf8')
    for (const e of HISTORY) assert.ok(text.includes(`### ${e.title}`), `нет записи «${e.title}»`)
    assert.ok(text.indexOf(`### ${HISTORY[0].title}`) < text.indexOf(`### ${HISTORY.at(-1).title}`))
  })

  test('дата словами', () => {
    assert.equal(dateRu('2026-12-11'), '11 декабря 2026')
    assert.equal(dateRu('2026-01-05'), '5 января 2026')
  })
})
