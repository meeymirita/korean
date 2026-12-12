import { after, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { close } from './_load.mjs'
import { OUT, build, data } from '../scripts/build-study-topics.mjs'

after(close)

describe('темы для недельного отчёта по занятиям', () => {
  test('файл совпадает с данными сайта (иначе: node scripts/build-study-topics.mjs)', async () => {
    assert.equal(readFileSync(OUT, 'utf8'), await build())
  })

  test('в списке только слова с темой, у каждой карточки есть название', async () => {
    const { words, rules } = await data()
    assert.ok(Object.keys(words).length > 500)
    for (const [k, topics] of Object.entries(words)) assert.ok(topics.length > 0, k)
    for (const [id, name] of Object.entries(rules)) assert.ok(name, id)
  })
})
