// Банк предложений для режимов с одним пропуском (`src/game/bank.ts`): у каждого задания один верный ответ, три разных неверных, предложение сайта разбирается целиком.
import { describe, expect, it } from 'vitest'
import { analyze } from '@/data/korean/parse'
import { bankCounter, bankFuture, bankOnly, bankPlace, bankQuestion, bankToo, tooAtItems, type BankItem } from '@/game/bank'

const FAMILIES: [string, () => BankItem[], number][] = [
  ['«тоже»', bankToo, 80],
  ['«тоже» с 에 / 에서 (шаблоны)', tooAtItems, 150],
  ['«только»', bankOnly, 80],
  ['место 에 / 에서', bankPlace, 300],
  ['будущее', bankFuture, 100],
  ['вопросительные слова', bankQuestion, 100],
  ['счётные слова', bankCounter, 60],
]

const BAD = /undefined|NaN|\[object|null/
const CJK = /[぀-ヿ一-鿿]/

describe('банк предложений: задания с одним пропуском', () => {
  for (const [name, make, min] of FAMILIES) {
    describe(name, () => {
      const items = make()

      it(`заданий не меньше ${min}, номера не повторяются`, () => {
        expect(items.length).toBeGreaterThanOrEqual(min)
        expect(new Set(items.map(x => x.id)).size).toBe(items.length)
      })

      it('верный ответ один: три разных неверных, ни один не равен верному, всего 4 разных варианта (сто выдач на задание)', () => {
        for (const it of items) {
          expect(it.right, it.id).toBeTruthy()
          for (let k = 0; k < 20; k++) {
            const wrong = it.wrong()
            expect(wrong.length, `${it.id}: ${wrong}`).toBe(3)
            expect(new Set(wrong).size, `${it.id}: ${wrong}`).toBe(3)
            expect(wrong.includes(it.right), `${it.id}: верный среди неверных ${wrong}`).toBe(false)
            for (const w of wrong) expect(w.trim(), it.id).toBeTruthy()
          }
        }
      })

      it('в предложении и в переводе нет мусора и иероглифов, есть пояснение', () => {
        for (const it of items) {
          const text = [it.pre, it.post, it.ru, it.right, it.why].join(' ')
          expect(BAD.test(text), it.id).toBe(false)
          expect(CJK.test(text), it.id).toBe(false)
          expect(it.ru.trim().length, it.id).toBeGreaterThan(3)
          expect(it.why.trim().length, it.id).toBeGreaterThan(3)
          expect((it.pre + it.post).trim().length, it.id).toBeGreaterThan(0)
        }
      })

      it('собранное предложение разбирается целиком: нет слов «нет в словаре»', () => {
        for (const it of items) {
          const ko = it.pre + it.right + it.post
          const unknown = analyze(ko).filter(s => s.type === 'unknown').map(s => s.text)
          expect(unknown, `${it.id}: «${ko}»`).toEqual([])
        }
      })
    })
  }

  it('«тоже» и «только»: в переводе есть «тоже / также» и «только / лишь»', () => {
    for (const it of bankToo()) expect(/тоже|также/i.test(it.ru), it.id).toBe(true)
    for (const it of tooAtItems()) expect(/тоже/i.test(it.ru), it.id).toBe(true)
    for (const it of bankOnly()) expect(/только|лишь/i.test(it.ru), it.id).toBe(true)
  })

  it('«тоже» и «только»: верный ответ заканчивается на 도 / 만, с 에 и 에서 склеен', () => {
    for (const it of [...bankToo(), ...tooAtItems()]) expect(['도', '에도', '에서도']).toContain(it.right)
    for (const it of bankOnly()) expect(['만', '에만', '에서만']).toContain(it.right)
  })

  it('место: верный ответ только 에 или 에서; у 에서 нет глаголов движения, «находиться» и «от, из»', () => {
    for (const it of bankPlace()) {
      expect(['에', '에서']).toContain(it.right)
      const lemmas = analyze(it.pre + it.right + it.post).filter(s => s.type === 'verb' && s.lemma).map(s => s.lemma!)
      if (it.right === '에서') for (const bad of ['가다', '오다', '있다', '없다', '살다', '가깝다', '내리다']) expect(lemmas, it.id).not.toContain(bad)
      else expect(lemmas.some(l => ['가다', '오다', '있다', '없다', '돌아가다', '들어가다', '올라가다', '다니다'].includes(l)), it.id).toBe(true)
    }
  })

  it('будущее: верный ответ «…ㄹ 거예요», среди неверных есть настоящее, прошедшее и неверное окончание', () => {
    for (const it of bankFuture()) {
      expect(it.right.endsWith(' 거예요'), it.id).toBe(true)
      const wrong = it.wrong()
      expect(wrong.some(w => /(ㄹ|을) 거예요$/.test(w)), `${it.id}: ${wrong}`).toBe(true)
      expect(wrong.some(w => /요$/.test(w) && !w.endsWith('거예요')), `${it.id}: ${wrong}`).toBe(true)
    }
  })

  it('вопросительные слова: слова-синонимы вместе не бывают (뭐 / 무엇, 누구 / 누가)', () => {
    for (const it of bankQuestion()) {
      const wrong = it.wrong()
      if (it.right === '뭐') expect(wrong, it.id).not.toContain('무엇')
      if (it.right === '무엇') expect(wrong, it.id).not.toContain('뭐')
      if (it.right === '누구' || it.right === '누가') expect(wrong.filter(w => w === '누구' || w === '누가'), it.id).toEqual([])
    }
  })

  it('счётные слова: «двойные» пары (병 / 잔, 권 / 장, 그릇 / 잔) и «개» в неверных не встречаются', () => {
    const PAIRS: [string, string][] = [['병', '잔'], ['권', '장'], ['그릇', '잔']]
    for (const it of bankCounter()) {
      const wrong = it.wrong()
      expect(wrong, it.id).not.toContain('개')
      for (const [a, b] of PAIRS) {
        if (it.right === a) expect(wrong, it.id).not.toContain(b)
        if (it.right === b) expect(wrong, it.id).not.toContain(a)
      }
    }
  })
})
