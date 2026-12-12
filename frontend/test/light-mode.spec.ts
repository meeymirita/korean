import { beforeEach, describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import LightSwitch from '@/components/korean/LightSwitch.vue'
import ReviewView from '@/views/korean/ReviewView.vue'
import { useProgressStore } from '@/stores/progress'

// «Лёгкий вечер»: ошибки без штрафа, переключатель запоминается в браузере.
beforeEach(() => {
  localStorage.clear()
  const p = useProgressStore()
  p.setLight(false)
  p.data.xp = 100
  p.data.words = {}
})

describe('лёгкий вечер', () => {
  it('ошибка в обычном режиме отнимает очки и снижает серию, в лёгком только пишется в журнал', () => {
    const p = useProgressStore()
    p.record({ word: '물', ok: true, source: 'game' })
    p.record({ word: '물', ok: true, source: 'game' })
    expect(p.data.words['물']!.streak).toBe(2)
    const xp = p.data.xp
    p.record({ word: '물', ok: false, source: 'game' })
    expect(p.data.words['물']!.streak).toBe(1)
    expect(p.data.xp).toBeLessThan(xp)

    p.setLight(true)
    const xp2 = p.data.xp
    p.record({ word: '물', ok: false, source: 'game' })
    expect(p.data.words['물']!.streak, 'серия не меняется').toBe(1)
    expect(p.data.xp, 'очки целы').toBe(xp2)
    expect(p.data.log[0]).toMatchObject({ w: null, ok: false, s: 'game' })
    p.record({ word: '물', ok: true, source: 'game' })
    expect(p.data.words['물']!.streak, 'верные ответы считаются как обычно').toBe(2)
  })

  it('переключатель меняет режим и запоминает выбор', async () => {
    const w = await mountSuspended(LightSwitch)
    await w.find('input').setValue(true)
    expect(useProgressStore().light).toBe(true)
    expect(localStorage.getItem('light_mode')).toBe('1')
    await w.find('input').setValue(false)
    expect(localStorage.getItem('light_mode')).toBeNull()
  })

  it('в «Повторении» при лёгком вечере новых слов нет', async () => {
    const p = useProgressStore()
    const normal = await mountSuspended(ReviewView, { route: '/korean/review?g=all' })
    expect(normal.find('.rv-info').text()).toContain('5 новых')
    normal.unmount()
    p.setLight(true)
    const light = await mountSuspended(ReviewView, { route: '/korean/review?g=all' })
    expect(light.find('.rv-info').text()).toContain('0 новых')
    light.unmount()
  })
})
