import { expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import OverviewView from '@/views/korean/OverviewView.vue'

it('очистка поиска возвращает те же материалы дня и подсказку клавиши', async () => {
  const w = await mountSuspended(OverviewView, { route: '/korean/home' })
  const input = w.get('[data-page-search]')
  const words = () => w.findAll('.word').map(link => link.attributes('href'))
  const before = words()
  expect(before).toHaveLength(5)
  expect(w.findAll('.quick a')).toHaveLength(6)
  expect(w.findAll('.cal button')).toHaveLength(7)
  expect(w.get('.sb kbd').text()).toBe('/')
  await input.setValue('학교')
  expect(w.find('.dash').exists()).toBe(false)
  await w.get('.sb button').trigger('click')
  expect(words()).toEqual(before)
  expect(w.get('.sb kbd').text()).toBe('/')
  w.unmount()
})
