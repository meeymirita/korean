import 'reflect-metadata'
import { Controller, Get, Module } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import type { NestExpressApplication } from '@nestjs/platform-express'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { apiVersion } from '../src/api-version'
import { Owner, Public } from '../src/auth/auth'
import { ApiSpecController } from '../src/admin/api-spec.controller'
import { OWNER } from '../src/auth/auth'
import { getFullSpec, setupApiDocs } from '../src/api-docs'

@Controller('public')
class PubStub {
  @Public() @Get('rules') rules() { return { ok: true } }
  @Owner() @Get('settings') settings() { return { secret: true } }
}
@Controller('notes')
class PrivStub {
  @Get() list() { return [] }
}
@Controller('health')
class HealthStub {
  @Public() @Get() health() { return { ok: true } }
}
@Module({ controllers: [PubStub, PrivStub, HealthStub] })
class StubModule {}

describe('/api/v1 и открытая документация', () => {
  let app: NestExpressApplication
  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [StubModule] }).compile()
    app = mod.createNestApplication<NestExpressApplication>()
    app.use(apiVersion)
    app.setGlobalPrefix('api')
    setupApiDocs(app)
    await app.init()
  })
  afterAll(async () => { await app.close() })

  it('старый и новый адрес отвечают одинаково, с заголовком версии', async () => {
    const old = await request(app.getHttpServer()).get('/api/public/rules')
    const v1 = await request(app.getHttpServer()).get('/api/v1/public/rules')
    expect(old.status).toBe(200)
    expect(v1.body).toEqual(old.body)
    expect(v1.headers['x-api-version']).toBe('1')
  })

  it('страница документации отдаётся без токена и со своей политикой CSP', async () => {
    const r = await request(app.getHttpServer()).get('/api/v1/docs')
    expect(r.status).toBe(200)
    expect(r.text).toContain('/api/v1/openapi.json')
    expect(r.headers['content-security-policy']).toContain('cdn.jsdelivr.net')
  })

  it('HEAD тоже отвечает, а POST нет', async () => {
    expect((await request(app.getHttpServer()).head('/api/v1/docs')).status).toBe(200)
    expect((await request(app.getHttpServer()).post('/api/v1/docs')).status).toBe(404)
  })

  it('открытое описание: только маршруты с @Public() под /api/v1, закрытых адресов нет', async () => {
    const r = await request(app.getHttpServer()).get('/api/v1/openapi.json')
    expect(r.status).toBe(200)
    expect(Object.keys(r.body.paths).sort()).toEqual(['/api/v1/health', '/api/v1/public/rules'])
    expect(JSON.stringify(r.body)).not.toContain('/notes')
  })

  it('полное описание (все маршруты, у открытых security [], у закрытых bearer) лежит только у владельца: страница его не содержит', async () => {
    const doc = getFullSpec() as { paths: Record<string, Record<string, { security?: unknown[]; tags?: string[] }>>; security: unknown; components: { securitySchemes: { bearer: object } } }
    expect(Object.keys(doc.paths).sort()).toEqual(['/api/v1/health', '/api/v1/notes', '/api/v1/public/rules', '/api/v1/public/settings'])
    expect(doc.paths['/api/v1/public/rules']!.get!.security).toEqual([])
    expect(doc.paths['/api/v1/health']!.get!.security).toEqual([])
    expect(doc.paths['/api/v1/notes']!.get!.security).toBeUndefined()
    expect(doc.paths['/api/v1/notes']!.get!.tags).toEqual(['notes'])
    expect(doc.security).toEqual([{ bearer: [] }])
    expect(doc.components.securitySchemes.bearer).toMatchObject({ type: 'http', scheme: 'bearer' })
    const page = await request(app.getHttpServer()).get('/api/v1/docs/full')
    expect(page.status).toBe(200)
    expect(page.text).toContain('/api/spec')
    expect(page.text).toContain('progress_token')
    expect(page.text).not.toContain('/notes')
    expect(page.headers['content-security-policy']).toContain('cdn.jsdelivr.net')
  })

  it('/api/spec только для владельца (@Owner)', () => {
    expect(Reflect.getMetadata(OWNER, ApiSpecController)).toBe(true)
  })
})
