import { describe, expect, it } from 'vitest'
import { D, parseQuery, relatedWords, score } from '@/data/korean/words'

const word = (k: string) => D.find(d => d.k === k)!
const found = (q: string, strict: boolean) => D.filter(d => score(d, parseQuery(q), strict) > 0)

describe('однокоренные слова', () => {
  it('학생: слова с той же основой, не посторонние', () => {
    const k = relatedWords(word('학생')).map(d => d.k)
    expect(k).toEqual(expect.arrayContaining(['대학생', '유학생']))
    expect(k).not.toContain('학생')
  })
  it('학교: школы и университеты', () => {
    const k = relatedWords(word('학교')).map(d => d.k)
    expect(k).toEqual(expect.arrayContaining(['초등학교', '대학교']))
  })
  it('один общий слог или одна тема не делают слова родственными: 아이 и 아침', () => {
    expect(relatedWords(word('아이')).map(d => d.k)).not.toContain('아침')
  })
  it('у слова без родственников пусто, а не случайные слова', () => {
    expect(relatedWords(word('물'))).toEqual([])
  })
})

describe('поиск не тянет случайные слова', () => {
  it('одна-две буквы находят слова, у которых так начинается перевод, а не сотни слов с этой буквой внутри', () => {
    expect(found('е', true).length).toBeLessThan(120)
    expect(found('е', true).length).toBeGreaterThan(0)
    expect(found('е', false).length).toBeGreaterThan(300) // прежний, нестрогий поиск остальных мест сайта не менялся
  })
  it('слово, найденное только в чужом примере, в строгий поиск не попадает', () => {
    const loose = found('школа', false)
    const strict = found('школа', true)
    expect(strict.length).toBeGreaterThan(0)
    expect(strict.every(d => loose.includes(d))).toBe(true)
    expect(strict.map(d => d.k)).toContain('학교')
  })
})
