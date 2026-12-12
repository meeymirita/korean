import { describe, expect, it, vi } from 'vitest'
import { PlanRemindService, minutesTo } from '../src/plans/plan-remind.service.js'
import { planRemindMail } from '../src/mail/templates.js'

const NOW = new Date(2031, 4, 4, 9, 30)
const PLANS = [
  { id: 'a', day: '2031-05-04', time: '09:45', title: 'Урок с Лерой', text: 'Принести тетрадь' },
  { id: 'b', day: '2031-05-04', time: '12:00', title: 'Позже', text: '' },
  { id: 'c', day: '2031-05-04', time: '08:00', title: 'Давно началось', text: '' },
  { id: 'd', day: '2031-05-05', time: '00:05', title: 'Завтра ночью', text: '' },
]

function make(plans = PLANS, ready = true) {
  const meta = new Map<string, string>()
  const db = {
    getMeta: vi.fn(async (k: string) => meta.get(k)),
    setMeta: vi.fn(async (k: string, v: string) => void meta.set(k, v)),
    orm: async () => ({ plan: { findMany: async ({ where }: { where: { day: { in: string[] } } }) => plans.filter(p => where.day.in.includes(p.day) && p.time) } }),
  }
  const notify = { ready: vi.fn(() => ready), send: vi.fn(async () => undefined) }
  const svc = new PlanRemindService(db as never, notify as never, { email: async () => 'x@y.z' } as never, { register: vi.fn() } as never)
  return { svc, notify, meta }
}

describe('напоминания о событиях календаря', () => {
  it('минуты до начала: день и время обязательны', () => {
    expect(minutesTo('2031-05-04', '09:45', NOW)).toBe(15)
    expect(minutesTo('2031-05-04', '09:00', NOW)).toBe(-30)
    expect(minutesTo('2031-05-05', '00:05', new Date(2031, 4, 4, 23, 50))).toBe(15)
    expect(minutesTo('2031-05-04', '', NOW)).toBeNull()
    expect(minutesTo('вчера', '09:00', NOW)).toBeNull()
    expect(minutesTo('2031-05-04', '24:00', NOW)).toBeNull()
  })

  it('за 15 минут до начала шлёт одно сообщение, повторная проверка молчит', async () => {
    const { svc, notify } = make()
    expect(await svc.tick(NOW)).toBe(1)
    expect(notify.send).toHaveBeenCalledTimes(1)
    expect(notify.send.mock.calls[0]![0]).toMatchObject({ topic: 'remind', subject: '우리말: скоро 09:45 · Урок с Лерой' })
    expect(await svc.tick(new Date(2031, 4, 4, 9, 31))).toBe(0)
    expect(notify.send).toHaveBeenCalledTimes(1)
  })

  it('рано, давно началось (больше часа) и события без времени не напоминают; ночное завтра приходит накануне', async () => {
    const { svc, notify } = make([...PLANS, { id: 'e', day: '2031-05-04', time: '', title: 'Без времени', text: '' }])
    expect(await svc.tick(new Date(2031, 4, 4, 9, 1))).toBe(0) // «Урок» через 44 минуты, остальное позже или началось больше часа назад
    expect(await svc.tick(new Date(2031, 4, 4, 23, 50))).toBe(1) // 00:05 завтра
    expect(notify.send.mock.calls[0]![0].subject).toContain('Завтра ночью')
  })

  it('время события изменили: напоминание приходит заново; не вышло отправить: метка снимается', async () => {
    const plans = PLANS.map(p => ({ ...p }))
    const { svc, notify } = make(plans)
    expect(await svc.tick(NOW)).toBe(1)
    plans[0]!.time = '09:40'
    expect(await svc.tick(NOW)).toBe(1)
    const failing = make()
    failing.notify.send.mockRejectedValueOnce(new Error('Telegram 500'))
    expect(await failing.svc.tick(NOW)).toBe(0)
    expect(await failing.svc.tick(NOW)).toBe(1)
    expect(notify.send).toHaveBeenCalledTimes(2)
  })

  it('некуда отправлять: ничего не делает; сообщение собирается с кнопкой на неделю', async () => {
    const { svc, notify } = make(PLANS, false)
    expect(await svc.tick(NOW)).toBe(0)
    expect(notify.send).not.toHaveBeenCalled()
    const m = planRemindMail({ title: 'Урок', time: '09:45', text: 'x'.repeat(300), site: 'https://example.org/' })
    expect(m.text).toContain('https://example.org/korean/cabinet?tab=week')
    expect(m.text.length).toBeLessThan(400)
  })
})
