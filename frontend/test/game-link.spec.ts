import { describe, expect, it } from 'vitest'
import { boot, closeHelp } from './game-helpers'

// Режим «Связки: «или» и «и»» (отдельный файл: игровые тесты в одном файле упираются в память).
const opts = () => [...document.querySelectorAll<HTMLButtonElement>('#opts .opt')]
const optText = (b: Element) => (b.querySelector('.t')?.textContent ?? '').trim()
const next = () => (document.querySelector('#nextBtn') as HTMLButtonElement).click()
const hasJong = (s: string) => { const c = s.charCodeAt(s.length - 1) - 0xAC00; return c >= 0 && c < 11172 && c % 28 !== 0 }

describe('режим «Связки»', () => {
  it('верный ответ один: 이나, 나, 거나, 하고 или 고; варианты не повторяются; после 받침 нужен 이나', () => {
    boot({ mode: () => 'link' })
    closeHelp()
    const rights: string[] = []
    for (let i = 0; i < 200; i++) {
      const texts = opts().map(optText)
      expect(new Set(texts).size).toBe(texts.length)
      const pre = document.querySelector('.sentence')?.textContent ?? ''
      opts()[0]!.click()
      expect(document.querySelectorAll('#opts .opt.ok').length).toBe(1)
      const right = optText(document.querySelector('#opts .opt.ok')!)
      rights.push(right)
      expect(['이나', '나', '거나', '하고', '고']).toContain(right)
      if (right === '이나' || right === '나') {
        const before = pre.split('___')[0]?.trim() ?? ''
        expect(before.length, 'начало предложения найдено').toBeGreaterThan(0)
        expect(right, before).toBe(hasJong(before) ? '이나' : '나')
      }
      next()
    }
    for (const r of ['이나', '나', '거나', '하고', '고']) expect(rights, r).toContain(r)
  })
})
