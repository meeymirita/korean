import 'reflect-metadata'
import { describe, expect, it } from 'vitest'
import { OWNER } from '../src/auth/auth'
import { DocsSiteController } from '../src/docs-site/docs-site.controller'
import { data, find, list, search } from '../src/docs-site/docs'

describe('документация проекта (/api/docs-site)', () => {
  it('в данных все файлы docs/, README и CLAUDE, у каждого заголовок, HTML и группа из меню', () => {
    const { docs, order } = data()
    expect(docs.length).toBeGreaterThan(35)
    const ids = new Set(docs.map(d => d.id))
    for (const id of ['README', 'CLAUDE', 'data', 'translate-sets', 'server', 'trainers/bread-game']) expect(ids.has(id), id).toBe(true)
    for (const d of docs) {
      expect(d.title, d.id).toBeTruthy()
      expect(d.html.length, d.id).toBeGreaterThan(20)
      expect(order, d.id).toContain(d.group)
    }
    expect(ids.size).toBe(docs.length)
  })

  it('внутренние ссылки между файлами ведут на существующие файлы, сырой HTML не попадает в страницу', () => {
    const { docs } = data()
    const ids = new Set(docs.map(d => d.id))
    for (const d of docs) {
      for (const m of d.html.matchAll(/data-doc="([^"]+)"/g)) expect(ids.has(m[1]!), `${d.id} → ${m[1]}`).toBe(true)
      expect(d.html, d.id).not.toMatch(/<script|<iframe|\son\w+=/i)
    }
  })

  it('меню без текстов, файл по id, неизвестный id не находится', () => {
    const m = list()
    expect(m.docs[0]).not.toHaveProperty('html')
    expect(find('data')?.html).toContain('<h')
    expect(find('нет такого')).toBeNull()
  })

  it('поиск: все слова запроса, выше совпадения в заголовке, короткий запрос пустой', () => {
    const r = search('Перевод по грамматикам')
    expect(r.length).toBeGreaterThan(0)
    expect(r[0]!.id).toBe('translate-sets')
    expect(r[0]!.snippet.length).toBeGreaterThan(20)
    expect(search('а')).toEqual([])
    expect(search('zzzневозможноеслово123')).toEqual([])
  })

  it('доступ только владельцу', () => {
    expect(Reflect.getMetadata(OWNER, DocsSiteController)).toBe(true)
  })
})
