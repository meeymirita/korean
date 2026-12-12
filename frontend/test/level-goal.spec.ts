import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import LevelGoal from '@/components/korean/LevelGoal.vue'
import { xpFor } from '@/data/levels'
import { useProgressStore } from '@/stores/progress'

// «До следующего уровня осталось N очков» в «Сегодня».
describe('цель на уровень', () => {
  it('показывает, сколько очков осталось до следующего уровня', async () => {
    const p = useProgressStore()
    p.data.xp = xpFor(3) + 20
    const w = await mountSuspended(LevelGoal)
    const left = xpFor(4) - xpFor(3) - 20
    expect(w.text()).toContain('Уровень 3')
    expect(w.text()).toContain(`осталось ${left} очков`)
    expect(w.find('[role=progressbar]').attributes('aria-valuenow')).toBe(String(Math.round(((xpFor(3) + 20 - xpFor(3)) / (xpFor(4) - xpFor(3))) * 100)))
  })

  it('новичку показывает первый уровень и полный путь', async () => {
    useProgressStore().data.xp = 0
    const w = await mountSuspended(LevelGoal)
    expect(w.text()).toContain('Уровень 1')
    expect(w.text()).toContain(`осталось ${xpFor(2) - xpFor(1)} очков`)
  })
})
