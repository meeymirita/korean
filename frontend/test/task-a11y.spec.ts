import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import TaskSession from '@/components/korean/TaskSession.vue'
import type { Task } from '@/data/korean/tasks'

// Доступность серии заданий: итог ответа в живой области, варианты сгруппированы, после ответа фокус на «Дальше».
const mk = (id: number): Task => ({ id, kind: 'tr', title: 'Тест', prompt: `вопрос ${id}`, options: ['A', 'B'], answer: 'A' })

describe('TaskSession: клавиатура и скринридер', () => {
  it('есть живая область со статусом, она пуста до ответа и озвучивает итог', async () => {
    const w = await mountSuspended(TaskSession, { props: { tasks: [mk(1), mk(2)], source: 'test' }, attachTo: document.body })
    const live = w.find('p[role="status"][aria-live="polite"]')
    expect(live.exists()).toBe(true)
    expect(live.text()).toBe('')
    expect(w.find('.rs-opts').attributes('role')).toBe('group')
    await w.findAll('.rs-opt').find(b => b.text().includes('B'))!.trigger('click')
    expect(live.text()).toBe('Неверно. Правильный ответ: A.')
    await w.find('.rs-next').trigger('click')
    expect(live.text()).toBe('')
    await w.findAll('.rs-opt').find(b => b.text().includes('A'))!.trigger('click')
    expect(live.text()).toBe('Верно.')
    w.unmount()
  })

  it('после ответа фокус переходит на кнопку «Дальше»', async () => {
    const w = await mountSuspended(TaskSession, { props: { tasks: [mk(1), mk(2)], source: 'test' }, attachTo: document.body })
    await w.findAll('.rs-opt')[0]!.trigger('click')
    await new Promise(r => setTimeout(r, 0))
    expect(document.activeElement).toBe(w.find('.rs-next').element)
    w.unmount()
  })
})
