import { describe, expect, it, vi } from 'vitest'
import { apiVersion, stripVersion } from '../src/api-version'
import { publicSubset, versioned } from '../src/api-docs'

describe('версии API', () => {
  it('приставка /v1 снимается, остальное не трогается', () => {
    expect(stripVersion('/api/v1/public/grammar')).toBe('/api/public/grammar')
    expect(stripVersion('/api/v1/dict/word/a?x=1')).toBe('/api/dict/word/a?x=1')
    expect(stripVersion('/api/v1')).toBe('/api')
    expect(stripVersion('/api/public/grammar')).toBe('/api/public/grammar')
    expect(stripVersion('/api/v10/x')).toBe('/api/v10/x')
    expect(stripVersion('/api/v1x')).toBe('/api/v1x')
  })

  it('страницы документации остаются на своих адресах', () => {
    expect(stripVersion('/api/v1/docs')).toBe('/api/v1/docs')
    expect(stripVersion('/api/v1/openapi.json')).toBe('/api/v1/openapi.json')
    expect(stripVersion('/api/v1/docs/')).toBe('/api/v1/docs/')
    expect(stripVersion('/api/v1/docs/full')).toBe('/api/v1/docs/full')
  })

  it('middleware переписывает адрес, ставит заголовок и пропускает дальше', () => {
    const req = { url: '/api/v1/public/rules', originalUrl: '/api/v1/public/rules' }
    const res = { setHeader: vi.fn() }
    const next = vi.fn()
    apiVersion(req as never, res as never, next)
    expect(req.url).toBe('/api/public/rules')
    expect(req.originalUrl).toBe('/api/public/rules')
    expect(res.setHeader).toHaveBeenCalledWith('X-API-Version', '1')
    expect(next).toHaveBeenCalledOnce()
  })

  it('не-API адреса не трогаются', () => {
    const req = { url: '/words.json', originalUrl: '/words.json' }
    const res = { setHeader: vi.fn() }
    apiVersion(req as never, res as never, vi.fn())
    expect(req.url).toBe('/words.json')
    expect(res.setHeader).not.toHaveBeenCalled()
  })

  it('в описании все операции под /api/v1, группа по разделу, у открытых security: []', () => {
    const doc = versioned({ paths: {
      '/api/public/rules': { get: { operationId: 'P_rules', responses: {} } },
      '/api/public/settings': { get: { operationId: 'P_settings', responses: {} } },
      '/api/health': { get: { operationId: 'H_health', responses: {} } },
      '/api/notes': { parameters: [], get: { operationId: 'N_list', responses: {} } },
    } }, new Set(['P_rules', 'H_health']))
    const p = doc.paths as Record<string, Record<string, { tags?: string[]; security?: unknown[] }>>
    expect(Object.keys(p).sort()).toEqual(['/api/v1/health', '/api/v1/notes', '/api/v1/public/rules', '/api/v1/public/settings'])
    expect(p['/api/v1/public/rules']!.get!.security).toEqual([])
    expect(p['/api/v1/health']!.get!.security).toEqual([])
    expect(p['/api/v1/notes']!.get!.security).toBeUndefined()
    expect(p['/api/v1/public/settings']!.get!.security).toBeUndefined()
    expect(p['/api/v1/notes']!.get!.tags).toEqual(['notes'])
    expect(p['/api/v1/public/rules']!.get!.tags).toEqual(['public'])
    expect(p['/api/v1/notes']!.parameters).toEqual([])
  })

  it('открытая часть: только /api/v1/public и /api/v1/health, и только операции с security []', () => {
    const doc = publicSubset({ paths: {
      '/api/v1/public/rules': { get: { security: [] }, post: { security: [{ bearer: [] }] } },
      '/api/v1/public/settings': { get: {} },
      '/api/v1/health': { get: { security: [] } },
      '/api/v1/notes': { get: { security: [] } },
    } })
    expect(Object.keys(doc.paths).sort()).toEqual(['/api/v1/health', '/api/v1/public/rules'])
    const p = doc.paths as Record<string, Record<string, { tags?: string[] }>>
    expect(Object.keys(p['/api/v1/public/rules']!)).toEqual(['get'])
    expect(p['/api/v1/public/rules']!.get!.tags).toEqual(['rules'])
  })
})
