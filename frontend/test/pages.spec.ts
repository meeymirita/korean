import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { nextTick } from 'vue'
import KnowView from '@/views/korean/KnowView.vue'
import LabView from '@/views/korean/LabView.vue'
import SitesView from '@/views/korean/SitesView.vue'
import KeyboardView from '@/views/korean/KeyboardView.vue'
import { G } from '@/data/korean/grammar'

describe('новые страницы раздела', () => {
  it('«Что я уже знаю»: карточка на каждую пройденную тему', async () => {
    const w = await mountSuspended(KnowView)
    expect(w.findAll('.know-item').length).toBe(G.filter(g => g.st === 'ok').length)
    expect(w.text()).toContain('이에요')
    w.unmount()
  })

  it('«Мастерская»: конструктор собирает предложение, переводит, добавляет действие и предупреждает о неверной частице', async () => {
    sessionStorage.clear()
    const w = await mountSuspended(LabView)
    const ko = () => w.findAll('.sentence .part b').map(b => b.text()).join(' ')
    const chip = (t: string) => w.findAll('.chip').find(c => c.text() === t)!
    expect(ko()).toBe('저는 카페에서 커피를 마셔요')
    expect(w.find('.ru').text()).toBe('Я пью кофе в кафе.')
    await chip('Не…').trigger('click')
    expect(ko()).toContain('안 ')
    await chip('Прошедшее').trigger('click')
    expect(ko()).toBe('저는 카페에서 커피를 안 마셨어요')
    await chip('+ ещё действие (-고: «и», «потом»)').trigger('click')
    expect(w.findAll('.clause').length).toBe(2)
    expect(ko()).toContain('마시고')
    // частица места не та, что нужна глаголу: предупреждение и нет перевода
    const place = w.findAll('.clause select').find(s => s.classes().length === 0 && s.text().includes('에서'))!
    await place.setValue('to')
    expect(w.find('.warn').exists()).toBe(true)
    expect(w.find('.ru').exists()).toBe(false)
    await chip('Сначала').trigger('click')
    expect(w.find('.warn').exists()).toBe(false)
    await chip('Случайное предложение').trigger('click')
    expect(w.find('.ru').exists()).toBe(true)
    w.unmount()
  })

  it('«Полезные сайты»: все ссылки открываются в новой вкладке безопасно', async () => {
    const w = await mountSuspended(SitesView)
    const links = w.findAll('a.site')
    expect(links.length).toBeGreaterThan(5)
    for (const a of links) {
      expect(a.attributes('target')).toBe('_blank')
      expect(a.attributes('rel')).toContain('noopener')
    }
    w.unmount()
  })

  it('тренажёр печати: верные нажатия двигают задание, ошибка считается', async () => {
    const w = await mountSuspended(KeyboardView, { attachTo: document.body })
    await nextTick()
    const input = w.find('input.catch')
    const need = () => w.find('.need b').text()
    const first = need()
    expect(first).not.toBe('')
    // неверная клавиша не двигает задание
    const hit = () => w.find('.kb .key.hit')
    const keys = w.findAll('.kb .key').map(k => k.classes().includes('hit'))
    expect(keys.filter(Boolean).length).toBe(1)
    const L = 'qwertyuiopasdfghjklzxcvbnm'
    const wrong = L[(keys.indexOf(true) + 1) % L.length]!
    await input.trigger('keydown', { code: 'Key' + wrong.toUpperCase(), key: wrong })
    expect(w.find('.count').text()).toContain('1 из')
    expect(hit().exists()).toBe(true)
    // верная нажимается: в режиме букв одно нажатие = следующее задание
    const idx = keys.indexOf(true)
    await input.trigger('keydown', { code: 'Key' + L[idx]!.toUpperCase(), key: L[idx] })
    expect(w.find('.count').text()).toContain('2 из')
    w.unmount()
  })
})
