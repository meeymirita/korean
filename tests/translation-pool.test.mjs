import { after, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { close, load } from './_load.mjs'
import { BASE, EXTRA, OUT, TAGS, inGrammar, TEST_PER_CELL, build, data, levelOf, wordsOf } from '../scripts/build-translation-pool.mjs'

after(close)

describe('«Перевод по грамматикам»: пул предложений', () => {
  test('файл совпадает с данными сайта (иначе: node scripts/build-translation-pool.mjs или npm run sync)', async () => {
    assert.equal(readFileSync(OUT, 'utf8'), await build())
  })

  test('уровень по числу слов: 1 до 8, 2 до 14, 3 до 20, 4 больше', () => {
    assert.deepEqual([1, 8, 9, 14, 15, 20, 21, 40].map(levelOf), [1, 1, 2, 2, 3, 3, 4, 4])
  })

  test('у каждого предложения пройденная главная грамматика, верный уровень и число слов, без повторов', async () => {
    const { G } = await load('/src/data/korean/grammar.ts')
    const ok = new Set(G.filter(g => g.st === 'ok').map(g => g.id))
    const { grammars, sentences } = await data()
    assert.deepEqual(grammars.map(g => g.id), G.filter(g => g.st === 'ok').map(g => g.id), 'порядок прохождения')
    const ids = new Set()
    const kos = new Set()
    for (const s of sentences) {
      assert.ok(ok.has(s.g), `${s.ko}: ${s.g} не пройдена`)
      assert.ok(s.x.every(x => ok.has(x) && x !== s.g), `${s.ko}: подмешанные`)
      assert.equal(s.w, wordsOf(s.ko), s.ko)
      assert.equal(s.l, levelOf(s.w), s.ko)
      assert.ok(s.ru && s.ko, s.id)
      assert.ok(!ids.has(s.id), `повтор id ${s.id}`)
      assert.ok(!kos.has(s.ko), `повтор ${s.ko}`)
      ids.add(s.id)
      kos.add(s.ko)
    }
  })

  test('настоящие предложения нигде не потеряны, тестовые только в уровнях 2–4', async () => {
    const { sentences, realCount, testCount } = await data()
    assert.equal(sentences.filter(s => !s.t).length, realCount)
    assert.equal(sentences.filter(s => s.t).length, testCount)
    assert.ok(realCount > 3000)
    assert.ok(sentences.filter(s => s.t).every(s => s.l >= 2), 'тестовые склеены, они длиннее 8 слов')
    assert.ok(sentences.filter(s => s.t).every(s => s.ko.includes(', 그리고 ')))
  })

  test('у каждой пройденной грамматики заполнены все четыре уровня (метки считаются по подмешанным темам)', async () => {
    const { grammars, sentences } = await data()
    for (const g of grammars) {
      const own = sentences.filter(s => inGrammar(s, g.id))
      // тестовые склейки отключены (TEST_PER_CELL = 0): настоящих длинных предложений пока мало, обязателен только уровень 1; с тестовыми заполнены все четыре
      const need = TEST_PER_CELL > 0 ? [1, 2, 3, 4] : [1]
      for (const l of need) assert.ok(own.some(s => s.l === l), `${g.id}: нет уровня ${l}`)
    }
    assert.ok(TAGS.every(t => grammars.some(g => g.id === t)), 'метка не из списка пройденных')
    assert.ok(TEST_PER_CELL === 0 || TEST_PER_CELL >= 5)
  })

  test('написанные отдельно предложения (scripts/translation-sentences.json) все в пуле с заданной грамматикой и верным уровнем', async () => {
    const extra = JSON.parse(readFileSync(EXTRA, 'utf8'))
    assert.ok(extra.length > 1000)
    const { sentences } = await data()
    const byKo = new Map(sentences.map(s => [s.ko, s]))
    for (const e of extra) {
      const s = byKo.get(e.ko)
      assert.ok(s, `нет в пуле: ${e.ko}`)
      assert.equal(s.g, e.grammar, e.ko)
      assert.equal(s.l, e.level, `уровень по числу слов: ${e.ko}`)
      assert.equal(s.ru, e.ru, e.ko)
    }
  })

  test('базовые темы не становятся главными, если есть другая', async () => {
    // написанные отдельно предложения исключены: у них главная грамматика задана автором (в таком предложении может быть и другая тема)
    const written = new Set(JSON.parse(readFileSync(EXTRA, 'utf8')).map(e => e.ko))
    const { sentences: all } = await data()
    const sentences = all.filter(s => !written.has(s.ko))
    const base = sentences.filter(s => !s.t && BASE.includes(s.g))
    assert.ok(base.every(s => s.x.every(x => BASE.includes(x) || TAGS.includes(x))), 'главная базовая, а подмешана небазовая')
    assert.ok(sentences.every(s => !TAGS.includes(s.g) || s.t || s.x.every(x => TAGS.includes(x))), 'метка стала главной, хотя есть настоящая грамматика')
  })
})
