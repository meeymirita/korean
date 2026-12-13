import { describe, expect, it } from 'vitest'
import { addSearch, buildSuggest, cleanSearches, frequentSearches, recentSearches, removeSearch, REPEAT_MS, type SearchEntry } from '../src/lib/wordSearches'

const T = 1_000_000_000
const e = (q: string, k: string, n: number, last: number, ru = ''): SearchEntry => ({ q, k, ru, n, last })

describe('addSearch', () => {
  it('новый запрос встаёт первым со счётчиком 1', () => {
    const l = addSearch([], '  Ем ', '먹다', 'есть', T)
    expect(l).toEqual([{ q: 'Ем', k: '먹다', ru: 'есть', n: 1, last: T }])
  })
  it('повтор позже минуты увеличивает счётчик и поднимает наверх, регистр не важен', () => {
    let l = addSearch([], 'ем', '먹다', 'есть', T)
    l = addSearch(l, 'вода', '물', 'вода', T + 1000)
    l = addSearch(l, 'ЕМ', '먹다', 'есть', T + REPEAT_MS + 5)
    expect(l.map(x => [x.q, x.n])).toEqual([['ЕМ', 2], ['вода', 1]])
  })
  it('повтор в течение минуты не накручивает счётчик', () => {
    let l = addSearch([], 'ем', '먹다', 'есть', T)
    l = addSearch(l, 'ем', '먹다', 'есть', T + 5000)
    expect(l[0]!.n).toBe(1)
  })
  it('пустое и без слова не записывается; список ограничен', () => {
    expect(addSearch([], '   ', '먹다', '', T)).toEqual([])
    expect(addSearch([], 'ем', '', '', T)).toEqual([])
    let l: SearchEntry[] = []
    for (let i = 0; i < 230; i++) l = addSearch(l, `q${i}`, 'k', '', T + i * REPEAT_MS)
    expect(l).toHaveLength(200)
    expect(l[0]!.q).toBe('q229')
  })
})

describe('частые и недавние', () => {
  const list = [e('а', 'A', 1, 50), e('б', 'B', 5, 10), e('в', 'C', 5, 40), e('г', 'D', 2, 30)]
  it('частые: от двух раз, по убыванию, при равенстве новые первыми', () => {
    expect(frequentSearches(list, 8).map(x => x.q)).toEqual(['в', 'б', 'г'])
    expect(frequentSearches(list, 2).map(x => x.q)).toEqual(['в', 'б'])
  })
  it('недавние: по времени, без тех, что уже в частых', () => {
    const top = frequentSearches(list, 8)
    expect(recentSearches(list, 8, top).map(x => x.q)).toEqual(['а'])
    expect(recentSearches(list, 2).map(x => x.q)).toEqual(['а', 'в'])
  })
})

describe('buildSuggest', () => {
  const list = [e('ем', '먹다', 4, 100, 'есть'), e('еда', '음식', 1, 90, 'еда'), e('вода', '물', 3, 80, 'вода')]
  const words = [{ k: '먹다', t: 'есть' }, { k: '음식', t: 'еда' }, { k: '먹이', t: 'корм' }]
  it('пустое поле: часто ищу и недавно без повторов', () => {
    const s = buildSuggest(list, '', words)
    expect(s.map(x => x.title)).toEqual(['Часто ищу', 'Недавно'])
    expect(s[0]!.items.map(i => i.q)).toEqual(['ем', 'вода'])
    expect(s[1]!.items.map(i => i.q)).toEqual(['еда'])
  })
  it('печатаешь: свои запросы с тем же началом, потом слова словаря без повторов', () => {
    const s = buildSuggest(list, 'е', words)
    expect(s[0]).toMatchObject({ title: 'Твои запросы' })
    expect(s[0]!.items.map(i => i.q)).toEqual(['ем', 'еда'])
    expect(s[1]!.items.map(i => i.k)).toEqual(['먹이'])
  })
  it('однокоренные идут последней секцией и без повторов', () => {
    const s = buildSuggest(list, 'е', words, [{ k: '먹다', t: 'есть' }, { k: '먹보', t: 'обжора' }])
    expect(s.map(x => x.title)).toEqual(['Твои запросы', 'Слова', 'Однокоренные и похожие'])
    expect(s[2]!.items.map(i => i.k)).toEqual(['먹보'])
  })
  it('точно такой же запрос не предлагается сам себе; без истории только слова', () => {
    expect(buildSuggest(list, 'ем', []).length).toBe(0)
    expect(buildSuggest([], 'е', words).map(x => x.title)).toEqual(['Слова'])
    expect(buildSuggest([], '', words)).toEqual([])
  })
  it('запрос по-корейски находит прошлый запрос по слову', () => {
    expect(buildSuggest(list, '먹', []).map(x => x.items[0]!.q)).toEqual(['ем'])
  })
})

describe('служебное', () => {
  it('removeSearch убирает без учёта регистра', () => {
    expect(removeSearch([e('Ем', 'k', 1, 1)], 'ем')).toEqual([])
  })
  it('cleanSearches отбрасывает битое и чинит счётчики', () => {
    expect(cleanSearches('x')).toEqual([])
    expect(cleanSearches([{ q: 'a', k: 'b', n: -3, last: 'x' }, null, { q: '', k: 'b' }, { q: 'ем', k: '먹다', ru: 'есть', n: 3.7, last: 5 }])).toEqual([
      { q: 'a', k: 'b', ru: '', n: 1, last: 0 },
      { q: 'ем', k: '먹다', ru: 'есть', n: 3, last: 5 },
    ])
  })
})
