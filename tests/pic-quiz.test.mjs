// «Угадай по картинке»: шесть разных картинок, верная среди них, одинаковых переводов нет, слова с ошибками идут первыми.
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { close, load } from './_load.mjs'

const Q = await load('/src/data/korean/pic-quiz.ts')
const { picUrl } = await load('/src/data/korean/word-pics.ts')
const { STUDY } = await load('/src/data/korean/study.ts')
after(close)

test('серия: 10 задач, у каждой 6 разных картинок, верная на своём месте, переводы не повторяются', () => {
  for (let t = 0; t < 30; t++) {
    const rounds = Q.picRounds()
    assert.equal(rounds.length, Q.PIC_ROUND)
    assert.equal(new Set(rounds.map(r => r.word.k)).size, rounds.length, 'слова не повторяются')
    for (const r of rounds) {
      assert.equal(r.options.length, Q.PIC_OPTIONS)
      assert.equal(new Set(r.options.map(o => o.url)).size, Q.PIC_OPTIONS, 'картинки разные')
      assert.equal(r.options[r.correct].k, r.word.k)
      assert.equal(r.options[r.correct].url, picUrl(r.word.k))
      const ru = r.options.map(o => STUDY.find(w => w.k === o.k).t)
      assert.equal(new Set(ru).size, ru.length, 'у двух картинок один перевод')
    }
  }
})

test('слова из STUDY, а не «дополнительные»; слова с ошибками первыми', () => {
  const weak = ['사람', '친구', '아기']
  const rounds = Q.picRounds(10, weak)
  const have = weak.filter(k => picUrl(k))
  assert.deepEqual(new Set(rounds.slice(0, have.length).map(r => r.word.k)), new Set(have))
  for (const r of rounds) assert.ok(STUDY.some(w => w.k === r.word.k))
})
