import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import VlogMatch from '@/components/korean/VlogMatch.vue'
import { VLOGS } from '@/data/korean/vlogs'
import { passes } from '@/data/korean/vlog-study'

// Тест влога-урока «Эмоции»: три вкладки по стилям, соединение пар, итог с ошибками, «Только ошибки» и «Заново».
const lines = passes(VLOGS.find(v => v.id === 'sony-emotions')!.lines).first

const ruOf = (ko: string) => lines.find(l => l.ko === ko)!.ru.replace(/\s*\((вежливо|неформально|формально)\)$/, '')

describe('Тест влога «Эмоции»', () => {
  it('три вкладки, слева корейский, справа перевод; ошибка попадает в итог, повтор только ошибок и «Заново»', async () => {
    const w = await mountSuspended(VlogMatch, { props: { lines } })
    expect(w.findAll('.vm-tab').map(t => t.text())).toEqual(['Вежливо', 'Неформально', 'Формально'])
    const left = () => w.findAll('.vm-col')[0]!.findAll('.vm-w')
    const right = () => w.findAll('.vm-col')[1]!.findAll('.vm-w')
    expect(left().length).toBe(12)

    // одна ошибка: 행복하다 с чужим переводом (в итоге два слова с ошибкой: оба участника пары)
    await left().find(b => b.text() === '행복하다')!.trigger('click')
    await right().find(b => b.text() === ruOf('기쁘다'))!.trigger('click')
    // остальные верно, 행복하다 в конце
    for (const b of left().map(x => x.text()).filter(k => k !== '행복하다')) {
      await left().find(x => x.text() === b)!.trigger('click')
      await right().find(x => x.text() === ruOf(b))!.trigger('click')
    }
    await left().find(x => x.text() === '행복하다')!.trigger('click')
    await right().find(x => x.text() === ruOf('행복하다'))!.trigger('click')

    expect(w.find('.vm-score').text()).toContain('верно 10 из 12')
    expect(w.find('.vm-list').text()).toContain('행복하다')
    expect(w.emitted('finish')?.length).toBe(1)
    expect(w.emitted('finish')![0]![0]).toMatchObject({ score: 10, total: 12, blocks: [{ id: 'polite', score: 10, total: 12 }] })

    // повтор только ошибок: одна пара, в историю повтор не уходит
    await w.findAll('.vm-btn')[0]!.trigger('click')
    // ошибочная пара записывает оба слова: и выбранное, и то, к чему его присоединили
    expect(left().map(b => b.text()).sort()).toEqual(['기쁘다', '행복하다'])
    for (const k of left().map(b => b.text())) {
      await left().find(x => x.text() === k)!.trigger('click')
      await right().find(x => x.text() === ruOf(k))!.trigger('click')
    }
    expect(w.find('.vm-score').text()).toContain('Всё верно')
    expect(w.emitted('finish')?.length).toBe(1)

    // «Заново» возвращает все пары; другая вкладка даёт свой набор
    await w.find('.vm-btn').trigger('click')
    expect(left().length).toBe(12)
    await w.findAll('.vm-tab')[1]!.trigger('click')
    expect(left().length).toBe(11)
    expect(left().some(b => b.text() === '나는 기뻐')).toBe(true)
    expect(left().some(b => b.text() === '저는 기뻐요')).toBe(false)
  })
})
