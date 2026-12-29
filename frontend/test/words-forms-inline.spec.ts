import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import WordsView from '@/views/korean/WordsView.vue'
import FormsView from '@/views/korean/FormsView.vue'
import { DICTIONARY_FORMS } from '@/data/korean/forms-filter'
import { D } from '@/data/korean/words'
import { TENSES } from '@/data/korean/tenses'
import { NEG_KEYS, negSentence } from '@/data/korean/forms-neg'

// владелец: формы глаголов и прилагательных открываются на самой странице «Слова» двумя вкладками, без перехода на /korean/forms
vi.mock('@/stores/progress', async original => {
  const real = await original<typeof import('@/stores/progress')>()
  const over: Record<string, () => unknown> = { unlocked: () => true, isGuest: () => false, bearer: () => 'токен' }
  return {
    ...real,
    useProgressStore: (...a: Parameters<typeof real.useProgressStore>) =>
      new Proxy(real.useProgressStore(...a), { get: (t, k, r) => (typeof k === 'string' && over[k] ? over[k]() : Reflect.get(t, k, r)) }),
  }
})

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
})

const chip = (w: Awaited<ReturnType<typeof mountSuspended>>, name: string) => w.findAll('.chips .chip').find(c => c.text().includes(name))!
const verbs = DICTIONARY_FORMS.filter(c => c.kind === 'verb')
const adjs = DICTIONARY_FORMS.filter(c => c.kind === 'adj')

describe('формы на странице «Слова»', () => {
  it('«Формы глаголов» это кнопка: показывает только глаголы, адрес остаётся, вида «Все / Глаголы / Прилагательные» внутри нет', async () => {
    const w = await mountSuspended(WordsView, { route: '/korean/words' })
    await flushPromises()
    const forms = chip(w, 'Формы глаголов')
    expect(forms.element.tagName).toBe('BUTTON')
    expect(forms.attributes('href')).toBeUndefined()
    await forms.trigger('click')
    expect(w.findAll('.fm-tb .row:not(.h)').length).toBe(verbs.length)
    expect(w.find('.tb:not(.fm-tb)').exists()).toBe(false)
    expect(w.findAll('.chips .chip').map(c => c.text())).not.toContain('Прилагательные')
    expect(useRoute().path).toBe('/korean/words')
    w.unmount()
  })

  it('«Формы прилагательных» показывает только прилагательные', async () => {
    const w = await mountSuspended(WordsView, { route: '/korean/words' })
    await flushPromises()
    await chip(w, 'Формы прилагательных').trigger('click')
    expect(w.findAll('.fm-tb .row:not(.h)').length).toBe(adjs.length)
    expect(w.text()).toContain(`Форм: ${adjs.length}`)
    w.unmount()
  })

  it('поле поиска остаётся наверху и ищет по формам', async () => {
    const w = await mountSuspended(WordsView, { route: '/korean/words' })
    await flushPromises()
    await chip(w, 'Формы глаголов').trigger('click')
    const input = w.find('input[data-page-search]')
    expect(input.isVisible()).toBe(true)
    await input.setValue('먹다')
    expect(w.findAll('.fm-tb .row:not(.h)').length).toBeGreaterThan(0)
    expect(w.findAll('.fm-tb .row:not(.h)').length).toBeLessThan(verbs.length)
    expect(w.find('.fm-tb').text()).toContain('먹어요')
    expect(w.find('.searchbar .searchbar').exists()).toBe(false)
    w.unmount()
  })

  it('выбор темы или «Все» возвращает таблицу слов', async () => {
    const w = await mountSuspended(WordsView, { route: '/korean/words' })
    await flushPromises()
    await chip(w, 'Формы глаголов').trigger('click')
    await chip(w, 'Еда').trigger('click')
    expect(w.find('.fm-tb').exists()).toBe(false)
    expect(w.find('.tb .row:not(.h)').exists()).toBe(true)
    await chip(w, 'Формы прилагательных').trigger('click')
    await chip(w, 'Все').trigger('click')
    expect(w.find('.fm-tb').exists()).toBe(false)
    w.unmount()
  })

  it('в формах у слова есть своё предложение в каждой форме (настоящее, прошедшее, будущее, отрицание), а нажатие по строке открывает окно разбора', async () => {
    expect(DICTIONARY_FORMS.every(c => D.some(d => d.k === c.k) && TENSES[c.k]?.s.length === 3)).toBe(true)
    const w = await mountSuspended(WordsView, { route: '/korean/words' })
    await flushPromises()
    await chip(w, 'Формы глаголов').trigger('click')
    expect(w.find('.fm-tb .row:not(.h) .fm-ex').exists()).toBe(true)
    expect(w.findAll('.fm-tb .row:not(.h)')[0]!.findAll('.fm-ex').length).toBe(4)
    await w.find('.fm-tb .row:not(.h)').trigger('click')
    await flushPromises()
    expect(document.body.querySelector('.ww')).not.toBeNull()
    w.unmount()
  })

  it('предложения с отрицанием: корейское собрано из настоящего, исключения указаны явно, лишних записей нет', () => {
    const skipped = DICTIONARY_FORMS.filter(c => !negSentence(c)).map(c => c.k).sort()
    // У вспомогательного 싶다 отрицание относится ко всей конструкции. Отдельное «안 싶어요» не показываем.
    expect(skipped).toEqual(['싶다', '모르다', '재미없다', '맛없다', '어떻다', '아니다', '잘하다', '알맞다', '같다', '미안하다', '반갑다', '실례하다', '오래되다'].sort())
    expect(NEG_KEYS.length).toBe(DICTIONARY_FORMS.length - skipped.length)
    for (const c of DICTIONARY_FORMS) {
      const n = negSentence(c)
      if (!n) continue
      expect(n[0], c.k).toContain(c.neg)
      if (!['있다', '없다'].includes(c.k)) expect(n[1], c.k).toMatch(/[Нн]е/)
    }
  })

  it('отдельная страница «Слово в разных формах» работает как прежде: свой поиск и вид «Все / Глаголы / Прилагательные»', async () => {
    const w = await mountSuspended(FormsView, { route: '/korean/forms' })
    expect(w.findAll('.fm-tb .row:not(.h)').length).toBe(DICTIONARY_FORMS.length)
    await w.findAll('.chips .chip').find(c => c.text() === 'Прилагательные')!.trigger('click')
    expect(w.findAll('.fm-tb .row:not(.h)').length).toBe(adjs.length)
    w.unmount()
  })
})
