// Тест влога-урока «Эмоции»: три вкладки по стилям речи, пары из фраз влога.
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { close, load } from './_load.mjs'

const T = await load('/src/data/korean/vlog-test.ts')
const { passes } = await load('/src/data/korean/vlog-study.ts')
const { VLOGS } = await load('/src/data/korean/vlogs.ts')
after(close)

const lines = id => passes(VLOGS.find(v => v.id === id).lines).first

test('«Эмоции»: три вкладки, в каждой начальные формы и фразы своего стиля, пометка из перевода убрана', () => {
  const tabs = T.styleTabs(lines('sony-emotions'))
  assert.deepEqual(tabs.map(t => t.id), ['polite', 'casual', 'formal'])
  const all = VLOGS.find(v => v.id === 'sony-emotions').lines
  const base = all.filter(l => !/\((вежливо|неформально|формально)\)/.test(l.ru))
  assert.equal(base.length, 6)
  for (const t of tabs) {
    for (const b of base) assert.ok(t.pairs.some(p => p.k === b.ko), `${t.id}: нет начальной формы ${b.ko}`)
    assert.ok(t.pairs.every(p => !/вежливо|формально/.test(p.t)), `${t.id}: пометка стиля осталась`)
    assert.equal(new Set(t.pairs.map(p => p.k)).size, t.pairs.length, 'корейские слова вкладки не повторяются')
    assert.equal(new Set(t.pairs.map(p => p.t)).size, t.pairs.length, 'переводы вкладки не повторяются: пара однозначна')
  }
  // все фразы влога где-то есть: ничего не потеряно
  for (const l of all) assert.ok(tabs.some(t => t.pairs.some(p => p.k === l.ko)), l.ko)
  assert.equal(tabs[0].pairs.length, 12)
  assert.equal(tabs[1].pairs.length, 11)
  assert.equal(tabs[2].pairs.length, 11)
})

test('hasMatch: только для влога-урока, обычный тест остаётся у ChoiSusu', () => {
  assert.ok(T.hasMatch('sony-emotions'))
  assert.ok(!T.hasMatch('choisusu-hobby') && T.hasTest('choisusu-hobby'))
  assert.ok(!T.hasTest('sony-emotions'))
})
