import 'reflect-metadata'
import { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AppModule } from '../src/app.module'
import { Db } from '../src/db/db.service'
import { cleanPlan, PLAN_KEEP } from '../src/koreaplan/koreaplan.service'

const OWNER = process.env.PROGRESS_TOKEN as string
const auth = { Authorization: `Bearer ${OWNER}` }
let app: INestApplication
const http = () => request(app.getHttpServer())

const plan = (title = 'Корея 2029–2030', extra: Record<string, unknown> = {}) => ({
  meta: { title },
  params: { rate_plan: { value: 75 } },
  universities: [{ id: 'kunsan', name: 'Kunsan', tuition_per_semester: 2_955_000 }],
  ...extra,
})

beforeAll(async () => {
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile()
  app = mod.createNestApplication()
  app.setGlobalPrefix('api')
  await app.init()
  // чистое начало: тест можно гонять на одной и той же базе много раз
  await app.get(Db).setMeta('korea_plan_v1', 'null')
  await app.get(Db).setMeta('korea_plan_hist_v1', '[]')
})
afterAll(async () => {
  await app.close()
})

describe('проверка формы плана', () => {
  it('нужны meta.title, params и вузы с id, name и ценой', () => {
    expect(cleanPlan(plan())).toBeTruthy()
    expect(() => cleanPlan(null)).toThrow()
    expect(() => cleanPlan({ ...plan(), meta: {} })).toThrow()
    expect(() => cleanPlan({ ...plan(), params: undefined })).toThrow()
    expect(() => cleanPlan({ ...plan(), universities: [] })).toThrow()
    expect(() => cleanPlan({ ...plan(), universities: [{ id: 'a', name: 'A', tuition_per_semester: '1' }] })).toThrow()
    expect(() => cleanPlan(plan('x', { plan: 'не список' }))).toThrow()
  })
})

describe('/api/korea-plan', () => {
  it('закрыт токеном', async () => {
    expect((await http().get('/api/korea-plan')).status).toBe(401)
    expect((await http().post('/api/korea-plan').send(plan())).status).toBe(401)
    expect((await http().get('/api/korea-plan/versions')).status).toBe(401)
  })

  it('хранит последнюю версию, прежние уходят в историю и возвращаются', async () => {
    const first = await http().post('/api/korea-plan').set(auth).send(plan('Версия 1'))
    expect(first.status).toBe(201)
    expect(first.body.versions).toBe(0)
    const second = await http().post('/api/korea-plan').set(auth).send(plan('Версия 2'))
    expect(second.body.versions).toBe(1)
    const cur = await http().get('/api/korea-plan').set(auth)
    expect(cur.body.doc.meta.title).toBe('Версия 2')
    const list = (await http().get('/api/korea-plan/versions').set(auth)).body as { at: number; title: string }[]
    expect(list[0]!.title).toBe('Версия 1')
    const back = await http().post('/api/korea-plan/restore').set(auth).send({ at: list[0]!.at })
    expect(back.status).toBe(201)
    expect((await http().get('/api/korea-plan').set(auth)).body.doc.meta.title).toBe('Версия 1')
    expect((await http().post('/api/korea-plan/restore').set(auth).send({ at: 1 })).status).toBe(404)
  })

  it('кривой план отклоняется и ничего не меняет', async () => {
    const before = (await http().get('/api/korea-plan').set(auth)).body.at
    expect((await http().post('/api/korea-plan').set(auth).send({ meta: { title: 'x' } })).status).toBe(400)
    expect((await http().get('/api/korea-plan').set(auth)).body.at).toBe(before)
  })

  it(`история не длиннее ${PLAN_KEEP}`, async () => {
    for (let i = 0; i < PLAN_KEEP + 3; i++) await http().post('/api/korea-plan').set(auth).send(plan(`Много ${i}`))
    expect(((await http().get('/api/korea-plan/versions').set(auth)).body as unknown[]).length).toBe(PLAN_KEEP)
  })
})
