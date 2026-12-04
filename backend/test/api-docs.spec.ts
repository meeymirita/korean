import 'reflect-metadata'
import { Controller, Get, Module } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import type { NestExpressApplication } from '@nestjs/platform-express'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { apiVersion } from '../src/api-version'
import { Owner, Public } from '../src/auth/auth'
import { setupPublicDocs } from '../src/api-docs'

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
    setupPublicDocs(app)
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
    expect(r.text).toContain('preferredSecurityScheme')
    expect(r.headers['content-security-policy']).toContain('cdn.jsdelivr.net')
  })

  it('HEAD тоже отвечает, а POST нет', async () => {
    expect((await request(app.getHttpServer()).head('/api/v1/docs')).status).toBe(200)
    expect((await request(app.getHttpServer()).post('/api/v1/docs')).status).toBe(404)
  })

  it('в описании все маршруты под /api/v1: у открытых security [], у закрытых нужен bearer', async () => {
    const r = await request(app.getHttpServer()).get('/api/v1/openapi.json')
    expect(r.status).toBe(200)
    expect(Object.keys(r.body.paths).sort()).toEqual(['/api/v1/health', '/api/v1/notes', '/api/v1/public/rules', '/api/v1/public/settings'])
    expect(r.body.paths['/api/v1/public/rules'].get.security).toEqual([])
    expect(r.body.paths['/api/v1/health'].get.security).toEqual([])
    expect(r.body.paths['/api/v1/notes'].get.security).toBeUndefined()
    expect(r.body.security).toEqual([{ bearer: [] }])
    expect(r.body.components.securitySchemes.bearer).toMatchObject({ type: 'http', scheme: 'bearer' })
  })
})
