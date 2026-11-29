import { describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ReviewView from '@/views/korean/ReviewView.vue'
import { GROUP_LISTS } from '@/data/reviewGroups'

// «Повторение»: третья вкладка «Статистика» — по карточке на каждую группу.
describe('«Повторение»: вкладка «Статистика»', () => {
  it('третья вкладка показывает все группы со статистикой; у предложений её нет', async () => {
    localStorage.clear()
    const w = await mountSuspended(ReviewView, { route: '/korean/review?tab=stats' })
    expect(w.findAll('.rv-tabs .chip').map(c => c.text())).toEqual(['Карточки', 'Картинки', 'Статистика'])
    expect(w.findAll('.rvs-card').map(c => c.attributes('data-group'))).toEqual(GROUP_LISTS.flatMap(g => g.items.map(i => i.id)))
    const all = w.find('.rvs-card[data-group="all"]')
    expect(all.find('.rvs-list').text()).toContain('выучено')
    expect(all.find('.rvs-list').text()).toContain('точность')
    expect(w.find('.rvs-card[data-group="sent"] .rvs-none').exists()).toBe(true)
    expect(w.find('.rvs-card[data-group="sent"] .rvs-list').exists()).toBe(false)
    w.unmount()
  })

  it('«Повторять» открывает карточки этой группы', async () => {
    localStorage.clear()
    const w = await mountSuspended(ReviewView, { route: '/korean/review?tab=stats' })
    await w.find('.rvs-card[data-group="qwords"] .rvs-go').trigger('click')
    await vi.waitFor(() => expect(w.find('.rv-gname').exists()).toBe(true))
    expect(w.find('.rv-gname').text()).toBe('Вопросительные слова')
    expect(w.find('.rvs-card').exists()).toBe(false)
    w.unmount()
  })
})
