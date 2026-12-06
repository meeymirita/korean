import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

// Страницы учебника: загрузка сжимает в webp, список и выдача видят только загруженное, неверный номер отклоняется.
const dir = mkdtempSync(path.join(tmpdir(), 'kgu-spec-'))
let ctl: InstanceType<typeof import('../src/kgu/kgu.controller').KguController>

beforeAll(async () => {
  vi.stubEnv('DATA_DIR', dir)
  vi.resetModules()
  const { KguController } = await import('../src/kgu/kgu.controller')
  ctl = new KguController({ configured: () => false } as never)
})
afterAll(() => {
  vi.unstubAllEnvs()
  rmSync(dir, { recursive: true, force: true })
})

const png = () => sharp({ create: { width: 1600, height: 2000, channels: 3, background: '#fff' } }).png().toBuffer()
const file = async () => ({ buffer: await png(), size: 1 }) as unknown as Express.Multer.File

describe('страницы учебника', () => {
  it('пока ничего не загружено: список пуст, страница не найдена', async () => {
    expect(await ctl.list()).toEqual({ pages: [] })
    await expect(ctl.page('39')).rejects.toThrow()
  })

  it('загрузка сжимает до ширины 1100 и кладёт страницу в список по порядку', async () => {
    const r = await ctl.upload('39', await file())
    expect(r.page).toBe(39)
    await ctl.upload('26', await file())
    expect(await ctl.list()).toEqual({ pages: [26, 39] })
    const out = await sharp(path.join(dir, 'kgu', '39.webp')).metadata()
    expect(out.format).toBe('webp')
    expect(out.width).toBe(1100)
    expect(await ctl.page('39')).toBeTruthy()
  })

  it('неверный номер, пустой запрос и не картинка отклоняются', async () => {
    await expect(ctl.upload('0', await file())).rejects.toThrow()
    await expect(ctl.upload('../x', await file())).rejects.toThrow()
    await expect(ctl.upload('5', undefined)).rejects.toThrow()
    await expect(ctl.upload('5', { buffer: Buffer.from('not an image at all') } as Express.Multer.File)).rejects.toThrow()
    await expect(ctl.page('../etc')).rejects.toThrow()
  })
})

describe('страницы учебника на Яндекс.Диске', () => {
  const disk = {
    configured: () => true,
    list: vi.fn(async () => [
      { name: '100.webp', type: 'file', size: 1 },
      { name: '101.webp', type: 'file', size: 1 },
      { name: 'index.json', type: 'file', size: 1 },
      { name: '7.webp', type: 'dir', size: 0 },
    ]),
    cachedLink: vi.fn(async () => 'https://disk.example/x'),
    forgetLink: vi.fn(),
  }

  it('список складывает локальные страницы и страницы с Диска, лишние имена пропускает', async () => {
    const { KguController } = await import('../src/kgu/kgu.controller')
    const c = new KguController(disk as never)
    expect(await c.list()).toEqual({ pages: [26, 39, 100, 101] })
    await c.list()
    expect(disk.list).toHaveBeenCalledTimes(1) // список папки помнится минуту
  })

  it('страницы нет у сервера: берёт файл по ссылке Диска и отдаёт сам; нет и там: 404', async () => {
    const { KguController } = await import('../src/kgu/kgu.controller')
    const c = new KguController(disk as never)
    vi.stubGlobal('fetch', vi.fn(async () => new Response('webp-bytes', { status: 200 })))
    expect(await c.page('100')).toBeTruthy()
    expect(disk.cachedLink).toHaveBeenCalledWith('korean_kgu/100.webp')
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })))
    await expect(c.page('101')).rejects.toThrow()
    expect(disk.forgetLink).toHaveBeenCalledWith('korean_kgu/101.webp')
    // отказ Диска (лимит запросов, сбой) это не «нет страницы»: 502, сайт повторит
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 429 })))
    await expect(c.page('101')).rejects.toMatchObject({ status: 502 })
    vi.unstubAllGlobals()
  })
})

