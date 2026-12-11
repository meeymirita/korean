import { describe, expect, it, vi } from 'vitest'
import { ForbiddenException } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { AuthGuard } from '../src/auth/auth.guard.js'
import { LibraryPicsController, tagList } from '../src/images/librarypics.controller.js'
import { ImagesController } from '../src/images/images.controller.js'
import { MATERIALS_FORMAT } from '../src/materials/materials.schema.js'

// /api/library-pics: список и правка подписей картинок библиотеки токеном «Входящих»
const service = () => ({ list: vi.fn(async () => ({ items: [{ tags: ['конспект', 'и-ы'] }, { tags: ['конспект'] }] })), add: vi.fn(async (_f: unknown, caption: unknown, _d: unknown, _k: unknown, tags: unknown) => ({ id: 'a', caption, tags: JSON.parse(tags as string) as string[] })), update: vi.fn(async () => ({ ok: true })), ensureKind: vi.fn(async () => undefined) })

describe('/api/library-pics (контроллер)', () => {
  it('работает только с назначением gallery и правит название, описание и теги', async () => {
    const s = service()
    const c = new LibraryPicsController(s as never)
    await c.list()
    expect(s.list).toHaveBeenCalledWith('gallery')
    await c.update('0123456789abcdef', { caption: 'Название', description: 'О чём', tags: ['схема'] })
    expect(s.ensureKind).toHaveBeenCalledWith('0123456789abcdef', 'gallery')
    expect(s.update).toHaveBeenCalledWith('0123456789abcdef', { caption: 'Название', description: 'О чём', tags: ['схема'] })
  })

  it('теги принимаются массивом, JSON-строкой и строкой через запятую', () => {
    expect(tagList(['a', 'б'])).toEqual(['a', 'б'])
    expect(tagList('["은-는","конспект"]')).toEqual(['은-는', 'конспект'])
    expect(tagList('은-는, конспект;таблица\nошибки')).toEqual(['은-는', 'конспект', 'таблица', 'ошибки'])
    expect(tagList('')).toEqual([])
    expect(tagList(undefined)).toBeUndefined()
  })

  it('GET /tags отдаёт грамматику сайта, уже стоящие теги с числом и правила', async () => {
    const t = await new LibraryPicsController(service() as never).tags()
    expect(t.grammar.length).toBeGreaterThan(20)
    expect(t.grammar[0]).toMatchObject({ tag: expect.any(String), id: expect.any(String), ko: expect.any(String) })
    expect(t.used).toEqual([{ tag: 'конспект', count: 2 }, { tag: 'и-ы', count: 1 }])
    expect(t.rules.length).toBeGreaterThan(2)
  })

  it('POST загружает картинку целиком в gallery и называет новые теги', async () => {
    const s = service()
    const c = new LibraryPicsController(s as never)
    const file = { buffer: Buffer.from('x'), originalname: 'a.png', size: 1 } as Express.Multer.File
    const r = await c.add(file, { caption: 'Название', description: 'Описание', tags: '이에요-예요, конспект, выдуманный' })
    expect(s.add).toHaveBeenCalledWith(file, 'Название', 'Описание', 'gallery', JSON.stringify(['이에요-예요', 'конспект', 'выдуманный']))
    expect(r.newTags).toEqual(['выдуманный'])
  })

  it('маршруты описаны в формате для десктопного Claude', () => {
    expect(MATERIALS_FORMAT.routes.map(r => `${r.method} ${r.path}`)).toEqual(expect.arrayContaining(['GET /api/library-pics', 'GET /api/library-pics/tags', 'POST /api/library-pics', 'PATCH /api/library-pics/<id>']))
  })
})

/** Охранник с токеном «Входящих»: `scope` read или write, `method` запроса, `handler` из контроллера. */
async function ask(scope: 'read' | 'write', method: string, handler: (...a: never[]) => unknown, klass: new (...a: never[]) => unknown) {
  const auth = { whoIs: vi.fn(async () => null), inboxScope: vi.fn(async () => scope) }
  const events = { log: vi.fn(async () => undefined) }
  const guard = new AuthGuard(new Reflector(), auth as never, events as never, { fail: vi.fn(), ok: vi.fn() } as never, {} as never)
  const req = { method, path: '/api/library-pics', headers: { authorization: 'Bearer t' }, ip: '127.0.0.1', socket: { remoteAddress: '127.0.0.1' } } as Record<string, unknown>
  const ctx = { getHandler: () => handler, getClass: () => klass, switchToHttp: () => ({ getRequest: () => req }) }
  try {
    return { ok: await guard.canActivate(ctx as never), req }
  } catch (e) {
    return { ok: false, denied: e instanceof ForbiddenException }
  }
}

describe('кэш файлов картинок', () => {
  it('файл и миниатюра по id не меняются: браузер держит их год', () => {
    for (const h of [ImagesController.prototype.file, ImagesController.prototype.thumb]) {
      const headers = Reflect.getMetadata('__headers__', h) as { name: string; value: string }[]
      expect(headers.find(x => x.name === 'Cache-Control')?.value).toBe('private, max-age=31536000, immutable')
    }
  })
})

describe('токен «Входящих» и картинки библиотеки', () => {
  const list = LibraryPicsController.prototype.list
  const update = LibraryPicsController.prototype.update

  it('токен с чтением видит список, но не правит', async () => {
    expect((await ask('read', 'GET', list, LibraryPicsController)).ok).toBe(true)
    expect(await ask('read', 'PATCH', update, LibraryPicsController)).toMatchObject({ ok: false, denied: true })
  })

  it('токен с записью правит подписи (PATCH) и загружает картинки (POST), с чтением загрузка закрыта', async () => {
    expect((await ask('write', 'PATCH', update, LibraryPicsController)).ok).toBe(true)
    expect((await ask('write', 'POST', LibraryPicsController.prototype.add, LibraryPicsController)).ok).toBe(true)
    expect((await ask('read', 'GET', LibraryPicsController.prototype.tags, LibraryPicsController)).ok).toBe(true)
    expect(await ask('read', 'POST', LibraryPicsController.prototype.add, LibraryPicsController)).toMatchObject({ ok: false, denied: true })
  })

  it('обычные маршруты картинок («Картинки», удаление, загрузка) токену «Входящих» закрыты', async () => {
    expect(await ask('write', 'PATCH', ImagesController.prototype.update, ImagesController)).toMatchObject({ ok: false, denied: true })
    expect(await ask('write', 'DELETE', ImagesController.prototype.remove, ImagesController)).toMatchObject({ ok: false, denied: true })
    expect(await ask('write', 'GET', ImagesController.prototype.list, ImagesController)).toMatchObject({ ok: false, denied: true })
  })
})
