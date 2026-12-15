import { describe, expect, it } from 'vitest'
import { cleanKb, cleanKeys, cleanRound, KB_KEEP, mergeRound } from '../src/keyboard/keyboard.service.js'

describe('«Печать на корейском»: проверка статистики', () => {
  const t = Date.now()
  const round = { t, level: 'words', cpm: 100, acc: 95, sec: 30, keys: 50, err: 3 }

  it('принимает нормальный раунд и убирает лишние поля', () => {
    expect(cleanRound({ ...round, x: 1 })).toEqual(round)
  })
  it('отклоняет чужой уровень, дроби и выход за пределы', () => {
    expect(() => cleanRound({ ...round, level: 'hack' })).toThrow()
    expect(() => cleanRound({ ...round, cpm: 1.5 })).toThrow()
    expect(() => cleanRound({ ...round, acc: 101 })).toThrow()
    expect(() => cleanRound({ ...round, t: 5 })).toThrow()
    expect(() => cleanRound(null)).toThrow()
  })
  it('клавиши: только известные коды, с Shift или без', () => {
    expect(cleanKeys({ KeyR: { hit: 1, miss: 0 }, 'KeyQ^': { hit: 2, miss: 1 }, Space: { hit: 3, miss: 0 } })).toHaveProperty('KeyQ^')
    expect(() => cleanKeys({ F12: { hit: 1, miss: 0 } })).toThrow()
    expect(() => cleanKeys({ KeyR: { hit: -1, miss: 0 } })).toThrow()
    expect(() => cleanKeys([])).toThrow()
  })
  it('cleanKb оставляет последние раунды', () => {
    const rounds = Array.from({ length: KB_KEEP + 10 }, (_, i) => ({ ...round, cpm: i }))
    const d = cleanKb({ rounds, keys: {} })
    expect(d.rounds.length).toBe(KB_KEEP)
    expect(d.rounds.at(-1)!.cpm).toBe(KB_KEEP + 9)
    expect(() => cleanKb({ keys: {} })).toThrow()
  })
  it('mergeRound складывает счётчики и не меняет прежнее', () => {
    const a = mergeRound({ rounds: [], keys: {} }, round, { KeyR: { hit: 4, miss: 1 } })
    const b = mergeRound(a, round, { KeyR: { hit: 2, miss: 0 }, KeyQ: { hit: 1, miss: 0 } })
    expect(b.keys).toEqual({ KeyR: { hit: 6, miss: 1 }, KeyQ: { hit: 1, miss: 0 } })
    expect(a.rounds.length).toBe(1)
    expect(a.keys).toEqual({ KeyR: { hit: 4, miss: 1 } })
  })
})
