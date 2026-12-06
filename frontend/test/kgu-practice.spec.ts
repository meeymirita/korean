import { describe, expect, it } from 'vitest'
import { KGU_TOPIC_BY_ID, KGU_TOPICS } from '@/data/korean/kgu'
import { checkBuild, checkType, KGU_LESSONS, normalizeAnswer, type BuildTask, type TypeTask } from '@/data/korean/kguPractice'

// Закрепление тем учебника: форма заданий целая, ответы существуют, проверка ввода и сборки терпима к пробелам и знакам.
describe('закрепление тем учебника', () => {
  it('темы пронумерованы без повторов: у каждого id своя тема', () => {
    expect(new Set(KGU_TOPICS.map(t => t.id)).size).toBe(KGU_TOPICS.length)
    expect(KGU_TOPICS.length).toBe(5 + 5 + 107)
    expect(KGU_TOPIC_BY_ID['u15-1']!.page).toBe(238)
  })

  it('у каждого урока своя тема, правило, примеры и задания разных видов', () => {
    for (const [id, l] of Object.entries(KGU_LESSONS)) {
      expect(KGU_TOPIC_BY_ID[id], `нет темы ${id}`).toBeTruthy()
      expect(l.rule.length, id).toBeGreaterThanOrEqual(2)
      expect(l.examples.length, id).toBeGreaterThanOrEqual(2)
      expect(l.tasks.length, id).toBeGreaterThanOrEqual(8)
      expect(new Set(l.tasks.map(t => t.k)).size, `${id}: нужны разные виды заданий`).toBeGreaterThanOrEqual(3)
    }
  })

  it('внутри заданий всё сходится: верный вариант есть, плитки и пары без повторов, ответы не пустые', () => {
    for (const [id, l] of Object.entries(KGU_LESSONS)) {
      for (const t of l.tasks) {
        const where = `${id}: ${t.k}`
        expect(t.why.length, where).toBeGreaterThan(10)
        if (t.k === 'choose') {
          expect(t.a, where).toBeGreaterThanOrEqual(0)
          expect(t.a, where).toBeLessThan(t.opts.length)
          expect(new Set(t.opts).size, `${where}: варианты повторяются`).toBe(t.opts.length)
          expect(t.opts.length, where).toBeGreaterThanOrEqual(3)
        }
        if (t.k === 'build') {
          expect(new Set([...t.parts, ...(t.extra ?? [])]).size, `${where}: плитки повторяются`).toBe(t.parts.length + (t.extra?.length ?? 0))
          for (const alt of t.alt ?? []) expect([...alt].sort(), `${where}: запасной порядок из тех же плиток`).toEqual([...t.parts].sort())
        }
        if (t.k === 'match') {
          expect(new Set(t.pairs.map(p => p[0])).size, where).toBe(t.pairs.length)
          expect(new Set(t.pairs.map(p => p[1])).size, where).toBe(t.pairs.length)
        }
        if (t.k === 'type') expect(t.a.every(a => normalizeAnswer(a).length > 0), where).toBe(true)
      }
    }
  })

  it('ввод проверяется без пробелов и знаков; сборка принимает основной и запасной порядок', () => {
    const type: TypeTask = { k: 'type', label: 'x', q: 'x', a: ['옷을 사러 시장에 가요'], why: 'пояснение к заданию' }
    expect(checkType(type, '옷을사러 시장에 가요.')).toBe(true)
    expect(checkType(type, '옷을 사려 시장에 가요')).toBe(false)
    const build: BuildTask = { k: 'build', ru: 'x', parts: ['a', 'b', 'c'], alt: [['b', 'a', 'c']], why: 'пояснение к заданию' }
    expect(checkBuild(build, ['a', 'b', 'c'])).toBe(true)
    expect(checkBuild(build, ['b', 'a', 'c'])).toBe(true)
    expect(checkBuild(build, ['c', 'b', 'a'])).toBe(false)
    expect(checkBuild(build, ['a', 'b'])).toBe(false)
  })
})
