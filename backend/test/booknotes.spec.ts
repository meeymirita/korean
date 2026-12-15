import { describe, expect, it } from 'vitest'
import { cleanText, isBook, NOTE_MAX, parseNotes } from '../src/booknotes/booknotes.service.js'

describe('заметки под графиком уроков: проверка', () => {
  it('книги: только 1A–4B', () => {
    expect(isBook('2A')).toBe(true)
    expect(isBook('5A')).toBe(false)
    expect(isBook(undefined)).toBe(false)
  })
  it('текст: строка до предела, нулевые символы убираются', () => {
    expect(cleanText('урок отменили')).toBe('урок отменили')
    expect(cleanText('a\u0000b')).toBe('ab')
    expect(() => cleanText(5)).toThrow()
    expect(() => cleanText('x'.repeat(NOTE_MAX + 1))).toThrow()
    expect(cleanText('x'.repeat(NOTE_MAX))).toHaveLength(NOTE_MAX)
  })
  it('чтение: чужие ключи и мусор отбрасываются', () => {
    expect(parseNotes(null)).toEqual({})
    expect(parseNotes('не json')).toEqual({})
    expect(parseNotes(JSON.stringify({ '1A': { text: 'болел', at: 5 }, '9Z': { text: 'x', at: 1 }, '1B': { text: 3, at: 1 } }))).toEqual({ '1A': { text: 'болел', at: 5 } })
  })
})
