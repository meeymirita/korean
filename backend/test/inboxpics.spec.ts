import { describe, expect, it, vi } from 'vitest'
import { InboxPicsController } from '../src/images/inboxpics.controller.js'
import { MATERIALS_FORMAT } from '../src/materials/materials.schema.js'
import { GRAMMAR_STATUSES, KINDS } from '../src/images/images.service.js'

const service = () => ({ list: vi.fn(async () => ({ items: [] })), add: vi.fn(async () => ({})), update: vi.fn(async () => ({ ok: true })), remove: vi.fn(async () => ({ ok: true })), ensureKind: vi.fn(async () => undefined), open: vi.fn() })

describe('«Входящие» → «Грамматика» (картинки)', () => {
  it('работает только с назначением grammar', async () => {
    const s = service()
    const c = new InboxPicsController(s as never)
    await c.list()
    expect(s.list).toHaveBeenCalledWith('grammar')
    const file = { buffer: Buffer.from('x'), originalname: 'a.png', size: 1 } as Express.Multer.File
    await c.add(file, { description: 'страница 30', status: 'added' })
    expect(s.add).toHaveBeenCalledWith(file, '', 'страница 30', 'grammar', undefined, 'added')
    await c.update('0123456789abcdef', { status: 'added' })
    await c.remove('0123456789abcdef')
    expect(s.ensureKind).toHaveBeenCalledTimes(2)
    expect(s.ensureKind).toHaveBeenCalledWith('0123456789abcdef', 'grammar')
  })

  it('назначение и статусы объявлены, маршруты есть в описании формата', () => {
    expect(KINDS).toContain('grammar')
    expect([...GRAMMAR_STATUSES]).toEqual(['new', 'added'])
    expect(MATERIALS_FORMAT.routes.map(r => `${r.method} ${r.path}`)).toEqual(expect.arrayContaining(['POST /api/inbox-pics', 'GET /api/inbox-pics']))
  })
})
