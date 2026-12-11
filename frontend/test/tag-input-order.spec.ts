import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import TagInput from '@/components/cabinet/TagInput.vue'
import { moveId } from '@/lib/dragdrop'

// теги в поле TagInput двигаются перетаскиванием (само перетаскивание проверяется в браузере): у каждого тега своё гнездо
describe('TagInput: порядок тегов', () => {
  it('два и больше тегов: каждый в своём гнезде и помечен как перетаскиваемый', () => {
    const w = mount(TagInput, { props: { modelValue: ['а', 'б', 'в'], suggestions: [] } })
    expect(w.findAll('.tg-slot > .tg-chip.sort').length).toBe(3)
    expect(w.findAll('.tg-chip').map(c => c.attributes('data-tag'))).toEqual(['а', 'б', 'в'])
  })

  it('один тег не перетаскивается (нечего переставлять)', () => {
    const w = mount(TagInput, { props: { modelValue: ['а'], suggestions: [] } })
    expect(w.find('.tg-chip').classes()).not.toContain('sort')
  })

  it('крестик по-прежнему убирает тег', async () => {
    const w = mount(TagInput, { props: { modelValue: ['а', 'б'], suggestions: [] } })
    await w.findAll('.tg-chip button')[0]!.trigger('click')
    expect(w.emitted('update:modelValue')![0]).toEqual([['б']])
  })

  it('moveId переставляет до и после соседа и живёт в dragdrop', () => {
    expect(moveId(['а', 'б', 'в'], 'а', 'в', true)).toEqual(['б', 'в', 'а'])
    expect(moveId(['а', 'б', 'в'], 'в', 'а', false)).toEqual(['в', 'а', 'б'])
    expect(moveId(['а', 'б'], 'а', 'нет', true)).toEqual(['а', 'б'])
  })
})
