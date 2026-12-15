import { describe, expect, it } from 'vitest'
import { DEFAULT_TEXT, mergeText, parseText, SIZE_MAX, TEXT_MAX } from '../src/siteimg/walltext.js'

describe('надпись на стене главной: проверка данных', () => {
  it('по умолчанию пусто, посередине, тёмная на плашке', () => {
    expect(parseText(undefined)).toEqual(DEFAULT_TEXT)
    expect(parseText('мусор')).toEqual(DEFAULT_TEXT)
    expect(DEFAULT_TEXT).toMatchObject({ text: '', pos: 'mc', plate: true, bold: true })
  })
  it('прежние размеры «мелкий, средний, крупный» читаются числом', () => {
    expect(parseText(JSON.stringify({ text: 'дтп', size: 's' }))).toMatchObject({ text: 'дтп', size: 4.2 })
    expect(parseText(JSON.stringify({ size: 'l' })).size).toBe(11)
    expect(parseText(JSON.stringify({ size: 'странный' })).size).toBe(7)
  })
  it('сохранённое с лишним и неверным приводится к допустимому', () => {
    const t = parseText(JSON.stringify({ text: 'я'.repeat(500), size: 99, font: 'comic', color: 'red', pos: 'xx', bold: 'да', x: 1 }))
    expect(t.text.length).toBe(TEXT_MAX)
    expect(t).toMatchObject({ size: SIZE_MAX, font: 'sans', color: 'dark', pos: 'mc', bold: true })
  })
  it('присланные поля ложатся поверх прежних, остальные не меняются', () => {
    const prev = { ...DEFAULT_TEXT, text: 'Привет' }
    const t = mergeText(prev, { pos: 'br', size: 10.3, font: 'serif', bold: false, color: 'light', plate: false })!
    expect(t).toEqual({ text: 'Привет', size: 10.5, font: 'serif', bold: false, color: 'light', plate: false, pos: 'br' })
    expect(prev.pos).toBe('mc')
  })
  it('про надпись ничего нет: null, чтобы не трогать сохранённое', () => {
    expect(mergeText(DEFAULT_TEXT, { minimal: true })).toBeNull()
    expect(mergeText(DEFAULT_TEXT, { order: [] })).toBeNull()
  })
  it('неверные значения отклоняются', () => {
    for (const bad of [{ text: 5 }, { text: 'я'.repeat(TEXT_MAX + 1) }, { size: 1 }, { size: 25 }, { size: '7' }, { size: NaN }, { font: 'comic' }, { color: 'red' }, { pos: 'center' }, { bold: 1 }, { plate: 'да' }]) {
      expect(() => mergeText(DEFAULT_TEXT, bad), JSON.stringify(bad)).toThrow()
    }
  })
})
