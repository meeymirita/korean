import { describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import MoodAsk from '@/components/korean/MoodAsk.vue'
import MatchGame from '@/components/korean/MatchGame.vue'
import { useProgressStore } from '@/stores/progress'
import { pool } from '@/data/korean/trainer'

// «Как прошло?»: одна отметка за показ, идёт в «Настроение занятий»; стоит на итогах «Соединить слова» и тренажёров.
describe('«Как прошло?»', () => {
  it('три кнопки; нажатие записывает отметку один раз и заменяет кнопки подтверждением', async () => {
    localStorage.clear()
    const progress = useProgressStore()
    const add = vi.spyOn(progress, 'addMood')
    const w = await mountSuspended(MoodAsk)
    expect(w.findAll('.md-b').map(b => b.text())).toEqual(['Легко', 'Нормально', 'Тяжело'])
    await w.findAll('.md-b')[2]!.trigger('click')
    expect(add).toHaveBeenCalledOnce()
    expect(add).toHaveBeenCalledWith('hard')
    expect(w.find('.md-b').exists()).toBe(false)
    expect(w.text()).toContain('Записано: тяжело')
    w.unmount()
  })

  it('«Соединить слова»: после последней пары на экране итога есть вопрос «Как прошло?»', async () => {
    localStorage.clear()
    const words = pool('qwords').slice(0, 3)
    const w = await mountSuspended(MatchGame, { props: { words, showReading: true } })
    expect(w.find('.md').exists(), 'до конца раунда вопроса нет').toBe(false)
    for (const word of words) {
      const left = w.findAll('.mg-card[data-side="l"]').find(c => c.attributes('data-id') === String(word.n))!
      const right = w.findAll('.mg-card[data-side="r"]').find(c => c.attributes('data-id') === String(word.n))!
      await left.trigger('click')
      await right.trigger('click')
    }
    await vi.waitFor(() => expect(w.find('.mg-end').exists()).toBe(true))
    expect(w.find('.md').exists()).toBe(true)
    w.unmount()
  })
})
