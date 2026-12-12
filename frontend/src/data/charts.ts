import { dayKey, type ProgressData } from '@/stores/progress'
import { G } from '@/data/korean/grammar'
import { famOfCard } from '@/game/families'

const WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб']

/** Последние n дней по возрастанию (последний — сегодня). */
function lastDays(n: number, now: Date) {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (n - 1 - i))
    return { key: dayKey(d), label: `${d.getDate()}.${String(d.getMonth() + 1).padStart(2, '0')}`, wd: WD[d.getDay()]! }
  })
}

/** Ответы по дням: всего и верных. */
export function answersByDay(p: ProgressData, n = 30, now = new Date()) {
  return lastDays(n, now).map(d => ({ key: d.key, label: d.label, all: p.all[d.key] ?? 0, ok: p.days[d.key] ?? 0 }))
}

export interface WeakRule {
  id: string
  label: string
  ok: number
  bad: number
  accuracy: number
  family?: string
  /** игра, где это тренируется (если у правила нет текстов по семейству частиц) */
  game?: string
}

/** «Слабое» правило: точность ниже этого порога и хотя бы одна ошибка (100% и «0 ошибок» слабыми не бывают). */
export const WEAK_BELOW = 90

/** Режимы без карточки правила: подпись и куда вести «потренировать» (семейство частиц или игра). */
const CATEGORIES: Record<string, { label: string; family?: string; game?: string }> = {
  part: { label: 'Частицы', family: 'all' }, particles: { label: 'Частицы', family: 'all' },
  ptext: { label: 'Семейства частиц', family: 'all' }, form: { label: 'Формы', game: 'form' }, type: { label: 'Формы', game: 'form' },
  num: { label: 'Числа', game: 'num' }, count: { label: 'Числа', game: 'num' }, price: { label: 'Числа', game: 'num' }, assemble: { label: 'Числа', game: 'num' },
  when: { label: 'Время', game: 'when' }, days: { label: 'Время', game: 'when' },
}

/** К какому правилу относится ответ с пометкой `d.g`: карточка грамматики или режим; нет пометки или она неизвестна: `undefined`. */
export function ruleGroupOf(id: string | undefined): { id: string; label: string; family?: string; game?: string } | undefined {
  if (!id) return undefined
  const card = G.find(item => item.id === id)
  if (card) return { id: `rule:${card.id}`, label: card.ru, family: famOfCard(card.id) }
  return CATEGORIES[id] ? { id: `mode:${id}`, ...CATEGORIES[id]! } : undefined
}

/** Accuracy by grammar rule from the same answer journal used by cabinet reports. */
export function weakRules(log: ProgressData['log'], days = 30, now = Date.now()): WeakRule[] {
  const since = now - days * 86_400_000
  const groups = new Map<string, WeakRule>()
  for (const answer of log) {
    if (answer.t < since || (answer.s !== 'trainer' && answer.s !== 'game')) continue
    const group = ruleGroupOf(answer.d?.g)
    if (!group) continue
    const stat = groups.get(group.id) ?? { ...group, ok: 0, bad: 0, accuracy: 0 }
    if (answer.ok) stat.ok++
    else stat.bad++
    groups.set(group.id, stat)
  }
  return [...groups.values()].map(row => ({ ...row, accuracy: Math.round(row.ok / (row.ok + row.bad) * 100) }))
    .filter(row => row.ok + row.bad >= 3 && row.bad > 0 && row.accuracy < WEAK_BELOW)
    .sort((a, b) => a.accuracy - b.accuracy || b.bad - a.bad)
}

/** Слабое место дня: самое проваленное правило за 7 дней, а если за неделю слабых нет, то за 30; слабых нет вовсе: `null`. */
export function weakSpot(log: ProgressData['log'], now = Date.now()): { rule: WeakRule; days: 7 | 30 } | null {
  for (const days of [7, 30] as const) {
    const rule = weakRules(log, days, now)[0]
    if (rule) return { rule, days }
  }
  return null
}

/** Куда ведёт «Потренировать»: правило из карточки (`RuleView`), тексты семейства частиц или игра режима. */
export function weakLink(r: Pick<WeakRule, 'id' | 'family' | 'game'>): { path: string; query: Record<string, string> } {
  if (r.id.startsWith('rule:')) return { path: '/game/home', query: { game: 'rule', g: r.id.slice(5) } }
  if (r.family) return { path: '/game/home', query: { game: 'ptext', fam: r.family } }
  return { path: '/game/home', query: { game: r.game ?? 'rule' } }
}
