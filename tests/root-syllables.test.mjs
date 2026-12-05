import { after, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { close, load, stubLocalStorage } from './_load.mjs'

stubLocalStorage()
const S = await load('/src/data/korean/root-syllables.ts')
const { D } = await load('/src/data/korean/words.ts')
after(close)

const known = new Set(D.map(d => d.k))

describe('корневые слоги (страница «Слова»)', () => {
  test('слова без плюса есть в словаре сайта, «+слова» в нём ещё нет', () => {
    const miss = []
    const dup = []
    for (const e of S.allSylWords()) {
      const { k, extra } = S.parseSylWord(e)
      if (!extra && !known.has(k)) miss.push(k)
      if (extra && known.has(k)) dup.push(k)
    }
    assert.deepEqual([...new Set(miss)], [], 'этих слов нет в словаре: уберите или пометьте плюсом')
    assert.deepEqual([...new Set(dup)], [], 'эти слова уже в словаре: уберите плюс')
  })

  test('у «+слова» есть перевод, у каждой строки есть слова и значение', () => {
    for (const e of S.allSylWords()) {
      const p = S.parseSylWord(e)
      if (p.extra) assert.ok(p.note, `нет перевода у +${p.k}`)
    }
    for (const r of [...S.SYL_MAIN, ...S.SYL_MORE]) assert.ok(r.s && r.m && r.w.length >= 2, r.s)
    for (const t of [...S.SYL_TRAPS, ...S.SYL_TRAPS_MORE]) assert.ok(t.m.length >= 2 && t.m.every(m => m.m && m.w.length), t.s)
  })

  test('в списках слово не повторяется внутри одной строки', () => {
    for (const r of [...S.SYL_MAIN, ...S.SYL_MORE]) {
      const ks = r.w.map(e => S.parseSylWord(e).k)
      assert.equal(new Set(ks).size, ks.length, r.s)
    }
  })

  test('сборка слов: слово целиком есть в словаре, части складываются в него', () => {
    for (const b of S.SYL_BUILD) {
      assert.ok(known.has(b.k), b.k)
      assert.equal(b.parts.map(p => p[0]).join(''), b.k, `части не складываются в ${b.k}`)
    }
  })

  test('в данных нет иероглифов (решение владельца: только хангыль и русский)', () => {
    const all = JSON.stringify([S.SYL_MAIN, S.SYL_TRAPS, S.SYL_MORE, S.SYL_TRAPS_MORE, S.SYL_SKIP, S.SYL_BUILD])
    assert.ok(!/[㐀-鿿぀-ヿ]/.test(all))
  })

  test('rootsOf: слоги, в которых слово названо примером', () => {
    const r = S.rootsOf('학교')
    assert.ok(r.some(x => x.s === '학'))
    assert.ok(r.some(x => x.s === '교' && x.m === 'школа'))
    assert.deepEqual(S.rootsOf('нет такого'), [])
  })
})
