import { after, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { close, load } from './_load.mjs'

after(close)
const { EXPR_GROUPS, needMet } = await load('/src/data/korean/expressions.ts')
const { G } = await load('/src/data/korean/grammar.ts')

const all = EXPR_GROUPS.flatMap(g => g.items.map(x => ({ g, x })))
// грамматика, которой нет среди пройденного: в примерах без `need` её быть не должно
const FORBIDDEN = /(아서|어서|해서|니까|려고|러 가|지만|ㄹ까요|(?<![주 ])세요|고 싶|수 있|지 않|지 마|(?<![가-힣])면 |(?<![하리])고 [가-힣]|[가-힣]면서)/

describe('«Выражения»', () => {
  test('у каждого выражения есть форма, значение и пример с переводом; формы не повторяются в группе', () => {
    assert.ok(EXPR_GROUPS.length >= 30)
    for (const g of EXPR_GROUPS) {
      assert.ok(g.ko && g.ru && g.items.length >= 2, g.ko)
      assert.equal(new Set(g.items.map(x => x.ko)).size, g.items.length, `повтор в «${g.ko}»`)
      for (const x of g.items) assert.ok(x.ko && x.ru && x.ex[0] && x.ex[1], `${g.ko}: ${x.ko}`)
    }
  })

  test('без китайских и японских знаков, перевод «я» без рода', () => {
    for (const { x } of all) {
      const text = [x.ko, x.ru, ...x.ex].join(' ')
      assert.ok(!/[一-鿿぀-ヿ]/.test(text), text)
      assert.ok(!/(?:^|[\s«(])я\s+[а-яё]+(?:л|ла)(?![а-яё(])/i.test(x.ex[1]), `род у «я»: ${x.ex[1]}`)
    }
  })

  test('примеры без `need` не используют непройденную грамматику', () => {
    for (const { g, x } of all.filter(a => !a.x.need)) {
      assert.ok(!FORBIDDEN.test(x.ex[0]), `${g.ko}: «${x.ex[0]}» нужна тема, допиши need`)
    }
  })

  test('дополнительные примеры (`more`) требуют непройденной темы и не пустые; `need` ссылается на карточки или ожидаемые темы', () => {
    const ids = new Set(G.map(c => c.id))
    const later = new Set(['myeon', 'jida'])
    for (const { x } of all.filter(a => a.x.need)) for (const id of x.need) assert.ok(ids.has(id) || later.has(id), `неизвестная тема ${id}`)
    for (const { x } of all.filter(a => a.x.more)) for (const m of x.more) {
      assert.ok(m.ex[0] && m.ex[1] && m.need.length, `${x.ko}: пустой дополнительный пример`)
      for (const id of m.need) assert.ok(ids.has(id) || later.has(id), `неизвестная тема ${id}`)
    }
    const passedNone = new Set()
    assert.ok(all.some(({ x }) => !needMet(x, passedNone)), 'есть то, что откроется позже')
    const every = new Set(['next_go', 'aseo', 'next_mot', 'ege', 'jima_seyo', 'nun', 'myeon', 'jida'])
    assert.ok(all.every(({ x }) => needMet(x, every)), 'после прохождения всех тем открывается всё')
  })

  test('сейчас открыто не меньше 100 выражений', () => {
    const passed = new Set(G.filter(c => c.st === 'ok').map(c => c.id))
    assert.ok(all.filter(({ x }) => needMet(x, passed)).length >= 100)
  })
})
