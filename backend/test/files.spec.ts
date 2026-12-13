import 'reflect-metadata'
import { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { existsSync } from 'node:fs'
import path from 'node:path'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AppModule } from '../src/app.module'
import { FILES_DIR, MAX_OWN_FILE } from '../src/config'
import { cleanName, sniffFile } from '../src/files/files.service'

const OWNER = process.env.PROGRESS_TOKEN as string
const auth = { Authorization: `Bearer ${OWNER}` }
let app: INestApplication
const http = () => request(app.getHttpServer())

/** Настоящие docx и xlsx это zip; для проверки типа хватает заголовка zip и имени главного файла внутри. */
const zip = (inner: string, extra = '') => Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from(`${inner}${extra}`), Buffer.alloc(16, 1)])
const DOCX = (tag = '') => zip('word/document.xml', tag)
const XLSX = (tag = '') => zip('xl/workbook.xml', tag)
const PDF = (tag = '') => Buffer.from(`%PDF-1.4\n${tag}\n%%EOF`)

beforeAll(async () => {
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile()
  app = mod.createNestApplication()
  app.setGlobalPrefix('api')
  await app.init()
})
afterAll(async () => {
  await app.close()
})

describe('тип файла по содержимому', () => {
  it('docx, xlsx и pdf узнаются, макросы, текст и картинки нет', () => {
    expect(sniffFile(DOCX())).toBe('docx')
    expect(sniffFile(XLSX())).toBe('xlsx')
    expect(sniffFile(PDF())).toBe('pdf')
    expect(sniffFile(zip('word/document.xml', 'word/vbaProject.bin'))).toBeNull()
    expect(sniffFile(zip('просто архив'))).toBeNull()
    expect(sniffFile(Buffer.from('обычный текст, не файл'))).toBeNull()
    expect(sniffFile(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0]))).toBeNull()
  })

  it('имя: без путей, с нужным расширением, русские буквы из multipart приходят целыми', () => {
    expect(cleanName('../../etc/passwd.docx', 'docx')).toBe('.. .. etc passwd.docx'.replace(/\s+/g, ' '))
    expect(cleanName('Отчёт', 'xlsx')).toBe('Отчёт.xlsx')
    expect(cleanName(Buffer.from('Тетрадь.pdf', 'utf8').toString('latin1'), 'pdf')).toBe('Тетрадь.pdf')
    expect(cleanName('', 'pdf')).toBe('Файл.pdf')
  })
})

describe('файлы кабинета', () => {
  it('закрыт токеном владельца', async () => {
    await http().get('/api/files').expect(401)
    await http().get('/api/files').set('Authorization', 'Bearer wrong').expect(401)
  })

  it('загрузка трёх видов, список, скачивание тем же содержимым', async () => {
    const made: Record<string, string> = {}
    for (const [name, buf] of [['Тест.docx', DOCX('one')], ['Таблица.xlsx', XLSX('one')], ['Бумага.pdf', PDF('one')]] as const) {
      const res = await http().post('/api/files').set(auth).attach('file', buf, name).expect(201)
      expect(res.body).toMatchObject({ name, ver: 1, size: buf.length })
      made[name] = res.body.id
      const got = await http().get(`/api/files/${res.body.id}/file`).set(auth).buffer().parse((r, cb) => {
        const parts: Buffer[] = []
        r.on('data', c => parts.push(c as Buffer))
        r.on('end', () => cb(null, Buffer.concat(parts)))
      }).expect(200)
      expect((got.body as Buffer).equals(buf)).toBe(true)
      // длина известна заранее (прокси не режет файл на куски), текущая версия не кэшируется, версия с номером в адресе да
      expect(got.headers['content-length']).toBe(String(buf.length))
      expect(got.headers['cache-control']).toBe('private, no-store')
      const pinned = await http().get(`/api/files/${res.body.id}/file?v=1`).set(auth).expect(200)
      expect(pinned.headers['cache-control']).toBe('private, max-age=86400, immutable')
    }
    const list = await http().get('/api/files').set(auth).expect(200)
    expect(list.body.items.map((f: { name: string }) => f.name)).toEqual(expect.arrayContaining(['Тест.docx', 'Таблица.xlsx', 'Бумага.pdf']))
    expect(list.body.maxFile).toBe(MAX_OWN_FILE)
  })

  it('чужие типы, пустой файл и слишком большой отклоняются', async () => {
    await http().post('/api/files').set(auth).attach('file', Buffer.from('просто текст'), 'a.docx').expect(400)
    await http().post('/api/files').set(auth).attach('file', zip('word/document.xml', 'vbaProject.bin'), 'macro.docx').expect(400)
    await http().post('/api/files').set(auth).expect(400)
    await http().post('/api/files').set(auth).attach('file', Buffer.concat([PDF(), Buffer.alloc(MAX_OWN_FILE)]), 'big.pdf').expect(413)
  })

  it('сохранение это новая версия, прежняя остаётся и открывается; устаревшая основа даёт 409', async () => {
    const up = await http().post('/api/files').set(auth).attach('file', DOCX('v1'), 'Версии.docx').expect(201)
    const id: string = up.body.id
    const v2 = await http().put(`/api/files/${id}`).set(auth).field('base', '1').field('note', 'Исправил абзац 2').attach('file', DOCX('v2'), 'x.docx').expect(200)
    expect(v2.body.ver).toBe(2)
    // второе окно открыло ту же версию 1 и сохраняет позже: чужая правка не затирается
    await http().put(`/api/files/${id}`).set(auth).field('base', '1').attach('file', DOCX('other'), 'x.docx').expect(409)
    const vs = await http().get(`/api/files/${id}/versions`).set(auth).expect(200)
    expect(vs.body.items.map((v: { n: number; note: string }) => [v.n, v.note])).toEqual([[2, 'Исправил абзац 2'], [1, 'Загружен']])
    const old = await http().get(`/api/files/${id}/file?v=1`).set(auth).buffer().parse((r, cb) => {
      const parts: Buffer[] = []
      r.on('data', c => parts.push(c as Buffer))
      r.on('end', () => cb(null, Buffer.concat(parts)))
    })
    expect((old.body as Buffer).equals(DOCX('v1'))).toBe(true)
    expect(existsSync(path.join(FILES_DIR, id, '1.docx'))).toBe(true)
    expect(existsSync(path.join(FILES_DIR, id, '2.docx'))).toBe(true)
    // другой тип подменить нельзя
    await http().put(`/api/files/${id}`).set(auth).field('base', '2').attach('file', PDF('x'), 'x.pdf').expect(400)
    await http().put(`/api/files/${id}`).set(auth).field('base', 'abc').attach('file', DOCX('v3'), 'x.docx').expect(400)
  })

  it('возврат старой версии делает её новой, история не теряется', async () => {
    const up = await http().post('/api/files').set(auth).attach('file', XLSX('first'), 'Возврат.xlsx').expect(201)
    const id: string = up.body.id
    await http().put(`/api/files/${id}`).set(auth).field('base', '1').attach('file', XLSX('second'), 'x.xlsx').expect(200)
    const back = await http().post(`/api/files/${id}/restore`).set(auth).send({ n: 1 }).expect(200)
    expect(back.body.ver).toBe(3)
    const vs = await http().get(`/api/files/${id}/versions`).set(auth).expect(200)
    expect(vs.body.items).toHaveLength(3)
    expect(vs.body.items[0].note).toBe('Возвращена версия 1')
    await http().post(`/api/files/${id}/restore`).set(auth).send({ n: 9 }).expect(404)
  })

  it('переименование и удаление (удаление только с повторным токеном)', async () => {
    const up = await http().post('/api/files').set(auth).attach('file', PDF('r'), 'Старое.pdf').expect(201)
    const id: string = up.body.id
    const ren = await http().patch(`/api/files/${id}`).set(auth).send({ name: 'Новое имя' }).expect(200)
    expect(ren.body.name).toBe('Новое имя.pdf')
    await http().patch(`/api/files/${id}`).set(auth).send({ name: '   ' }).expect(400)
    await http().delete(`/api/files/${id}`).set(auth).expect(403)
    await http().delete(`/api/files/${id}`).set({ ...auth, 'X-Confirm-Token': OWNER }).expect(200)
    await http().get(`/api/files/${id}/file`).set(auth).expect(404)
    expect(existsSync(path.join(FILES_DIR, id))).toBe(false)
    await http().get('/api/files/zzzz/file').set(auth).expect(404)
  })

  it('папки: файлы группируются, содержимое отдаётся только по запросу папки, удаление папки не стирает файлы', async () => {
    const f = await http().post('/api/files/folders').set(auth).send({ name: '  Грамматика  ' }).expect(201)
    expect(f.body).toMatchObject({ name: 'Грамматика', count: 0 })
    await http().post('/api/files/folders').set(auth).send({ name: '   ' }).expect(400)
    const inFolder = await http().post('/api/files').set(auth).field('folder', f.body.id).attach('file', XLSX('in'), 'В папке.xlsx').expect(201)
    expect(inFolder.body.folder).toBe(f.body.id)
    const loose = await http().post('/api/files').set(auth).attach('file', PDF('loose'), 'В корне.pdf').expect(201)
    expect(loose.body.folder).toBe('')
    await http().post('/api/files').set(auth).field('folder', 'ffffffffffffffff').attach('file', PDF('x'), 'x.pdf').expect(404)

    // корень: папка с числом файлов, а файла из папки в корне нет (он не загружается, пока папку не откроют)
    const root = await http().get('/api/files').set(auth).expect(200)
    expect(root.body.folders.find((x: { id: string }) => x.id === f.body.id)).toMatchObject({ count: 1 })
    expect(root.body.items.map((x: { id: string }) => x.id)).not.toContain(inFolder.body.id)
    expect(root.body.items.map((x: { id: string }) => x.id)).toContain(loose.body.id)
    const open = await http().get(`/api/files?folder=${f.body.id}`).set(auth).expect(200)
    expect(open.body.items.map((x: { id: string }) => x.id)).toEqual([inFolder.body.id])
    expect(open.body.folders).toBeUndefined()

    // перенос в папку и обратно, переименование папки
    await http().patch(`/api/files/${loose.body.id}`).set(auth).send({ folder: f.body.id }).expect(200)
    expect((await http().get(`/api/files?folder=${f.body.id}`).set(auth)).body.items).toHaveLength(2)
    await http().patch(`/api/files/${loose.body.id}`).set(auth).send({ folder: 'ffffffffffffffff' }).expect(404)
    await http().patch(`/api/files/${loose.body.id}`).set(auth).send({}).expect(400)
    await http().patch(`/api/files/folders/${f.body.id}`).set(auth).send({ name: 'Тетрадь' }).expect(200)
    await http().patch(`/api/files/${loose.body.id}`).set(auth).send({ folder: '' }).expect(200)

    // удалили папку: её файл выходит в корень, не пропадает
    await http().delete(`/api/files/folders/${f.body.id}`).set(auth).expect(200)
    const after = await http().get('/api/files').set(auth).expect(200)
    expect(after.body.folders.map((x: { id: string }) => x.id)).not.toContain(f.body.id)
    expect(after.body.items.map((x: { id: string }) => x.id)).toEqual(expect.arrayContaining([inFolder.body.id, loose.body.id]))
    await http().get(`/api/files/${inFolder.body.id}/file`).set(auth).expect(200)
  })
})
