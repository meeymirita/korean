/**
 * Напоминания о событиях календаря («Неделя»): у события есть день и время ЧЧ:ММ (время сервера). За `PLAN_REMIND_MIN` минут (по умолчанию 15)
 * до начала в тему Telegram «Напоминания» приходит сообщение. События без времени не напоминают. Начавшееся больше часа назад не напоминает.
 * Что уже отправлено, лежит в `meta.plans:remind` (id события → «день время»); метка ставится до отправки, не вышло — снимается.
 * Изменили время события: метка не совпадает с новым временем, напоминание придёт заново.
 */
import { Injectable, OnModuleInit } from '@nestjs/common'
import { TwoFaService } from '../auth/twofa.service.js'
import { Db } from '../db/db.service.js'
import { BackgroundJobs } from '../jobs/background-jobs.service.js'
import { logError } from '../log.js'
import { planRemindMail } from '../mail/templates.js'
import { NotifyService } from '../notify/notify.service.js'

const META = 'plans:remind'
const pad = (n: number) => String(n).padStart(2, '0')
const dayOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
/** После начала события напомнить ещё можно столько минут (сервер мог лежать). */
const LATE_MIN = 60

/** Минуты до начала события от `now` (отрицательные: уже началось), или null, если дня и времени нет. */
export function minutesTo(day: string, time: string, now: Date): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !TIME.test(time)) return null
  const [y, m, d] = day.split('-').map(Number)
  const [h, mi] = time.split(':').map(Number)
  return Math.round((new Date(y!, m! - 1, d, h, mi).getTime() - now.getTime()) / 60_000)
}

@Injectable()
export class PlanRemindService implements OnModuleInit {
  constructor(
    private readonly db: Db,
    private readonly notify: NotifyService,
    private readonly twofa: TwoFaService,
    private readonly jobs: BackgroundJobs,
  ) {}

  onModuleInit() {
    this.jobs.register('plans.remind', () => this.tick())
  }

  private async sent(): Promise<Record<string, string>> {
    try {
      const v = JSON.parse((await this.db.getMeta(META)) ?? '{}') as Record<string, unknown>
      return Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => typeof e[1] === 'string'))
    } catch {
      return {}
    }
  }

  /** Одна проверка (раз в минуту). Возвращает, сколько напоминаний отправлено (для тестов). */
  async tick(now = new Date()): Promise<number> {
    const lead = Number(process.env.PLAN_REMIND_MIN) > 0 ? Number(process.env.PLAN_REMIND_MIN) : 15
    // события сегодня и завтра (за 15 минут до полуночи напоминание о событии в 00:05 тоже должно прийти)
    const days = [dayOf(now), dayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1))]
    const orm = await this.db.orm()
    const rows = await orm.plan.findMany({ where: { day: { in: days }, time: { not: '' } }, select: { id: true, day: true, time: true, title: true, text: true } })
    const marks = await this.sent()
    const due = rows.filter(r => {
      const left = minutesTo(r.day, r.time, now)
      return left !== null && left <= lead && left >= -LATE_MIN && marks[r.id] !== `${r.day} ${r.time}`
    })
    // метки старше вчерашнего дня и удалённых событий не копим
    const alive = new Set(rows.map(r => r.id))
    const yesterday = dayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
    let changed = false
    for (const [id, v] of Object.entries(marks)) if (!alive.has(id) && v.slice(0, 10) < yesterday) (delete marks[id], (changed = true))
    if (!due.length) {
      if (changed) await this.db.setMeta(META, JSON.stringify(marks))
      return 0
    }
    const to = process.env.REMINDER_MAIL_TO || (await this.twofa.email())
    if (!this.notify.ready(to)) return 0
    let sent = 0
    for (const r of due) {
      marks[r.id] = `${r.day} ${r.time}`
      await this.db.setMeta(META, JSON.stringify(marks))
      try {
        await this.notify.send(planRemindMail({ title: r.title, time: r.time, text: r.text, site: process.env.SITE_URL }), to)
        sent++
      } catch (e) {
        logError('напоминание о событии не отправилось:', (e as Error).message)
        delete marks[r.id]
        await this.db.setMeta(META, JSON.stringify(marks))
      }
    }
    return sent
  }
}
