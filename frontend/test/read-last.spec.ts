import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import GrammarModal from '@/components/korean/GrammarModal.vue'
import CultureView from '@/views/korean/CultureView.vue'
import { useGrammarModal } from '@/composables/useGrammarModal'
import { useProgressStore } from '@/stores/progress'
import { CULTURE } from '@/data/korean/culture'
import { G, shownCard } from '@/data/korean/grammar'

// «Читал последний раз»: окно грамматики запоминает открытие и в следующий раз показывает, когда читал; у карточек культуры отметка по кнопке.
vi.mock('@/stores/progress', async original => {
  const real = await original<typeof import('@/stores/progress')>()
  const over: Record<string, () => unknown> = { unlocked: () => true, isGuest: () => false, bearer: () => 'токен' }
  return {
    ...real,
    useProgressStore: (...a: Parameters<typeof real.useProgressStore>) =>
      new Proxy(real.useProgressStore(...a), { get: (t, k, r) => (typeof k === 'string' && over[k] ? over[k]() : Reflect.get(t, k, r)) }),
  }
})

const DAY = 86_400_000
const card = G.find(g => shownCard(g))!
beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('fetch', async () => new Response('{}'))
  const p = useProgressStore()
  p.data.settings.read = undefined
})

describe('читал последний раз', () => {
  it('открытие карточки запоминается, повторное в течение часа отметку не двигает', () => {
    const p = useProgressStore()
    expect(p.seenAt('g', card.id)).toBeUndefined()
    p.markSeen('g', card.id)
    const first = p.seenAt('g', card.id)!
    expect(first).toBeGreaterThan(0)
    p.data.settings.read = { [`g:${card.id}`]: first - 1000 }
    p.markSeen('g', card.id)
    expect(p.seenAt('g', card.id)).toBe(first - 1000)
    p.data.settings.read = { [`g:${card.id}`]: first - 2 * 3_600_000 }
    p.markSeen('g', card.id)
    expect(p.seenAt('g', card.id)!).toBeGreaterThanOrEqual(first)
  })

  it('окно грамматики: в первый раз подписи нет, в следующий «читал вчера»', async () => {
    const { open, close } = useGrammarModal()
    const w = await mountSuspended(GrammarModal)
    open(card.id)
    await flushPromises()
    expect(w.find('.pill.read').exists()).toBe(false)
    close()
    await flushPromises()
    const p = useProgressStore()
    p.data.settings.read = { [`g:${card.id}`]: Date.now() - DAY }
    open(card.id)
    await flushPromises()
    expect(w.find('.pill.read').text()).toBe('читал вчера')
    close()
    w.unmount()
  })

  it('культура: кнопка «отметить прочитанным» превращается в «читал сегодня»', async () => {
    const w = await mountSuspended(CultureView)
    await flushPromises()
    const btn = w.find('.read-btn')
    expect(btn.text()).toBe('отметить прочитанным')
    await btn.trigger('click')
    const first = w.findAll('.culture-gc').find(c => !c.classes().includes('word-gc'))!
    expect(first.find('.read-btn').text()).toBe('читал сегодня')
    expect(useProgressStore().seenAt('c', CULTURE[0]!.id)).toBeGreaterThan(0)
    w.unmount()
  })
})
