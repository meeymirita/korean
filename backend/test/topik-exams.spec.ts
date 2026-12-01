import { describe, expect, it } from 'vitest'
import { buildAttempt, cleanAttempts, gradePass, EXAM_FILE, type ExamMeta, type KeyItem } from '../src/topik/exams.js'
import { cleanTopik } from '../src/topik/topik.service.js'

const key: KeyItem[] = Array.from({ length: 70 }, (_, i) => [(i % 4) + 1, i < 30 ? (i % 2 ? 3 : 4) : i % 2 ? 3 : 2] as KeyItem)
const meta: ExamMeta = { id: '52', n: 52, title: '52-я сессия', pointsEstimated: false, audio: 'audio.mp3', audioSeconds: 10, pages: { listen: [], text: [], read: [] }, key }
const blank = (n: number) => Array<number>(n).fill(0)

describe('TOPIK I: настоящие варианты', () => {
  it('считает баллы по ключу: верный даёт вес вопроса, неверный и пустой ноль', () => {
    const g = gradePass(key, [key[0]![0], key[1]![0] === 1 ? 2 : 1, 0], 0)
    expect(g.score).toBe(key[0]![1])
    expect(g.mask).toBe('10-')
  })
  it('все верно = по 100 за блок, если веса так заданы', () => {
    const full: KeyItem[] = key.map((k, i) => [k[0], i < 30 ? 100 / 30 : 100 / 40])
    const a = buildAttempt({ ...meta, key: full }, { la: full.slice(0, 30).map(k => k[0]), lt: blank(30), r: full.slice(30).map(k => k[0]), seconds: 5 }, 1_700_000_000_000, 'x')
    expect(Math.round(a.sla)).toBe(100)
    expect(Math.round(a.sr)).toBe(100)
    expect(a.slt).toBe(0)
    expect(a.mt).toBe('-'.repeat(30))
  })
  it('три прохода считаются отдельно', () => {
    const right = key.slice(0, 30).map(k => k[0])
    const a = buildAttempt(meta, { la: blank(30), lt: right, r: blank(40) }, 1_700_000_000_000, 'y')
    expect(a.sla).toBe(0)
    expect(a.slt).toBe(key.slice(0, 30).reduce((n, k) => n + k[1], 0))
    expect(a.ma).toBe('-'.repeat(30))
  })
  it('отклоняет кривые ответы', () => {
    expect(() => buildAttempt(meta, { la: blank(29), lt: blank(30), r: blank(40) })).toThrow()
    expect(() => buildAttempt(meta, { la: blank(30), lt: blank(30), r: [...blank(39), 5] })).toThrow()
    expect(() => buildAttempt(meta, { la: blank(30), lt: blank(30), r: [...blank(39), 1.5] })).toThrow()
    expect(() => buildAttempt(meta, null)).toThrow()
  })
  it('время ограничено сутками', () => {
    expect(buildAttempt(meta, { la: blank(30), lt: blank(30), r: blank(40), seconds: 9e9 }).seconds).toBe(86_400)
    expect(buildAttempt(meta, { la: blank(30), lt: blank(30), r: blank(40), seconds: -5 }).seconds).toBe(0)
  })
  it('запись из базы чистится, битая отбрасывается', () => {
    const a = buildAttempt(meta, { la: blank(30), lt: blank(30), r: blank(40) })
    expect(cleanAttempts([a, { id: 1 }, null])).toHaveLength(1)
    expect(cleanAttempts('x')).toEqual([])
  })
  it('имена файлов: только страницы и звук', () => {
    for (const ok of ['audio.mp3', 'l01.webp', 'r17.webp', 't12.webp']) expect(EXAM_FILE.test(ok), ok).toBe(true)
    for (const bad of ['../meta.json', 'meta.json', 'l1.webp', 'x01.webp', 'audio.mp3/../x', 'l01.webp.js']) expect(EXAM_FILE.test(bad), bad).toBe(false)
  })
  it('пробник вручную хранит номер варианта', () => {
    const at = Date.now()
    expect(cleanTopik({ tests: [], mocks: [{ at, l: 30, r: 40, src: 'real', n: 0, v: '52' }] }).mocks[0]!.v).toBe('52')
    expect(cleanTopik({ tests: [], mocks: [{ at, l: 30, r: 40, src: 'real', n: 0, v: '../x' }] }).mocks[0]!.v).toBeUndefined()
  })
})
