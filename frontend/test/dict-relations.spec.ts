import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import DictSense from '@/components/dict/DictSense.vue'
import { relRows } from '@/data/korean/dictRel'

// Значение слова в большом словаре: перевод, пояснение, образец сочетаемости и связи (синонимы, антонимы…) со ссылками на слова.
describe('Связи и образец в значении слова большого словаря', () => {
  it('показывает образец и связи ссылками на слова в заданном порядке, без них ничего лишнего', async () => {
    const w = await mountSuspended(DictSense, {
      props: {
        sense: {
          ru: [{ t: 'близкий', d: 'Расположенный недалеко.' }],
          ko: '멀리 떨어져 있지 않다.',
          sent: ['집이 학교에서 가까워요.'],
          pat: '1이 2에서 가깝다',
          rel: { ant: ['멀다'], syn: ['근접하다', '인접하다'], unknown: ['무시'] },
        },
      },
    })
    expect(w.text()).toContain('Как строится фраза')
    expect(w.text()).toContain('1 — кто или что')
    expect(w.text()).toContain('1이 2에서 가깝다')
    const dts = w.findAll('dt').map(d => d.text())
    expect(dts.indexOf('Синонимы')).toBeGreaterThan(-1)
    expect(dts.indexOf('Синонимы')).toBeLessThan(dts.indexOf('Антонимы'))
    expect(dts).not.toContain('unknown')
    const links = w.findAll('.rel a')
    expect(links.map(a => a.text())).toEqual(['근접하다', '인접하다', '멀다'])
    expect(links[2]!.attributes('href')).toBe('/dict/%EB%A9%80%EB%8B%A4')

    const plain = await mountSuspended(DictSense, { props: { sense: { ru: [{ t: 'банк', d: '' }], ko: '', sent: [] } } })
    expect(plain.find('.rel').exists()).toBe(false)
    expect(plain.text()).not.toContain('Как строится фраза')
  })

  it('relRows: порядок подписей фиксирован, пустое и неизвестное пропускается', () => {
    expect(relRows(undefined)).toEqual([])
    expect(relRows({ ant: ['a'], syn: [], hon: ['b'], zzz: ['c'] })).toEqual([{ label: 'Антонимы', words: ['a'] }, { label: 'Вежливая форма', words: ['b'] }])
  })
})
