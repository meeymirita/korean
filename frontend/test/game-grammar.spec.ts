import { describe, expect, it } from 'vitest'
import { analyze } from '@/data/korean/parse'
import { answerAndNext, hasBatchim, start } from './game-helpers'

// Игры по разделам грамматики (вынесено из game.spec.ts: тот не помещался в память на CI).
/** Глаголы, при которых место с 에 (движение и «находиться»). */
const AT_VERBS = ['가다', '오다', '있다', '없다', '돌아가다', '돌아오다', '들어가다', '올라가다', '다니다']

describe('игры по разделам грамматики', () => {
  it('«Это или не это»: форма по 받침 и по смыслу (это / не это)', () => {
    start('neg')
    for (let i = 0; i < 80; i++) {
      const prompt = (document.querySelector('.prompt')!.textContent ?? '').trim()
      const right = answerAndNext()
      const neg = prompt.startsWith('Это не ')
      const m = /^(.+?)(이에요|예요|이 아니에요|가 아니에요)$/.exec(right)
      expect(m, `${prompt} → ${right}`).not.toBeNull()
      const [, stem, ending] = m!
      expect(ending.includes('아니에요'), prompt).toBe(neg)
      const withB = hasBatchim(stem![stem!.length - 1]!)
      expect(['이에요', '이 아니에요'].includes(ending!), `${prompt} → ${right}`).toBe(withB)
    }
  })

  it('«Куда, где»: 에 к 가요 и 있어요, 에서 к действию', () => {
    start('place')
    let at = 0
    let to = 0
    for (let i = 0; i < 150; i++) {
      const sentence = (document.querySelector('.sentence')!.textContent ?? '').replace(/\s+/g, ' ')
      const right = answerAndNext()
      // 에 при движении и «находиться» (가다, 오다, 있다, 없다…), 에서 при действии в месте; задания из банка предложений бывают в любом времени, вопросом и длинными: смотрим на глаголы разбором
      const lemmas = analyze(sentence.replace(/_+/g, ' ')).filter(x => x.type === 'verb' && x.lemma).map(x => x.lemma!)
      const moves = lemmas.some(l => AT_VERBS.includes(l))
      expect(right, sentence).toBe(moves ? '에' : '에서')
      if (moves) to++
      else at++
    }
    expect(at).toBeGreaterThan(20)
    expect(to).toBeGreaterThan(20)
  })

  it('«Этот, тот, вон тот»: значения указателей', () => {
    const ko: Record<string, string> = { 'этот (рядом со мной)': '이', 'эта вещь (рядом со мной)': '이것', 'здесь (рядом со мной)': '여기', 'вон тот (далеко от обоих)': '저', 'вон там (далеко от обоих)': '저기', 'вон та вещь (далеко от обоих)': '저것' }
    start('dem')
    let checked = 0
    for (let i = 0; i < 400; i++) {
      // у задания с указателем в предложении подписи-вопроса нет (его проверяет bot-gen)
      const prompt = (document.querySelector('.prompt')?.textContent ?? '').trim()
      const right = answerAndNext()
      if (ko[prompt]) {
        expect(right, prompt).toBe(ko[prompt])
        checked++
      }
    }
    expect(checked).toBeGreaterThan(10)
  })

  it('«Уровень вежливости»: другу — 고마워, начальнику — 감사합니다 (адресат в вопросе, форма в ответе)', () => {
    const FORM: Record<string, string> = {
      друзьям: '고마워', 'младшему брату или сестре': '고마워', однокласснику: '고마워',
      'знакомому старше тебя': '고마워요', 'старшему брату': '고마워요', соседке: '고마워요',
      коллеге: '감사해요', 'товарищу по работе': '감사해요', 'соседу по офису': '감사해요',
      начальнику: '감사합니다', учителю: '감사합니다', 'незнакомому взрослому': '감사합니다',
    }
    start('polite')
    let checked = 0
    for (let i = 0; i < 120; i++) {
      const prompt = (document.querySelector('.prompt')?.textContent ?? '').trim()
      const right = answerAndNext()
      if (FORM[prompt]) {
        expect(right, prompt).toBe(FORM[prompt])
        checked++
      }
      if (prompt === '감사합니다') {
        expect(right).toContain('по работе')
        checked++
      }
    }
    expect(checked).toBeGreaterThan(10)
  })
})
