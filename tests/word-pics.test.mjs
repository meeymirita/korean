// Картинки к словам: каждая запись ведёт на существующий файл, слова есть в словаре, файлы не тяжёлые.
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { close, load } from './_load.mjs'

const P = await load('/src/data/korean/word-pics.ts')
const { D } = await load('/src/data/korean/words.ts')
after(close)

const dir = fileURLToPath(new URL('../frontend/public/word-pics/', import.meta.url))
const ids = Object.values(P.WORD_PICS).flat()

test('каждая запись ведёт на существующий файл, повторов номера нет', { skip: !existsSync(dir) && 'картинок нет (они не в git)' }, () => {
  for (const id of ids) {
    assert.ok(existsSync(dir + id + '.webp'), id)
    assert.ok(existsSync(dir + 's/' + id + '.webp'), 'нет миниатюры ' + id)
  }
  assert.equal(new Set(ids).size, ids.length, 'один номер у двух слов')
  assert.ok(readdirSync(dir).filter(f => f.endsWith('.webp')).every(f => statSync(dir + f).size < 120_000), 'картинка тяжелее 120 КБ')
  assert.ok(readdirSync(dir + 's/').every(f => statSync(dir + 's/' + f).size < 40_000), 'миниатюра тяжелее 40 КБ')
})

test('слова с картинкой есть в словаре, picUrl и picOf согласованы', () => {
  const dict = new Set(D.map(d => d.k))
  const missing = Object.keys(P.WORD_PICS).filter(k => !dict.has(k))
  assert.deepEqual(missing, [], 'слов нет в словаре')
  assert.equal(P.picUrl('기쁨'), '/word-pics/w075-b.webp')
  assert.equal(P.picThumb('기쁨'), '/word-pics/s/w075-b.webp')
  assert.equal(P.picUrl('нет такого'), '')
  assert.ok(Object.keys(P.WORD_PICS).length >= 500)
})
