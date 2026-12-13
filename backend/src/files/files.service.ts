/**
 * Файлы кабинета: Word (docx), Excel (xlsx) и PDF. Редактирует их браузер, сервер только хранит.
 * Каждая сохранённая версия лежит отдельным файлом `FILES_DIR/<id>/<номер>.<ext>` и ещё уходит на Яндекс.Диск (`korean_files`).
 * Прежние версии не перезаписываются: сохранение всегда новый номер, а «вернуть» это новая версия с содержимым старой.
 * Тип определяется по содержимому, а не по имени; файлы с макросами не принимаются.
 */
import { BadRequestException, ConflictException, Injectable, NotFoundException, PayloadTooLargeException } from '@nestjs/common'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { FILES_DIR, MAX_FILES_TOTAL, MAX_FILE_VERSIONS, MAX_OWN_FILE } from '../config.js'
import { Db } from '../db/db.service.js'
import { Events } from '../events/events.service.js'
import { logError } from '../log.js'
import { DISK_DIRS, YaDiskService } from '../yadisk/yadisk.service.js'

export const FILE_KINDS = {
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  xlsx: { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  pdf: { mime: 'application/pdf' },
} as const
export type FileKind = keyof typeof FILE_KINDS

const ID = /^[a-f0-9]{16}$/
const MAX_NOTE = 500
const MAX_NAME = 120
const MAX_FOLDER_NAME = 60
const MAX_FOLDERS = 100

/** Тип по содержимому: PDF по заголовку, docx и xlsx это zip с главным файлом внутри (имена в zip лежат открытым текстом). Макросы и прочее: null. */
export function sniffFile(b: Buffer): FileKind | null {
  if (b.length < 8) return null
  if (b.subarray(0, 1024).includes('%PDF-')) return 'pdf'
  if (b[0] !== 0x50 || b[1] !== 0x4b || b[2] !== 0x03 || b[3] !== 0x04) return null
  if (b.includes('vbaProject.bin')) return null
  if (b.includes('word/document.xml')) return 'docx'
  if (b.includes('xl/workbook.xml')) return 'xlsx'
  return null
}

/** Имя для показа: из загрузки (multipart отдаёт latin1), без путей, с нужным расширением. */
export function cleanName(raw: unknown, kind: FileKind, fallback = 'Файл'): string {
  let s = typeof raw === 'string' ? raw : ''
  if (/[\u0080-ÿ]/.test(s) && !/[^\u0000-ÿ]/.test(s)) s = Buffer.from(s, 'latin1').toString('utf8')
  s = s.replace(/[\\/\0\r\n\t]/g, ' ').replace(/\s+/g, ' ').trim()
  const ext = `.${kind}`
  if (s.toLowerCase().endsWith(ext)) s = s.slice(0, -ext.length).trim()
  return `${(s || fallback).slice(0, MAX_NAME)}${ext}`
}

export interface FileInfo {
  id: string
  name: string
  kind: FileKind
  ver: number
  size: number
  created: number
  updated: number
  /** id папки; пусто: файл в корне */
  folder: string
}

interface Upload {
  buffer: Buffer
  originalname?: string
  size: number
}

@Injectable()
export class FilesService {
  constructor(
    private readonly db: Db,
    private readonly events: Events,
    private readonly disk: YaDiskService,
  ) {
    mkdirSync(FILES_DIR, { recursive: true })
  }

  private path = (id: string, n: number, ext: string) => path.join(FILES_DIR, id, `${n}.${ext}`)

  private info(r: { id: string; name: string; kind: string; ver: number; size: bigint; created: bigint; updated: bigint; folderId: string | null }): FileInfo {
    return { id: r.id, name: r.name, kind: r.kind as FileKind, ver: r.ver, size: Number(r.size), created: Number(r.created), updated: Number(r.updated), folder: r.folderId ?? '' }
  }

  private async usedBytes() {
    const sum = (await (await this.db.orm()).ownFileVersion.aggregate({ _sum: { size: true } })) as { _sum: { size: bigint | null } }
    return Number(sum._sum.size ?? 0n)
  }

  /**
   * Без `folder`: корень (папки с числом файлов и файлы без папки). С `folder=<id>`: только файлы этой папки.
   * Содержимое папки сайт просит, когда её открыли, поэтому закрытые папки ничего не грузят.
   */
  async list(folder?: unknown) {
    const orm = await this.db.orm()
    const order = [{ updated: 'desc' as const }, { id: 'desc' as const }]
    if (typeof folder === 'string' && folder) {
      if (!ID.test(folder)) throw new NotFoundException({ error: 'not found' })
      const rows = await orm.ownFile.findMany({ where: { folderId: folder }, orderBy: order })
      return { folder, items: rows.map(r => this.info(r)) }
    }
    const [folders, rows, counts] = await Promise.all([
      orm.ownFolder.findMany({ orderBy: [{ name: 'asc' }, { id: 'asc' }] }),
      orm.ownFile.findMany({ where: { folderId: null }, orderBy: order }),
      orm.ownFile.groupBy({ by: ['folderId'], where: { folderId: { not: null } }, _count: { _all: true }, _sum: { size: true } }),
    ])
    const by = new Map(counts.map(c => [c.folderId, { count: c._count._all, size: Number(c._sum.size ?? 0n) }]))
    return {
      folders: folders.map(f => ({ id: f.id, name: f.name, count: by.get(f.id)?.count ?? 0, size: by.get(f.id)?.size ?? 0, created: Number(f.created) })),
      items: rows.map(r => this.info(r)),
      used: await this.usedBytes(),
      limit: MAX_FILES_TOTAL,
      maxFile: MAX_OWN_FILE,
    }
  }

  private async folderRow(id: unknown) {
    if (typeof id !== 'string' || !ID.test(id)) throw new NotFoundException({ error: 'folder not found' })
    const f = await (await this.db.orm()).ownFolder.findUnique({ where: { id } })
    if (!f) throw new NotFoundException({ error: 'folder not found' })
    return f
  }

  private folderName(raw: unknown) {
    const s = typeof raw === 'string' ? raw.replace(/[\0\r\n\t]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_FOLDER_NAME) : ''
    if (!s) throw new BadRequestException({ error: 'empty name' })
    return s
  }

  async addFolder(name: unknown) {
    const nm = this.folderName(name)
    const orm = await this.db.orm()
    if ((await orm.ownFolder.count()) >= MAX_FOLDERS) throw new BadRequestException({ error: 'too many folders' })
    const id = randomBytes(8).toString('hex')
    const created = Date.now()
    await orm.ownFolder.create({ data: { id, name: nm, created: BigInt(created) } })
    return { id, name: nm, count: 0, size: 0, created }
  }

  async renameFolder(id: string, name: unknown) {
    await this.folderRow(id)
    const nm = this.folderName(name)
    await (await this.db.orm()).ownFolder.update({ where: { id }, data: { name: nm } })
    return { ok: true, name: nm }
  }

  /** Папка удаляется, файлы из неё выходят в корень (ничего не стирается). */
  async removeFolder(id: string) {
    await this.folderRow(id)
    await this.db.tx(async () => {
      const orm = await this.db.orm()
      await orm.ownFile.updateMany({ where: { folderId: id }, data: { folderId: null } })
      await orm.ownFolder.delete({ where: { id } })
    })
    return { ok: true }
  }

  private async row(id: string) {
    if (!ID.test(id)) throw new NotFoundException({ error: 'not found' })
    const r = await (await this.db.orm()).ownFile.findUnique({ where: { id } })
    if (!r) throw new NotFoundException({ error: 'not found' })
    return r
  }

  /** Тело загрузки: непустой файл допустимого размера и типа. */
  private check(file: Upload | undefined, used: number) {
    if (!file?.buffer?.length) throw new BadRequestException({ error: 'no file' })
    if (file.buffer.length > MAX_OWN_FILE) throw new PayloadTooLargeException({ error: 'file too large' })
    const kind = sniffFile(file.buffer)
    if (!kind) throw new BadRequestException({ error: 'unsupported type' })
    if (used + file.buffer.length > MAX_FILES_TOTAL) throw new PayloadTooLargeException({ error: 'quota exceeded' })
    return kind
  }

  /** Копия версии на Диск в фоне; ошибка только в журнал (локальный файл остаётся главным). */
  private mirror(id: string, n: number, name: string, file: string) {
    if (!this.disk.configured()) return
    void this.disk.upload(`${DISK_DIRS.files}/${id}/v${n} ${name}`, file).catch(e => logError('Диск: файл кабинета не загрузился', `${id} v${n}`, (e as Error).message))
  }

  async add(file: Upload | undefined, name?: unknown, folder?: unknown): Promise<FileInfo> {
    const kind = this.check(file, await this.usedBytes())
    const folderId = typeof folder === 'string' && folder ? (await this.folderRow(folder)).id : null
    const buf = file!.buffer
    const id = randomBytes(8).toString('hex')
    const now = Date.now()
    const nm = cleanName(name ?? file!.originalname, kind)
    mkdirSync(path.join(FILES_DIR, id), { recursive: true })
    const p = this.path(id, 1, kind)
    await writeFile(p, buf)
    try {
      await this.db.tx(async () => {
        const orm = await this.db.orm()
        await orm.ownFile.create({ data: { id, name: nm, kind, ext: kind, ver: 1, size: BigInt(buf.length), created: BigInt(now), updated: BigInt(now), folderId } })
        await orm.ownFileVersion.create({ data: { fileId: id, n: 1, size: BigInt(buf.length), created: BigInt(now), note: 'Загружен' } })
      })
    } catch (e) {
      rmSync(path.join(FILES_DIR, id), { recursive: true, force: true })
      throw e
    }
    this.mirror(id, 1, nm, p)
    await this.events.log('file_added', `${nm}, ${Math.round(buf.length / 1024)} КБ`)
    return { id, name: nm, kind, ver: 1, size: buf.length, created: now, updated: now, folder: folderId ?? '' }
  }

  /** Версии файла, новые сверху. */
  async versions(id: string) {
    const f = await this.row(id)
    const rows = await (await this.db.orm()).ownFileVersion.findMany({ where: { fileId: id }, orderBy: { n: 'desc' } })
    return { file: this.info(f), items: rows.map(v => ({ n: v.n, size: Number(v.size), created: Number(v.created), note: v.note })) }
  }

  /** Путь файла версии (по умолчанию текущей) для отдачи. */
  async open(id: string, v?: unknown) {
    const f = await this.row(id)
    const n = v === undefined || v === '' ? f.ver : Number(v)
    if (!Number.isInteger(n) || n < 1) throw new BadRequestException({ error: 'bad version' })
    const ver = await (await this.db.orm()).ownFileVersion.findUnique({ where: { fileId_n: { fileId: id, n } } })
    const p = this.path(id, n, f.ext)
    if (!ver || !existsSync(p)) throw new NotFoundException({ error: 'not found' })
    return { path: p, mime: FILE_KINDS[f.kind as FileKind].mime, name: f.name, ver: n }
  }

  /**
   * Новая версия поверх `base` (номер, который открыл редактор). Если за это время версия изменилась (другое окно, другая вкладка),
   * ответ 409 и ничего не записывается: чужие правки не затираются молча.
   */
  async save(id: string, file: Upload | undefined, base: unknown, note: unknown): Promise<FileInfo> {
    const f = await this.row(id)
    const kind = this.check(file, await this.usedBytes())
    if (kind !== f.kind) throw new BadRequestException({ error: 'type mismatch' })
    const baseN = Number(base)
    if (!Number.isInteger(baseN) || baseN < 1) throw new BadRequestException({ error: 'bad base' })
    return this.commit(f, file!.buffer, baseN, typeof note === 'string' ? note.trim().slice(0, MAX_NOTE) : '')
  }

  /** Возврат старой версии: её содержимое становится новой версией (история остаётся прямой, ничего не теряется). */
  async restore(id: string, n: unknown): Promise<FileInfo> {
    const f = await this.row(id)
    const src = await this.open(id, n)
    const buf = await readFile(src.path)
    return this.commit(f, buf, f.ver, `Возвращена версия ${src.ver}`)
  }

  private async commit(f: { id: string; name: string; ext: string; ver: number }, buf: Buffer, base: number, note: string): Promise<FileInfo> {
    const n = base + 1
    const now = Date.now()
    const p = this.path(f.id, n, f.ext)
    await this.db.tx(async () => {
      const orm = await this.db.orm()
      const claim = await orm.ownFile.updateMany({ where: { id: f.id, ver: base }, data: { ver: n, size: BigInt(buf.length), updated: BigInt(now) } })
      if (claim.count === 0) throw new ConflictException({ error: 'version changed' })
      mkdirSync(path.dirname(p), { recursive: true })
      await writeFile(p, buf)
      await orm.ownFileVersion.create({ data: { fileId: f.id, n, size: BigInt(buf.length), created: BigInt(now), note } })
    })
    this.mirror(f.id, n, f.name, p)
    await this.prune(f.id, f.ext)
    await this.events.log('file_saved', `${f.name} v${n}`)
    const r = await this.row(f.id)
    return this.info(r)
  }

  /** Лишние старые версии (кроме первой, исходной) стираются с сервера; на Диске они остаются. */
  private async prune(id: string, ext: string) {
    const orm = await this.db.orm()
    const rows = await orm.ownFileVersion.findMany({ where: { fileId: id }, orderBy: { n: 'desc' }, select: { n: true } })
    const extra = rows.slice(MAX_FILE_VERSIONS).map(r => r.n).filter(n => n !== 1)
    for (const n of extra) {
      await orm.ownFileVersion.delete({ where: { fileId_n: { fileId: id, n } } })
      rmSync(this.path(id, n, ext), { force: true })
    }
  }

  /** Переименование и/или перенос в папку (`folder`: id папки или пустая строка, «в корень»). Версии не создаются. */
  async update(id: string, body: { name?: unknown; folder?: unknown }) {
    const f = await this.row(id)
    const data: { name?: string; folderId?: string | null } = {}
    if (body.name !== undefined) {
      const nm = cleanName(body.name, f.kind as FileKind, '')
      if (nm === `.${f.kind}`) throw new BadRequestException({ error: 'empty name' })
      data.name = nm
    }
    if (body.folder !== undefined) data.folderId = body.folder === '' || body.folder === null ? null : (await this.folderRow(body.folder)).id
    if (!Object.keys(data).length) throw new BadRequestException({ error: 'nothing to change' })
    await (await this.db.orm()).ownFile.update({ where: { id }, data })
    return { ok: true, name: data.name ?? f.name, folder: data.folderId === undefined ? (f.folderId ?? '') : (data.folderId ?? '') }
  }

  /** Удаление с сервера (в контроллере только с повторным токеном). Копии версий на Диске остаются. */
  async remove(id: string) {
    const f = await this.row(id)
    await this.db.tx(async () => {
      const orm = await this.db.orm()
      await orm.ownFileVersion.deleteMany({ where: { fileId: id } })
      await orm.ownFile.delete({ where: { id } })
    })
    rmSync(path.join(FILES_DIR, id), { recursive: true, force: true })
    await this.events.log('file_removed', f.name)
    return { ok: true }
  }
}
