import { describe, expect, it, vi } from 'vitest'
import { apiVersion, stripVersion } from '../src/api-version'
import { publicOnly } from '../src/api-docs'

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

  it('в открытое описание попадают только открытые операции /api/public и /api/health под /api/v1', () => {
    const doc = publicOnly({ paths: {
      '/api/public/rules': { get: { operationId: 'P_rules' } },
      '/api/public/settings': { get: { operationId: 'P_settings' } },
      '/api/health': { get: { operationId: 'H_health' } },
      '/api/notes': { get: { operationId: 'N_list' } },
    } }, new Set(['P_rules', 'H_health', 'N_list']))
    expect(Object.keys(doc.paths).sort()).toEqual(['/api/v1/health', '/api/v1/public/rules'])
  })
})
