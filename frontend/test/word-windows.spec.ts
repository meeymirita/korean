import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import WordsView from '@/views/korean/WordsView.vue'
import { useWordWindows } from '@/composables/useWordWindows'
import { wordOfSegment } from '@/data/korean/word-segment'
import { D } from '@/data/korean/words'

/** Окна без уходящих: в тестовом DOM переход закрытия не заканчивается, закрытое окно ещё лежит с классом ww-leave-* */
const wins = () => [...document.body.querySelectorAll<HTMLElement>('.ww-win')].filter(e => ![...e.classList].some(c => c.startsWith('ww-leave')))
const koOf = (el: Element) => el.querySelector('.ww-ko')!.textContent!.replace(/[★☆]/g, '').trim()
const click = async (el: Element | null | undefined) => {
  expect(el).toBeTruthy()
  ;(el as HTMLElement).click()
  await nextTick()
}
const word = (k: string) => D.find(d => d.k === k)!

afterEach(() => useWordWindows().closeAll())

describe('страница «Слова»: окна слов по центру', () => {
  it('нажатие на предложение или слово в списке открывает окно, под таблицей строки с разбором нет', async () => {
    const w = await mountSuspended(WordsView, { route: '/korean/words' })
    const row = w.findAll('.tb .row:not(.h)')[0]!
    const k = row.find('.k').text()
    await row.find('.se-btn').trigger('click')
    expect(wins()).toHaveLength(1)
    expect(koOf(wins()[0]!)).toBe(k)
    expect(w.find('.row-detail').exists()).toBe(false)
    w.unmount()
    expect(wins()).toHaveLength(0)

    const w2 = await mountSuspended(WordsView, { route: '/korean/words' })
    await w2.findAll('.tb .row:not(.h)')[1]!.find('.k-btn').trigger('click')
    expect(wins()).toHaveLength(1)
    w2.unmount()
  })

  it('нажатие на слово в разборе открывает соседнее окно, первое остаётся; закрытие и Esc', async () => {
    const w = await mountSuspended(WordsView, { route: '/korean/words' })
    const { open } = useWordWindows()
    open(word('가다').n)
    await nextTick()
    expect(wins()).toHaveLength(1)
    const card = [...wins()[0]!.querySelectorAll('.bd-card.bd-pick')].find(c => c.querySelector('.bd-k')!.textContent === '학교')
    await click(card)
    // порядок окон: слева то, из чего открыли (в тестовом DOM вставка новых окон идёт в другом порядке, в браузере проверено отдельно)
    expect(useWordWindows().wins.value.map(x => x.n)).toEqual([word('가다').n, word('학교').n])
    expect(wins()).toHaveLength(2)
    const byKo = (k: string) => wins().find(e => koOf(e) === k)!
    expect(byKo('가다')).toBeTruthy()
    expect(byKo('학교').querySelector('.ww-from')!.textContent).toContain('가다')
    // карточка слова, открытого справа, подсвечена в первом окне
    expect(byKo('가다').querySelector('.bd-card.bd-active .bd-k')!.textContent).toBe('학교')

    // из второго окна: третье, рядом со вторым
    const third = [...byKo('학교').querySelectorAll('.ww-sim .chip')][0]
    await click(third)
    expect(wins()).toHaveLength(3)

    // Esc закрывает последнее окно
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await nextTick()
    expect(wins()).toHaveLength(2)

    // ✕ закрывает только своё окно
    await click(byKo('가다').querySelector('.sm-x'))
    await nextTick()
    expect(useWordWindows().wins.value).toHaveLength(1)
    expect(wins().some(e => koOf(e) === '가다')).toBe(false)
    w.unmount()
  })

  it('частица или окончание в разборе открывает окно с правилом рядом; кнопки «Правило →» в окнах нет', async () => {
    const w = await mountSuspended(WordsView, { route: '/korean/words' })
    const { open, wins: state } = useWordWindows()
    open(word('가다').n)
    await nextTick()
    expect(wins()[0]!.querySelector('.bd-rule')).toBeNull()
    const particle = [...wins()[0]!.querySelectorAll('.bd-card.particle.bd-pick')][0]
    expect(particle).toBeTruthy()
    await click(particle)
    expect(state.value.map(x => x.kind)).toEqual(['word', 'rule'])
    expect(wins()).toHaveLength(2)
    const rule = wins().find(e => e.classList.contains('ww-rule'))!
    expect(rule.querySelector('.ww-rule-ko')!.textContent!.length).toBeGreaterThan(0)
    expect(rule.querySelector('.gb.rich')!.innerHTML.length).toBeGreaterThan(100)
    // у глагола правило открывается своей ссылкой, карточка открывает слово
    const wordWin = wins().find(e => !e.classList.contains('ww-rule'))!
    const verb = [...wordWin.querySelectorAll('.bd-card.verb')].find(c => c.querySelector('.bd-open-rule'))
    expect(verb).toBeTruthy()
    await click(verb!.querySelector('.bd-open-rule'))
    expect(state.value.filter(x => x.kind === 'rule')).toHaveLength(2) // правило частицы осталось, правило глагола справа
    expect(state.value[state.value.length - 1]!.kind).toBe('rule')
    // то же правило повторно не открывается
    await click([...wins().find(e => !e.classList.contains('ww-rule'))!.querySelectorAll('.bd-card.particle.bd-pick')][0])
    expect(state.value).toHaveLength(3)
    w.unmount()
  })

  it('ничего не закрывается само: новое окно встаёт справа от всех, повторное слово не дублируется', () => {
    const { open, openRule, wins: state } = useWordWindows()
    const a = open(word('가다').n)
    const b = open(word('학교').n, { after: a })
    // из первого окна ещё одно слово: второе окно остаётся, новое справа от всех
    const c = open(word('친구').n, { after: a })
    expect(state.value.map(x => x.n)).toEqual([word('가다').n, word('학교').n, word('친구').n])
    expect(state.value.map(x => x.from)).toEqual([undefined, a, a])
    // правило тоже просто добавляется
    openRule('iga', { after: c })
    expect(state.value).toHaveLength(4)
    // уже открытое слово не дублируется, но переключается на нужное время
    expect(open(word('가다').n, { after: b, tense: 1 })).toBe(a)
    expect(state.value).toHaveLength(4)
    expect(state.value[0]!.tense).toBe(1)
    // нажатие в списке начинает заново
    open(word('사람').n)
    expect(state.value).toHaveLength(1)
  })

  it('форма глагола в разборе открывает слово сразу на нужном времени', () => {
    const past = wordOfSegment({ type: 'verb', text: '갔어요', lemma: '가다' })!
    expect(past.word.k).toBe('가다')
    expect(past.tense).toBe(1)
    expect(wordOfSegment({ type: 'particle', text: '에', lemma: undefined })).toBeNull()
    expect(wordOfSegment({ type: 'word', text: '없는말', lemma: '없는말' })).toBeNull()
  })
})

describe('ряд блоков внизу окон слов', () => {
  it('по блоку на каждое окно; нажатие на блок не закрывает окна, ✕ в блоке закрывает одно', async () => {
    const w = await mountSuspended(WordsView, { route: '/korean/words' })
    const { open, wins: state } = useWordWindows()
    const a = open(word('가다').n)
    open(word('학교').n, { after: a })
    open(word('친구').n, { after: a })
    await nextTick()
    const tabs = () => [...document.body.querySelectorAll<HTMLElement>('.ww-dock .ww-tab')]
    expect(tabs().map(t => t.querySelector('.ww-tab-go')!.textContent)).toEqual(['가다', '학교', '친구'])
    expect(document.body.querySelector('.ww-dock')!.classList.contains('show')).toBe(true)
    await click(tabs()[0]!.querySelector('.ww-tab-go'))
    expect(state.value).toHaveLength(3)
    await click(tabs()[1]!.querySelector('.ww-tab-x'))
    expect(state.value.map(x => x.n)).toEqual([word('가다').n, word('친구').n])
    w.unmount()
  })
})
