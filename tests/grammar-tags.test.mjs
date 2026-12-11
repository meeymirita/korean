import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { load, close } from './_load.mjs'

after(close)

// теги-грамматики на странице массовой загрузки картинок (/upload): только пройденное, корректные теги, без повторов
const { G } = await load('/src/data/korean/grammar.ts')
const { passedGrammarTags, grammarTagOf } = await load('/src/lib/grammarTags.ts')
const { cleanTag, MAX_TAG_LEN } = await load('/src/lib/tags.ts')

test('в списке только пройденные карточки: ни заглушек, ни «ещё рано»', () => {
  const tags = passedGrammarTags()
  assert.ok(tags.length > 20)
  for (const t of tags) {
    const g = G.find(x => x.id === t.id)
    assert.equal(g.st, 'ok', t.id)
    assert.ok(!g.ahead, t.id)
  }
})

test('каждый тег уже чистый (по правилам тегов), не длиннее предела и без повторов', () => {
  const tags = passedGrammarTags()
  assert.equal(new Set(tags.map(t => t.tag)).size, tags.length)
  for (const t of tags) {
    assert.equal(cleanTag(t.tag), t.tag)
    assert.ok(t.tag.length > 0 && t.tag.length <= MAX_TAG_LEN, t.tag)
    assert.ok(t.ko && t.ru)
  }
})

test('русские пояснения из названия в тег не попадают', () => {
  assert.equal(grammarTagOf('에 (когда): в пятницу, на выходных'), '에')
  assert.equal(grammarTagOf('도 (тоже)'), '도')
  assert.equal(grammarTagOf('시 / 분: который час'), '시-분')
  assert.equal(grammarTagOf('은 / 는'), '은-는')
  assert.equal(grammarTagOf('(으)ㄹ 거예요'), '으ㄹ-거예요')
})

test('число тегов растёт вместе с пройденным: столько же, сколько карточек ok без повторов тегов', () => {
  const expected = new Set(G.filter(g => g.st === 'ok').map(g => grammarTagOf(g.ko)))
  assert.equal(passedGrammarTags().length, expected.size)
})
