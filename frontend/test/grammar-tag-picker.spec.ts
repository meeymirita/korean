import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import GrammarTagPicker from '@/components/cabinet/GrammarTagPicker.vue'
import { passedGrammarTags } from '@/lib/grammarTags'
import { MAX_TAGS } from '@/lib/tags'

// выбор пройденной грамматики кнопками на странице /upload
describe('GrammarTagPicker', () => {
  const all = passedGrammarTags()

  it('показывает все пройденные темы и ставит и снимает тег нажатием', async () => {
    const w = mount(GrammarTagPicker, { props: { modelValue: [] } })
    const chips = w.findAll('.gtp-chip')
    expect(chips.length).toBe(all.length)
    await chips[0]!.trigger('click')
    expect(w.emitted('update:modelValue')![0]).toEqual([[all[0]!.tag]])
    await w.setProps({ modelValue: [all[0]!.tag] })
    expect(w.findAll('.gtp-chip')[0]!.classes()).toContain('on')
    await w.findAll('.gtp-chip')[0]!.trigger('click')
    expect(w.emitted('update:modelValue')![1]).toEqual([[]])
  })

  it('свои теги в списке не трогает', async () => {
    const w = mount(GrammarTagPicker, { props: { modelValue: ['тетрадь'] } })
    await w.findAll('.gtp-chip')[1]!.trigger('click')
    expect(w.emitted('update:modelValue')![0]).toEqual([['тетрадь', all[1]!.tag]])
  })

  it('поиск сужает список по названию и переводу', async () => {
    const w = mount(GrammarTagPicker, { props: { modelValue: [] } })
    await w.find('.gtp-q').setValue('частица темы')
    const n = w.findAll('.gtp-chip').length
    expect(n).toBeGreaterThan(0)
    expect(n).toBeLessThan(all.length)
    await w.find('.gtp-q').setValue('такого-нет-нигде')
    expect(w.findAll('.gtp-chip').length).toBe(0)
    expect(w.find('.gtp-none').exists()).toBe(true)
  })

  it('когда тегов уже максимум, новые кнопки не нажимаются', async () => {
    const full = Array.from({ length: MAX_TAGS }, (_, i) => `тег${i}`)
    const w = mount(GrammarTagPicker, { props: { modelValue: full } })
    expect(w.findAll('.gtp-chip').every(c => c.attributes('disabled') !== undefined)).toBe(true)
  })
})
